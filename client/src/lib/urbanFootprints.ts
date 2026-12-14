import type {
  InterventionType,
  RealDistrictBuilding,
  RealPlacedIntervention,
} from '../components/RealDistrict3DMap.tsx';

export interface RoadLike {
  coords: Array<[number, number]>;
}

export interface LocalFootprintPart {
  role: 'plaza' | 'building' | 'accent';
  /** Local metric polygon in Three.js XZ coordinates (lx = East when rotY=0, lz = South when rotY=0) */
  points: Array<[number, number]>;
}

export interface InterventionFootprintSpec {
  clearanceRadiusM: number;
  parts: LocalFootprintPart[];
}

function makeCirclePoly(cx: number, cz: number, rx: number, rz: number, steps = 20): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]);
  }
  return pts;
}

function makeRectPoly(cx: number, cz: number, w: number, d: number): Array<[number, number]> {
  const hw = w / 2;
  const hd = d / 2;
  return [
    [cx - hw, cz - hd],
    [cx + hw, cz - hd],
    [cx + hw, cz + hd],
    [cx - hw, cz + hd],
  ];
}

function makeChamferedRect(cx: number, cz: number, w: number, d: number, cut: number): Array<[number, number]> {
  const hw = w / 2;
  const hd = d / 2;
  return [
    [cx - hw + cut, cz - hd],
    [cx + hw - cut, cz - hd],
    [cx + hw, cz - hd + cut],
    [cx + hw, cz + hd - cut],
    [cx + hw - cut, cz + hd],
    [cx - hw + cut, cz + hd],
    [cx - hw, cz + hd - cut],
    [cx - hw, cz - hd + cut],
  ];
}

/**
 * Single Source of Truth for every urban intervention's exact real architectural shape!
 * Shared 1:1 between the Satellite GIS Map (GeoJSON footprints) and the Three.js 3D architectural models.
 */
export function getInterventionFootprintSpec(type: InterventionType): InterventionFootprintSpec {
  switch (type) {
    case 'school':
      return {
        clearanceRadiusM: 19,
        parts: [
          // Campus paved courtyard & perimeter boundary (36m x 28m)
          { role: 'plaza', points: makeRectPoly(0, 0, 36, 28) },
          // True U-shaped 3-story International School main academic building
          {
            role: 'building',
            points: [
              [-15, -11],
              [15, -11],
              [15, 9],
              [8.5, 9],
              [8.5, -3.5],
              [-8.5, -3.5],
              [-8.5, 9],
              [-15, 9],
            ],
          },
          // Central green sports/football courtyard inside the U-shape
          { role: 'accent', points: makeRectPoly(0, 4.2, 13.5, 9.5) },
        ],
      };

    case 'university':
      return {
        clearanceRadiusM: 23,
        parts: [
          // Grand Travertine University Quad Plaza (44m x 34m)
          { role: 'plaza', points: makeRectPoly(0, 0, 44, 34) },
          // Symmetrical H/Campus Academic Hall with twin flanking wings + central connector
          {
            role: 'building',
            points: [
              [-19, -12],
              [-9.5, -12],
              [-9.5, -6.5],
              [9.5, -6.5],
              [9.5, -12],
              [19, -12],
              [19, 10],
              [9.5, 10],
              [9.5, 4.5],
              [-9.5, 4.5],
              [-9.5, 10],
              [-19, 10],
            ],
          },
          // Classical Central Auditorium Rotunda Dome footprint
          { role: 'accent', points: makeCirclePoly(0, -1, 6.2, 6.2, 18) },
        ],
      };

    case 'tower':
      return {
        clearanceRadiusM: 16,
        parts: [
          // Landscaped Drop-off Plaza & 2-Story Luxury Retail Podium (26m x 22m)
          { role: 'plaza', points: makeChamferedRect(0, 0, 26, 22, 3.0) },
          // Sculpted Chamfered High-Rise Glass Tower Shaft (16m x 13.5m)
          { role: 'building', points: makeChamferedRect(0, -0.5, 16, 13.5, 2.4) },
          // Secondary Architectural Setback Wing
          { role: 'accent', points: makeRectPoly(5.2, 1.5, 8.5, 9.5) },
        ],
      };

    case 'mall':
      return {
        clearanceRadiusM: 21,
        parts: [
          // Exterior Lifestyle Promenade & Drop-off Court (40m x 30m)
          { role: 'plaza', points: makeChamferedRect(0, 0, 40, 30, 4.0) },
          // Sculpted 3-Level Retail Mall Complex with recessed front plaza
          {
            role: 'building',
            points: [
              [-17, -11],
              [17, -11],
              [17, 10],
              [9, 10],
              [6.5, 7],
              [-6.5, 7],
              [-9, 10],
              [-17, 10],
            ],
          },
          // Central Barrel-Vault Glass Skylight Atrium Spine
          { role: 'accent', points: makeRectPoly(0, -2, 22, 6.8) },
        ],
      };

    case 'transit':
      return {
        clearanceRadiusM: 17,
        parts: [
          // Linear Elevated Monorail Guideway Corridor (48m x 7.5m)
          { role: 'plaza', points: makeRectPoly(0, 0, 48, 7.5) },
          // Curved Aerodynamic Glazed Smart Station Shell (26m x 14m)
          { role: 'building', points: makeChamferedRect(0, 0, 26, 14, 4.2) },
          // Skybridge Pedestrian Entrance Pavilion
          { role: 'accent', points: makeRectPoly(0, 9.2, 8.5, 5.2) },
        ],
      };

    case 'park':
      return {
        clearanceRadiusM: 19,
        parts: [
          // Lush Circular Landscaped Park Grounds (radius 18m)
          { role: 'plaza', points: makeCirclePoly(0, 0, 18.5, 18.5, 24) },
          // Modern Architectural Social Clubhouse Pavilion
          { role: 'building', points: makeChamferedRect(-6.5, -6.5, 11, 8.5, 1.8) },
          // Central Tiered Water Fountain Plaza
          { role: 'accent', points: makeCirclePoly(3.5, 3.5, 5.0, 5.0, 18) },
        ],
      };
  }
}

