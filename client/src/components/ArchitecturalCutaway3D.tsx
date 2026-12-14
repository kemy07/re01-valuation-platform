import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Camera, Crosshair, Eye, Layers, MapPin, Moon, Sun } from 'lucide-react';
import type {
  BuildingImpactInfo,
  RealDistrictBuilding,
  RealPlacedIntervention,
} from './RealDistrict3DMap.tsx';
import {
  type ArchSunMode,
  type PbrArchPalette,
  createAtmosphericSkyTexture,
  createPbrArchPalette,
} from '../lib/archMaterials3D.ts';
import { buildRealisticIntervention3D } from '../lib/realisticAssets3D.ts';
import { computeStreetAlignmentRotY, getInterventionFootprintSpec } from '../lib/urbanFootprints.ts';

export interface CutawayFloorInfo {
  floor: number;
  usage: string;
  view_status: 'مفتوحة' | 'محجوبة';
  adjusted_ppm: number;
}

export interface RealRoadItem {
  name: string | null;
  highway: string;
  coords: Array<[number, number]>;
}

interface ArchitecturalCutaway3DProps {
  building: RealDistrictBuilding | null;
  allBuildings: RealDistrictBuilding[];
  roads?: RealRoadItem[];
  impactsById?: Record<string, BuildingImpactInfo>;
  floorBreakdown: CutawayFloorInfo[];
  blockedFloors: number;
  deltaPct: number;
  interventions: RealPlacedIntervention[];
  selectedInterventionId?: string | null;
  nearestTowerFloors?: number;
  nearestTowerDistM?: number;
  onSelectBuilding?: (id: string) => void;
  onSelectIntervention?: (id: string) => void;
}

type CamPreset = 'street' | 'sightline' | 'aerial' | 'asset';

interface Pt2 {
  x: number;
  z: number;
}

const FLOOR_H = 3.1;

// ==================== METRIC & POLYGON GEOMETRY HELPERS ====================

function toLocalXZ(lng: number, lat: number, originLng: number, originLat: number): Pt2 {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((originLat * Math.PI) / 180);
  return {
    x: (lng - originLng) * mPerDegLng,
    z: -(lat - originLat) * mPerDegLat,
  };
}

function normalizeLocalRing(
  ring: Array<[number, number]>,
  originLng: number,
  originLat: number,
  fallbackCenter: [number, number],
  fallbackAreaM2: number
): Pt2[] {
  const raw: Pt2[] = [];
  for (const [lng, lat] of ring || []) {
    const p = toLocalXZ(lng, lat, originLng, originLat);
    if (raw.length === 0 || Math.hypot(p.x - raw[raw.length - 1].x, p.z - raw[raw.length - 1].z) >= 0.35) {
      raw.push(p);
    }
  }
  if (raw.length > 1 && Math.hypot(raw[0].x - raw[raw.length - 1].x, raw[0].z - raw[raw.length - 1].z) < 0.35) {
    raw.pop();
  }

  if (raw.length < 3) {
    const c = toLocalXZ(fallbackCenter[0], fallbackCenter[1], originLng, originLat);
    const half = Math.max(5, Math.sqrt(Math.max(80, fallbackAreaM2)) / 2);
    return [
      { x: c.x - half, z: c.z - half },
      { x: c.x + half, z: c.z - half },
      { x: c.x + half, z: c.z + half },
      { x: c.x - half, z: c.z + half },
    ];
  }

  let signed2 = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    signed2 += a.x * b.z - b.x * a.z;
  }
  if (signed2 < 0) raw.reverse();
  return raw;
}

function pointInPoly2D(px: number, pz: number, poly: Pt2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function minDistToEdges(px: number, pz: number, poly: Pt2[]): number {
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2)) : 0;
    const d = Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
    if (d < minD) minD = d;
  }
  return minD;
}

function findSafeInteriorCenter(poly: Pt2[]): { x: number; z: number; radius: number } {
  let cx = 0;
  let cz = 0;
  for (const p of poly) {
    cx += p.x;
    cz += p.z;
  }
  cx /= poly.length;
  cz /= poly.length;

  if (pointInPoly2D(cx, cz, poly)) {
    return { x: cx, z: cz, radius: minDistToEdges(cx, cz, poly) };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  let best = { x: cx, z: cz, radius: 0 };
  for (let ix = 1; ix <= 5; ix++) {
    for (let iz = 1; iz <= 5; iz++) {
      const tx = minX + ((maxX - minX) * ix) / 6;
      const tz = minZ + ((maxZ - minZ) * iz) / 6;
      if (pointInPoly2D(tx, tz, poly)) {
        const r = minDistToEdges(tx, tz, poly);
        if (r > best.radius) best = { x: tx, z: tz, radius: r };
      }
    }
  }
  return best;
}

function offsetPolygonOutward(poly: Pt2[], offsetM: number): Pt2[] {
  const n = poly.length;
  const out: Pt2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const curr = poly[i];
    const next = poly[(i + 1) % n];

    const dx1 = curr.x - prev.x;
    const dz1 = curr.z - prev.z;
    const l1 = Math.hypot(dx1, dz1) || 1;
    const n1x = dz1 / l1;
    const n1z = -dx1 / l1;

    const dx2 = next.x - curr.x;
    const dz2 = next.z - curr.z;
    const l2 = Math.hypot(dx2, dz2) || 1;
    const n2x = dz2 / l2;
    const n2z = -dx2 / l2;

    let bx = n1x + n2x;
    let bz = n1z + n2z;
    const bl = Math.hypot(bx, bz);
    if (bl < 0.05) {
      bx = n2x;
      bz = n2z;
    } else {
      bx /= bl;
      bz /= bl;
    }
    const dot = Math.max(0.58, bx * n2x + bz * n2z);
    const miter = Math.min(1.5, 1 / dot) * offsetM;
    out.push({ x: curr.x + bx * miter, z: curr.z + bz * miter });
  }
  return out;
}

function createShapeFromXZ(poly: Pt2[]): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(poly[0].x, -poly[0].z);
  for (let i = 1; i < poly.length; i++) s.lineTo(poly[i].x, -poly[i].z);
  s.closePath();
  return s;
}

