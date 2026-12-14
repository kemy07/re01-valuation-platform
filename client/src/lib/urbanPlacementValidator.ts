import type {
  InterventionType,
  RealDistrictBuilding,
  RealPlacedIntervention,
} from '../components/RealDistrict3DMap.tsx';
import {
  computeStreetAlignmentRotY,
  getInterventionFootprintSpec,
  localPolyToGeoRing,
} from './urbanFootprints.ts';

export interface RoadSegmentItem {
  name: string | null;
  highway: string;
  coords: Array<[number, number]>;
}

export interface RoadClassSpec {
  /** Half asphalt width + mandatory sidewalk/setback buffer in meters */
  halfClearanceM: number;
  /** Nominal full street width (building-line to building-line) for Law 119/2008 */
  streetWidthM: number;
  arabicLabel: string;
  isArterial: boolean;
}

export interface Law119HeightCheck {
  compliant: boolean;
  requestedFloors: number;
  legalMaxFloors: number;
  streetWidthM: number;
  streetName: string | null;
  streetLabel: string;
  message: string;
}

export interface PlacementValidationResult {
  valid: boolean;
  conflictType: 'none' | 'road' | 'sidewalk' | 'building' | 'intervention';
  reason: string;
  nearestRoadDistM: number | null;
  requiredRoadClearanceM: number | null;
  conflictObjectName: string | null;
  snappedLng: number;
  snappedLat: number;
  snappedToCorridor: boolean;
  rotY: number;
  footprintRing: Array<[number, number]>;
  law119?: Law119HeightCheck;
}

export interface BuildableVoidPlot {
  id: string;
  lng: number;
  lat: number;
  clearanceM: number;
  streetWidthM: number;
  legalMaxFloors: number;
  nearbyBuildings: number;
  ring: Array<[number, number]>;
}

export interface OptimalSiteRecommendation {
  lng: number;
  lat: number;
  score: number;
  servedBuildings: number;
  streetWidthM: number;
  legalMaxFloors: number;
  reason: string;
}

export function getRoadClassSpec(highway: string): RoadClassSpec {
  const h = (highway || 'residential').toLowerCase();
  if (h === 'motorway' || h === 'motorway_link' || h === 'trunk' || h === 'trunk_link') {
    return { halfClearanceM: 15.0, streetWidthM: 30, arabicLabel: 'محور مروري رئيسي ورصيفه', isArterial: true };
  }
  if (h === 'primary' || h === 'primary_link') {
    return { halfClearanceM: 13.0, streetWidthM: 24, arabicLabel: 'طريق رئيسي ورصيفه', isArterial: true };
  }
  if (h === 'secondary' || h === 'secondary_link') {
    return { halfClearanceM: 10.2, streetWidthM: 18, arabicLabel: 'شارع ثانوي ورصيفه', isArterial: true };
  }
  if (h === 'tertiary' || h === 'tertiary_link') {
    return { halfClearanceM: 8.5, streetWidthM: 14, arabicLabel: 'شارع تجميعي ورصيفه', isArterial: false };
  }
  if (h === 'service' || h === 'footway' || h === 'pedestrian' || h === 'path' || h === 'cycleway') {
    return { halfClearanceM: 4.2, streetWidthM: 6, arabicLabel: 'رصيف وممر مشاة / خدمات', isArterial: false };
  }
  return { halfClearanceM: 6.5, streetWidthM: 10, arabicLabel: 'شارع سكني ورصيفه', isArterial: false };
}

function pointToSegmentDistM(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { distM: number; closestX: number; closestZ: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) {
    return { distM: Math.hypot(px - ax, pz - az), closestX: ax, closestZ: az };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return { distM: Math.hypot(px - cx, pz - cz), closestX: cx, closestZ: cz };
}

function pointInRing(lng: number, lat: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy);
}

/**
 * Computes Egyptian Building Law 119 of 2008 height limit (Height <= 1.5 * Street Width)
 * based on the nearest real OSM street to `(lng, lat)`.
 */