/**
 * Computes the EXACT street-aligned rotation angle `rotY` (Three.js Y-axis rotation in radians)
 * at `(lng, lat)` by aligning with the nearest real OSM road segment (or nearest neighbor facade).
 * Shared identically by GIS GeoJSON footprint rendering and Three.js 3D object rotation!
 */
export function computeStreetAlignmentRotY(
  lng: number,
  lat: number,
  roads: RoadLike[],
  buildings: RealDistrictBuilding[]
): number {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);

  let bestDist = Infinity;
  let bestDx = 1;
  let bestDz = 0;

  // 1. Prefer nearest real OSM street segment within 95m
  for (const r of roads) {
    if (!r.coords || r.coords.length < 2) continue;
    for (let i = 0; i < r.coords.length - 1; i++) {
      const ax = (r.coords[i][0] - lng) * mPerDegLng;
      const az = -(r.coords[i][1] - lat) * mPerDegLat;
      const bx = (r.coords[i + 1][0] - lng) * mPerDegLng;
      const bz = -(r.coords[i + 1][1] - lat) * mPerDegLat;

      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz;
      if (l2 < 16) continue; // ignore < 4m micro-segments

      const t = Math.max(0, Math.min(1, (-ax * dx - az * dz) / l2));
      const d = Math.hypot(ax + t * dx, az + t * dz);
      if (d < bestDist && d <= 95) {
        bestDist = d;
        bestDx = dx;
        bestDz = dz;
      }
    }
  }

  // 2. Fallback: align with nearest existing building's longest facade edge
  if (!Number.isFinite(bestDist)) {
    for (const b of buildings) {
      if (!b.ring || b.ring.length < 3) continue;
      const dist = Math.hypot((b.center[0] - lng) * mPerDegLng, (b.center[1] - lat) * mPerDegLat);
      if (dist < bestDist && dist <= 120) {
        bestDist = dist;
        const dx = (b.ring[1][0] - b.ring[0][0]) * mPerDegLng;
        const dz = -(b.ring[1][1] - b.ring[0][1]) * mPerDegLat;
        if (Math.hypot(dx, dz) > 2) {
          bestDx = dx;
          bestDz = dz;
        }
      }
    }
  }

  if (!Number.isFinite(bestDist)) return 0;

  // Under Three.js rotation.y = rotY, local +X maps to (cos(rotY), 0, -sin(rotY))
  // Matching (dx, dz) -> rotY = -Math.atan2(dz, dx)
  return -Math.atan2(bestDz, bestDx);
}

/**
 * Projects a local metric polygon rotated by `rotY` directly to exact `[lng, lat]` GeoJSON ring
 * matching Three.js `(worldX = lx*cos(rotY) + lz*sin(rotY), worldZ = -lx*sin(rotY) + lz*cos(rotY))`.
 */
export function localPolyToGeoRing(
  points: Array<[number, number]>,
  centerLng: number,
  centerLat: number,
  rotY: number
): Array<[number, number]> {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((centerLat * Math.PI) / 180);
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  const ring: Array<[number, number]> = points.map(([lx, lz]) => {
    const wx = lx * cosR + lz * sinR; // East meters
    const wz = -lx * sinR + lz * cosR; // South meters (-North)
    return [centerLng + wx / mPerDegLng, centerLat - wz / mPerDegLat];
  });
  if (ring.length > 0) ring.push(ring[0]);
  return ring;
}

export function buildInterventionsFootprintsGeoJSON(
  interventions: RealPlacedIntervention[],
  roads: RoadLike[],
  buildings: RealDistrictBuilding[],
  styleByType: Record<InterventionType, { color: string }>
) {
  const features: Array<{
    type: 'Feature';
    properties: {
      id: string;
      type: InterventionType;
      role: 'plaza' | 'building' | 'accent';
      color: string;
      fillOpacity: number;
      lineWidth: number;
    };
    geometry: { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
  }> = [];

  for (const inv of interventions) {
    const rotY = computeStreetAlignmentRotY(inv.lng, inv.lat, roads, buildings);
    const spec = getInterventionFootprintSpec(inv.type);
    const baseColor = styleByType[inv.type]?.color || '#14b8a6';

    for (const part of spec.parts) {
      features.push({
        type: 'Feature',
        properties: {
          id: inv.id,
          type: inv.type,
          role: part.role,
          color: part.role === 'accent' && inv.type === 'school' ? '#22c55e' : baseColor,
          fillOpacity: part.role === 'plaza' ? 0.16 : part.role === 'building' ? 0.44 : 0.62,
          lineWidth: part.role === 'plaza' ? 1.8 : 2.6,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [localPolyToGeoRing(part.points, inv.lng, inv.lat, rotY)],
        },
      });
    }
  }

  return { type: 'FeatureCollection' as const, features };
}