function buildFootprintWallsGeometry(
  poly: Pt2[],
  y0: number,
  y1: number,
  bayWidthM: number,
  vRepeat: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const n = poly.length;
  let uCursor = 0;

  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const a = poly[i];
    const b = poly[(i + 1) % n];

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.15) continue;

    const ux = dx / len;
    const uz = dz / len;
    const nx = dz / len;
    const nz = -dx / len;

    const pdx = a.x - prev.x;
    const pdz = a.z - prev.z;
    const plen = Math.hypot(pdx, pdz) || 1;
    const isSharpCorner = (pdx / plen) * ux + (pdz / plen) * uz < 0.83;

    if (isSharpCorner) uCursor = 0;

    let uEnd: number;
    if (isSharpCorner && len >= bayWidthM * 0.72) {
      const c = poly[(i + 2) % n];
      const ndx = c.x - b.x;
      const ndz = c.z - b.z;
      const nlen = Math.hypot(ndx, ndz) || 1;
      const nextSharp = ux * (ndx / nlen) + uz * (ndz / nlen) < 0.83;
      uEnd = nextSharp ? Math.max(1, Math.round(len / bayWidthM)) : len / bayWidthM;
    } else {
      uEnd = uCursor + len / bayWidthM;
    }

    const baseVert = positions.length / 3;
    positions.push(a.x, y0, a.z, a.x, y1, a.z, b.x, y1, b.z, b.x, y0, b.z);
    for (let k = 0; k < 4; k++) normals.push(nx, 0, nz);
    uvs.push(uCursor, 0, uCursor, vRepeat, uEnd, vRepeat, uEnd, 0);
    indices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
    uCursor = uEnd;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

function createOfflineMasterplanGroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#182433';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

// ==================== 5x5 PROGRESSIVE ESRI SATELLITE GROUND STITCHER ====================

function lngLatToTileFloat(lng: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

function tileToLngLat(tx: number, ty: number, z: number): [number, number] {
  const n = 2 ** z;
  const lng = (tx / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n)));
  return [lng, (latRad * 180) / Math.PI];
}

function loadStitchedSatelliteGround(
  originLng: number,
  originLat: number,
  onReady: (tex: THREE.CanvasTexture, westX: number, eastX: number, northZ: number, southZ: number) => void
): () => void {
  let cancelled = false;
  const zoom = 18;
  const centerTile = lngLatToTileFloat(originLng, originLat, zoom);
  const cx = Math.floor(centerTile.x);
  const cy = Math.floor(centerTile.y);

  const gridRadius = 2;
  const gridSize = gridRadius * 2 + 1;
  const canvas = document.createElement('canvas');
  canvas.width = gridSize * 256;
  canvas.height = gridSize * 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#182433';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let loadedCount = 0;
  let successCount = 0;
  const total = gridSize * gridSize;

  for (let dy = -gridRadius; dy <= gridRadius; dy++) {
    for (let dx = -gridRadius; dx <= gridRadius; dx++) {
      const tx = cx + dx;
      const ty = cy + dy;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        ctx.drawImage(img, (dx + gridRadius) * 256, (dy + gridRadius) * 256, 256, 256);
        loadedCount++;
        successCount++;
        if (loadedCount === total && successCount >= 9) {
          const [westLng, northLat] = tileToLngLat(cx - gridRadius, cy - gridRadius, zoom);
          const [eastLng, southLat] = tileToLngLat(cx + gridRadius + 1, cy + gridRadius + 1, zoom);
          const nw = toLocalXZ(westLng, northLat, originLng, originLat);
          const se = toLocalXZ(eastLng, southLat, originLng, originLat);
          const tex = new THREE.CanvasTexture(canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          onReady(tex, nw.x, se.x, nw.z, se.z);
        }
      };
      img.onerror = () => {
        loadedCount++;
      };
      img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
    }
  }

  return () => {
    cancelled = true;
  };
}

// ==================== HIGH-DETAIL TRUE-FOOTPRINT ARCHITECTURAL BUILDING BUILDER ====================

interface BuiltFootprintResult {
  group: THREE.Group;
  clickMeshes: THREE.Mesh[];
  interiorCenter: { x: number; z: number; radius: number };
  roofY: number;
  groundH: number;
  poly: Pt2[];
}

