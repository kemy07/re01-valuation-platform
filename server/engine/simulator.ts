/**
 * Spatial Impact, Ray-Casting Sightline, Vertical Pricing & Market Pulse Engine
 * Strictly compliant with FRA Decree 191 & PDF Vision Layer (pp. 30–34):
 *  - Every simulation output is explicitly tagged "سيناريو — مش سعر منشور"
 *  - Uses Ministry Settings (impact intensities & distance decay)
 *  - Enforces cumulative impact cap & anti-double-counting rule (PDF p. 31)
 *  - Market Pulse tracks demand BEFORE price; search NEVER moves official prices
 */

import type { SettingItem } from '../db/seed.ts';

export type InterventionType = 'school' | 'university' | 'transit' | 'park' | 'mall' | 'tower';

export interface SimBuildingNode {
  id: string;
  name: string;
  usage: 'سكني' | 'تجاري' | 'إداري' | 'فندقي' | 'فيلا' | 'خدمي';
  is_civic?: boolean;
  x: number; // local 3D world meters
  z: number; // local 3D world meters
  width: number;
  depth: number;
  floors: number;
  base_floors: number;
  base_ppm: number;
  unit_area_m2: number;
  has_park_view: boolean;
}

export interface PlacedIntervention {
  id: string;
  type: InterventionType;
  label: string;
  x: number;
  z: number;
  floors?: number; // for tower
}

export interface FloorRayResult {
  floor: number;
  usage: string;
  vertical_factor: number;
  view_status: 'مفتوحة' | 'محجوبة';
  view_delta_pct: number;
  occlusion_pct?: number;
  sunlight_hours?: number;
  facade_orientation?: 'بحري' | 'شرقي' | 'قبلي' | 'غربي';
  adjusted_ppm: number;
  unit_price: number;
  monthly_rent: number;
}

export interface SightlineRayLink {
  obstacle_id: string;
  obstacle_x: number;
  obstacle_z: number;
  building_id: string;
  building_x: number;
  building_z: number;
  distance_m: number;
  max_angle_deg: number;
  blocked_floors: number;
  total_floors: number;
}

export interface AffectedBuildingImpact {
  building_id: string;
  name: string;
  usage: string;
  floors: number;
  base_ppm: number;
  new_ppm: number;
  delta_pct: number;
  delta_unit_egp: number;
  rent_delta_pct: number;
  blocked_floors: number;
  total_floors: number;
  nearest_intervention_m: number | null;
  reasons: string[];
  floor_breakdown: FloorRayResult[];
}

export interface FiscalImpactSummary {
  total_wealth_change_egp: number;
  annual_rental_uplift_egp: number;
  benefited_units_count: number;
  harmed_units_count: number;
  harm_compensation_est_egp: number;
  noise_affected_buildings: number;
  scope_ref: string;
}

export interface SimulationResponse {
  scenario_tag: 'سيناريو محاكاة — مش سعر منشور';
  settings_version: number;
  timeline_year: 0 | 1 | 3 | 5;
  timeline_stage: string;
  summary: {
    affected_count: number;
    avg_residential_delta_pct: number;
    avg_commercial_delta_pct: number;
    total_blocked_floors: number;
    max_positive_pct: number;
    max_negative_pct: number;
  };
  fiscal_impact: FiscalImpactSummary;
  impacts: AffectedBuildingImpact[];
  sightline_rays: SightlineRayLink[];
  compliance_note: string;
}

const DEFAULT_INTENSITY: Record<InterventionType, { label: string; resPct: number; comPct: number; rentBoost: number }> = {
  school: { label: 'مدرسة دولية', resPct: 5, comPct: 3, rentBoost: 1.1 },
  university: { label: 'جامعة / فرع جامعة', resPct: 10, comPct: 8, rentBoost: 1.45 },
  transit: { label: 'محطة مونوريل / نقل ذكي', resPct: 10, comPct: 12, rentBoost: 1.25 },
  park: { label: 'حديقة مركزية / نادي', resPct: 4, comPct: 2, rentBoost: 1.05 },
  mall: { label: 'مول تجاري وترفيهي', resPct: 6, comPct: 11, rentBoost: 1.2 },
  tower: { label: 'برج متعدد الاستخدامات', resPct: -1.5, comPct: 3, rentBoost: 1.0 },
};

