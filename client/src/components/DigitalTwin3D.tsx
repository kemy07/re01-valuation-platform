import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Building2,
  Eye,
  EyeOff,
  Moon,
  RotateCcw,
  Sun,
  Sunset,
  Trash2,
} from 'lucide-react';
import {
  createCommercialPodiumTexture,
  createGrassTexture,
  createGroundPavingTexture,
  createResidentialFacadeTexture,
  createRoadTexture,
  createSchoolOrUnivTexture,
  createTowerFacadeTexture,
} from '../lib/architecturalTextures.ts';
import type { CityBuildingBlueprint, CitySceneBlueprint } from '../lib/cityBlueprint.ts';

export type InterventionType = 'school' | 'university' | 'transit' | 'park' | 'mall' | 'tower';

export interface PlacedIntervention {
  id: string;
  type: InterventionType;
  label: string;
  x: number;
  z: number;
  floors?: number;
}

export interface BuildingImpactInfo {
  building_id: string;
  name: string;
  delta_pct: number;
  delta_unit_egp: number;
  blocked_floors: number;
  total_floors: number;
  new_ppm: number;
}

interface DigitalTwin3DProps {
  blueprint: CitySceneBlueprint;
  buildings: CityBuildingBlueprint[];
  interventions: PlacedIntervention[];
  impactsMap: Record<string, BuildingImpactInfo>;
  selectedBuildingId: string | null;
  selectedInterventionId: string | null;
  armedAsset: InterventionType | null;
  newTowerFloors: number;
  timelineYear: 0 | 1 | 3 | 5;
  onSelectBuilding: (id: string) => void;
  onSelectIntervention: (id: string | null) => void;
  onPlaceIntervention: (type: InterventionType, x: number, z: number) => void;
  onRemoveIntervention: (id: string) => void;
}

type LightingPreset = 'sunset' | 'day' | 'night';

const ASSET_LABELS: Record<InterventionType, string> = {
  school: 'مدرسة دولية',
  university: 'جامعة / فرع جامعة',
  transit: 'محطة مونوريل ذكية',
  park: 'حديقة مركزية ونادي',
  mall: 'مول تجاري',
  tower: 'برج مقترح',
};

function createStylizedTree(scale = 1, isPalm = false): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.9 });
  if (isPalm) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.3 * scale, 4.2 * scale, 7), trunkMat);
    trunk.position.y = 2.1 * scale;
    trunk.castShadow = true;
    g.add(trunk);
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 });
    for (let i = 0; i < 6; i++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55 * scale, 2.5 * scale, 4), frondMat);
      frond.position.y = 4.1 * scale;
      frond.rotation.z = 1.05;
      frond.rotation.y = (i * Math.PI) / 3;
      frond.translateY(1.0 * scale);
      g.add(frond);
    }
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * scale, 0.3 * scale, 1.8 * scale, 6), trunkMat);
    trunk.position.y = 0.9 * scale;
    trunk.castShadow = true;
    g.add(trunk);
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
    const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 * scale, 1), leafMat1);
    c1.position.y = 2.6 * scale;
    c1.castShadow = true;
    g.add(c1);
    const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05 * scale, 1), leafMat2);
    c2.position.set(0.6 * scale, 3.3 * scale, 0.4 * scale);
    g.add(c2);
  }
  return g;
}

