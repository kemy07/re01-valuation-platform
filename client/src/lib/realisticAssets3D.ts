import * as THREE from 'three';
import type { InterventionType } from '../components/RealDistrict3DMap.tsx';
import { getInterventionFootprintSpec } from './urbanFootprints.ts';

export interface BuiltAsset3D {
  group: THREE.Group;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  disposables: Array<{ dispose: () => void }>;
}

// ==================== HIGH-RES PBR TEXTURE SETS (DIFFUSE + ROUGHNESS + EMISSIVE) ====================

function createSchoolFacadePbr(disposables: Array<{ dispose: () => void }>): THREE.MeshStandardMaterial {
  const dC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  const eC = document.createElement('canvas');
  dC.width = rC.width = eC.width = 512;
  dC.height = rC.height = eC.height = 384;
  const d = dC.getContext('2d')!;
  const r = rC.getContext('2d')!;
  const e = eC.getContext('2d')!;

  d.fillStyle = '#f3f6fa';
  d.fillRect(0, 0, 512, 384);
  r.fillStyle = '#d8d8d8';
  r.fillRect(0, 0, 512, 384);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, 512, 384);

  const floors = 3;
  const fh = 384 / floors;
  const bays = 4;
  const bw = 512 / bays;

  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    d.fillStyle = '#0284c7';
    d.fillRect(0, y0, 512, 16);
    d.fillStyle = '#cbd5e1';
    d.fillRect(0, y0 + 16, 512, 6);

    for (let b = 0; b < bays; b++) {
      const wx = b * bw + 10;
      const wy = y0 + 30;
      const ww = bw - 20;
      const wh = fh - 44;

      d.fillStyle = '#1e293b';
      d.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

      const g = d.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, '#8dd8fc');
      g.addColorStop(0.45, '#2b78a6');
      g.addColorStop(1, '#142d47');
      d.fillStyle = g;
      d.fillRect(wx, wy, ww, wh);
      r.fillStyle = '#141414';
      r.fillRect(wx, wy, ww, wh);

      // Warm lit classroom interior glow
      d.fillStyle = 'rgba(254, 249, 195, 0.34)';
      d.fillRect(wx + 4, wy + wh * 0.4, ww - 8, wh * 0.56);
      e.fillStyle = '#fde68a';
      e.fillRect(wx + 5, wy + wh * 0.35, ww - 10, wh * 0.6);

      // Architectural louvers & white aluminum mullions
      d.fillStyle = '#e2e8f0';
      d.fillRect(wx + ww * 0.33, wy, 3, wh);
      d.fillRect(wx + ww * 0.66, wy, 3, wh);
      e.fillStyle = '#000000';
      e.fillRect(wx + ww * 0.33, wy, 3, wh);
      e.fillRect(wx + ww * 0.66, wy, 3, wh);
    }
  }

  const map = new THREE.CanvasTexture(dC);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rC);
  const emissiveMap = new THREE.CanvasTexture(eC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, roughnessMap, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    roughness: 1.0,
    metalness: 0.14,
    emissive: new THREE.Color('#fef3c7'),
    emissiveMap,
    emissiveIntensity: 0.35,
  });
  disposables.push(map, roughnessMap, emissiveMap, mat);
  return mat;
}

function createUniversityFacadePbr(disposables: Array<{ dispose: () => void }>): THREE.MeshStandardMaterial {
  const dC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  const eC = document.createElement('canvas');
  dC.width = bC.width = rC.width = eC.width = 512;
  dC.height = bC.height = rC.height = eC.height = 512;
  const d = dC.getContext('2d')!;
  const bm = bC.getContext('2d')!;
  const r = rC.getContext('2d')!;
  const e = eC.getContext('2d')!;

  d.fillStyle = '#e8d9be';
  d.fillRect(0, 0, 512, 512);
  bm.fillStyle = '#a8a8a8';
  bm.fillRect(0, 0, 512, 512);
  r.fillStyle = '#e0e0e0';
  r.fillRect(0, 0, 512, 512);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 22) {
    d.fillStyle = 'rgba(75, 55, 30, 0.085)';
    d.fillRect(0, y, 512, 2);
    bm.fillStyle = '#707070';
    bm.fillRect(0, y, 512, 3);
  }

  const floors = 4;
  const fh = 512 / floors;
  const bays = 4;
  const bw = 512 / bays;

  for (let b = 0; b <= bays; b++) {
    d.fillStyle = '#f5ecd9';
    d.fillRect(b * bw - 9, 0, 18, 512);
    bm.fillStyle = '#e8e8e8';
    bm.fillRect(b * bw - 9, 0, 18, 512);
  }

  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    d.fillStyle = '#faf4e8';
    d.fillRect(0, y0, 512, 13);
    bm.fillStyle = '#ffffff';
    bm.fillRect(0, y0, 512, 13);

    for (let b = 0; b < bays; b++) {
      const wx = b * bw + 22;
      const wy = y0 + 24;
      const ww = bw - 44;
      const wh = fh - 34;
      const isArched = f === 0 || f === 3;

      d.fillStyle = '#241e18';
      bm.fillStyle = '#181818';
      d.beginPath();
      if (isArched) {
        d.arc(wx + ww / 2, wy + ww * 0.34, ww / 2 + 4, Math.PI, 0);
        d.lineTo(wx + ww + 4, wy + wh + 4);
        d.lineTo(wx - 4, wy + wh + 4);
        d.closePath();
      } else {
        d.rect(wx - 4, wy - 4, ww + 8, wh + 8);
      }
      d.fill();
      bm.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

      const g = d.createLinearGradient(wx, wy, wx + ww, wy + wh);
      g.addColorStop(0, '#729ec0');
      g.addColorStop(0.5, '#2b4764');
      g.addColorStop(1, '#162739');
      d.fillStyle = g;
      d.beginPath();
      if (isArched) {
        d.arc(wx + ww / 2, wy + ww * 0.34, ww / 2, Math.PI, 0);
        d.lineTo(wx + ww, wy + wh);
        d.lineTo(wx, wy + wh);
        d.closePath();
      } else {
        d.rect(wx, wy, ww, wh);
      }
      d.fill();
      r.fillStyle = '#161616';
      r.fillRect(wx, wy, ww, wh);

      d.fillStyle = 'rgba(253, 224, 155, 0.36)';
      d.fillRect(wx + 5, wy + wh * 0.38, ww - 10, wh * 0.56);
      e.fillStyle = '#f5be5b';
      e.fillRect(wx + 6, wy + wh * 0.34, ww - 12, wh * 0.6);

      d.fillStyle = '#5c4427';
      d.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      d.fillRect(wx, wy + wh * 0.45, ww, 3);
      e.fillStyle = '#000000';
      e.fillRect(wx + ww / 2 - 2, wy, 4, wh);
    }
  }

  const map = new THREE.CanvasTexture(dC);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bC);
  const roughnessMap = new THREE.CanvasTexture(rC);
  const emissiveMap = new THREE.CanvasTexture(eC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, bumpMap, roughnessMap, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.25,
    roughnessMap,
    roughness: 1.0,
    metalness: 0.1,
    emissive: new THREE.Color('#ffd480'),
    emissiveMap,
    emissiveIntensity: 0.45,
  });
  disposables.push(map, bumpMap, roughnessMap, emissiveMap, mat);
  return mat;
}