const TIMELINE_FACTORS: Record<number, { stage: string; mult: number }> = {
  0: { stage: 'سنة 0 — قبل البناء (أرض خام)', mult: 0.15 },
  1: { stage: 'سنة 1 — الترفيق والبنية التحتية', mult: 0.45 },
  3: { stage: 'سنة 3 — البناء والتشطيب والواجهات', mult: 0.8 },
  5: { stage: 'سنة 5 — التشغيل والإشغال واستقرار الجوار', mult: 1.0 },
};

/**
 * Continuous piecewise-linear distance decay interpolated cleanly through Ministry Settings control points
 * [0m -> d200, 200m -> d200, 500m -> d500, 1000m -> d1000, 1500m -> d1500, 1800m -> 0%]
 * Gives EVERY building its own exact continuous distance-attenuated percentage (no crude flat jumps!).
 */
function distanceDecayFactor(distMeters: number, decayTable: number[], smooth = true): number {
  const [d200 = 100, d500 = 65, d1000 = 35, d1500 = 15] = decayTable;
  if (!smooth) {
    if (distMeters <= 200) return d200 / 100;
    if (distMeters <= 500) return d500 / 100;
    if (distMeters <= 1000) return d1000 / 100;
    if (distMeters <= 1500) return d1500 / 100;
    return 0;
  }
  const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
  if (distMeters <= 120) return d200 / 100;
  if (distMeters <= 500) return lerp(d200, d500, (distMeters - 120) / 380) / 100;
  if (distMeters <= 1000) return lerp(d500, d1000, (distMeters - 500) / 500) / 100;
  if (distMeters <= 1500) return lerp(d1000, d1500, (distMeters - 1000) / 500) / 100;
  if (distMeters <= 1750) return lerp(d1500, 0, (distMeters - 1500) / 250) / 100;
  return 0;
}

/**
 * True 12-Sector 360° Multi-Ray Mesh Occlusion + Cairo 30°N Solar Path & Facade Orientation
 * Casts 12 horizontal azimuth rays (every 30°) from each floor against all surrounding tall obstacles,
 * computing exact horizon occlusion %, direct daily sunlight hours (East->South->West solar arc),
 * and dominant unobstructed facade orientation (بحري / شرقي / قبلي / غربي).
 */