function buildArchitecturalBuilding(
  b: CityBuildingBlueprint,
  isNight: boolean,
  impact: BuildingImpactInfo | undefined,
  isSelected: boolean
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);
  group.userData = { kind: 'building', id: b.id };

  const floorHeight = b.style === 'villa' ? 2.1 : b.style.startsWith('tower_') ? 2.2 : 1.95;
  const totalH = Math.max(4, b.floors * floorHeight);

  // Sidewalk Plinth
  const plinthMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x1e293b : 0xcbd5e1,
    roughness: 0.85,
  });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.width + 2.2, 0.45, b.depth + 2.2), plinthMat);
  plinth.position.y = 0.22;
  plinth.receiveShadow = true;
  group.add(plinth);

  if (b.style === 'villa') {
    // Luxury Compound Villa with garden, pool, stepped roof & pergolas
    const garden = new THREE.Mesh(
      new THREE.BoxGeometry(b.width + 1.4, 0.5, b.depth + 1.4),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 })
    );
    garden.position.y = 0.28;
    garden.receiveShadow = true;
    group.add(garden);

    const wallTex = createResidentialFacadeTexture('sandstone', isNight, b.floors, 3);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.65 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.72, totalH * 0.65, b.depth * 0.68), wallMat);
    body.position.set(-b.width * 0.08, 0.5 + totalH * 0.325, -b.depth * 0.06);
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { kind: 'building', id: b.id };
    group.add(body);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.48, totalH * 0.4, b.depth * 0.48), wallMat);
    upper.position.set(-b.width * 0.14, 0.5 + totalH * 0.82, -b.depth * 0.1);
    upper.castShadow = true;
    upper.userData = { kind: 'building', id: b.id };
    group.add(upper);

    // Terracotta architectural roof cap
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(b.width * 0.42, 1.8, 4),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(-b.width * 0.14, 0.5 + totalH + 0.9, -b.depth * 0.1);
    roof.castShadow = true;
    group.add(roof);

    // Sparkling cyan swimming pool in front yard
    const pool = new THREE.Mesh(
      new THREE.BoxGeometry(b.width * 0.34, 0.14, b.depth * 0.28),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: isNight ? 0.55 : 0.18,
        roughness: 0.15,
        metalness: 0.25,
      })
    );
    pool.position.set(b.width * 0.26, 0.56, b.depth * 0.24);
    group.add(pool);

    const t = createStylizedTree(0.65, true);
    t.position.set(b.width * 0.38, 0.5, -b.depth * 0.32);
    group.add(t);
  } else if (b.style.startsWith('tower_')) {
    // High-Rise Commercial / Admin / Hotel Glass Tower
    const podiumH = 3.0;
    const podiumTex = createCommercialPodiumTexture(isNight);
    const podiumMat = new THREE.MeshStandardMaterial({ map: podiumTex, roughness: 0.35, metalness: 0.25 });
    const podium = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.8, podiumH, b.depth + 0.8), podiumMat);
    podium.position.y = 0.45 + podiumH / 2;
    podium.castShadow = true;
    podium.receiveShadow = true;
    podium.userData = { kind: 'building', id: b.id };
    group.add(podium);

    // Entrance canopy overhang
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(b.width * 0.55, 0.32, 2.1),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.3 })
    );
    canopy.position.set(0, 0.45 + podiumH - 0.3, b.depth / 2 + 1.0);
    group.add(canopy);

    // Glass Curtain-Wall Tower Shaft
    const shaftH = Math.max(4, totalH - podiumH);
    const pal = b.style === 'tower_gold' ? 'gold' : b.style === 'tower_emerald' ? 'emerald' : 'sapphire';
    const facadeTex = createTowerFacadeTexture(pal, isNight, b.floors, Math.max(5, Math.round(b.width / 2.2)));
    const glassMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      roughness: 0.22,
      metalness: 0.55,
      emissive: isNight ? new THREE.Color(0x1e293b) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.3 : 0,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: isNight ? 0x1e293b : 0x64748b, roughness: 0.7 });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.9, shaftH, b.depth * 0.9), [
      glassMat,
      glassMat,
      roofMat,
      roofMat,
      glassMat,
      glassMat,
    ]);
    shaft.position.y = 0.45 + podiumH + shaftH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    shaft.userData = { kind: 'building', id: b.id };
    group.add(shaft);

    // Architectural Setback Crown + Glowing Rim
    const crownH = 2.0;
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(b.width * 0.66, crownH, b.depth * 0.66),
      new THREE.MeshStandardMaterial({ color: isNight ? 0x0f172a : 0x475569, metalness: 0.65, roughness: 0.3 })
    );
    crown.position.y = 0.45 + podiumH + shaftH + crownH / 2;
    crown.castShadow = true;
    group.add(crown);

    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(b.width * 0.92, 0.28, b.depth * 0.92),
      new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        emissive: 0x14b8a6,
        emissiveIntensity: isNight ? 1.2 : 0.4,
      })
    );
    rim.position.y = 0.45 + podiumH + shaftH + 0.14;
    group.add(rim);

    // Rooftop Spire & Aviation Beacon for tall towers
    if (b.floors >= 9) {
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.2, 3.6, 6),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 })
      );
      spire.position.y = 0.45 + podiumH + shaftH + crownH + 1.8;
      group.add(spire);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
      );
      beacon.position.y = 0.45 + podiumH + shaftH + crownH + 3.6;
      group.add(beacon);
    }
  } else {
    // Detailed Residential Apartment Building with Ground Lobby, Balconies, Cornice Slabs & Rooftop Pergola
    const lobbyH = 2.3;
    const lobbyTex = createCommercialPodiumTexture(isNight);
    const lobby = new THREE.Mesh(
      new THREE.BoxGeometry(b.width * 0.98, lobbyH, b.depth * 0.98),
      new THREE.MeshStandardMaterial({ map: lobbyTex, roughness: 0.55 })
    );
    lobby.position.y = 0.45 + lobbyH / 2;
    lobby.castShadow = true;
    lobby.receiveShadow = true;
    lobby.userData = { kind: 'building', id: b.id };
    group.add(lobby);

    const tone = b.style === 'res_ivory' ? 'ivory' : b.style === 'res_warmgray' ? 'warmgray' : 'sandstone';
    const resTex = createResidentialFacadeTexture(tone, isNight, Math.max(2, b.floors - 1), 5);
    const bodyH = Math.max(3, totalH - lobbyH);
    const sideMat = new THREE.MeshStandardMaterial({ map: resTex, roughness: 0.65 });
    const topMat = new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0xd6d3d1, roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, bodyH, b.depth), [
      sideMat,
      sideMat,
      topMat,
      topMat,
      sideMat,
      sideMat,
    ]);
    body.position.y = 0.45 + lobbyH + bodyH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { kind: 'building', id: b.id };
    group.add(body);

    // Realistic architectural recessed side wing (L-shape massing so compounds don't look like plain boxes!)
    const wingW = b.width * 0.38;
    const wingD = b.depth * 0.42;
    const wingH = bodyH * 0.88;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, wingH, wingD), [
      sideMat,
      sideMat,
      topMat,
      topMat,
      sideMat,
      sideMat,
    ]);
    wing.position.set(b.width * 0.34, 0.45 + lobbyH + wingH / 2, b.depth * 0.36);
    wing.castShadow = true;
    wing.receiveShadow = true;
    wing.userData = { kind: 'building', id: b.id };
    group.add(wing);

    // Landscaped front courtyard tree beside residential entrance
    const yardTree = createStylizedTree(0.55, false);
    yardTree.position.set(-b.width * 0.42, 0.45, b.depth * 0.56);
    group.add(yardTree);

    // Physical 3D protruding horizontal architectural ledges every 2 floors!
    const ledgeMat = new THREE.MeshStandardMaterial({ color: isNight ? 0x475569 : 0xf1f5f9, roughness: 0.5 });
    const stepFloors = b.floors > 8 ? 3 : 2;
    for (let fl = stepFloors; fl <= b.floors; fl += stepFloors) {
      const ly = 0.45 + fl * floorHeight;
      if (ly > 0.45 + lobbyH + bodyH + 0.1) break;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.55, 0.24, b.depth + 0.55), ledgeMat);
      ledge.position.y = ly;
      group.add(ledge);
    }

    // Rooftop Parapet & Shaded Pergola Penthouse
    const topY = 0.45 + lobbyH + bodyH;
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(b.width + 0.2, 0.55, b.depth + 0.2),
      new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0xe2e8f0, roughness: 0.7 })
    );
    parapet.position.y = topY + 0.25;
    group.add(parapet);

    const pergola = new THREE.Mesh(
      new THREE.BoxGeometry(b.width * 0.42, 1.2, b.depth * 0.42),
      new THREE.MeshStandardMaterial({ color: isNight ? 0x1e293b : 0xb45309, roughness: 0.65 })
    );
    pergola.position.set(b.width * 0.14, topY + 0.85, -b.depth * 0.12);
    pergola.castShadow = true;
    group.add(pergola);

    // Highlight newly raised floors above base_floors with glowing gold corner edge!
    if (b.floors > b.base_floors) {
      const addedH = (b.floors - b.base_floors) * floorHeight;
      const haloBox = new THREE.Mesh(
        new THREE.BoxGeometry(b.width + 0.7, addedH, b.depth + 0.7),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.22,
        })
      );
      haloBox.position.y = topY - addedH / 2;
      group.add(haloBox);
    }
  }

  // Impact Glow Halo Ring on Ground (Emerald = price rose, Crimson = blocked/fell, Gold = selected!)
  const ringRadius = Math.max(b.width, b.depth) * 0.72;
  if (isSelected) {
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(ringRadius, ringRadius + 1.15, 36),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.52;
    group.add(selRing);
  } else if (impact && Math.abs(impact.delta_pct) >= 0.4) {
    const ringColor = impact.delta_pct > 0 ? 0x10b981 : 0xef4444;
    const impRing = new THREE.Mesh(
      new THREE.RingGeometry(ringRadius * 0.92, ringRadius + 0.85, 32),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    impRing.rotation.x = -Math.PI / 2;
    impRing.position.y = 0.49;
    group.add(impRing);
  }

  return group;
}