export function checkBuildingLaw119Height(
  lng: number,
  lat: number,
  requestedFloors: number,
  roads: RoadSegmentItem[]
): Law119HeightCheck {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);

  let nearestDist = Infinity;
  let nearestRoad: RoadSegmentItem | null = null;

  for (const r of roads) {
    if (!r.coords || r.coords.length < 2) continue;
    for (let i = 0; i < r.coords.length - 1; i++) {
      const ax = (r.coords[i][0] - lng) * mPerDegLng;
      const az = -(r.coords[i][1] - lat) * mPerDegLat;
      const bx = (r.coords[i + 1][0] - lng) * mPerDegLng;
      const bz = -(r.coords[i + 1][1] - lat) * mPerDegLat;
      const d = pointToSegmentDistM(0, 0, ax, az, bx, bz).distM;
      if (d < nearestDist) {
        nearestDist = d;
        nearestRoad = r;
      }
    }
  }

  const spec = getRoadClassSpec(nearestRoad?.highway || 'residential');
  // Law 119/2008: Max Height = 1.5 x Street Width (3.2m per floor; arterial axes capped at 14 floors unless special permit)
  const legalMaxFloors = Math.max(4, Math.min(14, Math.floor((spec.streetWidthM * 1.5) / 3.2)));
  const compliant = requestedFloors <= legalMaxFloors;
  const streetTitle = nearestRoad?.name ? `«${nearestRoad.name}»` : spec.arabicLabel;

  const message = compliant
    ? `متوافق مع قانون البناء الموحد 119 لسنة 2008 (${requestedFloors} دور ≤ الحد الأقصى ${legalMaxFloors} دور على شارع بعرض ${spec.streetWidthM}م).`
    : `مخالف لقانون البناء 119/2008 (الارتفاع ≤ 1.5 × عرض الشارع): المطلوب ${requestedFloors} دور يتجاوز الحد القانوني (${legalMaxFloors} دور) على ${streetTitle} بعرض ${spec.streetWidthM}م.`;

  return {
    compliant,
    requestedFloors,
    legalMaxFloors,
    streetWidthM: spec.streetWidthM,
    streetName: nearestRoad?.name || null,
    streetLabel: spec.arabicLabel,
    message,
  };
}

/**
 * Real-Time GIS Site Clearance Validator:
 *  1) Checks every vertex & edge midpoint of the rotated architectural footprint against REAL OSM Roads & Sidewalks
 *  2) Checks exact Polygon Collision + 2.5m setback against all existing OSM building footprints
 *  3) Checks clearance against previously placed interventions
 *  4) Applies Smart Elevated Corridor Exception for Monorail (`transit`) on arterial roads
 */