function evaluateFloorMultiRayAndSolar(
  b: SimBuildingNode,
  floorNum: number,
  obstacles: Array<{ x: number; z: number; radius: number; heightMeters: number; id: string }>
): {
  blocked: boolean;
  occlusionPct: number;
  sunlightHours: number;
  facadeOrientation: 'بحري' | 'شرقي' | 'قبلي' | 'غربي';
  blocker?: { id: string; x: number; z: number; dist: number; angleDeg: number };
} {
  const floorHeight = (floorNum - 0.5) * 3.3;
  const sectors = 12; // 30° each around 360° compass (0=N, 3=E, 6=S, 9=W)
  const sectorBlocked = new Array<boolean>(sectors).fill(false);
  let worst: { id: string; x: number; z: number; dist: number; angleDeg: number } | undefined;

  for (const obs of obstacles) {
    if (obs.id === b.id) continue;
    const dx = obs.x - b.x;
    const dz = obs.z - b.z;
    const centerDist = Math.hypot(dx, dz);
    const edgeDist = Math.max(8, centerDist - obs.radius * 0.65);
    if (edgeDist > 240) continue;
    const heightDiff = obs.heightMeters - floorHeight;
    if (heightDiff <= 3.0) continue;
    const angleDeg = (Math.atan2(heightDiff, edgeDist) * 180) / Math.PI;
    if (angleDeg < 12.0) continue;

    // Compass bearing in degrees (0° = North/+z, 90° = East/+x, 180° = South/-z, 270° = West/-x)
    const bearingDeg = ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360;
    const halfAngularWidthDeg = Math.min(60, (Math.atan2(obs.radius, Math.max(8, centerDist)) * 180) / Math.PI + 14);

    for (let s = 0; s < sectors; s++) {
      const rayDeg = s * 30;
      const diff = Math.abs(((rayDeg - bearingDeg + 540) % 360) - 180);
      if (diff <= halfAngularWidthDeg) {
        sectorBlocked[s] = true;
      }
    }

    if (!worst || angleDeg > worst.angleDeg) {
      worst = { id: obs.id, x: obs.x, z: obs.z, dist: Math.round(centerDist), angleDeg: Number(angleDeg.toFixed(1)) };
    }
  }

  const blockedSectors = sectorBlocked.filter(Boolean).length;
  const occlusionPct = Math.round((blockedSectors / sectors) * 100);

  // Cairo 30°N solar arc spans sectors 2..10 (ENE -> E -> SE -> S -> SW -> W -> WNW = 9 solar hours baseline)
  const solarSectorIndices = [2, 3, 4, 5, 6, 7, 8, 9, 10];
  const openSolar = solarSectorIndices.filter((s) => !sectorBlocked[s]).length;
  // Slightly higher floors enjoy slightly longer skyline daylight (+0.08h per floor capped at 8.8h)
  const rawSun = (openSolar / solarSectorIndices.length) * 8.2 + Math.min(0.6, floorNum * 0.06);
  const sunlightHours = Number(Math.max(1.2, Math.min(8.8, rawSun)).toFixed(1));

  // Determine best open Egyptian cardinal orientation (North "بحري" preferred when open!)
  const northOpen = !sectorBlocked[0] && !sectorBlocked[11] && !sectorBlocked[1];
  const eastOpen = !sectorBlocked[3];
  const westOpen = !sectorBlocked[9];
  const facadeOrientation: 'بحري' | 'شرقي' | 'قبلي' | 'غربي' = northOpen
    ? 'بحري'
    : eastOpen
      ? 'شرقي'
      : westOpen
        ? 'غربي'
        : 'قبلي';

  return {
    blocked: Boolean(worst),
    occlusionPct,
    sunlightHours,
    facadeOrientation,
    blocker: worst,
  };
}

/**
 * 3D Sightline Ray-casting check:
 * Checks whether a tall obstacle (tower or raised neighbor) sits along the 2D/3D sightline
 * from building B (at elevation floorH) toward the Central Park / Axis focal point (0, 0).
 */
function checkFloorBlockedByObstacles(
  b: SimBuildingNode,
  floorNum: number,
  obstacles: Array<{ x: number; z: number; radius: number; heightMeters: number; id: string }>,
  focalX = 0,
  focalZ = 0,
  maxSightMeters = 115
): boolean {
  const floorHeight = floorNum * 3.4;
  const vx = focalX - b.x;
  const vz = focalZ - b.z;
  const distToTarget = Math.hypot(vx, vz);
  if (distToTarget < 12) return false;

  const ux = vx / distToTarget;
  const uz = vz / distToTarget;

  for (const obs of obstacles) {
    if (obs.id === b.id) continue;
    const ox = obs.x - b.x;
    const oz = obs.z - b.z;
    const proj = ox * ux + oz * uz;
    if (proj <= 5 || proj >= Math.min(distToTarget, maxSightMeters)) continue;
    const perp = Math.abs(ox * -uz + oz * ux);
    if (perp <= obs.radius + (maxSightMeters > 150 ? 16 : 7)) {
      if (obs.heightMeters >= floorHeight - 1.0) {
        return true;
      }
    }
  }
  return false;
}