function createMallFacadePbr(disposables: Array<{ dispose: () => void }>): THREE.MeshStandardMaterial {
  const dC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  const eC = document.createElement('canvas');
  dC.width = rC.width = eC.width = 512;
  dC.height = rC.height = eC.height = 384;
  const d = dC.getContext('2d')!;
  const r = rC.getContext('2d')!;
  const e = eC.getContext('2d')!;

  d.fillStyle = '#1b2230';
  d.fillRect(0, 0, 512, 384);
  r.fillStyle = '#484848';
  r.fillRect(0, 0, 512, 384);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, 512, 384);

  // Champagne-aluminum top fascia band + illuminated accent ribs
  d.fillStyle = '#334155';
  d.fillRect(0, 0, 512, 52);
  d.fillStyle = '#a855f7';
  d.fillRect(0, 46, 512, 8);
  e.fillStyle = '#c084fc';
  e.fillRect(0, 46, 512, 8);

  const levels = [
    { y: 64, h: 122 },
    { y: 204, h: 168 },
  ];
  const bays = 4;
  const bw = 512 / bays;
  const brandAccents = ['#06b6d4', '#a855f7', '#f59e0b', '#ec4899'];

  for (let li = 0; li < levels.length; li++) {
    const lv = levels[li];
    for (let b = 0; b < bays; b++) {
      const wx = b * bw + 10;
      const ww = bw - 20;

      const g = d.createLinearGradient(wx, lv.y, wx, lv.y + lv.h);
      g.addColorStop(0, '#fef9c3');
      g.addColorStop(0.42, '#f59e0b');
      g.addColorStop(1, '#3b1c07');
      d.fillStyle = g;
      d.fillRect(wx, lv.y + 18, ww, lv.h - 20);
      r.fillStyle = '#121212';
      r.fillRect(wx, lv.y + 18, ww, lv.h - 20);

      const eg = e.createLinearGradient(wx, lv.y + 18, wx, lv.y + lv.h);
      eg.addColorStop(0, '#fff7cc');
      eg.addColorStop(0.55, '#d97706');
      eg.addColorStop(1, '#451a03');
      e.fillStyle = eg;
      e.fillRect(wx, lv.y + 18, ww, lv.h - 20);

      const brandColor = brandAccents[(b + li) % brandAccents.length];
      d.fillStyle = brandColor;
      d.fillRect(wx, lv.y, ww, 16);
      d.fillStyle = '#ffffff';
      d.fillRect(wx + 16, lv.y + 5, ww - 32, 6);
      e.fillStyle = brandColor;
      e.fillRect(wx, lv.y, ww, 16);

      d.fillStyle = '#0f172a';
      d.fillRect(wx + ww / 2 - 2, lv.y + 18, 4, lv.h - 20);
      e.fillStyle = '#000000';
      e.fillRect(wx + ww / 2 - 2, lv.y + 18, 4, lv.h - 20);
    }
  }

  const map = new THREE.CanvasTexture(dC);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rC);
  const emissiveMap = new THREE.CanvasTexture(eC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, roughnessMap, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    roughness: 1.0,
    metalness: 0.25,
    emissive: new THREE.Color('#ffe0a8'),
    emissiveMap,
    emissiveIntensity: 0.72,
  });
  disposables.push(map, roughnessMap, emissiveMap, mat);
  return mat;
}

function createIconicTowerGlassPbr(disposables: Array<{ dispose: () => void }>): THREE.MeshPhysicalMaterial {
  const dC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  const eC = document.createElement('canvas');
  dC.width = rC.width = eC.width = 512;
  dC.height = rC.height = eC.height = 512;
  const d = dC.getContext('2d')!;
  const r = rC.getContext('2d')!;
  const e = eC.getContext('2d')!;

  const bg = d.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#1e547a');
  bg.addColorStop(0.5, '#0f3656');
  bg.addColorStop(1, '#1a4c6e');
  d.fillStyle = bg;
  d.fillRect(0, 0, 512, 512);
  r.fillStyle = '#181818';
  r.fillRect(0, 0, 512, 512);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 8;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let row = 0; row < rows; row++) {
    // Structural dark metallic spandrel band
    d.fillStyle = '#09192a';
    d.fillRect(0, row * rh, 512, rh * 0.25);
    r.fillStyle = '#505050';
    r.fillRect(0, row * rh, 512, rh * 0.25);

    for (let col = 0; col < cols; col++) {
      const gx = col * cw + 3;
      const gy = row * rh + rh * 0.25;
      const gw = cw - 6;
      const gh = rh * 0.75 - 2;

      const g = d.createLinearGradient(gx, gy, gx, gy + gh);
      g.addColorStop(0, '#9be4ff');
      g.addColorStop(0.35, '#2972a3');
      g.addColorStop(1, '#0e2b45');
      d.fillStyle = g;
      d.fillRect(gx, gy, gw, gh);

      // Realistic lit corporate office floor clusters!
      const litPattern = (row * 5 + col * 3) % 4;
      if (litPattern === 0 || litPattern === 2) {
        d.fillStyle = 'rgba(254, 243, 199, 0.30)';
        d.fillRect(gx + 3, gy + gh * 0.35, gw - 6, gh * 0.56);
        e.fillStyle = litPattern === 0 ? '#fde68a' : '#bae6fd';
        e.fillRect(gx + 3, gy + gh * 0.32, gw - 6, gh * 0.58);
      }
    }
  }
  d.fillStyle = '#1e293b';
  for (let col = 0; col <= cols; col++) d.fillRect(col * cw - 1.5, 0, 3, 512);

  const map = new THREE.CanvasTexture(dC);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rC);
  const emissiveMap = new THREE.CanvasTexture(eC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, roughnessMap, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  }

  const mat = new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    roughness: 1.0,
    metalness: 0.58,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    emissive: new THREE.Color('#fff3c4'),
    emissiveMap,
    emissiveIntensity: 0.55,
  });
  disposables.push(map, roughnessMap, emissiveMap, mat);
  return mat;
}

function createSportsPitchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#16a34a';
    ctx.fillRect((i * 512) / 10, 0, 512 / 10 + 1, 384);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, 472, 344);
  ctx.beginPath();
  ctx.moveTo(256, 20);
  ctx.lineTo(256, 364);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 192, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(20, 108, 72, 168);
  ctx.strokeRect(420, 108, 72, 168);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPadelCourtTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, 476, 220);
  ctx.beginPath();
  ctx.moveTo(256, 18);
  ctx.lineTo(256, 238);
  ctx.moveTo(116, 18);
  ctx.lineTo(116, 238);
  ctx.moveTo(396, 18);
  ctx.lineTo(396, 238);
  ctx.moveTo(116, 128);
  ctx.lineTo(396, 128);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHelipadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 98, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(82, 66, 22, 124);
  ctx.fillRect(152, 66, 22, 124);
  ctx.fillRect(82, 117, 92, 22);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEgyptianFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(0, 0, 192, 43);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 43, 192, 42);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 85, 192, 43);
  ctx.fillStyle = '#c8a136';
  ctx.beginPath();
  ctx.arc(96, 64, 11, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaverPlazaTexture(baseHex = '#cbd5e1', lineAlpha = 0.14): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = `rgba(30, 41, 59, ${lineAlpha})`;
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

// ==================== SHARED GEOMETRY HELPERS ====================

function shapeFromLocalXZ(pts: Array<[number, number]>): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], -pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], -pts[i][1]);
  s.closePath();
  return s;
}

function buildExtrudedArchitecturalMass(
  pts: Array<[number, number]>,
  y0: number,
  y1: number,
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  bayWidthM: number,
  vRepeat = 1
): { group: THREE.Group; geometries: THREE.BufferGeometry[] } {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];

  const ring = pts.map(([x, z]) => ({ x, z }));
  let area2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area2 += a.x * b.z - b.x * a.z;
  }
  if (area2 < 0) ring.reverse();

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    const nx = dz / len;
    const nz = -dx / len;
    const uReps = Math.max(0.5, len / bayWidthM);
    const vBase = positions.length / 3;
    positions.push(a.x, y0, a.z, a.x, y1, a.z, b.x, y1, b.z, b.x, y0, b.z);
    for (let k = 0; k < 4; k++) normals.push(nx, 0, nz);
    uvs.push(0, 0, 0, vRepeat, uReps, vRepeat, uReps, 0);
    indices.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
  }

  const wallGeom = new THREE.BufferGeometry();
  wallGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  wallGeom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  wallGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  wallGeom.setIndex(indices);
  geometries.push(wallGeom);

  const wallMesh = new THREE.Mesh(wallGeom, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  const roofGeom = new THREE.ShapeGeometry(shapeFromLocalXZ(ring.map((p) => [p.x, p.z])));
  geometries.push(roofGeom);
  const roofMesh = new THREE.Mesh(roofGeom, roofMat);
  roofMesh.rotation.x = -Math.PI / 2;
  roofMesh.position.y = y1 + 0.04;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  return { group, geometries };
}

function buildMiniPalm(x: number, z: number, scale = 0.85): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15 * scale, 0.25 * scale, 4.6 * scale, 6),
    new THREE.MeshStandardMaterial({ color: '#7c5a3c', roughness: 0.92 })
  );
  trunk.position.y = 2.3 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const frondMat = new THREE.MeshStandardMaterial({ color: '#1f7a4c', roughness: 0.72, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.6 * scale, 2.4 * scale, 4), frondMat);
    f.position.set(Math.cos(a) * 1.0 * scale, 4.5 * scale, Math.sin(a) * 1.0 * scale);
    f.rotation.z = -Math.PI * 0.38;
    f.rotation.y = -a;
    g.add(f);
  }
  g.position.set(x, 0.25, z);
  return g;
}

function buildLampPost(x: number, z: number, height = 3.8): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.09, height, 6),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.8 })
  );
  pole.position.y = height / 2;
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 1.4 })
  );
  globe.position.y = height + 0.12;
  g.add(pole, globe);
  g.position.set(x, 0.32, z);
  return g;
}

function buildSchoolBus(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.85, 2.1),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.25 })
  );
  body.position.y = 1.25;
  body.castShadow = true;
  const wins = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.65, 2.16),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.7 })
  );
  wins.position.y = 1.55;
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.9 });
  for (const wx of [-1.7, 1.7]) {
    for (const wz of [-0.95, 0.95]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 10), wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.38, wz);
      g.add(w);
    }
  }
  g.add(body, wins);
  g.position.set(x, 0.35, z);
  g.rotation.y = rotY;
  return g;
}

// ==================== 1. AAA U-SHAPED INTERNATIONAL SCHOOL CAMPUS ====================