function buildTrueFootprintBuilding(
  b: RealDistrictBuilding,
  poly: Pt2[],
  palette: PbrArchPalette,
  options: {
    isHero: boolean;
    isCloseNeighbor: boolean;
    impact?: BuildingImpactInfo;
    floorBreakdown?: CutawayFloorInfo[];
    blockedFloors?: number;
  }
): BuiltFootprintResult {
  const group = new THREE.Group();
  const clickMeshes: THREE.Mesh[] = [];
  const hoverLabel = `${b.name} (${b.floors} أدوار · ${b.usage})`;

  const floors = Math.max(1, b.floors || 3);
  const isVilla = b.usage === 'فيلا';
  const isCivic = Boolean(b.is_civic || b.usage === 'خدمي');
  const groundH = isVilla ? 3.2 : 3.8;
  const upperFloors = Math.max(0, floors - 1);
  const roofY = groundH + upperFloors * FLOOR_H;

  const paletteIdx = Math.abs(b.osm_id || b.name.length * 7) % palette.facades.length;
  const wallMat = isCivic ? palette.civicFacade : palette.facades[options.isHero ? 0 : paletteIdx];
  const plinthMat = isCivic ? palette.civicFacade : isVilla ? palette.villaPlinth : palette.commercialPlinth;
  const parapetMat = palette.parapetMats[options.isHero ? 0 : paletteIdx];

  // 0. Subtle Contact Shadow / Ground Plinth Skirt so building looks solidly anchored!
  const skirtPoly = offsetPolygonOutward(poly, 0.35);
  const skirtGeom = new THREE.ShapeGeometry(createShapeFromXZ(skirtPoly));
  const skirt = new THREE.Mesh(
    skirtGeom,
    new THREE.MeshBasicMaterial({ color: '#090e17', transparent: true, opacity: 0.42 })
  );
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = 0.06;
  group.add(skirt);

  // 1. EXACT POLYGON GROUND FLOOR WALLS
  const groundGeom = buildFootprintWallsGeometry(poly, 0.04, groundH, isVilla ? 4.4 : 4.2, 1);
  const groundMesh = new THREE.Mesh(groundGeom, plinthMat);
  groundMesh.castShadow = true;
  groundMesh.receiveShadow = true;
  groundMesh.userData = { buildingId: b.id, hoverLabel };
  group.add(groundMesh);
  clickMeshes.push(groundMesh);

  // 2. EXACT POLYGON UPPER FLOOR WALLS (PBR Bump + Roughness + Emissive!)
  if (upperFloors > 0) {
    const upperGeom = buildFootprintWallsGeometry(poly, groundH, roofY, 3.8, upperFloors);
    const upperMesh = new THREE.Mesh(upperGeom, wallMat);
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    upperMesh.userData = { buildingId: b.id, hoverLabel };
    group.add(upperMesh);
    clickMeshes.push(upperMesh);
  }

  // 3. EXACT POLYGON PROTRUDING FLOOR CORNICE SLABS + COMMERCIAL CANOPY
  const expandedCornicePoly = offsetPolygonOutward(poly, 0.28);
  const corniceShape = createShapeFromXZ(expandedCornicePoly);

  if (options.isHero || options.isCloseNeighbor) {
    const slabGeom = new THREE.ExtrudeGeometry(corniceShape, { depth: 0.26, bevelEnabled: false });
    for (let f = 1; f <= floors; f++) {
      const ySlab = f === 1 ? groundH - 0.1 : groundH + (f - 1) * FLOOR_H - 0.1;
      const slab = new THREE.Mesh(slabGeom, f === 1 && !isVilla ? palette.darkFrameMat : palette.corniceMat);
      slab.rotation.x = -Math.PI / 2;
      slab.position.y = ySlab;
      slab.castShadow = options.isHero;
      slab.receiveShadow = true;
      group.add(slab);
    }

    // 3D Vertical Corner Stone Pilasters at sharp polygon corners!
    for (let i = 0; i < poly.length; i++) {
      const prev = poly[(i - 1 + poly.length) % poly.length];
      const curr = poly[i];
      const next = poly[(i + 1) % poly.length];
      const d1x = curr.x - prev.x;
      const d1z = curr.z - prev.z;
      const d2x = next.x - curr.x;
      const d2z = next.z - curr.z;
      const l1 = Math.hypot(d1x, d1z) || 1;
      const l2 = Math.hypot(d2x, d2z) || 1;
      if ((d1x / l1) * (d2x / l2) + (d1z / l1) * (d2z / l2) < 0.72) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.46, roofY + 0.6, 0.46), palette.pilasterMat);
        pil.position.set(curr.x, (roofY + 0.6) / 2, curr.z);
        pil.castShadow = options.isHero;
        group.add(pil);
      }
    }
  } else {
    const roofCorniceGeom = new THREE.ExtrudeGeometry(corniceShape, { depth: 0.3, bevelEnabled: false });
    const rc = new THREE.Mesh(roofCorniceGeom, palette.corniceMat);
    rc.rotation.x = -Math.PI / 2;
    rc.position.y = roofY - 0.12;
    group.add(rc);
  }

  // 4. EXACT POLYGON TEXTURED CAIRO ROOF TERRACE SLAB
  const roofShape = createShapeFromXZ(poly);
  const roofGeom = new THREE.ShapeGeometry(roofShape);
  const roofMesh = new THREE.Mesh(roofGeom, palette.roofMat);
  roofMesh.rotation.x = -Math.PI / 2;
  roofMesh.position.y = roofY + 0.08;
  roofMesh.receiveShadow = true;
  roofMesh.userData = { buildingId: b.id, hoverLabel };
  group.add(roofMesh);
  clickMeshes.push(roofMesh);

  // 5. EXACT POLYGON RAISED PARAPET WALL & IMPACT STATUS COPING
  const parapetH = options.isHero ? 1.12 : 0.88;
  const trimMat = options.isHero
    ? palette.goldTrimMat
    : options.impact && options.impact.blocked_floors > 0 && options.impact.delta_pct < 0
      ? palette.redTrimMat
      : options.impact && options.impact.delta_pct >= 1.5
        ? palette.emeraldTrimMat
        : null;

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const bPt = poly[(i + 1) % poly.length];
    const dx = bPt.x - a.x;
    const dz = bPt.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const rotY = -Math.atan2(dz, dx);
    const mx = (a.x + bPt.x) / 2 - nx * 0.16;
    const mz = (a.z + bPt.z) / 2 - nz * 0.16;

    const pWall = new THREE.Mesh(new THREE.BoxGeometry(len + 0.28, parapetH, 0.36), parapetMat);
    pWall.position.set(mx, roofY + parapetH / 2, mz);
    pWall.rotation.y = rotY;
    pWall.castShadow = options.isHero;
    group.add(pWall);

    if (trimMat) {
      const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.36, 0.24, 0.46), trimMat);
      coping.position.set(mx, roofY + parapetH + 0.12, mz);
      coping.rotation.y = rotY;
      group.add(coping);
    }
  }

  // 6. RICH 3D PROTRUDING BALCONIES WITH GLASS RAILINGS, SIDE MULLIONS & PLANTER SHRUBS!
  if ((options.isHero || options.isCloseNeighbor) && upperFloors >= 1) {
    const edgeInfos = poly.map((a, i) => {
      const bPt = poly[(i + 1) % poly.length];
      const dx = bPt.x - a.x;
      const dz = bPt.z - a.z;
      const len = Math.hypot(dx, dz);
      return {
        i,
        len,
        mx: (a.x + bPt.x) / 2,
        mz: (a.z + bPt.z) / 2,
        nx: len > 0.01 ? dz / len : 0,
        nz: len > 0.01 ? -dx / len : -1,
        rotY: -Math.atan2(dz, dx),
      };
    });

    const balconyEdges = edgeInfos
      .filter((e) => e.len >= (options.isHero ? 2.4 : 4.2))
      .sort((a, bEdge) => bEdge.len - a.len)
      .slice(0, options.isHero ? 4 : 2);

    for (const edge of balconyEdges) {
      const balcW = Math.min(4.6, edge.len * 0.54);
      const balcD = 1.22;

      for (let f = 2; f <= floors; f++) {
        const yBase = groundH + (f - 2) * FLOOR_H;
        const fInfo = options.floorBreakdown?.find((fb) => fb.floor === f);
        const isBlocked = options.isHero
          ? fInfo
            ? fInfo.view_status === 'محجوبة'
            : f <= (options.blockedFloors || 0)
          : false;

        const bSlab = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.2, balcD), palette.corniceMat);
        bSlab.position.set(edge.mx + edge.nx * (balcD * 0.48), yBase + 0.14, edge.mz + edge.nz * (balcD * 0.48));
        bSlab.rotation.y = edge.rotY;
        bSlab.castShadow = options.isHero;
        group.add(bSlab);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(balcW - 0.14, 0.98, 0.08), palette.glassRailMat);
        rail.position.set(edge.mx + edge.nx * (balcD - 0.06), yBase + 0.68, edge.mz + edge.nz * (balcD - 0.06));
        rail.rotation.y = edge.rotY;
        group.add(rail);

        // Dark aluminum top handrail (or live glowing emerald/red Ray-Casting status rail on Hero)
        const railCap = new THREE.Mesh(
          new THREE.BoxGeometry(balcW, 0.11, 0.15),
          options.isHero ? (isBlocked ? palette.redTrimMat : palette.emeraldTrimMat) : palette.darkFrameMat
        );
        railCap.position.set(edge.mx + edge.nx * (balcD - 0.06), yBase + 1.22, edge.mz + edge.nz * (balcD - 0.06));
        railCap.rotation.y = edge.rotY;
        group.add(railCap);

        // Lush balcony planter greenery accent on Hero floors!
        if (options.isHero) {
          const planter = new THREE.Mesh(new THREE.BoxGeometry(balcW * 0.36, 0.36, 0.36), palette.shrubMat);
          planter.position.set(edge.mx + edge.nx * (balcD * 0.68), yBase + 0.4, edge.mz + edge.nz * (balcD * 0.68));
          planter.rotation.y = edge.rotY;
          group.add(planter);
        }
      }
    }
  }

  // 7. LIVED-IN EGYPTIAN ROOFTOP DETAILS (Penthouse + Overhang + Pergola + HVAC Chillers!)
  const interior = findSafeInteriorCenter(poly);
  if (interior.radius >= 2.3) {
    const bulkSize = Math.min(3.5, interior.radius * 0.5);
    const bx = interior.x - bulkSize * 0.25;
    const bz = interior.z - bulkSize * 0.2;

    const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(bulkSize, 2.25, bulkSize * 0.85), parapetMat);
    bulkhead.position.set(bx, roofY + 1.15, bz);
    bulkhead.castShadow = options.isHero;
    const bulkCap = new THREE.Mesh(new THREE.BoxGeometry(bulkSize + 0.45, 0.24, bulkSize * 0.85 + 0.45), palette.corniceMat);
    bulkCap.position.set(bx, roofY + 2.35, bz);
    group.add(bulkhead, bulkCap);

    // Compact metallic HVAC chiller units on roof for realistic urban aerial detail!
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.9), palette.hvacMetalMat);
    hvac.position.set(interior.x - bulkSize * 0.15, roofY + 0.52, interior.z + bulkSize * 0.48);
    group.add(hvac);

    if ((options.isHero || options.isCloseNeighbor) && interior.radius >= 3.1) {
      const pergW = Math.min(4.4, interior.radius * 0.68);
      const pergD = Math.min(3.4, interior.radius * 0.56);
      const px0 = interior.x + bulkSize * 0.26;
      const pz0 = interior.z + bulkSize * 0.16;

      for (let s = -pergD / 2; s <= pergD / 2; s += 0.68) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(pergW, 0.12, 0.18), palette.pergolaWoodMat);
        slat.position.set(px0, roofY + 2.4, pz0 + s);
        group.add(slat);
      }
      for (const sx of [-pergW * 0.44, pergW * 0.44]) {
        for (const sz of [-pergD * 0.44, pergD * 0.44]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 0.16), palette.pergolaWoodMat);
          post.position.set(px0 + sx, roofY + 1.2, pz0 + sz);
          group.add(post);
        }
      }
    }
  }

  // 8. GLOWING GOLDEN PARCEL BORDER AROUND HERO FOOTPRINT
  if (options.isHero) {
    const ringOuter = offsetPolygonOutward(poly, 0.72);
    const linePts = [...ringOuter, ringOuter[0]].map((p) => new THREE.Vector3(p.x, 0.28, p.z));
    const borderLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(linePts),
      new THREE.LineBasicMaterial({ color: '#fbbf24' })
    );
    group.add(borderLine);
  }

  return { group, clickMeshes, interiorCenter: interior, roofY, groundH, poly };
}