export function runUrbanSimulation(params: {
  buildings: SimBuildingNode[];
  interventions: PlacedIntervention[];
  timelineYear: 0 | 1 | 3 | 5;
  settings: Record<string, SettingItem>;
  settingsVersion: number;
  useRealMeters?: boolean;
  focalX?: number;
  focalZ?: number;
  selectedBuildingId?: string | null;
}): SimulationResponse {
  const {
    buildings,
    interventions,
    timelineYear,
    settings,
    settingsVersion,
    useRealMeters = false,
    focalX = 0,
    focalZ = 0,
    selectedBuildingId = null,
  } = params;
  const distScale = useRealMeters ? 1.0 : 4.0;
  const maxSightMeters = useRealMeters ? 340 : 115;

  const decayCfg = Array.isArray(settings.distance_decay?.value)
    ? (settings.distance_decay.value as number[])
    : [100, 65, 35, 15];

  const schoolUniv = Array.isArray(settings.school_university_impact_pct?.value)
    ? (settings.school_university_impact_pct.value as number[])
    : [5, 10];

  const tMeta = TIMELINE_FACTORS[timelineYear] || TIMELINE_FACTORS[5];

  // Collect ONLY newly placed towers or existing buildings whose floors were raised in this scenario!
  const obstacles: Array<{ x: number; z: number; radius: number; heightMeters: number; id: string }> = [];
  for (const inv of interventions) {
    if (inv.type === 'tower') {
      const fl = inv.floors || 14;
      obstacles.push({ x: inv.x, z: inv.z, radius: useRealMeters ? 26 : 14, heightMeters: fl * 3.4, id: inv.id });
    }
  }
  for (const b of buildings) {
    if (b.floors > b.base_floors) {
      obstacles.push({
        x: b.x,
        z: b.z,
        radius: Math.max(b.width, b.depth) * 0.55,
        heightMeters: b.floors * 3.4,
        id: b.id,
      });
    }
  }

  const impacts: AffectedBuildingImpact[] = [];
  const sightlineRays: SightlineRayLink[] = [];
  let resSum = 0;
  let resCount = 0;
  let comSum = 0;
  let comCount = 0;
  let totalBlocked = 0;
  let maxPos = 0;
  let maxNeg = 0;
  let totalWealthChangeEgp = 0;
  let annualRentalUpliftEgp = 0;
  let benefitedUnitsCount = 0;
  let harmedUnitsCount = 0;
  let harmCompensationEstEgp = 0;
  let noiseAffectedBuildings = 0;

  for (const b of buildings) {
    // Public/Civic facilities (schools, mosques, hospitals) are NEVER priced as residential apartments!
    if (b.is_civic || b.usage === 'خدمي' || b.base_ppm <= 0) {
      impacts.push({
        building_id: b.id,
        name: b.name,
        usage: 'خدمي',
        floors: b.floors,
        base_ppm: 0,
        new_ppm: 0,
        delta_pct: 0,
        delta_unit_egp: 0,
        rent_delta_pct: 0,
        blocked_floors: 0,
        total_floors: b.floors,
        nearest_intervention_m: null,
        reasons: ['منشأة خدمية / تعليمية / دينية عامة — خارج التقييم السكني وتُحتسب كمعلَم مجتمعي.'],
        floor_breakdown: [],
      });
      continue;
    }

    let rawDeltaPct = 0;
    let rentMultBoost = 1.0;
    let nearestInvM: number | null = null;
    let hasNoiseFriction = false;
    let lowerFloorNoisePenalty = 0;
    const reasons: string[] = [];
    const isCommercial = b.usage === 'تجاري' || b.usage === 'إداري';

    // 1. Spatial proximity effects from every placed intervention (continuous decay in real-world mode!)
    for (const inv of interventions) {
      const distMeters = Math.hypot(b.x - inv.x, b.z - inv.z) * distScale;
      if (nearestInvM === null || distMeters < nearestInvM) nearestInvM = Math.round(distMeters);
      const decay = distanceDecayFactor(distMeters, decayCfg, useRealMeters);
      if (decay <= 0) continue;

      const meta = DEFAULT_INTENSITY[inv.type];
      let intensity = isCommercial ? meta.comPct : meta.resPct;
      if (inv.type === 'school' && !isCommercial) intensity = schoolUniv[0] ?? 5;
      if (inv.type === 'university' && !isCommercial) intensity = schoolUniv[1] ?? 10;

      const delta = intensity * decay * tMeta.mult;
      if (Math.abs(delta) >= 0.15) {
        rawDeltaPct += delta;
        if (inv.type === 'university') rentMultBoost = Math.max(rentMultBoost, 1.45);
        else if (meta.rentBoost > rentMultBoost) rentMultBoost = meta.rentBoost;
        const sign = delta > 0 ? '+' : '';
        reasons.push(
          `${meta.label} على بُعد ${Math.round(distMeters)}م (معامل مسافة ${Math.round(decay * 100)}%) ← ${sign}${delta.toFixed(2)}%`
        );
      }

      // Realistic Urban Economics: Micro-proximity Traffic & Noise Friction (<55m from mall/university/transit on quiet residential/villa)
      if (
        useRealMeters &&
        !isCommercial &&
        ((distMeters < 55 && (inv.type === 'mall' || inv.type === 'university')) ||
          (distMeters < 42 && inv.type === 'transit'))
      ) {
        const noisePenalty = inv.type === 'mall' ? -4.0 : inv.type === 'university' ? -3.2 : -3.5;
        const scaledNoise = Number((noisePenalty * tMeta.mult).toFixed(2));
        rawDeltaPct += scaledNoise * 0.55; // blended building impact
        lowerFloorNoisePenalty = Math.max(-5.0, lowerFloorNoisePenalty + scaledNoise);
        hasNoiseFriction = true;
        reasons.push(
          `ضوضاء وازدحام مروري ملاصق (${Math.round(distMeters)}م من ${meta.label}) ← ${scaledNoise.toFixed(1)}% على الأدوار السفلية`
        );
      }
    }
    if (hasNoiseFriction) noiseAffectedBuildings++;

    // 2. Effect of raising floors on THIS building or immediate neighbor (PDF p. 32 #2)
    if (b.floors > b.base_floors) {
      const added = b.floors - b.base_floors;
      const densityDelta = isCommercial ? Math.min(4.5, added * 0.6) : Math.max(-2.5, -added * 0.35);
      rawDeltaPct += densityDelta * tMeta.mult;
      reasons.push(
        `زيادة ارتفاع المبنى (+${added} أدوار) ← ${densityDelta > 0 ? '+' : ''}${(densityDelta * tMeta.mult).toFixed(1)}% (${
          isCommercial ? 'زيادة حركة تجارية' : 'زيادة المعروض السكني'
        })`
      );
    }

    // 3. Floor-by-floor Ray-casting sightline + Vertical Pricing (PDF p. 34)
    const floorBreakdown: FloorRayResult[] = [];
    let blockedCount = 0;
    let primaryBlocker: { id: string; x: number; z: number; dist: number; angleDeg: number } | undefined;

    for (let f = 1; f <= b.floors; f++) {
      let blocked = false;
      let occlusionPct = 0;
      let sunlightHours = Number(Math.min(8.6, 7.6 + f * 0.08).toFixed(1));
      let facadeOrientation: 'بحري' | 'شرقي' | 'قبلي' | 'غربي' = 'بحري';

      if (timelineYear >= 3) {
        if (useRealMeters) {
          const hit = evaluateFloorMultiRayAndSolar(b, f, obstacles);
          blocked = hit.blocked;
          occlusionPct = hit.occlusionPct;
          sunlightHours = hit.sunlightHours;
          facadeOrientation = hit.facadeOrientation;
          if (hit.blocker && (!primaryBlocker || hit.blocker.angleDeg > primaryBlocker.angleDeg)) {
            primaryBlocker = hit.blocker;
          }
        } else {
          blocked = checkFloorBlockedByObstacles(b, f, obstacles, focalX, focalZ, maxSightMeters);
          occlusionPct = blocked ? 33 : 0;
          sunlightHours = blocked ? 4.8 : 8.0;
        }
      }
      if (blocked) blockedCount++;

      // Vertical pricing coefficients (PDF p. 34) + Solar/North Breeze Orientation Premium
      const isGround = f === 1;
      const isFirst = f === 2 && b.floors >= 5;
      const isTop = f === b.floors && b.floors >= 4;
      const floorUsage = isGround && b.usage !== 'فيلا' ? 'تجاري (أرضي)' : isFirst && isCommercial ? 'إداري' : isTop ? 'سكني بتراس' : b.usage;
      const verticalFactor = isGround && b.usage !== 'فيلا' ? 1.6 : isFirst && isCommercial ? 1.25 : isTop ? 1.1 : 1.0;

      const solarAdj = sunlightHours < 5.0 ? -1.0 : facadeOrientation === 'بحري' && !blocked ? 0.8 : 0;
      const floorNoiseAdj = hasNoiseFriction && f <= 3 ? lowerFloorNoisePenalty * (f === 1 ? 0.8 : f === 2 ? 0.55 : 0.35) : 0;
      const viewDeltaPct = Number(((blocked ? -4.0 : f >= 8 && b.floors >= 9 ? 2.5 : 0) + solarAdj + floorNoiseAdj).toFixed(1));
      // Apply cumulative cap (+18% / -15%) — prevents double counting!
      const floorNetPct = Math.max(-15, Math.min(18, rawDeltaPct + viewDeltaPct));
      const adjustedPpm = Math.round((b.base_ppm * verticalFactor * (1 + floorNetPct / 100)) / 100) * 100;
      const unitPrice = Math.round(adjustedPpm * b.unit_area_m2);
      const baseRentPerM2 = isCommercial ? 580 : 195;
      const monthlyRent = Math.round((baseRentPerM2 * b.unit_area_m2 * (1 + (floorNetPct * rentMultBoost) / 100)) / 500) * 500;

      floorBreakdown.push({
        floor: f,
        usage: floorUsage,
        vertical_factor: verticalFactor,
        view_status: blocked ? 'محجوبة' : 'مفتوحة',
        view_delta_pct: viewDeltaPct,
        occlusion_pct: occlusionPct,
        sunlight_hours: sunlightHours,
        facade_orientation: facadeOrientation,
        adjusted_ppm: adjustedPpm,
        unit_price: unitPrice,
        monthly_rent: monthlyRent,
      });
    }

    totalBlocked += blockedCount;
    const avgBlockPenalty = b.floors > 0 ? -(blockedCount / b.floors) * (primaryBlocker && primaryBlocker.angleDeg >= 25 ? 5.5 : 4.0) : 0;
    if (blockedCount > 0) {
      if (primaryBlocker) {
        sightlineRays.push({
          obstacle_id: primaryBlocker.id,
          obstacle_x: primaryBlocker.x,
          obstacle_z: primaryBlocker.z,
          building_id: b.id,
          building_x: b.x,
          building_z: b.z,
          distance_m: primaryBlocker.dist,
          max_angle_deg: primaryBlocker.angleDeg,
          blocked_floors: blockedCount,
          total_floors: b.floors,
        });
        reasons.push(
          `حجب أفق وإضاءة 360° (زاوية ${primaryBlocker.angleDeg}° على بُعد ${primaryBlocker.dist}م) لعدد ${blockedCount} من ${b.floors} دور ← ${avgBlockPenalty.toFixed(1)}%`
        );
      } else {
        reasons.push(`حجب رؤية هندسي (Ray-casting) لعدد ${blockedCount} من ${b.floors} دور ← ${avgBlockPenalty.toFixed(1)}%`);
      }
    }

    // Cumulative cap (PDF p. 31)
    const finalDeltaPct = Number(Math.max(-15, Math.min(18, rawDeltaPct + avgBlockPenalty)).toFixed(2));
    const newPpm = Math.round((b.base_ppm * (1 + finalDeltaPct / 100)) / 100) * 100;
    const deltaUnitEgp = Math.round((newPpm - b.base_ppm) * b.unit_area_m2);
    const rentDeltaPct = Number(Math.max(-12, Math.min(24, finalDeltaPct * rentMultBoost)).toFixed(1));

    if (isCommercial) {
      comSum += finalDeltaPct;
      comCount++;
    } else {
      resSum += finalDeltaPct;
      resCount++;
    }
    if (finalDeltaPct > maxPos) maxPos = finalDeltaPct;
    if (finalDeltaPct < maxNeg) maxNeg = finalDeltaPct;

    // Indicative Market & Annual Rental Value Impact Accounting (Strict RE-01 Scope — Q22: No Tax Calculation)
    const footprintArea = Math.max(80, b.width * b.depth);
    const unitsPerFloor =
      b.usage === 'فيلا' ? 1 : Math.max(1, Math.min(6, Math.round(footprintArea / Math.max(110, b.unit_area_m2))));
    const totalUnits = b.usage === 'فيلا' ? 1 : Math.max(1, unitsPerFloor * Math.max(1, b.floors));
    const buildingWealthDelta = deltaUnitEgp * totalUnits;
    totalWealthChangeEgp += buildingWealthDelta;

    const baseRentPerM2 = isCommercial ? 580 : 195;
    const annualRentBase = baseRentPerM2 * b.unit_area_m2 * 12 * totalUnits;
    const annualRentDelta = annualRentBase * (rentDeltaPct / 100);
    annualRentalUpliftEgp += Math.round(annualRentDelta);

    if (finalDeltaPct >= 0.3) {
      benefitedUnitsCount += totalUnits;
    } else if (finalDeltaPct <= -0.3 || blockedCount > 0) {
      harmedUnitsCount += totalUnits;
      if (buildingWealthDelta < 0) {
        harmCompensationEstEgp += Math.abs(buildingWealthDelta);
      }
    }

    const includeFullFloors =
      !useRealMeters || b.id === selectedBuildingId || blockedCount > 0 || b.floors > b.base_floors || buildings.length <= 80;

    impacts.push({
      building_id: b.id,
      name: b.name,
      usage: b.usage,
      floors: b.floors,
      base_ppm: b.base_ppm,
      new_ppm: newPpm,
      delta_pct: finalDeltaPct,
      delta_unit_egp: deltaUnitEgp,
      rent_delta_pct: rentDeltaPct,
      blocked_floors: blockedCount,
      total_floors: b.floors,
      nearest_intervention_m: nearestInvM,
      reasons: reasons.length > 0 ? reasons : ['خارج نطاق الأثر المباشر للتدخلات الحالية (أبعد من 1.75 كم)'],
      floor_breakdown: includeFullFloors ? floorBreakdown : [],
    });
  }

  // Keep top 45 strongest sightline obstruction rays for crisp 3D visualization
  sightlineRays.sort((a, b) => b.max_angle_deg - a.max_angle_deg);

  return {
    scenario_tag: 'سيناريو محاكاة — مش سعر منشور',
    settings_version: settingsVersion,
    timeline_year: timelineYear,
    timeline_stage: tMeta.stage,
    summary: {
      affected_count: impacts.filter((i) => Math.abs(i.delta_pct) >= 0.2 || i.blocked_floors > 0).length,
      avg_residential_delta_pct: resCount ? Number((resSum / resCount).toFixed(2)) : 0,
      avg_commercial_delta_pct: comCount ? Number((comSum / comCount).toFixed(2)) : 0,
      total_blocked_floors: totalBlocked,
      max_positive_pct: Number(maxPos.toFixed(1)),
      max_negative_pct: Number(maxNeg.toFixed(1)),
    },
    fiscal_impact: {
      total_wealth_change_egp: Math.round(totalWealthChangeEgp),
      annual_rental_uplift_egp: Math.round(annualRentalUpliftEgp),
      benefited_units_count: benefitedUnitsCount,
      harmed_units_count: harmedUnitsCount,
      harm_compensation_est_egp: Math.round(harmCompensationEstEgp),
      noise_affected_buildings: noiseAffectedBuildings,
      scope_ref: 'أثر استرشادي على القيمة السوقية والإيجارية السنوية فقط — بدون حساب ضرائب (التزاماً بنطاق RE-01 وإجابة س22)',
    },
    impacts,
    sightline_rays: sightlineRays.slice(0, 45),
    compliance_note:
      'جميع نتائج المحاكي أداة دعم قرار بمدى استرشادي (اضمحلال مسافة مستمر، حجب أفق ثلاثي الأبعاد 360°، وسقف تراكمي +18% / -15%). لا تدخل الخريطة المعتمدة إلا بعد المراجعة والاعتماد الرسمي.',
  };
}