function buildRealisticSchoolCampus(): BuiltAsset3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const spec = getInterventionFootprintSpec('school');

  const paverTex = createPaverPlazaTexture('#d9e2ec', 0.16);
  const pitchTex = createSportsPitchTexture();
  const flagTex = createEgyptianFlagTexture();

  const wallMat = createSchoolFacadePbr(disposables);
  emissiveMaterials.push(wallMat);

  const plazaMat = new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#dbe4ee', roughness: 0.8 });
  const accentBlueMat = new THREE.MeshStandardMaterial({
    color: '#0284c7',
    emissive: '#0369a1',
    emissiveIntensity: 0.4,
    roughness: 0.3,
    metalness: 0.25,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 });
  const pitchMat = new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.9 });
  const solarMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2, metalness: 0.78 });
  const glassAtriumMat = new THREE.MeshPhysicalMaterial({
    color: '#7dd3fc',
    roughness: 0.1,
    metalness: 0.2,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.78,
  });

  disposables.push(
    paverTex, pitchTex, flagTex, plazaMat, roofMat, accentBlueMat, whiteMat, fenceMat, pitchMat, solarMat, glassAtriumMat
  );

  // 1. Paved Campus Plinth + Perimeter Wall + Grand Arch Gate
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(36, 0.38, 28), plazaMat);
  plaza.position.y = 0.19;
  plaza.receiveShadow = true;
  group.add(plaza);

  const fenceBack = new THREE.Mesh(new THREE.BoxGeometry(36, 1.5, 0.35), fenceMat);
  fenceBack.position.set(0, 0.95, -13.8);
  const fenceL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.5, 28), fenceMat);
  fenceL.position.set(-17.8, 0.95, 0);
  const fenceR = fenceL.clone();
  fenceR.position.x = 17.8;
  const fenceFrontL = new THREE.Mesh(new THREE.BoxGeometry(12.5, 1.5, 0.35), fenceMat);
  fenceFrontL.position.set(-11.6, 0.95, 13.8);
  const fenceFrontR = fenceFrontL.clone();
  fenceFrontR.position.x = 11.6;
  group.add(fenceBack, fenceL, fenceR, fenceFrontL, fenceFrontR);

  // Grand International School Entrance Archway Gate
  for (const gx of [-4.8, 4.8]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.8, 1.15), whiteMat);
    pillar.position.set(gx, 2.6, 13.8);
    pillar.castShadow = true;
    group.add(pillar);
  }
  const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(11.0, 1.25, 1.45), accentBlueMat);
  gateBeam.position.set(0, 5.1, 13.8);
  gateBeam.castShadow = true;
  group.add(gateBeam);

  // 2. TRUE U-SHAPED 3-STORY ACADEMIC BUILDING + 3D PROJECTING SUN-SHADES
  const uPoly = spec.parts.find((p) => p.role === 'building')!.points;
  const builtU = buildExtrudedArchitecturalMass(uPoly, 0.38, 10.8, wallMat, roofMat, 9.5, 1);
  disposables.push(...builtU.geometries);
  group.add(builtU.group);

  // Sculpted Sky-Blue Roof Cornice + White Floor Sun-Shade Ledges
  const corniceShape = shapeFromLocalXZ(uPoly);
  const corniceGeom = new THREE.ExtrudeGeometry(corniceShape, { depth: 0.72, bevelEnabled: false });
  disposables.push(corniceGeom);
  const cornice = new THREE.Mesh(corniceGeom, accentBlueMat);
  cornice.rotation.x = -Math.PI / 2;
  cornice.position.y = 10.8;
  cornice.castShadow = true;
  group.add(cornice);

  // Recessed Double-Height Glazed Atrium Entrance Lobby + Canopy facing Courtyard
  const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(7.6, 6.8, 1.8), glassAtriumMat);
  lobbyGlass.position.set(0, 3.8, -3.1);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.45, 3.6), accentBlueMat);
  canopy.position.set(0, 4.1, -1.8);
  canopy.castShadow = true;
  for (const cx of [-4.0, 4.0]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 3.8, 10), whiteMat);
    col.position.set(cx, 2.1, -0.3);
    group.add(col);
  }
  group.add(lobbyGlass, canopy);

  // Angled Rooftop Solar Photovoltaic Arrays
  for (let sx = -10.5; sx <= 10.5; sx += 4.2) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 2.3), solarMat);
    panel.position.set(sx, 12.0, -7.2);
    panel.rotation.x = 0.28;
    group.add(panel);
  }

  // 3. GREEN ATHLETIC FOOTBALL PITCH + GOAL POSTS + COVERED BLEACHERS
  const pitch = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.16, 9.5), pitchMat);
  pitch.position.set(0, 0.46, 4.2);
  pitch.receiveShadow = true;
  group.add(pitch);

  for (const gx of [-6.2, 6.2]) {
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 6), whiteMat);
    p1.position.set(gx, 1.25, 2.8);
    const p2 = p1.clone();
    p2.position.z = 5.6;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 6), whiteMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, 2.0, 4.2);
    group.add(p1, p2, bar);
  }

  // Shaded Bleacher Bench along Left Inner Wing facing Pitch
  const bleacher = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 7.6), whiteMat);
  bleacher.position.set(-7.6, 0.95, 4.2);
  const bShade = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 8.0), accentBlueMat);
  bShade.position.set(-7.4, 2.8, 4.2);
  bShade.rotation.z = -0.15;
  group.add(bleacher, bShade);

  // 4. EGYPTIAN FLAGPOLE + YELLOW SCHOOL BUSES + COURTYARD LAMPS & PALMS
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 11.8, 8), whiteMat);
  pole.position.set(0, 6.2, 10.6);
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.6 });
  disposables.push(flagMat);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), flagMat);
  flag.position.set(1.75, 10.9, 10.6);
  group.add(pole, flag);

  // Parked Yellow International School Bus at Front Drop-Off Bay!
  group.add(buildSchoolBus(-10.8, 11.4, 0));
  group.add(buildSchoolBus(10.8, 11.4, Math.PI));

  for (const [lx, lz] of [[-7.2, 9.6], [7.2, 9.6], [-7.2, -1.2], [7.2, -1.2]]) {
    group.add(buildLampPost(lx, lz, 3.6));
  }
  for (const [px, pz] of [[-15.8, 12.0], [15.8, 12.0], [-16.0, -12.2], [16.0, -12.2]]) {
    group.add(buildMiniPalm(px, pz, 0.85));
  }

  return { group, emissiveMaterials, disposables };
}

// ==================== 2. MONUMENTAL EGYPTIAN UNIVERSITY CAMPUS (H-WINGS + RIBBED DOME + FOUNTAIN QUAD) ====================