export function validateInterventionPlacement(params: {
  type: InterventionType;
  lng: number;
  lat: number;
  floors?: number;
  roads: RoadSegmentItem[];
  buildings: RealDistrictBuilding[];
  existingInterventions: RealPlacedIntervention[];
  ignoreInterventionId?: string | null;
}): PlacementValidationResult {
  const { type, lng, lat, floors, roads, buildings, existingInterventions, ignoreInterventionId } = params;
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);

  const spec = getInterventionFootprintSpec(type);
  const rotY = computeStreetAlignmentRotY(lng, lat, roads, buildings);

  // Use the primary structural footprint (building part, slightly buffered) so plazas can meet sidewalks cleanly without sitting on asphalt
  const structuralPart = spec.parts.find((p) => p.role === 'building') || spec.parts[0];
  const plazaPart = spec.parts.find((p) => p.role === 'plaza') || structuralPart;

  // Build world-metric sample points along the structural footprint perimeter + center
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const structuralGeoRing = localPolyToGeoRing(structuralPart.points, lng, lat, rotY);
  const plazaGeoRing = localPolyToGeoRing(plazaPart.points, lng, lat, rotY);

  const sampleWorldPts: Array<[number, number]> = [[0, 0]];
  const localPts = structuralPart.points;
  for (let i = 0; i < localPts.length; i++) {
    const [lx1, lz1] = localPts[i];
    const [lx2, lz2] = localPts[(i + 1) % localPts.length];
    const wx1 = lx1 * cosR + lz1 * sinR;
    const wz1 = -lx1 * sinR + lz1 * cosR;
    const wx2 = lx2 * cosR + lz2 * sinR;
    const wz2 = -lx2 * sinR + lz2 * cosR;
    sampleWorldPts.push([wx1, wz1], [(wx1 + wx2) / 2, (wz1 + wz2) / 2]);
  }

  let bestRoadDist = Infinity;
  let violatedRoad: {
    distM: number;
    reqM: number;
    roadName: string | null;
    spec: RoadClassSpec;
    closestX: number;
    closestZ: number;
  } | null = null;
  let nearestArterialSnap: { distM: number; closestX: number; closestZ: number } | null = null;

  // 1. OSM Road & Sidewalk Right-of-Way Check
  for (const r of roads) {
    if (!r.coords || r.coords.length < 2) continue;
    const rSpec = getRoadClassSpec(r.highway);
    for (let i = 0; i < r.coords.length - 1; i++) {
      const ax = (r.coords[i][0] - lng) * mPerDegLng;
      const az = -(r.coords[i][1] - lat) * mPerDegLat;
      const bx = (r.coords[i + 1][0] - lng) * mPerDegLng;
      const bz = -(r.coords[i + 1][1] - lat) * mPerDegLat;

      // Fast bounding rejection (>75m away)
      if (Math.min(Math.abs(ax), Math.abs(bx)) > 75 && ax * bx > 0) continue;
      if (Math.min(Math.abs(az), Math.abs(bz)) > 75 && az * bz > 0) continue;

      const centerHit = pointToSegmentDistM(0, 0, ax, az, bx, bz);
      if (centerHit.distM < bestRoadDist) bestRoadDist = centerHit.distM;

      if (type === 'transit' && rSpec.isArterial && centerHit.distM <= 28) {
        if (!nearestArterialSnap || centerHit.distM < nearestArterialSnap.distM) {
          nearestArterialSnap = centerHit;
        }
      }

      // Monorail elevated guideway is allowed ON arterial/major corridors, only restricted on narrow footpaths/residential sidewalks
      if (type === 'transit' && rSpec.isArterial) continue;

      // Check every perimeter point & center of the structural footprint against the road + sidewalk buffer
      for (const [px, pz] of sampleWorldPts) {
        const hit = pointToSegmentDistM(px, pz, ax, az, bx, bz);
        if (hit.distM < rSpec.halfClearanceM) {
          if (!violatedRoad || hit.distM - rSpec.halfClearanceM < violatedRoad.distM - violatedRoad.reqM) {
            violatedRoad = {
              distM: hit.distM,
              reqM: rSpec.halfClearanceM,
              roadName: r.name,
              spec: rSpec,
              closestX: hit.closestX,
              closestZ: hit.closestZ,
            };
          }
        }
      }
    }
  }

  // Compute snapped coordinates for elevated transit on arterial axis
  const snappedToCorridor = Boolean(type === 'transit' && nearestArterialSnap);
  const snappedLng =
    snappedToCorridor && nearestArterialSnap
      ? lng + nearestArterialSnap.closestX / mPerDegLng
      : lng;
  const snappedLat =
    snappedToCorridor && nearestArterialSnap
      ? lat - nearestArterialSnap.closestZ / mPerDegLat
      : lat;

  const law119 =
    type === 'tower'
      ? checkBuildingLaw119Height(snappedLng, snappedLat, floors || 14, roads)
      : undefined;

  if (violatedRoad) {
    const isFootway = violatedRoad.spec.halfClearanceM <= 4.5;
    const roadTitle = violatedRoad.roadName ? `«${violatedRoad.roadName}» (${violatedRoad.spec.arabicLabel})` : violatedRoad.spec.arabicLabel;
    return {
      valid: false,
      conflictType: isFootway ? 'sidewalk' : 'road',
      reason: `ممنوع البناء هنا: البصمة تتعدى على حرم ${roadTitle} (المسافة ${violatedRoad.distM.toFixed(1)}م والحد الأدنى لحرم الطريق والرصيف ${violatedRoad.reqM.toFixed(1)}م).`,
      nearestRoadDistM: Number(violatedRoad.distM.toFixed(1)),
      requiredRoadClearanceM: violatedRoad.reqM,
      conflictObjectName: violatedRoad.roadName || violatedRoad.spec.arabicLabel,
      snappedLng: lng,
      snappedLat: lat,
      snappedToCorridor: false,
      rotY,
      footprintRing: plazaGeoRing,
      law119,
    };
  }

  // 2. Existing OSM Building Footprint Collision Check (+2.5m Setback)
  const checkLng = snappedLng;
  const checkLat = snappedLat;
  const checkGeoRing = snappedToCorridor
    ? localPolyToGeoRing(structuralPart.points, checkLng, checkLat, rotY)
    : structuralGeoRing;

  for (const b of buildings) {
    const dx = (b.center[0] - checkLng) * mPerDegLng;
    const dz = -(b.center[1] - checkLat) * mPerDegLat;
    const bSpan = Math.sqrt(Math.max(100, b.footprint_m2 || 260));
    const maxReach = spec.clearanceRadiusM + bSpan * 0.9 + 8;
    if (Math.hypot(dx, dz) > maxReach) continue;

    // 2a. Center or any footprint vertex falls inside existing building polygon
    let overlaps = pointInRing(checkLng, checkLat, b.ring);
    if (!overlaps) {
      for (const [vx, vy] of checkGeoRing) {
        if (pointInRing(vx, vy, b.ring)) {
          overlaps = true;
          break;
        }
      }
    }
    // 2b. Any existing building vertex falls inside our new structural footprint
    if (!overlaps) {
      for (const [bx, by] of b.ring) {
        if (pointInRing(bx, by, checkGeoRing)) {
          overlaps = true;
          break;
        }
      }
    }
    // 2c. Edge-edge intersection OR violation of 2.5m legal building setback
    if (!overlaps) {
      outer: for (let i = 0; i < checkGeoRing.length - 1; i++) {
        const [a1, a2] = checkGeoRing[i];
        const [b1, b2] = checkGeoRing[i + 1];
        for (let j = 0; j < b.ring.length - 1; j++) {
          const [c1, c2] = b.ring[j];
          const [d1, d2] = b.ring[j + 1];
          if (segmentsIntersect(a1, a2, b1, b2, c1, c2, d1, d2)) {
            overlaps = true;
            break outer;
          }
          // Minimum 2.5m setback distance between structural edges
          const dSetback = pointToSegmentDistM(
            (a1 - checkLng) * mPerDegLng,
            -(a2 - checkLat) * mPerDegLat,
            (c1 - checkLng) * mPerDegLng,
            -(c2 - checkLat) * mPerDegLat,
            (d1 - checkLng) * mPerDegLng,
            -(d2 - checkLat) * mPerDegLat
          ).distM;
          if (dSetback < 2.5) {
            overlaps = true;
            break outer;
          }
        }
      }
    }

    if (overlaps) {
      return {
        valid: false,
        conflictType: 'building',
        reason: `ممنوع البناء هنا: البصمة تتداخل مع مبنى قائم بالفعل «${b.name}» أو تخالف مسافة الارتداد الجانبي (2.5م).`,
        nearestRoadDistM: Number.isFinite(bestRoadDist) ? Number(bestRoadDist.toFixed(1)) : null,
        requiredRoadClearanceM: null,
        conflictObjectName: b.name,
        snappedLng: lng,
        snappedLat: lat,
        snappedToCorridor: false,
        rotY,
        footprintRing: plazaGeoRing,
        law119,
      };
    }
  }

  // 3. Previously Placed Interventions Collision Check
  for (const inv of existingInterventions) {
    if (ignoreInterventionId && inv.id === ignoreInterventionId) continue;
    const otherSpec = getInterventionFootprintSpec(inv.type);
    const distM = Math.hypot((inv.lng - checkLng) * mPerDegLng, -(inv.lat - checkLat) * mPerDegLat);
    const minSeparation = (spec.clearanceRadiusM + otherSpec.clearanceRadiusM) * 0.72;
    if (distM < minSeparation) {
      return {
        valid: false,
        conflictType: 'intervention',
        reason: `ممنوع التداخل: الموقع قريب جدًا (${Math.round(distM)}م) من «${inv.label}» المُضاف مسبقًا (الحد الأدنى ${Math.round(minSeparation)}م).`,
        nearestRoadDistM: Number.isFinite(bestRoadDist) ? Number(bestRoadDist.toFixed(1)) : null,
        requiredRoadClearanceM: null,
        conflictObjectName: inv.label,
        snappedLng: lng,
        snappedLat: lat,
        snappedToCorridor: false,
        rotY,
        footprintRing: plazaGeoRing,
        law119,
      };
    }
  }

  return {
    valid: true,
    conflictType: 'none',
    reason: snappedToCorridor
      ? 'موقع صالح (محطة مونوريل علوية بمحاذاة المحور المروري — بدون تعارض مع المباني القائمة).'
      : 'موقع فضاء قانوني صالح للبناء (خالٍ من الطرق والأرصفة والمباني القائمة).',
    nearestRoadDistM: Number.isFinite(bestRoadDist) ? Number(bestRoadDist.toFixed(1)) : null,
    requiredRoadClearanceM: null,
    conflictObjectName: null,
    snappedLng: checkLng,
    snappedLat: checkLat,
    snappedToCorridor,
    rotY,
    footprintRing: snappedToCorridor
      ? localPolyToGeoRing(plazaPart.points, checkLng, checkLat, rotY)
      : plazaGeoRing,
    law119,
  };
}