function buildInterventionAsset(
  inv: PlacedIntervention,
  isNight: boolean,
  timelineYear: 0 | 1 | 3 | 5,
  isSelected: boolean
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(inv.x, 0, inv.z);
  group.userData = { kind: 'intervention', id: inv.id };

  const progressScale = timelineYear === 0 ? 0.12 : timelineYear === 1 ? 0.38 : timelineYear === 3 ? 0.85 : 1.0;

  // Base campus pad
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(16.5, 0.45, 13.5),
    new THREE.MeshStandardMaterial({ color: isNight ? 0x1e293b : 0xdbeafe, roughness: 0.85 })
  );
  pad.position.y = 0.22;
  pad.receiveShadow = true;
  pad.userData = { kind: 'intervention', id: inv.id };
  group.add(pad);

  // If Year 0 (raw land), render construction site perimeter + markers
  if (timelineYear === 0) {
    const site = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.35, 12.2),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.95 })
    );
    site.position.y = 0.55;
    group.add(site);
  } else if (inv.type === 'school') {
    const tex = createSchoolOrUnivTexture(false, isNight);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
    const h = 5.4 * progressScale;
    // Main wing
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(14, h, 4.6), mat);
    w1.position.set(0, 0.45 + h / 2, -3.5);
    w1.castShadow = true;
    w1.userData = { kind: 'intervention', id: inv.id };
    group.add(w1);
    // Side wing (L-shape)
    const w2 = new THREE.Mesh(new THREE.BoxGeometry(4.6, h, 7.5), mat);
    w2.position.set(-4.7, 0.45 + h / 2, 1.8);
    w2.castShadow = true;
    w2.userData = { kind: 'intervention', id: inv.id };
    group.add(w2);
    // Green soccer pitch courtyard!
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 0.2, 6.2),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 })
    );
    pitch.position.set(2.8, 0.52, 2.3);
    group.add(pitch);
    const line = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.05, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(2.8, 0.65, 2.3);
    group.add(line);
    // Flagpole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7.5, 6), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    pole.position.set(6.5, 4.2, -0.5);
    group.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.1), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    flag.position.set(7.4, 7.3, -0.5);
    group.add(flag);
  } else if (inv.type === 'university') {
    const tex = createSchoolOrUnivTexture(true, isNight);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
    const h = 7.2 * progressScale;
    // Grand central building
    const main = new THREE.Mesh(new THREE.BoxGeometry(14.8, h, 6.4), mat);
    main.position.set(0, 0.45 + h / 2, -1.8);
    main.castShadow = true;
    main.userData = { kind: 'intervention', id: inv.id };
    group.add(main);
    // Iconic Classical University Dome!
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.4, 2.2 * progressScale, 20),
      new THREE.MeshStandardMaterial({ color: 0xe7dcc6, roughness: 0.6 })
    );
    drum.position.set(0, 0.45 + h + 1.1 * progressScale, -1.8);
    group.add(drum);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.45, roughness: 0.35 })
    );
    dome.position.set(0, 0.45 + h + 2.1 * progressScale, -1.8);
    dome.castShadow = true;
    group.add(dome);
    // Front columns & central plaza fountain
    const colMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });
    for (let cx = -4.5; cx <= 4.5; cx += 3) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, h * 0.9, 10), colMat);
      col.position.set(cx, 0.45 + h * 0.45, 1.9);
      group.add(col);
    }
    const plazaPool = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 1.9, 0.4, 20),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 0.35 })
    );
    plazaPool.position.set(0, 0.65, 4.3);
    group.add(plazaPool);
  } else if (inv.type === 'transit') {
    // Sleek Futuristic Monorail Station + Elevated Track Beam
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.3 });
    for (const px of [-14, -7, 0, 7, 14]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.2 * progressScale, 1.6), pillarMat);
      pil.position.set(px, 0.45 + 2.6 * progressScale, 0);
      pil.castShadow = true;
      group.add(pil);
    }
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.9, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: isNight ? 0.8 : 0.25 })
    );
    track.position.y = 0.45 + 5.2 * progressScale;
    group.add(track);
    // Arched glass station shell
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.4, 13.5, 20, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        metalness: 0.5,
        roughness: 0.2,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    canopy.rotation.z = Math.PI / 2;
    canopy.rotation.y = Math.PI / 2;
    canopy.position.y = 0.45 + 5.2 * progressScale;
    canopy.userData = { kind: 'intervention', id: inv.id };
    group.add(canopy);
    // Sleek Monorail Train
    const train = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 1.8, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.3, metalness: 0.6 })
    );
    train.position.set(1.5, 0.45 + 6.4 * progressScale, 0);
    group.add(train);
  } else if (inv.type === 'mall') {
    const tex = createCommercialPodiumTexture(isNight);
    const h = 6.4 * progressScale;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, h, 11.8),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.25 })
    );
    base.position.y = 0.45 + h / 2;
    base.castShadow = true;
    base.userData = { kind: 'intervention', id: inv.id };
    group.add(base);
    // Glowing glass skylight dome
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(4.4, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: isNight ? 0.9 : 0.35,
        transparent: true,
        opacity: 0.85,
      })
    );
    skyDome.position.y = 0.45 + h;
    group.add(skyDome);
  } else if (inv.type === 'park') {
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(15.8, 0.4, 12.8),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 })
    );
    lawn.position.y = 0.5;
    lawn.receiveShadow = true;
    lawn.userData = { kind: 'intervention', id: inv.id };
    group.add(lawn);
    // Water fountain
    const fountain = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.8, 0.6, 24),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.45 })
    );
    fountain.position.y = 0.8;
    group.add(fountain);
    const offsets: Array<[number, number, boolean]> = [
      [-5.5, -4, false], [5.5, -4, true], [-5.5, 4, true], [5.5, 4, false],
      [0, -4.5, false], [0, 4.5, true], [-6, 0, false], [6, 0, false],
    ];
    for (const [tx, tz, palm] of offsets) {
      const tr = createStylizedTree(0.85 * Math.max(0.4, progressScale), palm);
      tr.position.set(tx, 0.65, tz);
      group.add(tr);
    }
  } else if (inv.type === 'tower') {
    const fl = inv.floors || 14;
    const h = Math.max(4, fl * 2.2 * progressScale);
    const facadeTex = createTowerFacadeTexture('emerald', isNight, fl, 6);
    const mat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      roughness: 0.2,
      metalness: 0.6,
      emissive: isNight ? new THREE.Color(0x0f2933) : new THREE.Color(0x000000),
      emissiveIntensity: 0.35,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(11.5, h, 9.8), mat);
    shaft.position.y = 0.45 + h / 2;
    shaft.castShadow = true;
    shaft.userData = { kind: 'intervention', id: inv.id };
    group.add(shaft);

    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 2.2, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.65, roughness: 0.25 })
    );
    crown.position.y = 0.45 + h + 1.1;
    group.add(crown);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x2dd4bf, emissiveIntensity: 2.2 })
    );
    beacon.position.y = 0.45 + h + 2.7;
    group.add(beacon);
  }

  // Concentric Spatial Distance-Decay Rings on Ground (200m = 50u, 500m = 125u -> visual scaled cleanly to block!)
  const ringColor = inv.type === 'tower' ? 0xf59e0b : 0x14b8a6;
  for (const [r, op] of [
    [16, 0.48],
    [32, 0.28],
    [52, 0.14],
  ]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.45, r, 48),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: op })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.32;
    group.add(ring);
  }

  if (isSelected) {
    const sel = new THREE.Mesh(
      new THREE.RingGeometry(9.8, 11.0, 36),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    sel.rotation.x = -Math.PI / 2;
    sel.position.y = 0.55;
    group.add(sel);
  }

  return group;
}