function buildRealisticUniversityCampus(): BuiltAsset3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const spec = getInterventionFootprintSpec('university');

  const travertineTex = createPaverPlazaTexture('#e8decb', 0.12);
  const wallMat = createUniversityFacadePbr(disposables);
  emissiveMaterials.push(wallMat);

  const plazaMat = new THREE.MeshStandardMaterial({ map: travertineTex, roughness: 0.8 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#f3e9d6', roughness: 0.62 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#d7cab3', roughness: 0.85 });
  const domeCopperMat = new THREE.MeshStandardMaterial({ color: '#c48329', roughness: 0.28, metalness: 0.68 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#b45309',
    emissiveIntensity: 0.55,
    roughness: 0.24,
    metalness: 0.78,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#7dd3fc',
    roughness: 0.1,
    metalness: 0.25,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.78,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#38bdf8',
    roughness: 0.08,
    transmission: 0.45,
    transparent: true,
    opacity: 0.86,
  });
  const grassMat = new THREE.MeshStandardMaterial({ color: '#1b6e42', roughness: 0.9 });

  disposables.push(travertineTex, plazaMat, stoneMat, roofMat, domeCopperMat, goldMat, glassMat, waterMat, grassMat);

  // 1. Stepped Monumental Travertine Quad (44m x 34m) + Ceremonial Fountain Court
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(44, 0.58, 34), plazaMat);
  plaza.position.y = 0.29;
  plaza.receiveShadow = true;
  group.add(plaza);

  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(17 - s * 0.9, 0.2, 3.6 - s * 0.75), stoneMat);
    step.position.set(0, 0.68 + s * 0.2, 14.2 - s * 0.5);
    group.add(step);
  }

  // Ornamental Circular University Quad Fountain in Front Plaza!
  const fRing = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.65, 22), stoneMat);
  fRing.position.set(0, 0.85, 11.4);
  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.7, 22), waterMat);
  fWater.position.set(0, 0.88, 11.4);
  const fJet = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.0, 10), waterMat);
  fJet.position.set(0, 2.1, 11.4);
  group.add(fRing, fWater, fJet);

  // Twin Symmetrical Campus Lawns & Palm Colonnade
  for (const lx of [-13.5, 13.5]) {
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.22, 4.8), grassMat);
    lawn.position.set(lx, 0.68, 13.6);
    group.add(lawn);
    group.add(buildMiniPalm(lx - 3.8, 13.6, 0.95));
    group.add(buildMiniPalm(lx + 3.8, 13.6, 0.95));
    group.add(buildLampPost(lx, 10.8, 4.2));
  }

  // 2. SYMMETRICAL 4-STORY H-SHAPED ACADEMIC WINGS (EXACT match with urbanFootprints.ts!)
  const hPoly = spec.parts.find((p) => p.role === 'building')!.points;
  const builtH = buildExtrudedArchitecturalMass(hPoly, 0.58, 13.8, wallMat, roofMat, 10.5, 1);
  disposables.push(...builtH.geometries);
  group.add(builtH.group);

  const corniceGeom = new THREE.ExtrudeGeometry(shapeFromLocalXZ(hPoly), { depth: 0.82, bevelEnabled: false });
  disposables.push(corniceGeom);
  const cornice = new THREE.Mesh(corniceGeom, stoneMat);
  cornice.rotation.x = -Math.PI / 2;
  cornice.position.y = 13.8;
  cornice.castShadow = true;
  group.add(cornice);

  // 3. GRAND RIBBED COPPER-GOLD AUDITORIUM DOME + OCTAGONAL CLERESTORY DRUM
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.15, 6.4, 4.4, 16), stoneMat);
  drum.position.set(0, 16.0, -1);
  drum.castShadow = true;
  group.add(drum);

  const clerestory = new THREE.Mesh(new THREE.CylinderGeometry(6.28, 6.28, 1.55, 24), glassMat);
  clerestory.position.set(0, 16.3, -1);
  const drumCrown = new THREE.Mesh(new THREE.TorusGeometry(6.25, 0.26, 8, 28), goldMat);
  drumCrown.rotation.x = Math.PI / 2;
  drumCrown.position.set(0, 18.2, -1);
  group.add(clerestory, drumCrown);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(6.05, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeCopperMat);
  dome.position.set(0, 18.2, -1);
  dome.castShadow = true;
  group.add(dome);

  // 12 Architectural Gold-Bronze Dome Ribs!
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(6.09, 0.11, 6, 24, Math.PI), goldMat);
    rib.rotation.y = (i / 6) * Math.PI;
    rib.position.set(0, 18.2, -1);
    group.add(rib);
  }

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1.15, 1.8, 12), goldMat);
  lantern.position.set(0, 24.6, -1);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.26, 2.8, 8), goldMat);
  spire.position.set(0, 26.8, -1);
  group.add(lantern, spire);

  // 4. 6 FLUTED CLASSICAL CORINTHIAN COLUMNS + LAYERED CARVED PEDIMENT PORTICO
  const porticoBase = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.9, 4.8), stoneMat);
  porticoBase.position.set(0, 1.0, 6.2);
  group.add(porticoBase);

  for (const cx of [-5.8, -3.48, -1.16, 1.16, 3.48, 5.8]) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 1.1), stoneMat);
    plinth.position.set(cx, 1.6, 7.8);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 10.4, 14), stoneMat);
    col.position.set(cx, 7.1, 7.8);
    col.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 1.15), goldMat);
    cap.position.set(cx, 12.45, 7.8);
    group.add(plinth, col, cap);
  }

  const entablature = new THREE.Mesh(new THREE.BoxGeometry(15.0, 1.25, 5.0), stoneMat);
  entablature.position.set(0, 13.2, 6.2);
  entablature.castShadow = true;
  group.add(entablature);

  const pedShape = new THREE.Shape();
  pedShape.moveTo(-7.6, 0);
  pedShape.lineTo(7.6, 0);
  pedShape.lineTo(0, 2.9);
  pedShape.closePath();
  const pedGeom = new THREE.ExtrudeGeometry(pedShape, { depth: 4.6, bevelEnabled: false });
  disposables.push(pedGeom);
  const pediment = new THREE.Mesh(pedGeom, stoneMat);
  pediment.position.set(0, 13.8, 3.9);
  pediment.castShadow = true;
  group.add(pediment);

  // Glazed Library Skylight Pyramids atop Flanking Academic Wings + Rear Innovation Sky-Bridge!
  for (const wx of [-14.25, 14.25]) {
    const pyr = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.4, 4), glassMat);
    pyr.rotation.y = Math.PI / 4;
    pyr.position.set(wx, 15.8, -1);
    group.add(pyr);
  }
  const skybridge = new THREE.Mesh(new THREE.BoxGeometry(19.2, 3.1, 3.2), glassMat);
  skybridge.position.set(0, 10.6, -9.2);
  group.add(skybridge);

  return { group, emissiveMaterials, disposables };
}

// ==================== 3. ICONIC SCULPTED MIXED-USE GLASS SKYSCRAPER ====================