function buildDatePalm(x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.27 * scale, 4.8 * scale, 6),
    new THREE.MeshStandardMaterial({ color: '#7c5a3c', roughness: 0.92 })
  );
  trunk.position.y = 2.4 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const frondMat = new THREE.MeshStandardMaterial({ color: '#1f7a4c', roughness: 0.72, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.65 * scale, 2.5 * scale, 4), frondMat);
    frond.position.set(Math.cos(angle) * 1.05 * scale, 4.7 * scale, Math.sin(angle) * 1.05 * scale);
    frond.rotation.z = -Math.PI * 0.38;
    frond.rotation.y = -angle;
    g.add(frond);
  }
  g.position.set(x, 0, z);
  return g;
}

function buildRealRoadsLayer(
  roads: RealRoadItem[],
  originLng: number,
  originLat: number,
  maxRadiusM = 320
): THREE.Group {
  const group = new THREE.Group();
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: '#232c38',
    roughness: 0.9,
    transparent: true,
    opacity: 0.62,
  });
  const dashMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.45 });

  for (const road of roads) {
    if (!road.coords || road.coords.length < 2) continue;
    const pts = road.coords.map(([lng, lat]) => toLocalXZ(lng, lat, originLng, originLat));
    if (!pts.some((p) => Math.hypot(p.x, p.z) <= maxRadiusM)) continue;

    const width =
      road.highway === 'primary' || road.highway === 'secondary'
        ? 10.5
        : road.highway === 'tertiary'
          ? 8.0
          : 5.8;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.hypot(a.x, a.z) > maxRadiusM + 35 && Math.hypot(b.x, b.z) > maxRadiusM + 35) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1.2) continue;

      const seg = new THREE.Mesh(new THREE.PlaneGeometry(len + 1.2, width), asphaltMat);
      seg.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
      const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(dz, dx));
      seg.quaternion.premultiply(yawQ);
      seg.position.set((a.x + b.x) / 2, 0.08, (a.z + b.z) / 2);
      seg.receiveShadow = true;
      group.add(seg);

      if (len >= 10) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.55, 0.3), dashMat);
        dash.quaternion.copy(seg.quaternion);
        dash.position.set((a.x + b.x) / 2, 0.11, (a.z + b.z) / 2);
        group.add(dash);
      }
    }
  }
  return group;
}

// ==================== REACT COMPONENT ====================