export function DigitalTwin3D({
  blueprint,
  buildings,
  interventions,
  impactsMap,
  selectedBuildingId,
  selectedInterventionId,
  armedAsset,
  newTowerFloors,
  timelineYear,
  onSelectBuilding,
  onSelectIntervention,
  onPlaceIntervention,
  onRemoveIntervention,
}: DigitalTwin3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelsContainerRef = useRef<HTMLDivElement | null>(null);
  const [lighting, setLighting] = useState<LightingPreset>('day');
  const [showRays, setShowRays] = useState<boolean>(true);
  const [showAllLabels, setShowAllLabels] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs for dynamic scene objects & latest callbacks
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const rayGroupRef = useRef<THREE.Group | null>(null);
  const ghostMeshRef = useRef<THREE.Group | null>(null);
  const groundPlaneRef = useRef<THREE.Mesh | null>(null);
  const envGroupRef = useRef<THREE.Group | null>(null);
  const carsRef = useRef<Array<{ mesh: THREE.Mesh; speed: number; dir: number; laneZ: number }>>([]);
  const labelTargetsRef = useRef<Array<{ id: string; pos: THREE.Vector3; html: string; kind: string }>>([]);

  const armedRef = useRef(armedAsset);
  armedRef.current = armedAsset;
  const onPlaceRef = useRef(onPlaceIntervention);
  onPlaceRef.current = onPlaceIntervention;
  const onSelectBldgRef = useRef(onSelectBuilding);
  onSelectBldgRef.current = onSelectBuilding;
  const onSelectInvRef = useRef(onSelectIntervention);
  onSelectInvRef.current = onSelectIntervention;

  // 1. Initialize Three.js WebGLRenderer, Camera, Controls & Animation Loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      setWebglError(e instanceof Error ? e.message : 'WebGL غير مدعوم في هذا المتصفح');
      return;
    }

    const w = container.clientWidth || 900;
    const h = container.clientHeight || 540;
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    // Real PBR Environment Map for realistic architectural sky reflections on glass curtain walls & pools!
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, w / h, 1, 600);
    camera.position.set(-22, 62, 104);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 28;
    controls.maxDistance = 195;
    controls.target.set(0, 2, 4);
    controlsRef.current = controls;

    // Ground hit plane for drag-and-drop & click raycasting
    const groundHit = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 200),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    groundHit.rotation.x = -Math.PI / 2;
    scene.add(groundHit);
    groundPlaneRef.current = groundHit;

    // Groups
    const envGroup = new THREE.Group();
    const dynGroup = new THREE.Group();
    const rayGroup = new THREE.Group();
    scene.add(envGroup, dynGroup, rayGroup);
    envGroupRef.current = envGroup;
    dynamicGroupRef.current = dynGroup;
    rayGroupRef.current = rayGroup;

    // Holographic placement ghost preview ring
    const ghost = new THREE.Group();
    ghost.visible = false;
    const gPad = new THREE.Mesh(
      new THREE.BoxGeometry(15, 0.6, 12),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.45 })
    );
    gPad.position.y = 0.4;
    const gRing1 = new THREE.Mesh(
      new THREE.RingGeometry(15.5, 16.5, 40),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    gRing1.rotation.x = -Math.PI / 2;
    gRing1.position.y = 0.5;
    const gRing2 = new THREE.Mesh(
      new THREE.RingGeometry(31, 32, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    gRing2.rotation.x = -Math.PI / 2;
    gRing2.position.y = 0.48;
    ghost.add(gPad, gRing1, gRing2);
    scene.add(ghost);
    ghostMeshRef.current = ghost;

    // Pointer interaction (hover ghost + click building/intervention or place armed asset)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const getPointerCoords = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!armedRef.current) {
        ghost.visible = false;
        return;
      }
      getPointerCoords(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(groundHit);
      if (hits.length > 0) {
        ghost.visible = true;
        ghost.position.set(hits[0].point.x, 0, hits[0].point.z);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      // Ignore orbit drag gestures
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      getPointerCoords(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);

      if (armedRef.current) {
        const hits = raycaster.intersectObject(groundHit);
        if (hits.length > 0) {
          onPlaceRef.current(armedRef.current, Math.round(hits[0].point.x), Math.round(hits[0].point.z));
          ghost.visible = false;
        }
        return;
      }

      const hits = raycaster.intersectObjects(dynGroup.children, true);
      for (const h of hits) {
        let obj: THREE.Object3D | null = h.object;
        while (obj) {
          if (obj.userData?.kind === 'building') {
            onSelectBldgRef.current(obj.userData.id);
            onSelectInvRef.current(null);
            return;
          }
          if (obj.userData?.kind === 'intervention') {
            onSelectInvRef.current(obj.userData.id);
            return;
          }
          obj = obj.parent;
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize Observer
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw > 0 && nh > 0) {
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    });
    ro.observe(container);

    // 60fps Animation Loop (cars, subtle pulse, projected floating 3D Arabic badges)
    let animId = 0;
    const projVec = new THREE.Vector3();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();

      // Move animated boulevard cars
      for (const car of carsRef.current) {
        car.mesh.position.x += car.speed * car.dir;
        if (car.mesh.position.x > 82) car.mesh.position.x = -82;
        if (car.mesh.position.x < -82) car.mesh.position.x = 82;
      }

      renderer.render(scene, camera);

      // Project 3D floating HTML impact labels
      const lBox = labelsContainerRef.current;
      if (lBox) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const nodes = lBox.children;
        labelTargetsRef.current.forEach((item, i) => {
          const el = nodes[i] as HTMLElement | undefined;
          if (!el) return;
          projVec.copy(item.pos).project(camera);
          if (projVec.z > 1) {
            el.style.display = 'none';
          } else {
            const sx = (projVec.x * 0.5 + 0.5) * cw;
            const sy = (-projVec.y * 0.5 + 0.5) * ch;
            if (sx < -40 || sx > cw + 40 || sy < -30 || sy > ch + 30) {
              el.style.display = 'none';
            } else {
              el.style.display = 'block';
              el.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
            }
          }
        });
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Rebuild Static Urban Environment (Sky, Sun/Shadows, Ground, Central Park, Roads, Lamps, Cars, Empty Plots)
  useEffect(() => {
    const scene = sceneRef.current;
    const envGroup = envGroupRef.current;
    if (!scene || !envGroup) return;

    while (envGroup.children.length > 0) envGroup.remove(envGroup.children[0]);
    carsRef.current = [];

    const isNight = lighting === 'night';
    const isSunset = lighting === 'sunset';

    // Sky & Atmospheric Fog
    const skyColor = isNight ? 0x07101f : isSunset ? 0x16243b : 0xcbe3f8;
    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.FogExp2(skyColor, isNight ? 0.0038 : 0.0026);

    // Lighting Rig
    const hemi = new THREE.HemisphereLight(
      isNight ? 0x3b82f6 : isSunset ? 0xfbbf24 : 0xe0f2fe,
      isNight ? 0x0f172a : 0x334155,
      isNight ? 0.55 : isSunset ? 0.85 : 1.05
    );
    envGroup.add(hemi);

    const sun = new THREE.DirectionalLight(
      isNight ? 0x93c5fd : isSunset ? 0xfdba74 : 0xfffbeb,
      isNight ? 0.9 : isSunset ? 1.95 : 2.1
    );
    sun.position.set(isSunset ? -75 : 65, isSunset ? 52 : 92, 65);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    const d = 95;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    envGroup.add(sun);

    // Realistic Architectural Paved Urban Ground (Zero Cartoon Wireframe Grid!)
    const paveTex = createGroundPavingTexture(isNight);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 220),
      new THREE.MeshStandardMaterial({
        map: paveTex,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    envGroup.add(ground);

    // Main Horizontal Dual Boulevard (z = -12) & South Cross Avenue (z = 12) + Vertical Axis (x = 0)
    const roadTexH = createRoadTexture(isNight);
    const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.85 });

    const bvdNorth = new THREE.Mesh(new THREE.PlaneGeometry(180, 10.5), roadMatH);
    bvdNorth.rotation.x = -Math.PI / 2;
    bvdNorth.position.set(0, 0.08, -13);
    bvdNorth.receiveShadow = true;
    envGroup.add(bvdNorth);

    const bvdSouth = new THREE.Mesh(new THREE.PlaneGeometry(180, 7.5), roadMatH);
    bvdSouth.rotation.x = -Math.PI / 2;
    bvdSouth.position.set(0, 0.08, 12.5);
    bvdSouth.receiveShadow = true;
    envGroup.add(bvdSouth);

    const roadTexV = createRoadTexture(isNight);
    const roadMatV = new THREE.MeshStandardMaterial({ map: roadTexV, roughness: 0.85 });
    const crossLeft = new THREE.Mesh(new THREE.PlaneGeometry(130, 6.8), roadMatV);
    crossLeft.rotation.x = -Math.PI / 2;
    crossLeft.rotation.z = Math.PI / 2;
    crossLeft.position.set(-14, 0.07, 0);
    envGroup.add(crossLeft);

    const crossRight = new THREE.Mesh(new THREE.PlaneGeometry(130, 6.8), roadMatV);
    crossRight.rotation.x = -Math.PI / 2;
    crossRight.rotation.z = Math.PI / 2;
    crossRight.position.set(16, 0.07, 0);
    envGroup.add(crossRight);

    // Central Landscaped Park (textured organic grass + stone border + reflecting pond)
    const grassTex = createGrassTexture(isNight);
    const parkBase = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.35, 16),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 })
    );
    parkBase.position.set(1, 0.18, 0);
    parkBase.receiveShadow = true;
    envGroup.add(parkBase);

    const parkCurb = new THREE.Mesh(
      new THREE.BoxGeometry(25.2, 0.22, 17.2),
      new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0xe2e8f0, roughness: 0.8 })
    );
    parkCurb.position.set(1, 0.11, 0);
    parkCurb.receiveShadow = true;
    envGroup.add(parkCurb);

    // Park Reflecting Pond / Fountain
    const pond = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.5, 0.3, 32),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0e7490,
        emissiveIntensity: isNight ? 0.7 : 0.2,
        roughness: 0.15,
        metalness: 0.35,
      })
    );
    pond.position.set(1, 0.36, 0);
    envGroup.add(pond);

    // Sculpted 3D Park Trees & Avenue Palms
    const treeCoords: Array<[number, number, boolean]> = [
      [-8, -5.5, false], [-8, 5.5, true], [10, -5.5, true], [10, 5.5, false],
      [-4, -6, false], [6, -6, false], [-4, 6, true], [6, 6, false],
      [-55, -19.5, true], [-35, -19.5, true], [35, -19.5, true], [55, -19.5, true],
      [-36, 17, false], [36, 17, false],
    ];
    for (const [tx, tz, palm] of treeCoords) {
      const tr = createStylizedTree(0.95, palm);
      tr.position.set(tx, 0.25, tz);
      envGroup.add(tr);
    }

    // Glowing Street Lamps along Main Boulevard
    const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 });
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: isNight ? 2.2 : isSunset ? 1.4 : 0.3,
    });
    for (let lx = -64; lx <= 64; lx += 16) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.6, 6), lampPostMat);
      post.position.set(lx, 2.3, -18.5);
      envGroup.add(post);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), lampBulbMat);
      bulb.position.set(lx, 4.7, -18.5);
      envGroup.add(bulb);
    }

    // Animated Miniature Traffic Cars gliding on Main Boulevard
    const carColors = [0xf8fafc, 0x14b8a6, 0xf59e0b, 0x38bdf8, 0xe11d48];
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const laneZ = dir === 1 ? -10.8 : -15.2;
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.85, 1.25),
        new THREE.MeshStandardMaterial({
          color: carColors[i % carColors.length],
          emissive: isNight ? 0xfef08a : 0x000000,
          emissiveIntensity: isNight ? 0.35 : 0,
          roughness: 0.3,
          metalness: 0.4,
        })
      );
      car.position.set(-75 + i * 21, 0.55, laneZ);
      car.castShadow = true;
      envGroup.add(car);
      carsRef.current.push({ mesh: car, speed: 0.14 + (i % 3) * 0.05, dir, laneZ });
    }

    // Highlighted Empty Development Plots (drop zones!)
    for (const plot of blueprint.emptyPlots) {
      const pPad = new THREE.Mesh(
        new THREE.BoxGeometry(plot.width, 0.18, plot.depth),
        new THREE.MeshStandardMaterial({
          color: 0x14b8a6,
          emissive: 0x0f766e,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.25,
        })
      );
      pPad.position.set(plot.x, 0.12, plot.z);
      envGroup.add(pPad);

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(plot.width, 0.22, plot.depth)),
        new THREE.LineBasicMaterial({ color: 0x2dd4bf })
      );
      border.position.set(plot.x, 0.18, plot.z);
      envGroup.add(border);
    }
  }, [blueprint, lighting]);

  // 3. Rebuild Dynamic Buildings, Placed Interventions, 3D Ray-Casting Sightlines & Projected Labels
  useEffect(() => {
    const dynGroup = dynamicGroupRef.current;
    const rayGroup = rayGroupRef.current;
    const lBox = labelsContainerRef.current;
    if (!dynGroup || !rayGroup) return;

    while (dynGroup.children.length > 0) dynGroup.remove(dynGroup.children[0]);
    while (rayGroup.children.length > 0) rayGroup.remove(rayGroup.children[0]);

    const isNight = lighting === 'night';
    const nextLabels: Array<{ id: string; pos: THREE.Vector3; html: string; kind: string }> = [];

    // Determine top 3 most-impacted buildings so floating badges stay super crisp & uncluttered
    const topLabelIds = new Set(
      Object.values(impactsMap)
        .filter((imp) => Math.abs(imp.delta_pct) >= 0.4 || imp.blocked_floors > 0)
        .sort((a, b) => (b.blocked_floors * 4 + Math.abs(b.delta_pct)) - (a.blocked_floors * 4 + Math.abs(a.delta_pct)))
        .slice(0, 3)
        .map((i) => i.building_id)
    );

    // Add all existing city buildings
    for (const b of buildings) {
      const imp = impactsMap[b.id];
      const mesh = buildArchitecturalBuilding(b, isNight, imp, b.id === selectedBuildingId);
      dynGroup.add(mesh);

      const floorH = b.style === 'villa' ? 2.1 : b.style.startsWith('tower_') ? 2.2 : 1.95;
      const topY = 0.45 + Math.max(4, b.floors * floorH) + 3.2;

      const shouldShowLabel =
        b.id === selectedBuildingId ||
        topLabelIds.has(b.id) ||
        (showAllLabels && imp && (Math.abs(imp.delta_pct) >= 0.4 || imp.blocked_floors > 0));

      if (shouldShowLabel) {
        const deltaStr =
          imp && Math.abs(imp.delta_pct) >= 0.1
            ? `${imp.delta_pct > 0 ? '+' : ''}${imp.delta_pct.toFixed(1)}%`
            : `${b.floors} دور`;
        const badgeColor =
          imp && imp.delta_pct < -0.3
            ? '#ef4444'
            : imp && imp.delta_pct > 0.3
              ? '#10b981'
              : '#f59e0b';
        const blockTag = imp && imp.blocked_floors > 0 ? ` · 🚫 ${imp.blocked_floors} دور محجوب` : '';

        nextLabels.push({
          id: b.id,
          pos: new THREE.Vector3(b.x, topY, b.z),
          kind: 'building',
          html: `<div style="direction:rtl;font-family:Cairo,sans-serif;background:rgba(9,19,34,0.92);border:1.5px solid ${badgeColor};color:#f8fafc;padding:3px 9px;border-radius:10px;font-size:11px;white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,0.45);">
            <span style="font-weight:700;">${b.name}</span>
            <span style="margin-right:6px;font-weight:800;color:${badgeColor};">${deltaStr}${blockTag}</span>
          </div>`,
        });
      }
    }

    // Add all user-placed Interventions (School, University, Tower, Monorail, Mall, Park)
    for (const inv of interventions) {
      const mesh = buildInterventionAsset(inv, isNight, timelineYear, inv.id === selectedInterventionId);
      dynGroup.add(mesh);

      const labelY = inv.type === 'tower' ? (inv.floors || 14) * 2.2 + 5 : 13;
      nextLabels.push({
        id: inv.id,
        pos: new THREE.Vector3(inv.x, labelY, inv.z),
        kind: 'intervention',
        html: `<div style="direction:rtl;font-family:Cairo,sans-serif;background:rgba(15,118,110,0.95);border:1.5px solid #2dd4bf;color:#ffffff;padding:3px 10px;border-radius:10px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 6px 16px rgba(0,0,0,0.45);">
          ✨ ${inv.label}${inv.type === 'tower' ? ` (${inv.floors || 14} دور)` : ''}
        </div>`,
      });
    }

    // Add Real 3D Ray-Casting Sightlines from affected / selected buildings toward Central Park (0, 0)
    if (showRays && timelineYear >= 3) {
      const obstacles = [
        ...interventions
          .filter((i) => i.type === 'tower')
          .map((t) => ({ x: t.x, z: t.z, h: (t.floors || 14) * 2.2, r: 7.5, id: t.id })),
        ...buildings
          .filter((b) => b.floors > b.base_floors)
          .map((b) => ({ x: b.x, z: b.z, h: b.floors * 2.0, r: Math.max(b.width, b.depth) * 0.55, id: b.id })),
      ];

      const rayMatBlocked = new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9 });
      const rayMatClear = new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.72 });

      for (const b of buildings) {
        const imp = impactsMap[b.id];
        const shouldDraw = (imp && imp.blocked_floors > 0) || (b.id === selectedBuildingId && obstacles.length > 0);
        if (!shouldDraw) continue;

        const targetX = 1;
        const targetZ = 0;
        const vx = targetX - b.x;
        const vz = targetZ - b.z;
        const dist = Math.hypot(vx, vz);
        if (dist < 10) continue;
        const ux = vx / dist;
        const uz = vz / dist;

        const floorH = b.style.startsWith('tower_') ? 2.2 : 1.95;
        const step = b.floors > 8 ? 2 : 1;

        for (let f = 1; f <= b.floors; f += step) {
          const fy = 0.8 + f * floorH;
          let hitDist: number | null = null;
          for (const obs of obstacles) {
            if (obs.id === b.id) continue;
            const ox = obs.x - b.x;
            const oz = obs.z - b.z;
            const proj = ox * ux + oz * uz;
            if (proj <= 5 || proj >= dist) continue;
            const perp = Math.abs(ox * -uz + oz * ux);
            if (perp <= obs.r + 3.5 && obs.h >= fy - 0.8) {
              if (hitDist === null || proj < hitDist) hitDist = Math.max(4, proj - obs.r * 0.6);
            }
          }

          if (hitDist !== null) {
            const endX = b.x + ux * hitDist;
            const endZ = b.z + uz * hitDist;
            const geom = new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(b.x, fy, b.z),
              new THREE.Vector3(endX, fy, endZ),
            ]);
            rayGroup.add(new THREE.Line(geom, rayMatBlocked));
            const dot = new THREE.Mesh(
              new THREE.SphereGeometry(0.42, 8, 8),
              new THREE.MeshBasicMaterial({ color: 0xef4444 })
            );
            dot.position.set(endX, fy, endZ);
            rayGroup.add(dot);
          } else {
            const geom = new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(b.x, fy, b.z),
              new THREE.Vector3(targetX, 1.5, targetZ),
            ]);
            rayGroup.add(new THREE.Line(geom, rayMatClear));
          }
        }
      }
    }

    // Sync projected HTML badge DOM nodes
    labelTargetsRef.current = nextLabels;
    if (lBox) {
      lBox.innerHTML = '';
      for (const item of nextLabels) {
        const div = document.createElement('div');
        div.style.position = 'absolute';
        div.style.top = '0';
        div.style.left = '0';
        div.style.pointerEvents = 'none';
        div.style.willChange = 'transform';
        div.innerHTML = item.html;
        lBox.appendChild(div);
      }
    }
  }, [buildings, interventions, impactsMap, selectedBuildingId, selectedInterventionId, lighting, showRays, showAllLabels, timelineYear]);

  // Native HTML5 Drag-and-Drop onto the 3D Canvas!
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    const groundHit = groundPlaneRef.current;
    const ghost = ghostMeshRef.current;
    if (!renderer || !camera || !groundHit || !ghost) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const ptr = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ptr, camera);
    const hits = rc.intersectObject(groundHit);
    if (hits.length > 0) {
      ghost.visible = true;
      ghost.position.set(hits[0].point.x, 0, hits[0].point.z);
    }
  };

  const handleDragLeave = () => {
    if (ghostMeshRef.current) ghostMeshRef.current.visible = false;
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (ghostMeshRef.current) ghostMeshRef.current.visible = false;
    const assetType = e.dataTransfer.getData('application/re01-asset') as InterventionType;
    if (!assetType || !ASSET_LABELS[assetType]) return;

    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    const groundHit = groundPlaneRef.current;
    if (!renderer || !camera || !groundHit) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const ptr = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ptr, camera);
    const hits = rc.intersectObject(groundHit);
    if (hits.length > 0) {
      onPlaceIntervention(assetType, Math.round(hits[0].point.x), Math.round(hits[0].point.z));
    }
  };

  const resetCamera = () => {
    cameraRef.current?.position.set(0, 72, 108);
    controlsRef.current?.target.set(0, 2, 4);
    controlsRef.current?.update();
  };

  if (webglError) {
    return (
      <div className="w-full h-[560px] rounded-2xl surface-card flex items-center justify-center p-6 text-center">
        <div className="space-y-2">
          <Building2 className="w-8 h-8 mx-auto text-amber-400" />
          <div className="font-bold text-sm">تعذر تهيئة محرك Three.js 3D</div>
          <div className="text-xs text-[var(--text-muted)]">{webglError}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-[560px] sm:h-[620px] rounded-2xl overflow-hidden border border-teal-500/30 shadow-2xl bg-[#07101f] select-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Three.js WebGL Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Projected 3D Floating Impact Badges Overlay */}
      <div ref={labelsContainerRef} className="absolute inset-0 pointer-events-none overflow-hidden z-10" />

      {/* Top Floating HUD: Lighting Presets + Ray-Casting Toggle + Camera Reset */}
      <div className="absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div className="px-3 py-1.5 rounded-xl bg-[#091322]/90 backdrop-blur-md border border-teal-500/35 text-xs font-extrabold text-white shadow-lg flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{blueprint.city} — {blueprint.parkName}</span>
          </div>

          <div className="flex rounded-xl overflow-hidden bg-[#091322]/90 backdrop-blur-md border border-white/15 text-[11px] shadow-lg">
            {[
              { id: 'day' as const, label: 'نهار', icon: <Sun className="w-3.5 h-3.5 text-amber-300" /> },
              { id: 'sunset' as const, label: 'غروب', icon: <Sunset className="w-3.5 h-3.5 text-orange-400" /> },
              { id: 'night' as const, label: 'ليل', icon: <Moon className="w-3.5 h-3.5 text-sky-300" /> },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setLighting(p.id)}
                className={`px-2.5 py-1.5 font-bold flex items-center gap-1 cursor-pointer transition ${
                  lighting === p.id ? 'bg-teal-600 text-white' : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {p.icon}
                <span>{p.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowRays((s) => !s)}
            className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-lg transition ${
              showRays
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-[#091322]/90 border-white/15 text-slate-300'
            }`}
          >
            {showRays ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>أشعة حجب الرؤية 3D</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAllLabels((s) => !s)}
            className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-[11px] font-bold cursor-pointer shadow-lg transition ${
              showAllLabels
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-[#091322]/90 border-white/15 text-slate-300'
            }`}
          >
            {showAllLabels ? 'ملصقات: الكل' : 'ملصقات: الأهم فقط'}
          </button>

          <button
            type="button"
            onClick={resetCamera}
            className="px-2.5 py-1.5 rounded-xl bg-[#091322]/90 backdrop-blur-md border border-white/15 text-slate-200 hover:border-teal-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-lg"
            title="إعادة ضبط الكاميرا"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span>إعادة الكاميرا</span>
          </button>
        </div>

        {/* Scenario Legal Watermark (PDF p. 33) */}
        <div className="pointer-events-auto px-3 py-1.5 rounded-xl bg-amber-500/20 backdrop-blur-md border border-amber-400/50 text-amber-300 text-[11px] font-extrabold shadow-lg">
          سيناريو محاكاة — مش سعر منشور
        </div>
      </div>

      {/* Armed Asset Placement Hint */}
      {armedAsset && (
        <div className="absolute top-14 right-3 z-20 px-3.5 py-2 rounded-xl bg-teal-500 text-slate-950 text-xs font-extrabold shadow-xl animate-pulse">
          ✨ اضغط على أي مكان أو أرض فضاء داخل المدينة الـ 3D لوضع «{ASSET_LABELS[armedAsset]}»
          {armedAsset === 'tower' ? ` (${newTowerFloors} دور)` : ''} — أو اسحب وأفلت مباشرة!
        </div>
      )}

      {/* Selected Intervention Quick Delete Pill */}
      {selectedInterventionId && (
        <div className="absolute bottom-14 left-3 z-20">
          <button
            type="button"
            onClick={() => onRemoveIntervention(selectedInterventionId)}
            className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>حذف العنصر المحدد من السيناريو</span>
          </button>
        </div>
      )}

      {/* Bottom Interactive Controls Legend */}
      <div className="absolute bottom-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto px-3 py-1.5 rounded-xl bg-[#091322]/90 backdrop-blur-md border border-white/15 text-[11px] text-slate-200 flex flex-wrap items-center gap-3 shadow-lg">
          <span>🖱️ <strong>تدوير:</strong> سحب بالماوس</span>
          <span>🔍 <strong>تكبير:</strong> عجلة الماوس</span>
          <span>🏗️ <strong>تعديل أدوار:</strong> اضغط على أي مبنى</span>
          <span className="text-emerald-400 font-bold">● هالة خضراء = ارتفاع سعر</span>
          <span className="text-red-400 font-bold">● هالة/شعاع أحمر = حجب إطلالة</span>
        </div>

        <div className="pointer-events-auto px-2.5 py-1 rounded-lg bg-teal-500/20 border border-teal-400/40 text-teal-300 text-[11px] font-bold backdrop-blur-md">
          Three.js PBR 3D · أوفلاين 100%
        </div>
      </div>
    </div>
  );
}