function buildRealisticIconicTower(floors: number): BuiltAsset3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const spec = getInterventionFootprintSpec('tower');

  const totalH = Math.max(28, floors * 3.15);
  const podiumH = 7.6;

  const glassMat = createIconicTowerGlassPbr(disposables);
  const podiumGlassMat = createMallFacadePbr(disposables);
  const helipadTex = createHelipadTexture();
  emissiveMaterials.push(glassMat, podiumGlassMat);

  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.84 });
  const champagneFinMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.9 });
  const crownGlowMat = new THREE.MeshStandardMaterial({
    color: '#14b8a6',
    emissive: '#14b8a6',
    emissiveIntensity: 1.05,
    roughness: 0.22,
  });
  const skyGardenMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.85 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#38bdf8',
    roughness: 0.08,
    transmission: 0.45,
    transparent: true,
    opacity: 0.86,
  });
  const helipadMat = new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.72 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  disposables.push(helipadTex, darkMetalMat, champagneFinMat, crownGlowMat, skyGardenMat, waterMat, helipadMat, beaconMat);

  // 1. Chamfered 2-Story Luxury Retail & Lobby Podium + Reflective Pool + Podium Terrace Garden
  const podiumPoly = spec.parts.find((p) => p.role === 'plaza')!.points;
  const builtPodium = buildExtrudedArchitecturalMass(podiumPoly, 0, podiumH, podiumGlassMat, darkMetalMat, 12, 1);
  disposables.push(...builtPodium.geometries);
  group.add(builtPodium.group);

  // Sweeping Cantilevered Glass Drop-Off Canopy & Reflective Entry Water Basin
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.42, 4.6), champagneFinMat);
  canopy.position.set(0, 4.4, 12.2);
  canopy.castShadow = true;
  const canopyLed = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.16, 4.7), crownGlowMat);
  canopyLed.position.set(0, 4.15, 12.2);
  const entryPool = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.25, 2.2), waterMat);
  entryPool.position.set(0, 0.16, 12.6);
  group.add(canopy, canopyLed, entryPool);

  for (const gx of [-9.8, 9.8]) {
    const planter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 13.8), skyGardenMat);
    planter.position.set(gx, podiumH + 0.35, 0);
    group.add(planter);
  }

  // 2. Sculpted Chamfered Main Glass Curtain-Wall Tower Shaft
  const shaftPoly = spec.parts.find((p) => p.role === 'building')!.points;
  const vReps = Math.max(2.0, (totalH - podiumH) / 22);
  const builtShaft = buildExtrudedArchitecturalMass(shaftPoly, podiumH, totalH, glassMat, darkMetalMat, 11, vReps);
  disposables.push(...builtShaft.geometries);
  group.add(builtShaft.group);

  // Vertical Brushed-Champagne Aluminum Architectural Fins wrapping the Chamfered Corners!
  for (const [fx, fz] of [
    [-5.6, -7.25], [0, -7.25], [5.6, -7.25], [8.1, -4.4], [8.1, 3.4],
    [5.6, 6.25], [0, 6.25], [-5.6, 6.25], [-8.1, 3.4], [-8.1, -4.4],
  ]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, totalH - podiumH + 2.4, 0.42), champagneFinMat);
    fin.position.set(fx, podiumH + (totalH - podiumH) / 2 + 1.2, fz);
    group.add(fin);
  }

  // 3. Secondary Stepped Architectural Setback Wing (76% height) + Tertiary Lower Crown Wing (50% height)
  const wingPoly = spec.parts.find((p) => p.role === 'accent')!.points;
  const wingH = podiumH + (totalH - podiumH) * 0.76;
  const builtWing = buildExtrudedArchitecturalMass(wingPoly, podiumH, wingH, glassMat, darkMetalMat, 10, vReps * 0.76);
  disposables.push(...builtWing.geometries);
  group.add(builtWing.group);

  const wingCap = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.48, 10.0), crownGlowMat);
  wingCap.position.set(5.2, wingH + 0.24, 1.5);
  group.add(wingCap);

  // 4. Two Recessed Open-Air Sky-Garden Terrace Rings with Glowing Uplights!
  for (const frac of [0.42, 0.72]) {
    const sy = podiumH + (totalH - podiumH) * frac;
    const band = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.55, 14.1), crownGlowMat);
    band.position.set(0, sy, -0.5);
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.4, 12.8), skyGardenMat);
    terrace.position.set(0, sy + 0.35, -0.5);
    group.add(band, terrace);
  }

  // 5. Sculpted Illuminated Crown + Rooftop Helipad ("H") + Twin Spires & Red Aviation Beacon!
  const crownGeom = new THREE.ExtrudeGeometry(shapeFromLocalXZ(shaftPoly), { depth: 1.05, bevelEnabled: false });
  disposables.push(crownGeom);
  const crown = new THREE.Mesh(crownGeom, crownGlowMat);
  crown.rotation.x = -Math.PI / 2;
  crown.position.y = totalH;
  group.add(crown);

  const helipad = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.6, 0.4, 24), helipadMat);
  helipad.position.set(0, totalH + 1.25, -0.5);
  group.add(helipad);

  for (const sx of [-4.6, 4.6]) {
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.26, 9.2, 8), champagneFinMat);
    spire.position.set(sx, totalH + 5.6, -4.4);
    group.add(spire);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), beaconMat);
  beacon.position.set(4.6, totalH + 10.3, -4.4);
  group.add(beacon);

  return { group, emissiveMaterials, disposables };
}

// ==================== 4. LUXURY NEW CAIRO LIFESTYLE MALL ====================