export function ArchitecturalCutaway3D({
  building,
  allBuildings,
  roads = [],
  impactsById = {},
  floorBreakdown,
  blockedFloors,
  deltaPct,
  interventions,
  selectedInterventionId = null,
  nearestTowerFloors,
  onSelectBuilding,
  onSelectIntervention,
}: ArchitecturalCutaway3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const skyMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const sceneFogRef = useRef<THREE.Fog | null>(null);
  const emissivePoolRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const onSelectBuildingRef = useRef(onSelectBuilding);
  const onSelectInterventionRef = useRef(onSelectIntervention);
  const primaryTowerVecRef = useRef<{ x: number; z: number } | null>(null);
  const activeAssetPosRef = useRef<{ x: number; z: number; h: number } | null>(null);
  const assetPositionsMapRef = useRef<Map<string, { x: number; z: number; h: number }>>(new Map());

  const [sunMode, setSunMode] = useState<ArchSunMode>('golden');
  const [sunHour, setSunHour] = useState<number>(15.5); // Cairo 30°N live sun hour (7:00 - 18:00)
  const [showRays, setShowRays] = useState(true);
  const [neighborCount, setNeighborCount] = useState(0);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);

  onSelectBuildingRef.current = onSelectBuilding;
  onSelectInterventionRef.current = onSelectIntervention;

  const floors = building?.floors || 5;
  const activeTowerFloors =
    nearestTowerFloors ||
    interventions.find((i) => i.type === 'tower')?.floors ||
    (blockedFloors > 0 ? Math.max(16, floors + 8) : 0);

  const impactKey = building
    ? `${building.id}:${building.floors}:${building.usage}:${blockedFloors}:${deltaPct}:${Object.keys(impactsById).length}`
    : 'none';
  const invKey = interventions
    .map((i) => `${i.id}:${i.type}:${i.lng.toFixed(5)},${i.lat.toFixed(5)}:${i.floors || 0}`)
    .join('|');

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !building) return;

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 480;
    const [originLng, originLat] = building.center;

    const scene = new THREE.Scene();
    const fog = new THREE.Fog('#162338', 290, 580);
    scene.fog = fog;
    sceneFogRef.current = fog;

    // Procedural Atmospheric Sky Dome (100% offline!)
    const initialSkyTex = createAtmosphericSkyTexture(sunMode);
    const skyMat = new THREE.MeshBasicMaterial({ map: initialSkyTex, side: THREE.BackSide, fog: false });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 28, 18), skyMat);
    scene.add(skyDome);
    skyMatRef.current = skyMat;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 900);
    camera.position.set(42, Math.max(36, floors * 3.0 + 20), 54);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 18;
    controls.maxDistance = 330;
    controls.target.set(0, Math.max(6, floors * 1.4), 0);
    controls.update();
    controlsRef.current = controls;

    // Cancel smooth camera glide immediately if user manually orbits or zooms!
    const stopGlide = () => {
      camGoalRef.current = null;
    };
    controls.addEventListener('start', stopGlide);

    // Warm Sky + Directional Sun Lighting
    const hemi = new THREE.HemisphereLight('#bae6fd', '#334155', 0.9);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const sun = new THREE.DirectionalLight('#fed7aa', 1.95);
    sun.position.set(82, 54, 58);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -220;
    sun.shadow.camera.right = 220;
    sun.shadow.camera.top = 220;
    sun.shadow.camera.bottom = -220;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    sunLightRef.current = sun;

    // 1. MASTERPLAN GROUND (100% OFFLINE) + 5x5 HIGH-RES SATELLITE PHOTO GROUND!
    const offlineGroundTex = createOfflineMasterplanGroundTexture();
    const baseGroundMat = new THREE.MeshStandardMaterial({ map: offlineGroundTex, roughness: 0.94 });
    const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(820, 820), baseGroundMat);
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = -0.02;
    baseGround.receiveShadow = true;
    scene.add(baseGround);

    const roadsGroup = buildRealRoadsLayer(roads, originLng, originLat, 320);
    scene.add(roadsGroup);

    let satTexRef: THREE.CanvasTexture | null = null;
    let satMatRef: THREE.MeshStandardMaterial | null = null;
    const cancelSat = loadStitchedSatelliteGround(originLng, originLat, (satTex, westX, eastX, northZ, southZ) => {
      satTexRef = satTex;
      const satW = Math.abs(eastX - westX);
      const satH = Math.abs(southZ - northZ);
      satMatRef = new THREE.MeshStandardMaterial({ map: satTex, roughness: 0.92, metalness: 0.02 });
      const satPlane = new THREE.Mesh(new THREE.PlaneGeometry(satW, satH), satMatRef);
      satPlane.rotation.x = -Math.PI / 2;
      satPlane.position.set((westX + eastX) / 2, 0.03, (northZ + southZ) / 2);
      satPlane.receiveShadow = true;
      scene.add(satPlane);
      roadsGroup.visible = false;
    });

    // Exact 1:1 local positions & street-aligned angles of EVERY placed intervention
    const placedSpecs = interventions.map((inv) => {
      const pt = toLocalXZ(inv.lng, inv.lat, originLng, originLat);
      const rotY = computeStreetAlignmentRotY(inv.lng, inv.lat, roads, allBuildings);
      const fpSpec = getInterventionFootprintSpec(inv.type);
      return {
        inv,
        x: pt.x,
        z: pt.z,
        realDist: Math.hypot(pt.x, pt.z),
        rotY,
        clearanceRadiusM: fpSpec.clearanceRadiusM,
      };
    });

    // 2. SURROUNDING REAL NEIGHBORHOOD BUILDINGS (PBR Materials + Exact Curved/Polygonal Footprints!)
    const palette = createPbrArchPalette();
    const allEmissiveMats: THREE.MeshStandardMaterial[] = [...palette.emissiveMaterials];

    const nearbySet = new Map<string, { b: RealDistrictBuilding; distM: number; minInvDist: number }>();
    const allWithPos = allBuildings.map((b) => {
      const pt = toLocalXZ(b.center[0], b.center[1], originLng, originLat);
      const distM = Math.hypot(pt.x, pt.z);
      let minInvDist = Infinity;
      let clearedByAsset = false;
      for (const ps of placedSpecs) {
        const dInv = Math.hypot(pt.x - ps.x, pt.z - ps.z);
        if (dInv < minInvDist) minInvDist = dInv;
        if (b.id !== building.id && dInv < ps.clearanceRadiusM * 0.72) {
          clearedByAsset = true;
        }
      }
      return { b, distM, minInvDist, clearedByAsset };
    });

    const heroRing = allWithPos
      .filter((it) => !it.clearedByAsset && (it.b.id === building.id || it.distM <= 165))
      .sort((a, bItem) => (a.b.id === building.id ? -1 : bItem.b.id === building.id ? 1 : a.distM - bItem.distM))
      .slice(0, 35);
    for (const it of heroRing) nearbySet.set(it.b.id, it);

    if (placedSpecs.length > 0) {
      const assetRing = allWithPos
        .filter((it) => !it.clearedByAsset && !nearbySet.has(it.b.id) && it.minInvDist <= 125)
        .sort((a, bItem) => a.minInvDist - bItem.minInvDist)
        .slice(0, 18);
      for (const it of assetRing) nearbySet.set(it.b.id, it);
    }

    const nearbyBuildings = Array.from(nearbySet.values());
    setNeighborCount(Math.max(0, nearbyBuildings.length - 1));

    const clickableMeshes: THREE.Object3D[] = [];
    const occupiedPolys: Pt2[][] = [];
    let heroBuilt: BuiltFootprintResult | null = null;

    for (const item of nearbyBuildings) {
      const isHero = item.b.id === building.id;
      const poly = normalizeLocalRing(item.b.ring, originLng, originLat, item.b.center, item.b.footprint_m2);
      occupiedPolys.push(poly);

      const built = buildTrueFootprintBuilding(item.b, poly, palette, {
        isHero,
        isCloseNeighbor: !isHero && (item.distM <= 68 || item.minInvDist <= 58),
        impact: impactsById[item.b.id],
        floorBreakdown: isHero ? floorBreakdown : undefined,
        blockedFloors: isHero ? blockedFloors : undefined,
      });

      scene.add(built.group);
      clickableMeshes.push(...built.clickMeshes);
      if (isHero) heroBuilt = built;
    }

    // 3. AAA REALISTIC ARCHITECTURAL PLACED INTERVENTIONS (CLICKABLE IN 3D -> SYNCS TO REAL MAP!)
    const assetDisposables: Array<{ dispose: () => void }> = [];
    const posMap = new Map<string, { x: number; z: number; h: number }>();
    let nearestTowerPos: { x: number; z: number; floors: number; realDist: number } | null = null;
    let focusAssetPos: { x: number; z: number; h: number } | null = null;

    for (const ps of placedSpecs) {
      const builtAsset = buildRealisticIntervention3D(ps.inv.type, ps.inv.floors || activeTowerFloors || 18);
      builtAsset.group.position.set(ps.x, 0.04, ps.z);
      builtAsset.group.rotation.y = ps.rotY;

      const labelText = `${ps.inv.label}${ps.inv.floors ? ` (${ps.inv.floors} دور)` : ''} · اضغط لإظهاره على الخريطة`;
      builtAsset.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.userData = { interventionId: ps.inv.id, hoverLabel: labelText };
          clickableMeshes.push(obj);
        }
      });

      scene.add(builtAsset.group);
      assetDisposables.push(...builtAsset.disposables);
      allEmissiveMats.push(...builtAsset.emissiveMaterials);

      const assetH =
        ps.inv.type === 'tower'
          ? Math.max(28, (ps.inv.floors || 18) * 3.15)
          : ps.inv.type === 'university'
            ? 24
            : 13;

      const entry = { x: ps.x, z: ps.z, h: assetH };
      posMap.set(ps.inv.id, entry);
      if (ps.inv.id === selectedInterventionId) focusAssetPos = entry;

      if (ps.inv.type === 'tower') {
        if (!nearestTowerPos || ps.realDist < nearestTowerPos.realDist) {
          nearestTowerPos = { x: ps.x, z: ps.z, floors: ps.inv.floors || 18, realDist: ps.realDist };
        }
      }
    }

    emissivePoolRef.current = allEmissiveMats;
    primaryTowerVecRef.current = nearestTowerPos ? { x: nearestTowerPos.x, z: nearestTowerPos.z } : null;
    assetPositionsMapRef.current = posMap;
    activeAssetPosRef.current = focusAssetPos || Array.from(posMap.values()).slice(-1)[0] || null;

    if (selectedInterventionId && posMap.has(selectedInterventionId)) {
      const targetAsset = posMap.get(selectedInterventionId)!;
      const camDist = targetAsset.h > 25 ? 76 : 58;
      camera.position.set(
        targetAsset.x + camDist * 0.72,
        Math.max(30, targetAsset.h * 1.18),
        targetAsset.z + camDist * 0.85
      );
      controls.target.set(targetAsset.x, Math.min(18, targetAsset.h * 0.36), targetAsset.z);
      controls.update();
    }

    // 4. NON-OVERLAPPING DECORATIVE PALM TREES
    const candidateTrees: Array<[number, number]> = [
      [-18, -16], [19, -15], [-20, 18], [22, 16], [-35, 0], [36, 4], [0, -32], [4, 34],
      [-45, -35], [46, -32], [-42, 38], [44, 36],
    ];
    for (const [tx, tz] of candidateTrees) {
      const insideAny = occupiedPolys.some((poly) => pointInPoly2D(tx, tz, poly) || minDistToEdges(tx, tz, poly) < 2.8);
      const insideAsset = placedSpecs.some((ps) => Math.hypot(tx - ps.x, tz - ps.z) < ps.clearanceRadiusM + 2);
      if (!insideAny && !insideAsset) scene.add(buildDatePalm(tx, tz, 0.88));
    }

    // 5. VOLUMETRIC 3D RAY-CASTING SIGHTLINE BEAMS
    if (showRays && heroBuilt) {
      const originX = heroBuilt.interiorCenter.x;
      const originZ = heroBuilt.interiorCenter.z;
      const hasObs = Boolean(nearestTowerPos);
      const dirX = nearestTowerPos ? nearestTowerPos.x - originX : 28;
      const dirZ = nearestTowerPos ? nearestTowerPos.z - originZ : -36;
      const dirLen = Math.hypot(dirX, dirZ) || 1;
      const ux = dirX / dirLen;
      const uz = dirZ / dirLen;

      const startOffset = Math.max(3.5, heroBuilt.interiorCenter.radius * 0.9);
      const hitDist = nearestTowerPos ? Math.max(startOffset + 3, dirLen - 9.0) : 52;
      const openDist = nearestTowerPos ? dirLen + 26 : 58;

      for (let f = 2; f <= floors; f++) {
        const y = heroBuilt.groundH + (f - 2) * FLOOR_H + 1.55;
        const fInfo = floorBreakdown.find((fb) => fb.floor === f);
        const isBlocked = hasObs && (fInfo ? fInfo.view_status === 'محجوبة' : f <= blockedFloors);
        const reach = isBlocked ? hitDist : openDist;

        const pStart = new THREE.Vector3(originX + ux * startOffset, y, originZ + uz * startOffset);
        const pEnd = new THREE.Vector3(originX + ux * reach, y, originZ + uz * reach);

        const rayMat = new THREE.LineBasicMaterial({
          color: isBlocked ? '#ef4444' : '#10b981',
          transparent: true,
          opacity: isBlocked ? 0.95 : 0.72,
        });
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([pStart, pEnd]), rayMat));

        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(isBlocked ? 0.68 : 0.42, 12, 12),
          new THREE.MeshBasicMaterial({ color: isBlocked ? '#ef4444' : '#10b981' })
        );
        dot.position.copy(pEnd);
        scene.add(dot);
      }
    }

    // 6. FULL 3D RAYCAST INTERACTION: HOVER TOOLTIP + CLICK ANY BUILDING OR PLACED ASSET -> SYNCS TO REAL MAP!
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let hoverThrottle = 0;

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - hoverThrottle < 45) return;
      hoverThrottle = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        const lbl = String(hits[0].object.userData?.hoverLabel || '');
        setHoveredLabel(lbl || null);
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredLabel(null);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData || {};
        if (ud.interventionId && onSelectInterventionRef.current) {
          onSelectInterventionRef.current(String(ud.interventionId));
          return;
        }
        if (ud.buildingId && onSelectBuildingRef.current) {
          onSelectBuildingRef.current(String(ud.buildingId));
        }
      }
    };

    const handlePointerLeave = () => setHoveredLabel(null);

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // Animation loop with Smooth Camera Glide!
    let animId = 0;
    const animate = () => {
      animId = window.requestAnimationFrame(animate);
      if (camGoalRef.current) {
        camera.position.lerp(camGoalRef.current.pos, 0.11);
        controls.target.lerp(camGoalRef.current.target, 0.11);
        if (
          camera.position.distanceTo(camGoalRef.current.pos) < 0.35 &&
          controls.target.distanceTo(camGoalRef.current.target) < 0.35
        ) {
          camGoalRef.current = null;
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    return () => {
      cancelSat();
      window.cancelAnimationFrame(animId);
      controls.removeEventListener('start', stopGlide);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      ro.disconnect();
      controls.dispose();
      pmrem.dispose();
      initialSkyTex.dispose();
      skyMat.dispose();
      offlineGroundTex.dispose();
      baseGroundMat.dispose();
      if (satTexRef) satTexRef.dispose();
      if (satMatRef) satMatRef.dispose();
      palette.disposables.forEach((d) => d.dispose());
      assetDisposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [building?.id, impactKey, invKey, showRays, allBuildings.length]);

  // Smooth zero-rebuild camera glide whenever user clicks an intervention (on map, list, or inside 3D!)
  useEffect(() => {
    if (!selectedInterventionId) return;
    const targetAsset = assetPositionsMapRef.current.get(selectedInterventionId);
    if (!targetAsset) return;
    activeAssetPosRef.current = targetAsset;
    const camDist = targetAsset.h > 25 ? 76 : 58;
    camGoalRef.current = {
      pos: new THREE.Vector3(
        targetAsset.x + camDist * 0.72,
        Math.max(30, targetAsset.h * 1.18),
        targetAsset.z + camDist * 0.85
      ),
      target: new THREE.Vector3(targetAsset.x, Math.min(18, targetAsset.h * 0.36), targetAsset.z),
    };
  }, [selectedInterventionId, invKey]);

  // Live Atmospheric Sky Dome, Cairo 30°N Real Solar Trajectory & Window Emissive Glow Updates
  useEffect(() => {
    const sun = sunLightRef.current;
    const hemi = hemiLightRef.current;
    const skyMat = skyMatRef.current;
    const fog = sceneFogRef.current;
    if (!sun || !hemi) return;

    const effectiveMode: ArchSunMode =
      sunMode === 'night'
        ? 'night'
        : sunHour < 10.5
          ? 'morning'
          : sunHour <= 14.5
            ? 'noon'
            : 'golden';

    if (skyMat) {
      const oldMap = skyMat.map;
      skyMat.map = createAtmosphericSkyTexture(effectiveMode);
      skyMat.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    }

    if (effectiveMode === 'night') {
      sun.position.set(-55, 68, -45);
      sun.color.set('#93c5fd');
      sun.intensity = 0.65;
      hemi.color.set('#1e3a8a');
      hemi.groundColor.set('#0f172a');
      hemi.intensity = 0.55;
      if (fog) fog.color.set('#070d1c');
      emissivePoolRef.current.forEach((m) => (m.emissiveIntensity = 1.35));
      return;
    }

    // True Cairo 30°N Solar Position (Three.js world: +X = East, -X = West, +Z = South, -Z = North)
    const clampedH = Math.max(7, Math.min(18, sunHour));
    const hourAngleRad = ((clampedH - 12.5) / 12) * Math.PI; // - = morning (East), + = afternoon (West)
    const latRad = (30 * Math.PI) / 180;
    const declRad = (8 * Math.PI) / 180; // spring/autumn representative Cairo solar declination
    const sinAlt = Math.max(
      0.18,
      Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad)
    );
    const altRad = Math.asin(Math.min(0.95, sinAlt));
    const radius = 145;
    const horiz = Math.cos(altRad) * radius;
    const sunY = Math.sin(altRad) * radius;
    const sunX = -Math.sin(hourAngleRad) * horiz; // East (+X) in morning, West (-X) in afternoon
    const sunZ = Math.max(18, Math.cos(hourAngleRad) * horiz * 0.72); // Always South (+Z) arc for Cairo 30°N

    sun.position.set(sunX, sunY, sunZ);
    sun.shadow.camera.updateProjectionMatrix();

    if (effectiveMode === 'morning') {
      sun.color.set('#fef08a');
      sun.intensity = 1.95;
      hemi.color.set('#bae6fd');
      hemi.groundColor.set('#334155');
      hemi.intensity = 0.95;
      if (fog) fog.color.set('#8db4d4');
      emissivePoolRef.current.forEach((m) => (m.emissiveIntensity = 0.2));
    } else if (effectiveMode === 'noon') {
      sun.color.set('#ffffff');
      sun.intensity = 2.15;
      hemi.color.set('#e0f2fe');
      hemi.groundColor.set('#475569');
      hemi.intensity = 1.0;
      if (fog) fog.color.set('#a8c8e4');
      emissivePoolRef.current.forEach((m) => (m.emissiveIntensity = 0.14));
    } else {
      sun.color.set('#fed7aa');
      sun.intensity = 2.05;
      hemi.color.set('#fdba74');
      hemi.groundColor.set('#1e293b');
      hemi.intensity = 0.85;
      if (fog) fog.color.set('#2c2e42');
      emissivePoolRef.current.forEach((m) => (m.emissiveIntensity = 0.58));
    }
  }, [sunMode, sunHour, building?.id, invKey]);

  const applyCamera = (preset: CamPreset) => {
    const tVec = primaryTowerVecRef.current;
    const aVec = activeAssetPosRef.current;

    if (preset === 'street') {
      camGoalRef.current = {
        pos: new THREE.Vector3(36, Math.max(22, floors * 2.2 + 12), 42),
        target: new THREE.Vector3(0, Math.max(5, floors * 1.4), 0),
      };
    } else if (preset === 'asset' && aVec) {
      const dist = aVec.h > 25 ? 76 : 58;
      camGoalRef.current = {
        pos: new THREE.Vector3(aVec.x + dist * 0.72, Math.max(30, aVec.h * 1.18), aVec.z + dist * 0.85),
        target: new THREE.Vector3(aVec.x, Math.min(18, aVec.h * 0.36), aVec.z),
      };
    } else if (preset === 'sightline') {
      if (tVec) {
        const len = Math.hypot(tVec.x, tVec.z) || 1;
        const sideDist = Math.max(58, len * 0.58);
        const perpX = (-tVec.z / len) * sideDist;
        const perpZ = (tVec.x / len) * sideDist;
        camGoalRef.current = {
          pos: new THREE.Vector3(tVec.x * 0.45 + perpX, Math.max(26, floors * 2.4 + 16), tVec.z * 0.45 + perpZ),
          target: new THREE.Vector3(tVec.x * 0.45, Math.max(8, floors * 1.6), tVec.z * 0.45),
        };
      } else {
        camGoalRef.current = {
          pos: new THREE.Vector3(52, Math.max(20, floors * 2.1 + 10), 18),
          target: new THREE.Vector3(0, Math.max(7, floors * 1.4), -8),
        };
      }
    } else {
      const cx = aVec ? aVec.x * 0.35 : 0;
      const cz = aVec ? aVec.z * 0.35 : 0;
      camGoalRef.current = {
        pos: new THREE.Vector3(cx, Math.max(112, floors * 4.0 + 84), cz + 72),
        target: new THREE.Vector3(cx, 4, cz),
      };
    }
  };

  const toggleNightMode = () => {
    setSunMode((m) => (m === 'night' ? 'golden' : 'night'));
  };

  const formatSunHourArabic = (h: number) => {
    const whole = Math.floor(h);
    const mins = Math.round((h - whole) * 60);
    const h12 = whole > 12 ? whole - 12 : whole === 0 ? 12 : whole;
    const suffix = whole >= 12 ? 'م' : 'ص';
    return `${h12}:${mins === 0 ? '00' : '30'} ${suffix}`;
  };

  return (
    <div
      data-dark-frame="true"
      className="relative w-full h-full min-h-[480px] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#0c1729]"
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal Single-Pill Top HUD (Keeps 3D Viewport Unobstructed) */}
      <div className="absolute top-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1 rounded-xl glass-hud text-[11px] text-white font-bold flex items-center gap-2 max-w-[78%] truncate">
          <span className="w-2 h-2 rounded-full bg-teal-400 shrink-0" />
          <span className="truncate">{building?.name || 'مبنى محدد'}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-300 shrink-0">{floors} أدوار</span>
          <span className="text-slate-400">·</span>
          <span className={`shrink-0 font-extrabold ${deltaPct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {deltaPct > 0 ? '+' : ''}
            {deltaPct}%
          </span>
          {blockedFloors > 0 && (
            <span className="text-red-300 text-[10px] shrink-0">({blockedFloors} محجوب)</span>
          )}
        </div>

        {hoveredLabel ? (
          <div className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[10px] font-extrabold shadow truncate max-w-[40%]">
            {hoveredLabel}
          </div>
        ) : (
          <div className="px-2.5 py-1 rounded-lg glass-hud text-[10px] text-slate-300 font-semibold hidden sm:flex items-center gap-1 shrink-0">
            <MapPin className="w-3 h-3 text-sky-400" />
            <span>{neighborCount} مجاور</span>
          </div>
        )}
      </div>

      {/* Bottom Camera, Sun/Night Mood & Ray-Casting Controls */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-1.5 flex-wrap">
        <div className="flex items-center gap-0.5 glass-hud rounded-xl p-0.5 text-[10px]">
          <button
            type="button"
            onClick={() => applyCamera('street')}
            className="px-2 py-1 rounded-lg hover:bg-emerald-600/40 text-slate-100 font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
          >
            <Camera className="w-3 h-3 text-emerald-400" />
            <span>الشارع</span>
          </button>
          <button
            type="button"
            onClick={() => applyCamera('sightline')}
            className="px-2 py-1 rounded-lg hover:bg-emerald-600/40 text-slate-100 font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
          >
            <Eye className="w-3 h-3 text-amber-400" />
            <span>الرؤية</span>
          </button>
          <button
            type="button"
            onClick={() => applyCamera('aerial')}
            className="px-2 py-1 rounded-lg hover:bg-emerald-600/40 text-slate-100 font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
          >
            <Layers className="w-3 h-3 text-sky-400" />
            <span>جوي</span>
          </button>
          {interventions.length > 0 && (
            <button
              type="button"
              onClick={() => applyCamera('asset')}
              className="px-2 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-400 text-amber-300 hover:text-slate-950 font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
            >
              <Crosshair className="w-3 h-3" />
              <span>المضاف</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 text-[10px]">
          {/* Cairo 30°N Live Sun Path & Dynamic Shadows Slider */}
          <div className="flex items-center gap-1 px-2 py-1 rounded-lg glass-hud text-amber-300 font-bold" title="حركة الشمس والظل الحقيقي في القاهرة (30°N)">
            <Sun className="w-3 h-3 shrink-0" />
            <input
              type="range"
              min={7.5}
              max={17.5}
              step={0.5}
              value={sunHour}
              onChange={(e) => {
                if (sunMode === 'night') setSunMode('golden');
                setSunHour(Number(e.target.value));
              }}
              aria-label="ساعة الشمس والظل في القاهرة"
              className="w-12 sm:w-14 accent-amber-400 cursor-pointer"
            />
            <span className="font-mono text-[9.5px] text-white min-w-[40px] text-center" dir="ltr">
              {sunMode === 'night' ? 'ليلي' : formatSunHourArabic(sunHour)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowRays((v) => !v)}
            className={`px-2 py-1 rounded-lg border font-bold cursor-pointer transition whitespace-nowrap ${
              showRays
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'glass-hud text-slate-200 hover:text-white'
            }`}
          >
            أشعة
          </button>
          <button
            type="button"
            onClick={toggleNightMode}
            className={`px-2 py-1 rounded-lg border font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
              sunMode === 'night'
                ? 'bg-indigo-950 border-indigo-400 text-indigo-100'
                : 'glass-hud hover:border-amber-400/60 text-amber-300'
            }`}
          >
            {sunMode === 'night' ? <Sun className="w-3 h-3 text-amber-300" /> : <Moon className="w-3 h-3 text-indigo-300" />}
            <span>{sunMode === 'night' ? 'نهار' : 'ليلي'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