/**
 * Smart Auto-Snap: spirals outward from a rejected coordinate to locate the closest 100% legal buildable plot.
 */
export function findNearestBuildablePlot(params: {
  type: InterventionType;
  lng: number;
  lat: number;
  floors?: number;
  roads: RoadSegmentItem[];
  buildings: RealDistrictBuilding[];
  existingInterventions: RealPlacedIntervention[];
  ignoreInterventionId?: string | null;
}): { lng: number; lat: number; shiftDistM: number; validation: PlacementValidationResult } | null {
  const { lng, lat } = params;
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);

  const radii = [12, 20, 30, 42, 56, 74, 96, 124, 156, 195];
  for (const r of radii) {
    const steps = r <= 30 ? 12 : 16;
    for (let s = 0; s < steps; s++) {
      const ang = (s / steps) * Math.PI * 2;
      const candLng = lng + (Math.cos(ang) * r) / mPerDegLng;
      const candLat = lat + (Math.sin(ang) * r) / mPerDegLat;
      const check = validateInterventionPlacement({
        ...params,
        lng: candLng,
        lat: candLat,
      });
      if (check.valid) {
        return {
          lng: check.snappedLng,
          lat: check.snappedLat,
          shiftDistM: Math.round(r),
          validation: check,
        };
      }
    }
  }
  return null;
}