function buildRealisticLifestyleMall(): BuiltAsset3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const spec = getInterventionFootprintSpec('mall');

  const paverTex = createPaverPlazaTexture('#cbd5e1', 0.14);
  const wallMat = createMallFacadePbr(disposables);
  emissiveMaterials.push(wallMat);

  const plazaMat = new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75 });
  const purpleGlowMat = new THREE.MeshStandardMaterial({
    color: '#a855f7',
    emissive: '#9333ea',
    emissiveIntensity: 0.9,
    roughness: 0.24,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#06b6d4',
    emissiveIntensity: 0.85,
    roughness: 0.22,
  });
  const skylightMat = new THREE.MeshPhysicalMaterial({
    color: '#8bd8ff',
    roughness: 0.1,
    metalness: 0.25,
    clearcoat: 0.95,
    transparent: true,
    opacity: 0.8,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.32, metalness: 0.84 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#854d0e', roughness: 0.76 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#38bdf8',
    roughness: 0.08,
    transmission: 0.45,
    transparent: true,
    opacity: 0.88,
  });

  disposables.push(paverTex, plazaMat, roofMat, purpleGlowMat, cyanGlowMat, skylightMat, metalMat, woodMat, waterMat);

  // 1. Exterior Lifestyle Promenade + Dancing Water Fountain + Outdoor Café Umbrellas
  const plazaPoly = spec.parts.find((p) => p.role === 'plaza')!.points;
  const plazaGeom = new THREE.ExtrudeGeometry(shapeFromLocalXZ(plazaPoly), { depth: 0.42, bevelEnabled: false });
  disposables.push(plazaGeom);
  const plazaMesh = new THREE.Mesh(plazaGeom, plazaMat);
  plazaMesh.rotation.x = -Math.PI / 2;
  plazaMesh.receiveShadow = true;
  group.add(plazaMesh);

  const poolFrame = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.38, 3.8), metalMat);
  poolFrame.position.set(0, 0.56, 11.4);
  const poolWater = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.42, 3.0), waterMat);
  poolWater.position.set(0, 0.58, 11.4);
  group.add(poolFrame, poolWater);
  for (const jx of [-3.0, 0, 3.0]) {
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.9, 8), waterMat);
    jet.position.set(jx, 1.5, 11.4);
    group.add(jet);
  }

  // 2. Sculpted 3-Level Retail Mall Complex + Glowing Neon Cornice
  const mallPoly = spec.parts.find((p) => p.role === 'building')!.points;
  const builtMall = buildExtrudedArchitecturalMass(mallPoly, 0.42, 12.4, wallMat, roofMat, 11.5, 1);
  disposables.push(...builtMall.geometries);
  group.add(builtMall.group);

  const trimGeom = new THREE.ExtrudeGeometry(shapeFromLocalXZ(mallPoly), { depth: 0.7, bevelEnabled: false });
  disposables.push(trimGeom);
  const trim = new THREE.Mesh(trimGeom, purpleGlowMat);
  trim.rotation.x = -Math.PI / 2;
  trim.position.y = 12.4;
  group.add(trim);

  // 3. Curved Glass Barrel-Vault Skylight Atrium + Steel Arch Ribs
  const vault = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 22, 20, 1, false, 0, Math.PI), skylightMat);
  vault.rotation.z = Math.PI / 2;
  vault.rotation.x = -Math.PI / 2;
  vault.position.set(0, 12.6, -2);
  group.add(vault);
  for (let rx = -10; rx <= 10; rx += 3.33) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(3.62, 0.16, 8, 22, Math.PI), metalMat);
    rib.rotation.y = Math.PI / 2;
    rib.position.set(rx, 12.6, -2);
    group.add(rib);
  }

  // Rooftop Fine-Dining Pergola Terraces Flanking the Glass Atrium
  for (const tx of [-12.5, 12.5]) {
    const perg = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 7.6), woodMat);
    perg.position.set(tx, 14.8, -5.5);
    for (const px of [-2.4, 2.4]) {
      for (const pz of [-3.2, 3.2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 0.2), woodMat);
        post.position.set(tx + px, 13.7, -5.5 + pz);
        group.add(post);
      }
    }
    group.add(perg);
  }

  // 4. Cantilevered Entrance Canopy + Corner Digital LED Screens + Promenade Palms & Lamps
  const entCanopy = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.7, 5.4), metalMat);
  entCanopy.position.set(0, 5.8, 8.2);
  entCanopy.castShadow = true;
  const entNeon = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.28, 5.55), cyanGlowMat);
  entNeon.position.set(0, 5.42, 8.2);
  group.add(entCanopy, entNeon);

  for (const bx of [-13.0, 13.0]) {
    const screen = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.0, 0.28), cyanGlowMat);
    screen.position.set(bx, 8.8, 10.16);
    group.add(screen);
  }
  for (const [px, pz] of [[-16.5, 12.2], [16.5, 12.2], [-18.2, 4.0], [18.2, 4.0]]) {
    group.add(buildMiniPalm(px, pz, 0.88));
  }
  for (const lx of [-8.5, 8.5]) group.add(buildLampPost(lx, 12.6, 3.8));

  return { group, emissiveMaterials, disposables };
}

// ==================== 5. CAIRO MONORAIL SMART ELEVATED STATION ====================

function buildRealisticMonorailStation(): BuiltAsset3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];

  const concMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.7 });
  const silverMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.34, metalness: 0.78 });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: '#06b6d4',
    emissiveIntensity: 0.95,
    roughness: 0.22,
  });
  const headlightMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 1.5 });
  const shellGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#7dd3fc',
    roughness: 0.12,
    metalness: 0.24,
    clearcoat: 0.92,
    transparent: true,
    opacity: 0.68,
  });
  const trainWhiteMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.16, clearcoat: 0.96 });

  disposables.push(concMat, silverMat, darkMat, cyanGlowMat, headlightMat, shellGlassMat, trainWhiteMat);

  // Dual Concrete Elevated Guideways + Sculpted V-Piers
  for (const gz of [-2.0, 2.0]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(48, 1.35, 1.3), concMat);
    beam.position.set(0, 7.2, gz);
    beam.castShadow = true;
    group.add(beam);
  }
  const stationDeck = new THREE.Mesh(new THREE.BoxGeometry(26, 0.85, 12.8), concMat);
  stationDeck.position.set(0, 6.8, 0);
  stationDeck.castShadow = true;
  group.add(stationDeck);

  for (const px of [-18, -8, 8, 18]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.45, 6.8, 2.6), concMat);
    pier.position.set(px, 3.4, 0);
    pier.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.95, 7.2), concMat);
    cap.position.set(px, 6.4, 0);
    group.add(pier, cap);
  }

  // Sweeping Parametric Curved Glazed Station Canopy + Structural Silver Ribs
  const canopyVault = new THREE.Mesh(
    new THREE.CylinderGeometry(7.1, 7.1, 25.8, 22, 1, true, 0, Math.PI),
    shellGlassMat
  );
  canopyVault.rotation.z = Math.PI / 2;
  canopyVault.rotation.x = -Math.PI / 2;
  canopyVault.scale.set(1, 0.68, 1);
  canopyVault.position.set(0, 7.2, 0);
  group.add(canopyVault);

  for (let rx = -12; rx <= 12; rx += 4.0) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(7.15, 0.22, 8, 24, Math.PI), silverMat);
    rib.rotation.y = Math.PI / 2;
    rib.scale.set(1, 0.68, 1);
    rib.position.set(rx, 7.2, 0);
    group.add(rib);
  }
  for (const lz of [-7.0, 7.0]) {
    const neon = new THREE.Mesh(new THREE.BoxGeometry(25.8, 0.45, 0.36), cyanGlowMat);
    neon.position.set(0, 7.2, lz);
    group.add(neon);
  }

  // Glazed Pedestrian Skybridge & Escalator Entrance Pavilion
  const pavilion = new THREE.Mesh(new THREE.BoxGeometry(8.6, 7.8, 5.2), shellGlassMat);
  pavilion.position.set(0, 3.9, 9.2);
  const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.55, 5.8), darkMat);
  pavRoof.position.set(0, 7.9, 9.2);
  const pavTrim = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.24, 5.9), cyanGlowMat);
  pavTrim.position.set(0, 7.55, 9.2);
  group.add(pavilion, pavRoof, pavTrim);

  // Streamlined 3-Car Cairo Monorail Train with Glowing Headlights & Cyan Livery
  for (const carX of [-10.6, 0, 10.6]) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(9.8, 2.38, 2.65), trainWhiteMat);
    car.position.set(carX, 9.1, -2.0);
    car.castShadow = true;
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.88, 2.72), darkMat);
    winBand.position.set(carX, 9.48, -2.0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(9.9, 0.38, 2.74), cyanGlowMat);
    stripe.position.set(carX, 8.55, -2.0);
    group.add(car, winBand, stripe);
  }
  for (const [nx, rot] of [[-16.4, Math.PI / 2], [16.4, -Math.PI / 2]]) {
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.32, 2.0, 12), trainWhiteMat);
    nose.rotation.z = rot;
    nose.position.set(nx, 9.0, -2.0);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), headlightMat);
    lamp.position.set(nx + (nx < 0 ? -0.9 : 0.9), 8.85, -2.0);
    group.add(nose, lamp);
  }

  return { group, emissiveMaterials, disposables };
}