/**
 * Scans the active sector for legal vacant buildable plots (clear of roads, sidewalks & buildings)
 * for both the GIS "Buildable Voids Overlay" and the AI Optimal Site Recommender.
 */
export function scanBuildableVoidPlots(params: {
  center: [number, number];
  roads: RoadSegmentItem[];
  buildings: RealDistrictBuilding[];
  existingInterventions: RealPlacedIntervention[];
  testType?: InterventionType;
}): BuildableVoidPlot[] {
  const { center, roads, buildings, existingInterventions, testType = 'school' } = params;
  const [cLng, cLat] = center;
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((cLat * Math.PI) / 180);

  const results: BuildableVoidPlot[] = [];
  const stepM = 48;
  const halfSpanM = 310;

  let idx = 0;
  for (let gx = -halfSpanM; gx <= halfSpanM; gx += stepM) {
    for (let gz = -halfSpanM; gz <= halfSpanM; gz += stepM) {
      const candLng = cLng + gx / mPerDegLng;
      const candLat = cLat + gz / mPerDegLat;

      const check = validateInterventionPlacement({
        type: testType,
        lng: candLng,
        lat: candLat,
        roads,
        buildings,
        existingInterventions,
      });

      if (!check.valid) continue;

      // Require being near the active urban fabric (at least 1 building within 260m)
      let nearbyBuildings = 0;
      for (const b of buildings) {
        const d = Math.hypot((b.center[0] - candLng) * mPerDegLng, (b.center[1] - candLat) * mPerDegLat);
        if (d <= 280) nearbyBuildings++;
      }
      if (nearbyBuildings < 2) continue;

      const law = checkBuildingLaw119Height(candLng, candLat, 5, roads);
      const boxRing = localPolyToGeoRing(
        [
          [-16, -13],
          [16, -13],
          [16, 13],
          [-16, 13],
        ],
        candLng,
        candLat,
        check.rotY
      );

      results.push({
        id: `VOID-${++idx}`,
        lng: candLng,
        lat: candLat,
        clearanceM: check.nearestRoadDistM ?? 20,
        streetWidthM: law.streetWidthM,
        legalMaxFloors: law.legalMaxFloors,
        nearbyBuildings,
        ring: boxRing,
      });
    }
  }

  // Sort by highest urban service reach & cap to top 32 crisp non-cluttered buildable plots
  results.sort((a, b) => b.nearbyBuildings - a.nearbyBuildings);
  return results.slice(0, 32);
}