// ==================== 6. LUSH CENTRAL PARK, SOCIAL CLUB & PADEL COURT ====================

function buildRealisticCentralPark(): BuiltAsset3D {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];

  const padelTex = createPadelCourtTexture();
  const grassMat = new THREE.MeshStandardMaterial({ color: '#1b6e42', roughness: 0.92 });
  const walkMat = new THREE.MeshStandardMaterial({ color: '#dbd4c6', roughness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#854d0e', roughness: 0.74 });
  const glassClubMat = new THREE.MeshPhysicalMaterial({
    color: '#fef3c7',
    emissive: '#d97706',
    emissiveIntensity: 0.48,
    roughness: 0.14,
    transparent: true,
    opacity: 0.8,
  });
  const padelGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.12,
    transparent: true,
    opacity: 0.45,
  });
  const padelFloorMat = new THREE.MeshStandardMaterial({ map: padelTex, roughness: 0.82 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#38bdf8',
    roughness: 0.08,
    transmission: 0.5,
    transparent: true,
    opacity: 0.88,
  });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#228b4e', roughness: 0.78 });
  const blossomMat = new THREE.MeshStandardMaterial({ color: '#a855f7', roughness: 0.76 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4f35', roughness: 0.9 });

  disposables.push(padelTex, grassMat, walkMat, woodMat, glassClubMat, padelGlassMat, padelFloorMat, waterMat, leafMat, blossomMat, trunkMat);

  // Circular Landscaped Park + Radial Stone Pathways
  const base = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 18.9, 0.44, 34), grassMat);
  base.position.y = 0.22;
  base.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(18.5, 0.36, 8, 38), walkMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.4;
  const path1 = new THREE.Mesh(new THREE.BoxGeometry(35.8, 0.12, 2.8), walkMat);
  path1.position.y = 0.46;
  const path2 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 35.8), walkMat);
  path2.position.y = 0.46;
  group.add(base, rim, path1, path2);

  // Architectural Butterfly-Roof Glass & Timber Social Clubhouse at (-6.5, -6.5)
  const clubDeck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.46, 9.0), walkMat);
  clubDeck.position.set(-6.5, 0.56, -6.5);
  const clubGlass = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.8, 6.4), glassClubMat);
  clubGlass.position.set(-6.5, 2.6, -6.5);
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.36, 9.8), woodMat);
  roofL.position.set(-9.5, 5.1, -6.5);
  roofL.rotation.z = -0.14;
  roofL.castShadow = true;
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.36, 9.8), woodMat);
  roofR.position.set(-3.5, 5.1, -6.5);
  roofR.rotation.z = 0.14;
  roofR.castShadow = true;
  group.add(clubDeck, clubGlass, roofL, roofR);

  // Real Enclosed Glass-Walled Padel Tennis Court at (+7.2, -6.6)!
  const padelFloor = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.22, 5.6), padelFloorMat);
  padelFloor.position.set(7.2, 0.5, -6.6);
  const padelGlass = new THREE.Mesh(new THREE.BoxGeometry(10.1, 2.6, 5.7), padelGlassMat);
  padelGlass.position.set(7.2, 1.85, -6.6);
  group.add(padelFloor, padelGlass);

  // Tiered Illuminated Water Fountain Plaza at (+3.5, +3.5)
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.4, 0.74, 26), walkMat);
  fBase.position.set(3.5, 0.72, 3.5);
  const fWater1 = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.35, 0.8, 26), waterMat);
  fWater1.position.set(3.5, 0.74, 3.5);
  const fTier2 = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 1.4, 18), walkMat);
  fTier2.position.set(3.5, 1.42, 3.5);
  const fJet = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.9, 12), waterMat);
  fJet.position.set(3.5, 3.4, 3.5);
  group.add(fBase, fWater1, fTier2, fJet);

  // Lush Perimeter Date Palms, Ficus, Blooming Jacaranda Trees & Warm Park Lamp Posts
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.28;
    const tx = Math.cos(a) * 14.8;
    const tz = Math.sin(a) * 14.8;
    if (tz < -1.5 && Math.abs(tx) < 12.5) continue; // Keep clubhouse & padel court clear
    if (i % 3 === 0) {
      group.add(buildMiniPalm(tx, tz, 0.96));
    } else {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.4, 6), trunkMat);
      t.position.set(tx, 1.5, tz);
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 1), i % 3 === 1 ? blossomMat : leafMat);
      canopy.position.set(tx, 3.6, tz);
      canopy.castShadow = true;
      group.add(t, canopy);
    }
  }
  for (const [lx, lz] of [[-2.2, 11.5], [2.2, 11.5], [-11.5, 2.2], [11.5, 2.2]]) {
    group.add(buildLampPost(lx, lz, 3.4));
  }

  return { group, emissiveMaterials, disposables };
}

// ==================== PUBLIC FACTORY ====================

export function buildRealisticIntervention3D(type: InterventionType, floors?: number): BuiltAsset3D {
  switch (type) {
    case 'school':
      return buildRealisticSchoolCampus();
    case 'university':
      return buildRealisticUniversityCampus();
    case 'tower':
      return buildRealisticIconicTower(floors || 18);
    case 'mall':
      return buildRealisticLifestyleMall();
    case 'transit':
      return buildRealisticMonorailStation();
    case 'park':
      return buildRealisticCentralPark();
  }
}