/**
 * AI Optimal Site Recommender:
 * Evaluates legal buildable plots to maximize residential/commercial uplift while respecting
 * road clearance, Building Law 119/2008 height rules, and minimizing 3D view blocking.
 */
export function recommendOptimalSite(params: {
  type: InterventionType;
  floors?: number;
  center: [number, number];
  roads: RoadSegmentItem[];
  buildings: RealDistrictBuilding[];
  existingInterventions: RealPlacedIntervention[];
}): OptimalSiteRecommendation | null {
  const { type, floors = 14, center, roads, buildings, existingInterventions } = params;
  const plots = scanBuildableVoidPlots({
    center,
    roads,
    buildings,
    existingInterventions,
    testType: type,
  });

  if (plots.length === 0) return null;

  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((center[1] * Math.PI) / 180);

  let best: OptimalSiteRecommendation | null = null;

  for (const p of plots) {
    let served = 0;
    let tooCloseNoise = 0;
    let potentialBlocked = 0;

    for (const b of buildings) {
      if (b.is_civic || b.usage === 'خدمي') continue;
      const d = Math.hypot((b.center[0] - p.lng) * mPerDegLng, (b.center[1] - p.lat) * mPerDegLat);
      if (d <= 420) served++;
      if ((type === 'mall' || type === 'university' || type === 'transit') && d < 55) {
        tooCloseNoise++;
      }
      if (type === 'tower' && d < 75 && b.floors < floors) {
        potentialBlocked++;
      }
    }

    // Score formula (0 - 100)
    let score = Math.min(55, served * 1.4);
    // Wider road bonus for malls, universities, towers, and transit
    if (type === 'mall' || type === 'university' || type === 'tower' || type === 'transit') {
      score += Math.min(25, p.streetWidthM * 0.9);
    } else {
      score += 18;
    }
    // Law 119/2008 compliance bonus for towers
    if (type === 'tower') {
      score += floors <= p.legalMaxFloors ? 15 : -12;
      score -= potentialBlocked * 5.5;
    }
    // Penalize micro-proximity traffic noise on residential villas
    score -= tooCloseNoise * 4.5;

    // Anti-clustering bonus away from existing interventions
    for (const inv of existingInterventions) {
      const dInv = Math.hypot((inv.lng - p.lng) * mPerDegLng, (inv.lat - p.lat) * mPerDegLat);
      if (dInv < 110) score -= 12;
    }

    const clamped = Math.max(35, Math.min(99, Math.round(score)));
    if (!best || clamped > best.score) {
      const reason =
        type === 'tower'
          ? `أفضل قطعة فضاء قانونية للبرج (تقييم AI: ${clamped}/100) — تخدم ${served} مبنى مجاور مع أقل حجب رؤية ممكن على شارع بعرض ${p.streetWidthM}م (الحد القانوني ${p.legalMaxFloors} دور).`
          : `أفضل موقع مقترح بالذكاء الاصطناعي (تقييم ${clamped}/100) — قطعة فضاء خالية تمامًا من الطرق والأرصفة تخدم ${served} مبنى مجاور دون ضوضاء ملاصقة.`;

      best = {
        lng: p.lng,
        lat: p.lat,
        score: clamped,
        servedBuildings: served,
        streetWidthM: p.streetWidthM,
        legalMaxFloors: p.legalMaxFloors,
        reason,
      };
    }
  }

  return best;
}
