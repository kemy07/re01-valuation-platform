/**
 * FRA Decree 191 of 2026 Valuation Engine
 *
 * Implements the exact mandatory order & rules:
 *  - Standard 101: Scope of Work (BEFORE any calculation)
 *  - Standard 102: Basis of Value (BEFORE any calculation; governs eligible approaches)
 *  - 8-Stage Cleaning & Matching Pipeline (dedup by image_hash, outlier detection, PV installment conversion, ad vs deal separation, 7-criteria matching, <5 cases rule)
 *  - Standard 103 Approach 1: Market Approach with Adjustment Matrix (Net, Gross, Net/Gross, Weights, Cap Flag) on actual deals ONLY
 *  - Standard 103 & 410 Approach 2: Income Approach (Separate actual rents -> EGI -> NOI -> Direct Cap & 5-yr DCF with ONE unified discount rate)
 *  - Standard 103 Approach 3: Cost Approach (Land + Replacement Cost - Physical -> Functional -> Economic in mandatory sequential order + Highest & Best Use check)
 *  - Standard 106: 18-item Official Report Draft for Licensed Appraiser Reconciliation & Signature
 */

import type { SettingItem } from '../db/seed.ts';
import { type AdminHierarchy, NEW_CAIRO_LANDMARKS, getZoneAdminHierarchy, haversineMeters } from '../data/newCairoMaster.ts';
import {
  type AvmPredictionResult,
  type PropertyRecord,
  type TrainedAvmBundle,
  runAvmPrediction,
} from './avm.ts';

export type BasisOfValue =
  | 'القيمة السوقية'
  | 'القيمة العادلة'
  | 'القيمة الاستثمارية'
  | 'تكلفة الإحلال'
  | 'قيمة التصفية';

export interface ScopeOfWorkInput {
  purpose: string;
  intended_users: string;
  basis_of_value: BasisOfValue;
  valuation_date: string;
  currency: string;
  assumptions?: string;
  property_rights?: string;
  special_assumptions?: string;
}

export interface PropertyValuationInput {
  zone_id: string;
  city: string;
  usage: 'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي';
  property_type: string;
  area_m2: number;
  floor: number;
  rooms: number;
  finishing: string;
  view_type: string;
  year_built: number;
  utilities: string;
  structural_state: string;
  lng?: number;
  lat?: number;
  // Optional fine-grained Q1 Official Hackathon Criteria (Engineering, Structural, Outdoor & Environmental)
  outdoor_area_m2?: number;
  ceiling_height_m?: number;
  total_building_floors?: number;
  wall_floor_materials?: string;
  elevator_efficiency?: string;
  mep_power_water_sewage?: string;
  environmental_quality?: string;
}

export interface CleaningPipelineStats {
  raw_count: number;
  duplicates_removed: number;
  outliers_flagged: number;
  excluded_by_reviewer: number;
  installments_converted: number;
  installment_pv_formula: string;
  indicative_ads_separated: number;
  clean_pool_count: number;
  matched_count: number;
  expanded_to_nearby: boolean;
  expansion_note: string | null;
}

export interface MarketComparableRow {
  property_id: string;
  title: string;
  source_type: string;
  source_label: string;
  recorded_date: string;
  age_months: number;
  is_stale_over_12m: boolean;
  original_ppm: number;
  area_m2: number;
  floor: number;
  view_type: string;
  year_built: number;
  distance_m?: number;
  adjustments: {
    area_pct: number;
    area_reason: string;
    floor_pct: number;
    floor_reason: string;
    view_pct: number;
    view_reason: string;
    age_state_pct: number;
    age_state_reason: string;
    time_pct: number;
    time_reason: string;
  };
  net_adjustment_pct: number;
  gross_adjustment_pct: number;
  net_to_gross_ratio_pct: number;
  exceeds_cap: boolean;
  adjusted_ppm: number;
  weight_pct: number;
  reading: string;
}

export interface MarketApproachResult {
  available: boolean;
  omission_reason: string | null;
  comparables: MarketComparableRow[];
  weighted_ppm: number | null;
  indicated_total: number | null;
  gross_cap_policy_pct: number;
  weights_note: string;
}

export interface IncomeApproachResult {
  available: boolean;
  omission_reason: string | null;
  actual_rent_samples: number;
  monthly_rent_range: { min: number; mid: number; max: number } | null;
  gross_annual_income: number | null;
  vacancy_loss_pct: number;
  vacancy_loss_amount: number | null;
  effective_gross_income: number | null;
  operating_expense_pct: number;
  operating_expense_amount: number | null;
  noi: number | null;
  cap_rate_pct: number;
  direct_cap_value: number | null;
  dcf_discount_rate_pct: number;
  dcf_growth_rate_pct: number;
  dcf_rows: Array<{ year: number; noi: number; pv: number }>;
  dcf_terminal_pv: number | null;
  dcf_total_value: number | null;
  compliance_note: string;
}

export interface CostApproachResult {
  available: boolean;
  omission_reason: string | null;
  land_value_per_m2: number;
  land_share_value: number;
  replacement_cost_per_m2: number;
  new_replacement_cost: number;
  effective_age_years: number;
  economic_life_years: number;
  depreciation: {
    physical_pct: number;
    physical_amount: number;
    functional_pct: number;
    functional_amount: number;
    economic_pct: number;
    economic_amount: number;
  };
  depreciated_replacement_value: number;
  hbu_applied: boolean;
  hbu_note: string | null;
  hbu_tests: Array<{
    test: string;
    passed: boolean;
    detail: string;
  }>;
}

export interface BasisOfValueEffect {
  basis_of_value: BasisOfValue;
  adjustment_pct: number;
  forced_sale_discount_pct: number;
  governing_approach: string;
  marketing_period_note: string;
  note: string;
}

export interface ReconciliationSummary {
  spread_pct: number;
  divergence_alert: boolean;
  divergence_note: string;
  approaches_compared: Array<{ name: string; value: number }>;
  income_only_market_warning: string | null;
}

export interface FullValuationOutput {
  output_label: 'مؤشر قيمة استرشادي';
  legal_disclaimer: string;
  settings_version: number;
  scope: ScopeOfWorkInput;
  basis_effects: BasisOfValueEffect;
  reconciliation: ReconciliationSummary;
  zone: {
    id: string;
    city: string;
    name: string;
    code: string;
    last_updated: string;
    admin_hierarchy?: AdminHierarchy;
  };
  pipeline: CleaningPipelineStats;
  confidence: {
    score: number;
    level: 'مرتفعة' | 'متوسطة' | 'منخفضة';
    reason: string;
    forced_low_under_5: boolean;
  };
  indicative_summary: {
    sufficient_data: boolean;
    insufficient_reason: string | null;
    price_range: { min: number; mid: number; max: number } | null;
    ppm_range: { min: number; mid: number; max: number } | null;
    rent_range_monthly: { min: number; mid: number; max: number } | null;
    rent_range_annual?: { min: number; mid: number; max: number } | null;
    q1_profile?: {
      adjustment_pct: number;
      factors: Array<{ label: string; delta_pct: number; detail: string }>;
      expected_gross_yield_pct?: number | null;
      expected_net_yield_pct?: number | null;
      proximity_matrix?: Array<{ category: string; landmark: string; distance_m: number }>;
    };
    closest_approach: string;
    closest_approach_reason: string;
    micro_location?: {
      gps_applied: boolean;
      adjustment_pct: number;
      nearest_landmark: string | null;
      nearest_distance_m: number | null;
      note: string;
    };
    arabic_explanation: string;
  };
  avm: AvmPredictionResult | null;
  approaches: {
    market: MarketApproachResult;
    income: IncomeApproachResult;
    cost: CostApproachResult;
  };
  report_18_items: Array<{ number: number; title: string; standard_ref: string; content: string }>;
}

function getNumSetting(settings: Record<string, SettingItem>, key: string, fallback: number): number {
  const item = settings[key];
  if (!item) return fallback;
  return typeof item.value === 'number' ? item.value : fallback;
}

function getArrSetting(settings: Record<string, SettingItem>, key: string, fallback: number[]): number[] {
  const item = settings[key];
  if (!item || !Array.isArray(item.value)) return fallback;
  return item.value;
}

function viewRank(view: string): number {
  if (view.includes('كاملة')) return 3;
  if (view.includes('جزئية')) return 2;
  if (view.includes('رئيسي')) return 1;
  return 0;
}

function stateRank(st: string): number {
  if (st.includes('ممتاز')) return 3;
  if (st.includes('جيد')) return 2;
  if (st.includes('متوسط')) return 1;
  return 0;
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}

/**
 * Exact Annuity Present Value (Cash Equivalent) conversion for installment schedules
 * FRA Decree 191 Standards 104 & 410:
 * Assumes 10% cash downpayment + 90% equal annual installments over N years,
 * discounted at the active Ministry DCF discount rate (r).
 *   PV Factor = 0.10 + (0.90 / N) * (1 - (1 + r)^-N) / r
 */
export function convertInstallmentToCashPpm(
  nominalPricePerM2: number,
  installmentYears: number,
  discountRatePct: number
): number {
  const n = Math.max(1, Math.round(installmentYears));
  const r = Math.max(0.01, discountRatePct / 100);
  const annuityFactor = (1 - Math.pow(1 + r, -n)) / r;
  const pvFactor = 0.1 + (0.9 / n) * annuityFactor;
  return Math.round(nominalPricePerM2 * pvFactor);
}

function monthsBetweenIsoDates(earlierIso: string, laterIso: string): number {
  const t1 = Date.parse(earlierIso);
  const t2 = Date.parse(laterIso);
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
  const diffDays = (t2 - t1) / (1000 * 60 * 60 * 24);
  return Math.max(-12, Math.min(60, Math.round(diffDays / 30.4375)));
}

export function evaluatePropertyFRA191(params: {
  scope: ScopeOfWorkInput;
  input: PropertyValuationInput;
  zoneRow: {
    id: string;
    city: string;
    name: string;
    code: string;
    residential_avg: number | null;
    commercial_avg: number | null;
    admin_avg: number | null;
    industrial_avg: number | null;
    hotel_avg: number | null;
    land_avg: number | null;
    last_updated: string;
  };
  allProperties: PropertyRecord[];
  settings: Record<string, SettingItem>;
  settingsVersion: number;
  avmBundle: TrainedAvmBundle;
  appraiserName?: string;
  appraiserLicense?: string;
}): FullValuationOutput {
  const { scope, input, zoneRow, allProperties, settings, settingsVersion, avmBundle } = params;

  const normalizedScope: ScopeOfWorkInput = {
    ...scope,
    property_rights: (scope.property_rights && scope.property_rights.trim()) || 'ملكية مسجلة خالية (شهر عقاري)',
    special_assumptions: (scope.special_assumptions && scope.special_assumptions.trim()) || '',
  };

  const viewFullToPartial = getNumSetting(settings, 'view_full_to_partial_pct', 6);
  const grossCapPct = getNumSetting(settings, 'gross_adjustment_cap_pct', 25);
  const weightsCfg = getArrSetting(settings, 'comparable_weights', [35, 35, 30]);
  const areaTolPct = getNumSetting(settings, 'area_match_tolerance_pct', 20);
  const capRateBase = getNumSetting(settings, 'cap_rate_pct', 5.2);
  const discountRatePct = getNumSetting(settings, 'discount_rate_pct', 9.5);
  const vacancyPct = getNumSetting(settings, 'vacancy_loss_pct', 8);
  const opexPct = getNumSetting(settings, 'operating_expense_pct', 20);
  const econLife = getNumSetting(settings, 'economic_life_years', 60);

  // ================= STAGE 1–4: CLEANING & 7-CRITERIA MATCHING =================
  const sameZoneRaw = allProperties.filter(
    (p) => p.zone_id === input.zone_id && p.usage === input.usage
  );

  const seenHashes = new Set<string>();
  let duplicatesRemoved = 0;
  let excludedByReviewer = 0;
  let installmentsConverted = 0;
  let indicativeAdsSeparated = 0;

  const deduped: Array<PropertyRecord & { cash_ppm: number }> = [];
  for (const r of sameZoneRaw) {
    if (r.is_excluded) {
      excludedByReviewer++;
      continue;
    }
    if (r.image_hash && seenHashes.has(r.image_hash)) {
      duplicatesRemoved++;
      continue;
    }
    if (r.image_hash) seenHashes.add(r.image_hash);

    let cashPpm = r.price_per_m2;
    if (r.is_installment) {
      installmentsConverted++;
      // Exact Annuity PV cash-equivalent conversion using active Ministry discount rate (Standards 104 & 410)
      cashPpm = convertInstallmentToCashPpm(r.price_per_m2, r.installment_years, discountRatePct);
    }
    deduped.push({ ...r, cash_ppm: cashPpm });
  }

  // Outlier filtering against zone median
  const zoneMed = median(deduped.map((d) => d.cash_ppm));
  let outliersFlagged = 0;
  const cleanPool = deduped.filter((d) => {
    if (zoneMed > 0 && (d.cash_ppm > zoneMed * 1.45 || d.cash_ppm < zoneMed * 0.58)) {
      outliersFlagged++;
      return false;
    }
    if (d.source_type === 'إعلان مؤشر') indicativeAdsSeparated++;
    return true;
  });

  // 7-criteria matching score + exact GPS Haversine apartment-level proximity!
  const hasGps = typeof input.lat === 'number' && typeof input.lng === 'number' && Number.isFinite(input.lat) && Number.isFinite(input.lng);
  const scoreMatch = (cand: PropertyRecord & { cash_ppm: number }): number => {
    const areaDiffPct = Math.abs(cand.area_m2 - input.area_m2) / Math.max(1, input.area_m2);
    let score = 0;
    if (cand.usage === input.usage) score += 25;
    if (areaDiffPct <= areaTolPct / 100) score += 25 * (1 - areaDiffPct);
    else score += Math.max(0, 10 - areaDiffPct * 20);
    if (cand.zone_id === input.zone_id) score += 20;
    if (cand.view_type === input.view_type) score += 10;
    if (Math.abs(cand.floor - input.floor) <= 2) score += 7;
    if (cand.finishing === input.finishing) score += 7;
    if (cand.structural_state === input.structural_state) score += 6;
    // Exact GPS proximity bonus (clean tie-breaker favoring comparable apartments in the same block!)
    if (hasGps && cand.lat && cand.lng) {
      const distM = haversineMeters(input.lat!, input.lng!, cand.lat, cand.lng);
      if (distM <= 350) score += 6;
      else if (distM <= 900) score += 4;
      else if (distM <= 1600) score += 2;
    }
    // Source trust bonus (field inspection & actual deals outrank ads)
    if (cand.source_type === 'معاينة ميدانية') score += 12;
    else if (cand.source_type === 'صفقة موثقة') score += 10;
    else if (cand.source_type === 'طرح حكومي') score += 7;
    return score;
  };

  let matchedPool = cleanPool.filter(
    (c) => Math.abs(c.area_m2 - input.area_m2) / Math.max(1, input.area_m2) <= (areaTolPct + 15) / 100
  );

  // Rule (Q3): if < 5 cases, first include remaining same-zone cases, then expand to nearby homogeneous zones (same city, or similar-priced homogeneous zones nationwide for single-zone cities) and lower confidence!
  let expandedToNearby = false;
  let expansionNote: string | null = null;
  if (matchedPool.length < 5) {
    const existingIds = new Set(matchedPool.map((m) => m.id));
    // Step 1: bring in remaining same-zone same-usage cases (wider area band) before leaving the zone
    for (const c of cleanPool) {
      if (!existingIds.has(c.id)) {
        matchedPool.push(c);
        existingIds.add(c.id);
      }
    }

    if (matchedPool.length < 5) {
      expandedToNearby = true;
      const nearby = allProperties
        .filter((p) => !p.is_excluded && p.city === input.city && p.usage === input.usage && p.zone_id !== input.zone_id)
        .map((r) => ({
          ...r,
          cash_ppm: r.is_installment
            ? convertInstallmentToCashPpm(r.price_per_m2, r.installment_years, discountRatePct)
            : r.price_per_m2,
        }));
      for (const n of nearby) {
        if (!existingIds.has(n.id)) {
          matchedPool.push(n);
          existingIds.add(n.id);
        }
      }

      // Step 2: for single-zone cities (e.g. New Capital, Sheikh Zayed, 6th of October, Alexandria), expand to similar-tier homogeneous zones nationwide of the SAME usage
      if (matchedPool.length < 5) {
        const refPpm =
          median(matchedPool.map((m) => m.cash_ppm)) ||
          (input.usage === 'تجاري'
            ? zoneRow.commercial_avg
            : input.usage === 'إداري'
              ? zoneRow.admin_avg
              : input.usage === 'صناعي'
                ? zoneRow.industrial_avg
                : input.usage === 'فندقي'
                  ? zoneRow.hotel_avg
                  : input.usage === 'أراضي'
                    ? zoneRow.land_avg
                    : zoneRow.residential_avg) ||
          35000;
        const nationalSameUsage = allProperties
          .filter((p) => !p.is_excluded && p.usage === input.usage && !existingIds.has(p.id))
          .map((r) => ({
            ...r,
            cash_ppm: r.is_installment
              ? convertInstallmentToCashPpm(r.price_per_m2, r.installment_years, discountRatePct)
              : r.price_per_m2,
          }))
          .sort((a, b) => Math.abs(a.cash_ppm - refPpm) - Math.abs(b.cash_ppm - refPpm))
          .slice(0, 6);
        for (const n of nationalSameUsage) {
          matchedPool.push(n);
          existingIds.add(n.id);
        }
        expansionNote = `عدد الحالات المماثلة داخل «${zoneRow.name}» أقل من 5 حالات (${cleanPool.length} فقط)، فتم التوسع للمناطق المتجانسة ذات نفس الشريحة السعرية والاستخدام مع خفض درجة الثقة إجباريًا وتوسيع النطاق بشفافية.`;
      } else {
        expansionNote = `عدد الحالات المماثلة داخل «${zoneRow.name}» أقل من 5 حالات (${cleanPool.length} فقط)، فتم التوسع للمناطق المتجانسة القريبة في ${input.city} مع خفض درجة الثقة إجباريًا وتوسيع النطاق بشفافية.`;
      }
    }
  }

  matchedPool.sort((a, b) => scoreMatch(b) - scoreMatch(a));

  const pipeline: CleaningPipelineStats = {
    raw_count: sameZoneRaw.length,
    duplicates_removed: duplicatesRemoved,
    outliers_flagged: outliersFlagged,
    excluded_by_reviewer: excludedByReviewer,
    installments_converted: installmentsConverted,
    installment_pv_formula: `معادلة القيمة الحالية النقدية (Annuity PV — معيار 104 و410): 10% مقدم + 90% أقساط متساوية مخصومة بمعدل خصم الوزارة المعتمد (${discountRatePct}%).`,
    indicative_ads_separated: indicativeAdsSeparated,
    clean_pool_count: cleanPool.length,
    matched_count: matchedPool.length,
    expanded_to_nearby: expandedToNearby,
    expansion_note: expansionNote,
  };

  // ================= CONFIDENCE SCORE (0-100) =================
  const actualDealsInPool = matchedPool.filter((m) => m.source_type !== 'إعلان مؤشر');
  const ppmValues = matchedPool.map((m) => m.cash_ppm);
  const medPpm = median(ppmValues);
  const stdDev =
    ppmValues.length > 1
      ? Math.sqrt(ppmValues.reduce((acc, v) => acc + (v - medPpm) ** 2, 0) / ppmValues.length)
      : 0;
  const cv = medPpm > 0 ? stdDev / medPpm : 0.25;

  let confScore = 52;
  confScore += Math.min(24, cleanPool.length * 3);
  confScore += Math.min(12, actualDealsInPool.filter((d) => d.source_type === 'معاينة ميدانية').length * 4);
  confScore += cv < 0.08 ? 10 : cv < 0.14 ? 5 : -6;
  if (expandedToNearby) confScore = Math.min(confScore, 62);
  if (cleanPool.length < 3) confScore = Math.min(confScore, 54);
  confScore = Math.max(35, Math.min(94, Math.round(confScore)));

  const forcedLowUnder5 = cleanPool.length < 5;
  const confLevel: 'مرتفعة' | 'متوسطة' | 'منخفضة' =
    confScore >= 78 ? 'مرتفعة' : confScore >= 64 ? 'متوسطة' : 'منخفضة';
  const confReason = forcedLowUnder5
    ? `ثقة منخفضة إجباريًا (${confScore}%) لوجود ${cleanPool.length} حالات فقط داخل المنطقة (أقل من الحد الأدنى 5 حالات في ملف توثيق النموذج معيار 105).`
    : `مبنية على ${cleanPool.length} حالة نظيفة داخل المنطقة (${actualDealsInPool.length} صفقة ومعاينة موثقة) بتشتت سعري ${Math.round(cv * 100)}%.`;

  // ================= APPROACH 1: MARKET APPROACH (ACTUAL DEALS ONLY) =================
  const topActualDeals = actualDealsInPool.slice(0, 3);
  let marketResult: MarketApproachResult;

  if (scope.basis_of_value === 'تكلفة الإحلال') {
    marketResult = {
      available: false,
      omission_reason: 'أساس القيمة المختار هو «تكلفة الإحلال»، وبالتالي أسلوب التكلفة هو الأساس الحاكم وليس أسلوب السوق (معيار 102 ص 21).',
      comparables: [],
      weighted_ppm: null,
      indicated_total: null,
      gross_cap_policy_pct: grossCapPct,
      weights_note: 'تم تعطيل أسلوب السوق بناءً على أساس القيمة المحدد.',
    };
  } else if (topActualDeals.length < 3) {
    marketResult = {
      available: false,
      omission_reason: `توفّر ${topActualDeals.length} صفقات فعلية فقط (قرار 191 بند 410·70-5 يشترط 3 صفقات مقارنة فعلية على الأقل، وممنوع إدخال الإعلانات في مصفوفة السوق).`,
      comparables: [],
      weighted_ppm: null,
      indicated_total: null,
      gross_cap_policy_pct: grossCapPct,
      weights_note: 'الإعلانات مؤشر وليست دليلًا مقارنًا في مصفوفة السوق.',
    };
  } else {
    const weights = [weightsCfg[0] ?? 35, weightsCfg[1] ?? 35, weightsCfg[2] ?? 30];
    const weightSum = weights.reduce((a, b) => a + b, 0) || 100;

    const compRows: MarketComparableRow[] = topActualDeals.map((comp, idx) => {
      // 1. Area adjustment (larger area slightly lowers price/m²)
      const areaDiffRatio = (comp.area_m2 - input.area_m2) / Math.max(1, input.area_m2);
      const areaAdj = Math.max(-5, Math.min(5, Math.round(areaDiffRatio * 12)));
      const areaReason =
        areaAdj === 0
          ? 'المساحة متطابقة تقريبًا مع العقار محل التقييم'
          : areaAdj > 0
            ? `المقارنة أكبر مساحة (${comp.area_m2} م² مقابل ${input.area_m2} م²) فسعر مترها أقل نسبيًا`
            : `المقارنة أصغر مساحة (${comp.area_m2} م² مقابل ${input.area_m2} م²) فسعر مترها أعلى نسبيًا`;

      // 2. Floor adjustment
      const floorDiff = input.floor - comp.floor;
      const floorAdj = input.usage === 'أراضي' ? 0 : Math.max(-3, Math.min(3, Math.round(floorDiff * 0.8)));
      const floorReason =
        floorAdj === 0
          ? 'تشابه مستوى الدور دون فرق جوهري في الطلب'
          : `فرق الدور (${input.floor} مقابل ${comp.floor}) بقياس أثَر الطلب في نفس المنطقة`;

      // 3. View adjustment (using Ministry Setting!)
      const vDiff = viewRank(input.view_type) - viewRank(comp.view_type);
      const viewAdj = Math.max(-9, Math.min(9, Math.round(vDiff * (viewFullToPartial * 0.85))));
      const viewReason =
        viewAdj === 0
          ? 'تطابق مستوى الإطلالة'
          : `فرق الإطلالة («${input.view_type}» مقابل «${comp.view_type}») وفق معامل إعدادات الوزارة (${viewFullToPartial}%)`;

      // 4. Age, Finishing & Structural State adjustment
      const finRank = (f: string) =>
        f.includes('سوبر') ? 3 : f.includes('كامل') ? 2 : f.includes('نصف') ? 1 : 0;
      const yearDiff = input.year_built - comp.year_built;
      const stDiff = stateRank(input.structural_state) - stateRank(comp.structural_state);
      const finDiff = input.usage === 'أراضي' ? 0 : finRank(input.finishing) - finRank(comp.finishing);
      const ageStateAdj = Math.max(-10, Math.min(10, Math.round(yearDiff * 0.6 + stDiff * 1.5 + finDiff * 6)));
      const ageStateReason =
        ageStateAdj === 0
          ? 'تقارب سنة البناء والحالة الإنشائية والتشطيب'
          : `فرق سنة البناء (${input.year_built} مقابل ${comp.year_built}) والتشطيب («${input.finishing}» مقابل «${comp.finishing}») والحالة الإنشائية`;

      // 5. Time / Market Conditions adjustment (Standards 103 & 104 — comparable date vs valuation date)
      const ageMonths = monthsBetweenIsoDates(comp.recorded_date, normalizedScope.valuation_date);
      const isStaleOver12m = ageMonths > 12;
      const timeAdj = Math.max(-6, Math.min(12, Math.round(ageMonths * 0.75)));
      const timeReason =
        ageMonths === 0
          ? 'صفقة حديثة بنفس شهر تاريخ التقييم دون فارق زمني مؤثر'
          : isStaleOver12m
            ? `تنبيه معيار 104: صفقة أقدم من 12 شهرًا (${ageMonths} شهرًا من ${comp.recorded_date} حتى ${normalizedScope.valuation_date}) — تسوية ظروف سوق ${timeAdj > 0 ? '+' : ''}${timeAdj}% وتستوجب مراجعة المقيّم`
            : `تسوية الزمن وظروف السوق (${ageMonths} شهرًا بين ${comp.recorded_date} و${normalizedScope.valuation_date} بمعدل 0.75%/شهر)`;

      const netPct = areaAdj + floorAdj + viewAdj + ageStateAdj + timeAdj;
      const grossPct =
        Math.abs(areaAdj) + Math.abs(floorAdj) + Math.abs(viewAdj) + Math.abs(ageStateAdj) + Math.abs(timeAdj);
      const netToGross = grossPct > 0 ? Math.round((Math.abs(netPct) / grossPct) * 100) : 0;
      const exceedsCap = grossPct > grossCapPct;
      const adjustedPpm = Math.round(comp.cash_ppm * (1 + netPct / 100));
      const w = weights[idx];

      const reading =
        grossPct === 0
          ? 'تطابق شبه كامل مع العقار المستهدف'
          : exceedsCap
            ? `تتجاوز سقف الضبط الكلي الإرشادي (${grossCapPct}%) — تُعرض للمختص لاتخاذ القرار`
            : isStaleOver12m
              ? `صفقة قديمة (${ageMonths} شهرًا > 12 شهرًا) مع تعديلات زمنية — يُوصى بالتحقق الميداني`
              : netToGross <= 30
                ? 'تعديلات متوازنة، سعرها قريب جدًا من الحالة'
                : 'تعديلات مقبولة ومسبّبة كميًا';

      return {
        property_id: comp.id,
        title: comp.title,
        source_type: comp.source_type,
        source_label: comp.source_label,
        recorded_date: comp.recorded_date,
        age_months: ageMonths,
        is_stale_over_12m: isStaleOver12m,
        original_ppm: comp.cash_ppm,
        area_m2: comp.area_m2,
        floor: comp.floor,
        view_type: comp.view_type,
        year_built: comp.year_built,
        distance_m: hasGps && comp.lat && comp.lng ? haversineMeters(input.lat!, input.lng!, comp.lat, comp.lng) : undefined,
        adjustments: {
          area_pct: areaAdj,
          area_reason: areaReason,
          floor_pct: floorAdj,
          floor_reason: floorReason,
          view_pct: viewAdj,
          view_reason: viewReason,
          age_state_pct: ageStateAdj,
          age_state_reason: ageStateReason,
          time_pct: timeAdj,
          time_reason: timeReason,
        },
        net_adjustment_pct: netPct,
        gross_adjustment_pct: grossPct,
        net_to_gross_ratio_pct: netToGross,
        exceeds_cap: exceedsCap,
        adjusted_ppm: adjustedPpm,
        weight_pct: w,
        reading,
      };
    });

    const weightedPpm = Math.round(
      compRows.reduce((sum, r) => sum + r.adjusted_ppm * r.weight_pct, 0) / weightSum
    );

    marketResult = {
      available: true,
      omission_reason: null,
      comparables: compRows,
      weighted_ppm: weightedPpm,
      indicated_total: Math.round(weightedPpm * input.area_m2),
      gross_cap_policy_pct: grossCapPct,
      weights_note: `الأوزان النسبية (${weights.join('% / ')}%) مضبوطة من شاشة إعدادات الوزارة الإصدار #${settingsVersion} ومبررة بقرب المقارنات وحداثتها (لأن قرار 191 لا يفرض معادلة وزن ثابتة).`,
    };
  }

  // ================= APPROACH 2: INCOME APPROACH (SEPARATE ACTUAL RENTS) =================
  const rentRecords = matchedPool.filter((m) => m.monthly_rent && m.monthly_rent > 0);
  let incomeResult: IncomeApproachResult;

  if (input.usage === 'أراضي' || rentRecords.length === 0) {
    incomeResult = {
      available: false,
      omission_reason:
        input.usage === 'أراضي'
          ? 'العقار أرض فضاء لا يولّد دخلًا إيجاريًا حاليًا، لذلك يُسقط أسلوب الدخل بمبرر مكتوب وإبلاغ المالك (قرار 191 · تطبيق 1 · 4-6-3).'
          : 'لا تتوفر إيجارات فعلية موثقة كافية للمنطقة؛ وممنوع اشتقاق الإيجار بضرب سعر البيع في نسبة ثابتة (ص 21).',
      actual_rent_samples: rentRecords.length,
      monthly_rent_range: null,
      gross_annual_income: null,
      vacancy_loss_pct: vacancyPct,
      vacancy_loss_amount: null,
      effective_gross_income: null,
      operating_expense_pct: opexPct,
      operating_expense_amount: null,
      noi: null,
      cap_rate_pct: capRateBase,
      direct_cap_value: null,
      dcf_discount_rate_pct: discountRatePct,
      dcf_growth_rate_pct: 4.0,
      dcf_rows: [],
      dcf_terminal_pv: null,
      dcf_total_value: null,
      compliance_note: 'تم إسقاط أسلوب الدخل بمبرر مكتوب وفقًا لمعايير قرار 191.',
    };
  } else {
    const rentPerM2List = rentRecords.map((r) => (r.monthly_rent || 0) / Math.max(1, r.area_m2)).sort((a, b) => a - b);
    const medRentPerM2 = median(rentPerM2List);
    const minRentPerM2 = rentPerM2List[0] ?? medRentPerM2 * 0.9;
    const maxRentPerM2 = rentPerM2List[rentPerM2List.length - 1] ?? medRentPerM2 * 1.1;

    const monthlyMid = Math.round((medRentPerM2 * input.area_m2) / 500) * 500;
    const monthlyMin = Math.round((Math.min(minRentPerM2, medRentPerM2 * 0.91) * input.area_m2) / 500) * 500;
    const monthlyMax = Math.round((Math.max(maxRentPerM2, medRentPerM2 * 1.09) * input.area_m2) / 500) * 500;

    const grossAnnual = monthlyMid * 12;
    const vacLoss = Math.round(grossAnnual * (vacancyPct / 100));
    const egi = grossAnnual - vacLoss;
    const opexAmt = Math.round(egi * (opexPct / 100));
    const noi = egi - opexAmt;

    // Usage-adjusted cap rate anchored on active Ministry Setting (Standard 103 & 410)
    const capRateUsed =
      input.usage === 'تجاري'
        ? Number((capRateBase + 2.2).toFixed(2))
        : input.usage === 'إداري'
          ? Number((capRateBase + 1.6).toFixed(2))
          : input.usage === 'فندقي'
            ? Number((capRateBase + 2.4).toFixed(2))
            : input.usage === 'صناعي'
              ? Number((capRateBase + 2.0).toFixed(2))
              : capRateBase;
    const directCapValue = Math.round(noi / (capRateUsed / 100));

    // 5-Year DCF with ONE unified discount rate (FRA 191 Standard 410 · 100-37 & 103 · 20-18)
    const growth = 0.04;
    const disc = discountRatePct / 100;
    const dcfRows: Array<{ year: number; noi: number; pv: number }> = [];
    let pvSum = 0;
    let yrNoi = noi;
    for (let yr = 1; yr <= 5; yr++) {
      yrNoi = Math.round(yrNoi * (1 + growth));
      const pv = Math.round(yrNoi / (1 + disc) ** yr);
      pvSum += pv;
      dcfRows.push({ year: yr, noi: yrNoi, pv });
    }
    const terminalNoi = Math.round(yrNoi * (1 + growth));
    const exitCapRate = (capRateUsed + 0.35) / 100;
    const terminalValue = terminalNoi / exitCapRate;
    const terminalPv = Math.round(terminalValue / (1 + disc) ** 5);
    const dcfTotal = pvSum + terminalPv;

    incomeResult = {
      available: true,
      omission_reason: null,
      actual_rent_samples: rentRecords.length,
      monthly_rent_range: { min: monthlyMin, mid: monthlyMid, max: monthlyMax },
      gross_annual_income: grossAnnual,
      vacancy_loss_pct: vacancyPct,
      vacancy_loss_amount: vacLoss,
      effective_gross_income: egi,
      operating_expense_pct: opexPct,
      operating_expense_amount: opexAmt,
      noi,
      cap_rate_pct: capRateUsed,
      direct_cap_value: directCapValue,
      dcf_discount_rate_pct: discountRatePct,
      dcf_growth_rate_pct: 4.0,
      dcf_rows: dcfRows,
      dcf_terminal_pv: terminalPv,
      dcf_total_value: dcfTotal,
      compliance_note:
        'الإيجار محسوب من إيجارات المنطقة الفعلية كمسار منفصل عن سعر البيع. وممنوع الاعتماد على رسملة الدخل بمفردها في القيمة السوقية (تطبيق 1 · 4-6-3 ص 114)، وتُخصم كل التدفقات وقيمة نهاية المدة بمعدل خصم واحد موحّد.',
    };
  }

  // ================= APPROACH 3: COST APPROACH (SEQUENTIAL DEPRECIATION) =================
  const baseZoneLand =
    zoneRow.land_avg ||
    (zoneRow.residential_avg ? Math.round(zoneRow.residential_avg * 0.62) : input.city === 'القاهرة الجديدة' ? 28000 : 25000);
  const landPerM2 =
    input.usage === 'تجاري'
      ? Math.round(zoneRow.commercial_avg ? zoneRow.commercial_avg * 0.46 : baseZoneLand * 2.55)
      : input.usage === 'إداري'
        ? Math.round(zoneRow.admin_avg ? zoneRow.admin_avg * 0.44 : baseZoneLand * 1.75)
        : input.usage === 'فندقي'
          ? Math.round(baseZoneLand * 2.15)
          : baseZoneLand;

  // Land share ratio adjusted for ground-floor commercial frontage, villas, admin & apartments
  const landShareFactor =
    input.usage === 'أراضي'
      ? 1.0
      : input.property_type === 'فيلا'
        ? 0.65
        : input.usage === 'تجاري'
          ? 0.72
          : input.usage === 'إداري'
            ? 0.52
            : 0.40;
  const landShareValue = Math.round(input.area_m2 * landPerM2 * landShareFactor);

  // Realistic Egyptian replacement construction & MEP cost per usage & finishing tier
  const replacementPerM2 =
    input.usage === 'أراضي'
      ? 0
      : input.usage === 'تجاري'
        ? input.finishing === 'سوبر لوكس'
          ? 46000
          : input.finishing === 'تشطيب كامل'
            ? 39000
            : 28000
        : input.usage === 'إداري'
          ? input.finishing === 'سوبر لوكس'
            ? 36000
            : input.finishing === 'تشطيب كامل'
              ? 30000
              : 22000
          : input.usage === 'فندقي'
            ? 42000
            : input.usage === 'صناعي'
              ? 16500
              : input.finishing === 'سوبر لوكس'
                ? 16800
                : input.finishing === 'تشطيب كامل'
                  ? 13600
                  : input.finishing === 'نصف تشطيب'
                    ? 10400
                    : 7600;
  const newReplacementCost = Math.round(input.area_m2 * replacementPerM2);

  const effectiveAge = Math.max(0, 2026 - input.year_built);
  // Mandatory sequential order (Standard 103 · 30-14 p. 50): Physical -> Functional -> Economic
  const physPct = input.usage === 'أراضي' ? 0 : Math.min(55, Math.round((effectiveAge / econLife) * 100));
  const physAmt = Math.round(newReplacementCost * (physPct / 100));
  const afterPhys = newReplacementCost - physAmt;

  const funcPct =
    input.usage === 'أراضي' ? 0 : input.utilities.includes('تحت') ? 4 : input.structural_state === 'تحتاج صيانة' ? 5 : 0;
  const funcAmt = Math.round(afterPhys * (funcPct / 100));
  const afterFunc = afterPhys - funcAmt;

  const econPct = input.usage === 'أراضي' ? 0 : input.view_type === 'داخلي' ? 3 : 1;
  const econAmt = Math.round(afterFunc * (econPct / 100));
  const afterEcon = afterFunc - econAmt;
  let depreciatedValue = landShareValue + afterEcon;

  // Highest & Best Use 4-Test Analysis (Application 1 · 4-4-5 p. 113):
  // 1) Legally Permissible, 2) Physically Possible, 3) Financially Feasible, 4) Maximally Productive
  const fullVacantLand = Math.round(input.area_m2 * landPerM2 * (input.usage === 'أراضي' ? 1 : 0.5));
  const improvedBeforeFloor = depreciatedValue;
  let hbuApplied = false;
  let hbuNote: string | null = null;
  if (depreciatedValue < fullVacantLand) {
    depreciatedValue = fullVacantLand;
    hbuApplied = true;
    hbuNote = 'تم تطبيق قاعدة أعلى وأفضل استخدام (تطبيق 1 · 4-4-5 ص 113): القيمة لا تقل عن قيمة الأرض فضاء.';
  }

  const hbuLegallyPassed =
    !(zoneRow.id === 'nc-ind' && input.usage === 'سكني') &&
    !(input.usage === 'صناعي' && zoneRow.id !== 'nc-ind');
  const hbuPhysicallyPassed = input.area_m2 >= 40 && !input.structural_state.includes('متهالك');
  const hbuFinanciallyPassed =
    input.usage === 'أراضي'
      ? landShareValue > 0
      : (marketResult.indicated_total ?? improvedBeforeFloor) >= fullVacantLand;
  const hbuMaximallyPassed = !hbuApplied;

  const hbuTests: CostApproachResult['hbu_tests'] = [
    {
      test: '1. مسموح قانونيًا وتخطيطيًا',
      passed: hbuLegallyPassed,
      detail: hbuLegallyPassed
        ? `استخدام «${input.usage}» متوافق مع اشتراطات قانون البناء 119 لسنة 2008 وتخطيط جهاز «${zoneRow.name}» وحيازة «${normalizedScope.property_rights}».`
        : `تعارض تخطيطي محتمل بين الاستخدام «${input.usage}» وطابع المنطقة «${zoneRow.name}» — يلزم التحقق من التراخيص.`,
    },
    {
      test: '2. ممكن ماديًا وهندسيًا',
      passed: hbuPhysicallyPassed,
      detail: `المساحة (${input.area_m2} م²) والمرافق (${input.utilities}) والحالة الإنشائية (${input.structural_state}) تدعم الاستغلال الفعلي بفعالية.`,
    },
    {
      test: '3. مجدٍ ماليًا واقتصاديًا',
      passed: hbuFinanciallyPassed,
      detail: hbuFinanciallyPassed
        ? `القيمة المجمّعة للأرض والمبنى تغطي تكلفة الإحلال وتولّد عائدًا إيجاريًا/رأسماليًا إيجابيًا في السوق الحالي.`
        : `القيمة المبنية تقترب من حد الأرض فضاء؛ يلزم دراسة الجدوى الإنشائية قبل الإبقاء على الاستخدام الحالي.`,
    },
    {
      test: '4. أعلى إنتاجية (الاستخدام الأفضل)',
      passed: hbuMaximallyPassed,
      detail: hbuMaximallyPassed
        ? `الاستمرار بالاستخدام الحالي «${input.usage}» يتجاوز قيمة الأرض فضاء (${fullVacantLand.toLocaleString('ar-EG')} ج) ويحقق أعلى إنتاجية صافية.`
        : `قيمة الأرض فضاء (${fullVacantLand.toLocaleString('ar-EG')} ج) تفوق القيمة المهلكة (${improvedBeforeFloor.toLocaleString('ar-EG')} ج)؛ لذا حُدّد الحد الأدنى بقيمة الأرض كأعلى وأفضل استخدام.`,
    },
  ];

  const costResult: CostApproachResult = {
    available: true,
    omission_reason: null,
    land_value_per_m2: landPerM2,
    land_share_value: landShareValue,
    replacement_cost_per_m2: replacementPerM2,
    new_replacement_cost: newReplacementCost,
    effective_age_years: effectiveAge,
    economic_life_years: econLife,
    depreciation: {
      physical_pct: physPct,
      physical_amount: physAmt,
      functional_pct: funcPct,
      functional_amount: funcAmt,
      economic_pct: econPct,
      economic_amount: econAmt,
    },
    depreciated_replacement_value: depreciatedValue,
    hbu_applied: hbuApplied,
    hbu_note: hbuNote,
    hbu_tests: hbuTests,
  };

  // ================= AVM PREDICTION & RECONCILIATION SUMMARY =================
  const zoneBaselinePpm =
    (input.usage === 'سكني' && zoneRow.residential_avg) ||
    (input.usage === 'تجاري' && zoneRow.commercial_avg) ||
    (input.usage === 'إداري' && zoneRow.admin_avg) ||
    (input.usage === 'صناعي' && zoneRow.industrial_avg) ||
    (input.usage === 'فندقي' && zoneRow.hotel_avg) ||
    (input.usage === 'أراضي' && zoneRow.land_avg) ||
    medPpm ||
    44000;

  const sufficientData = matchedPool.length >= 3;
  const avmPred = sufficientData
    ? runAvmPrediction(avmBundle, input, zoneBaselinePpm, marketResult.weighted_ppm, confScore)
    : null;

  // Determine closest approach & distinct Standard 102 Basis of Value behavior (never auto-mixing into one opaque number!)
  let closestApproach: string;
  let closestReason: string;
  let forcedSaleDiscountPct = 0;
  let basisAdjustmentPct = 0;
  let marketingPeriodNote = 'فترة تسويق اعتيادية في السوق المفتوح دون ضغط بيع إجباري (معيار 102).';
  let basisEffectNote = 'القيمة السوقية: السعر التقديري لتبادل الأصل بين بائع ومشترٍ راغبين دون إكراه بعد تسويق ملائم.';

  if (normalizedScope.basis_of_value === 'تكلفة الإحلال') {
    closestApproach = 'أسلوب التكلفة (الإحلال المُهلك)';
    closestReason = 'أساس القيمة المحدد قبل الحساب هو «تكلفة الإحلال» (معيار 102 ص 21)، لذا يحكم أسلوب التكلفة المخرج ويُستبعد أسلوب السوق بمبرر مكتوب.';
    basisEffectNote = 'تكلفة الإحلال: أسلوب التكلفة هو الأساس الحاكم وتم استبعاد مصفوفة السوق التزامًا بمعيار 102.';
  } else if (normalizedScope.basis_of_value === 'القيمة الاستثمارية') {
    closestApproach = incomeResult.available
      ? 'أسلوب الدخل (DCF / الرسملة المباشرة — حاكم للقيمة الاستثمارية)'
      : 'أسلوب السوق (احتياطي لعدم توافر إيجارات فعلية)';
    closestReason = incomeResult.available
      ? 'أساس القيمة هو «القيمة الاستثمارية» (معيار 102)، لذا يتصدّر أسلوب الدخل والتدفقات المخصومة (DCF) بمعدل خصم المستثمر الموحّد، مع إبقاء السوق كمرجع مقارن.'
      : 'لا تتوفر إيجارات فعلية موثقة في المنطقة لاحتساب القيمة الاستثمارية بأسلوب الدخل، فيُعرض السوق كمرجع استرشادي حتى استيفاء عقود إيجار فعلية.';
    basisEffectNote = `القيمة الاستثمارية: ارتكاز التقدير على التدفقات النقدية المخصومة DCF بمعدل خصم ${discountRatePct}% والعائد الإيجاري الصافي NOI.`;
  } else if (normalizedScope.basis_of_value === 'قيمة التصفية') {
    forcedSaleDiscountPct = 20;
    basisAdjustmentPct = -20;
    closestApproach = marketResult.available
      ? 'أسلوب السوق مع خصم البيع الإجباري (-20% — قيمة التصفية)'
      : 'أسلوب التكلفة مع خصم التصفية (-20%)';
    closestReason =
      'أساس القيمة هو «قيمة التصفية» (معيار 102)، وتم تطبيق خصم تصفية صريح بنسبة -20% ليعكس قصر فترة التسويق وضغط البيع الإجباري مع إظهار كافة الأساليب بشفافية.';
    marketingPeriodNote =
      'فترة تسويق مضغوطة (30–60 يومًا فقط) في ظل بيع إجباري/تصفية سريعة مع استبعاد افتراض التسويق الطبيعي المفتوح (معيار 102).';
    basisEffectNote =
      'قيمة التصفية (البيع السريع/الإجباري): تم تطبيق خصم تصفية موثّق بنسبة -20% على النطاق الاسترشادي وتوثيق قصر فترة التسويق في البندين 9 و14.';
  } else if (normalizedScope.basis_of_value === 'القيمة العادلة') {
    closestApproach = marketResult.available
      ? 'أسلوب السوق بالتكامل مع الدخل (القيمة العادلة — معيار 102)'
      : incomeResult.available
        ? 'أسلوب الدخل'
        : 'أسلوب التكلفة';
    closestReason =
      'أساس القيمة هو «القيمة العادلة» لتبادل الأصل بين طرفين محدَّدين على دراية تامة دون إكراه (معيار 102 / IFRS 13)، مع إظهار الأساليب الثلاثة للمقارنة والترجيح البشري.';
    basisEffectNote =
      'القيمة العادلة: تعكس السعر التوازني العادل بين طرفين محددين مطّلعين في معاملة منظّمة مع استبعاد أي خصم بيع إجباري.';
  } else {
    closestApproach = marketResult.available
      ? 'أسلوب السوق (مصفوفة الضبط)'
      : incomeResult.available
        ? 'أسلوب الدخل (مع تنبيه تطبيق 1 · 4-6-3)'
        : 'أسلوب التكلفة';
    closestReason = marketResult.available
      ? 'الأقرب لسوق المنطقة اليوم لاعتماده على صفقات فعلية موثقة ومعدّلة كميًا (بما يشمل تسوية الزمن)، بينما يوفر أسلوب الدخل تحققًا موازيًا والتكلفة حدًا أدنى منطقيًا.'
      : 'تم الترجيح بناءً على توافر البيانات الموثقة مع إظهار كافة الأساليب جنبًا إلى جنب دون خلط آلي.';
  }

  // Apartment-level GPS micro-location proximity adjustment (differentiates exact building spots inside the same zone!)
  let microAdjPct = 0;
  let nearestLandmarkName: string | null = null;
  let nearestLandmarkDistM: number | null = null;
  let microLocationNote = 'تقييم على مستوى المنطقة المتجانسة (أضف إحداثيات الشقة من الخريطة لضبط القرب الدقيق).';
  if (hasGps) {
    const sortedLm = NEW_CAIRO_LANDMARKS.map((lm) => ({
      ...lm,
      dist: haversineMeters(input.lat!, input.lng!, lm.lat, lm.lng),
    })).sort((a, b) => a.dist - b.dist);
    const nearest = sortedLm[0];
    if (nearest) {
      nearestLandmarkName = nearest.name;
      nearestLandmarkDistM = nearest.dist;
      const fabricLabel = input.usage === 'سكني' ? 'النسيج السكني' : 'النسيج العمراني';
      const unitTerm = input.usage === 'سكني' ? 'للوحدة السكنية' : 'للوحدة العقارية';
      if (nearest.dist <= 450) {
        microAdjPct = 3.5;
        microLocationNote = `ميزة موقع دقيق ${unitTerm} (+3.5%): تبعد ${nearest.dist}م فقط عن «${nearest.name}».`;
      } else if (nearest.dist <= 900) {
        microAdjPct = 1.8;
        microLocationNote = `ميزة قرب ميكروي ${unitTerm} (+1.8%): على بُعد ${nearest.dist}م من «${nearest.name}».`;
      } else if (nearest.dist <= 1650) {
        microAdjPct = 0;
        microLocationNote = `موقع متوازن داخل ${fabricLabel} (أقرب معلم «${nearest.name}» على بُعد ${nearest.dist}م).`;
      } else {
        microAdjPct = -1.5;
        microLocationNote = `ضبط بُعد عن المحاور الرئيسية (-1.5%): أقرب معلم رئيسي «${nearest.name}» يبعد ${(nearest.dist / 1000).toFixed(2)} كم.`;
      }
    }
  }
  const microMult = 1 + microAdjPct / 100;
  const basisMult = 1 + basisAdjustmentPct / 100; // 0.80 for Liquidation, 1.00 otherwise

  // Official Hackathon Q1 Fine-Grained Structural, Outdoor, MEP & Environmental Micro-Profile
  const q1Factors: Array<{ label: string; delta_pct: number; detail: string }> = [];
  if (typeof input.outdoor_area_m2 === 'number' && input.outdoor_area_m2 > 0) {
    const ratio = Math.min(0.8, input.outdoor_area_m2 / Math.max(40, input.area_m2));
    const outdoorBoost = Number(Math.min(5.5, ratio * 9.5).toFixed(1));
    if (outdoorBoost > 0) {
      q1Factors.push({
        label: 'المساحات الخارجية والحديقة (س1)',
        delta_pct: outdoorBoost,
        detail: `مساحة خارجية/حديقة ${input.outdoor_area_m2} م² تُضيف قيمة سوقية واستخدامية (+${outdoorBoost}%)`,
      });
    }
  }
  if (typeof input.ceiling_height_m === 'number' && input.ceiling_height_m > 0) {
    if (input.ceiling_height_m >= 3.3) {
      q1Factors.push({
        label: 'ارتفاع الأسقف (س1)',
        delta_pct: 2.0,
        detail: `ارتفاع سقف مميز ${input.ceiling_height_m}م يعزز جودة الفراغ والتهوية (+2.0%)`,
      });
    } else if (input.ceiling_height_m < 2.75) {
      q1Factors.push({
        label: 'ارتفاع الأسقف (س1)',
        delta_pct: -1.8,
        detail: `ارتفاع سقف منخفض ${input.ceiling_height_m}م دون القياسي (-1.8%)`,
      });
    }
  }
  if (input.wall_floor_materials) {
    if (input.wall_floor_materials.includes('رخام') || input.wall_floor_materials.includes('فاخر')) {
      q1Factors.push({
        label: 'مواد الجدران والأرضيات (س1)',
        delta_pct: 2.4,
        detail: 'مواد بناء وتشطيب فاخرة (رخام/بورسلين/عزل حراري وصوتي) (+2.4%)',
      });
    } else if (input.wall_floor_materials.includes('تجديد') || input.wall_floor_materials.includes('قديم')) {
      q1Factors.push({
        label: 'مواد الجدران والأرضيات (س1)',
        delta_pct: -3.0,
        detail: 'حالة الجدران والأرضيات قديمة وتحتاج أعمال تجديد (-3.0%)',
      });
    }
  }
  if (input.elevator_efficiency) {
    if (input.elevator_efficiency.includes('حديث')) {
      q1Factors.push({
        label: 'كفاءة المصاعد (س1)',
        delta_pct: 1.5,
        detail: 'مصعد حديث عالي الكفاءة مع صيانة دورية (+1.5%)',
      });
    } else if (input.elevator_efficiency.includes('بدون') && input.floor >= 3 && input.usage !== 'أراضي') {
      q1Factors.push({
        label: 'غياب المصعد بالأدوار العليا (س1)',
        delta_pct: -4.2,
        detail: `وحدة بالدور ${input.floor} بدون مصعد (-4.2% على القيمة السوقية والإيجارية)`,
      });
    }
  }
  if (input.mep_power_water_sewage) {
    if (input.mep_power_water_sewage.includes('ممتازة')) {
      q1Factors.push({
        label: 'الأنظمة الهندسية MEP (س1)',
        delta_pct: 1.8,
        detail: 'قدرة كهربائية مستقرة + شبكات مياه وصرف عالية الاعتمادية (+1.8%)',
      });
    } else if (input.mep_power_water_sewage.includes('تدعيم')) {
      q1Factors.push({
        label: 'الأنظمة الهندسية MEP (س1)',
        delta_pct: -3.2,
        detail: 'القدرة الكهربائية أو شبكة المياه والصرف تحتاج تدعيم (-3.2%)',
      });
    }
  }
  if (input.environmental_quality) {
    if (input.environmental_quality.includes('هادئة')) {
      q1Factors.push({
        label: 'المؤشرات البيئية والضوضاء (س1)',
        delta_pct: 2.0,
        detail: 'نطاق منخفض التلوث الهوائي وهادئ بعيد عن الضوضاء الصناعية (+2.0%)',
      });
    } else if (input.environmental_quality.includes('صناعي') || input.environmental_quality.includes('ضوضاء')) {
      const envPenalty = input.usage === 'صناعي' ? 0 : -4.5;
      if (envPenalty !== 0) {
        q1Factors.push({
          label: 'المؤشرات البيئية والضوضاء (س1)',
          delta_pct: envPenalty,
          detail: 'تأثر بقرب نشاط صناعي أو ارتفاع مستوى الضوضاء وتلوث الهواء (-4.5%)',
        });
      }
    }
  }
  const q1AdjPct = Number(
    Math.max(-9, Math.min(9, q1Factors.reduce((s, f) => s + f.delta_pct, 0))).toFixed(1)
  );
  const q1Mult = 1 + q1AdjPct / 100;
  const q1RentMult = 1 + (q1AdjPct * 0.72) / 100; // Independent Q6 rental sensitivity

  // Select governing anchor per Basis of Value (Standard 102)
  let rawAnchorPpm: number;
  let rawMinPpm: number;
  let rawMaxPpm: number;

  if (normalizedScope.basis_of_value === 'تكلفة الإحلال') {
    rawAnchorPpm = Math.round((costResult.depreciated_replacement_value / input.area_m2) * q1Mult);
    rawMinPpm = Math.round(rawAnchorPpm * 0.93);
    rawMaxPpm = Math.round(rawAnchorPpm * 1.07);
  } else if (normalizedScope.basis_of_value === 'القيمة الاستثمارية' && incomeResult.available && incomeResult.dcf_total_value) {
    const dcfPpm = Math.round(incomeResult.dcf_total_value / input.area_m2);
    const capPpm = incomeResult.direct_cap_value
      ? Math.round(incomeResult.direct_cap_value / input.area_m2)
      : dcfPpm;
    rawAnchorPpm = Math.round(dcfPpm * microMult * q1Mult);
    rawMinPpm = Math.round(Math.min(dcfPpm, capPpm) * 0.94 * microMult * q1Mult);
    rawMaxPpm = Math.round(Math.max(dcfPpm, capPpm) * 1.06 * microMult * q1Mult);
  } else {
    rawAnchorPpm = Math.round(
      (marketResult.weighted_ppm || avmPred?.ppm_p50 || Math.round(depreciatedValue / input.area_m2)) * microMult * q1Mult
    );
    rawMinPpm = Math.round(
      (avmPred ? Math.min(avmPred.ppm_p10, Math.round(rawAnchorPpm * 0.92)) : Math.round(rawAnchorPpm * 0.88)) *
        (hasGps ? microMult : 1) *
        q1Mult
    );
    rawMaxPpm = Math.round(
      (avmPred ? Math.max(avmPred.ppm_p90, Math.round(rawAnchorPpm * 1.08)) : Math.round(rawAnchorPpm * 1.12)) *
        (hasGps ? microMult : 1) *
        q1Mult
    );
  }

  const anchorMidPpm = Math.round(rawAnchorPpm * basisMult);
  const finalPpmMin = Math.round(rawMinPpm * basisMult);
  const finalPpmMax = Math.round(rawMaxPpm * basisMult);
  const adjustedRentRange = incomeResult.monthly_rent_range
    ? {
        min: Math.round((incomeResult.monthly_rent_range.min * q1RentMult) / 100) * 100,
        mid: Math.round((incomeResult.monthly_rent_range.mid * q1RentMult) / 100) * 100,
        max: Math.round((incomeResult.monthly_rent_range.max * q1RentMult) / 100) * 100,
      }
    : null;

  const basisEffects: BasisOfValueEffect = {
    basis_of_value: normalizedScope.basis_of_value,
    adjustment_pct: basisAdjustmentPct,
    forced_sale_discount_pct: forcedSaleDiscountPct,
    governing_approach: closestApproach,
    marketing_period_note: marketingPeriodNote,
    note: basisEffectNote,
  };

  // ================= CROSS-APPROACH RECONCILIATION & >20% DIVERGENCE GUARD (App 1 · 4-7-1) =================
  const approachesCompared: Array<{ name: string; value: number }> = [];
  if (marketResult.available && marketResult.indicated_total) {
    approachesCompared.push({ name: 'أسلوب السوق', value: marketResult.indicated_total });
  }
  if (incomeResult.available && incomeResult.direct_cap_value) {
    approachesCompared.push({ name: 'أسلوب الدخل (الرسملة)', value: incomeResult.direct_cap_value });
  }
  if (incomeResult.available && incomeResult.dcf_total_value) {
    approachesCompared.push({ name: 'أسلوب الدخل (DCF 5 سنوات)', value: incomeResult.dcf_total_value });
  }
  approachesCompared.push({ name: 'أسلوب التكلفة', value: costResult.depreciated_replacement_value });

  const appVals = approachesCompared.map((a) => a.value).filter((v) => v > 0);
  const appMin = appVals.length > 0 ? Math.min(...appVals) : 0;
  const appMax = appVals.length > 0 ? Math.max(...appVals) : 0;
  const appAvg = appVals.length > 0 ? appVals.reduce((s, v) => s + v, 0) / appVals.length : 1;
  const spreadPct = appVals.length >= 2 ? Math.round(((appMax - appMin) / Math.max(1, appAvg)) * 100) : 0;
  const divergenceAlert = spreadPct > 20;

  const incomeOnlyMarketWarning =
    normalizedScope.basis_of_value === 'القيمة السوقية' && !marketResult.available && incomeResult.available
      ? 'تنبيه امتثال (قرار 191 · تطبيق 1 · 4-6-3 ص 114): ممنوع الاعتماد على رسملة الدخل بمفردها لإصدار قيمة سوقية؛ يلزم استيفاء 3 صفقات مقارنة فعلية أو اعتماد التوفيق المهني من المقيّم المرخّص.'
      : null;

  const divergenceNote = divergenceAlert
    ? `تنبيه تباين بين الأساليب (${spreadPct}% > 20% — قرار 191 · تطبيق 1 · 4-7-1): الفرق بين أعلى وأدنى أسلوب يتجاوز 20%، وممنوع أخذ متوسط حسابي آلي؛ يجب على المقيّم المرخّص تبرير اختيار الأسلوب الأرجح كتابةً في البند (16).`
    : `توافق مقبول بين الأساليب المتاحة (تباين ${spreadPct}% ≤ 20%) — يُعرض كل أسلوب مستقلًا للترجيح المهني بدون خلط آلي.`;

  const reconciliationSummary: ReconciliationSummary = {
    spread_pct: spreadPct,
    divergence_alert: divergenceAlert,
    divergence_note: divergenceNote,
    approaches_compared: approachesCompared,
    income_only_market_warning: incomeOnlyMarketWarning,
  };

  // ================= STANDARD 106: 18-ITEM REPORT DRAFT =================
  const appraiserDisplay = params.appraiserName
    ? `${params.appraiserName} (ترخيص: ${params.appraiserLicense || 'يُستكمل عند التوقيع'})`
    : 'يُعتمد ويوقّع بواسطة المقيم العقاري المرخص من الهيئة العامة للرقابة المالية';

  const avmVal = avmPred?.validation || avmBundle.validation;
  const winnerModel = avmVal.tournament.find((m) => m.is_winner);
  const staleCount = marketResult.comparables.filter((c) => c.is_stale_over_12m).length;

  const ordinaryAssumptions =
    normalizedScope.assumptions?.trim() ||
    'تفترض خلو الأصل من النزاعات القانونية الظاهرة والرهون غير المفصح عنها، وأن مخرجات المنظومة استرشادية ومقيدة بدرجة الثقة المعلنة.';
  const specialAssumptionsParts: string[] = [];
  if (normalizedScope.special_assumptions) {
    specialAssumptionsParts.push(normalizedScope.special_assumptions);
  }
  if (forcedSaleDiscountPct > 0) {
    specialAssumptionsParts.push(marketingPeriodNote);
  }
  const band14Content =
    specialAssumptionsParts.length > 0
      ? `الافتراضات العادية: ${ordinaryAssumptions} | الافتراضات الخاصة (معيار 101): ${specialAssumptionsParts.join(' — ')}`
      : `الافتراضات العادية: ${ordinaryAssumptions} | الافتراضات الخاصة (معيار 101): لا توجد افتراضات خاصة استثنائية مطبقة على هذه الحالة.`;

  const esgTransitPart =
    nearestLandmarkName && nearestLandmarkDistM !== null
      ? `القرب من المحاور والنقل («${nearestLandmarkName}» على بُعد ${nearestLandmarkDistM}م)`
      : `الارتباط بالمحاور والنقل والمناطق الخضراء داخل نطاق «${zoneRow.name}»`;
  const esgSolarPart = input.view_type.includes('حديقة') || input.view_type.includes('كاملة')
    ? 'إطلالة مفتوحة وتهوية/إضاءة طبيعية مرتفعة'
    : `إطلالة «${input.view_type}»`;

  const floorLabelAr = input.usage === 'أراضي' ? 'أرض فضاء' : input.floor === 0 ? 'الدور الأرضي' : `الدور ${input.floor}`;
  const cleanBasisDetail = basisEffectNote.replace(/^[^:]+:\s*/, '');

  const report18: Array<{ number: number; title: string; standard_ref: string; content: string }> = [
    { number: 1, title: 'نطاق العمل', standard_ref: 'معيار 101 ص 19', content: `تقييم استرشادي بغرض «${normalizedScope.purpose}» ضمن المسار الرسمي لمنظومة التقييم العقاري الذكي.` },
    { number: 2, title: 'الأصل محل التقييم وحقوقه', standard_ref: 'معيار 101 و410 و106', content: `${input.property_type} (${input.usage}) بمساحة ${input.area_m2} م² في ${zoneRow.name} — ${zoneRow.city}، ${floorLabelAr}، تشطيب ${input.finishing}، سنة بناء ${input.year_built}. طبيعة الحقوق والحيازة: «${normalizedScope.property_rights}».` },
    { number: 3, title: 'هوية المقيم المرخص', standard_ref: 'معيار 106 · 30-6', content: appraiserDisplay },
    { number: 4, title: 'العميل / الجهة الطالبة', standard_ref: 'معيار 106 · 30-6', content: normalizedScope.intended_users },
    { number: 5, title: 'الاستخدام المقصود', standard_ref: 'معيار 101 و106', content: normalizedScope.purpose },
    { number: 6, title: 'المستخدمون المقصودون', standard_ref: 'معيار 101 و106', content: `${normalizedScope.intended_users} (للاستخدام الاسترشادي ولا يُعتد به كتقرير نهائي قبل توقيع المقيم المرخص).` },
    { number: 7, title: 'العملة', standard_ref: 'معيار 106 · 30-6', content: normalizedScope.currency || 'الجنيه المصري (EGP)' },
    { number: 8, title: 'تاريخ التقييم', standard_ref: 'معيار 101 و106', content: normalizedScope.valuation_date },
    { number: 9, title: 'أساس القيمة', standard_ref: 'معيار 102 ص 21', content: `${normalizedScope.basis_of_value}: ${cleanBasisDetail}` },
    { number: 10, title: 'أساليب التقييم المستخدمة', standard_ref: 'معيار 103', content: `السوق (${marketResult.available ? `مُطبّق بـ 5 تسويات تشمل الزمن${staleCount > 0 ? ` — ${staleCount} صفقة أقدم من 12 شهرًا` : ''}` : 'مُستبعد بمبرر'}) · الدخل (${incomeResult.available ? 'مُطبّق بمسار إيجار منفصل + DCF 5 سنوات' : 'مُستبعد بمبرر'}) · التكلفة (مُطبّق بترتيب الإهلاك الإلزامي + 4 اختبارات HBU).` },
    { number: 11, title: 'الطريقة والنموذج الآلي (AVM)', standard_ref: 'معيار 105 ص 54', content: `مجمع ذكاء اصطناعي محلي من 5 نماذج (Random Forest + Depth-3 Quantile GBDT + Spatial GWR / Kriging + Isolation Forest + K-Means++) مع تفسير TreeSHAP؛ دقة الاختبار الزمني الصارم: MAPE=${avmVal.mape_pct}%، R²=${avmVal.r2_score}، تغطية نطاق P10–P90=${avmVal.interval_coverage_pct}%${winnerModel ? ` (الأفضل: ${winnerModel.name})` : ''} على الإصدار #${settingsVersion}؛ يعمل كأداة مساعدة فقط.` },
    { number: 12, title: 'مصادر البيانات والمدخلات الهامة', standard_ref: 'معيار 104 ص 51', content: `تم سحب ${pipeline.raw_count} حالة، وتنظيف ${pipeline.duplicates_removed} مكرر و${pipeline.outliers_flagged} شاذ، وتحويل ${pipeline.installments_converted} حالة تقسيط بمعادلة Annuity PV بمعدل خصم ${discountRatePct}%، والاعتماد على ${actualDealsInPool.length} صفقة ومعاينة موثقة وفصل الإعلانات كمؤشر.` },
    { number: 13, title: 'عوامل الاستدامة والأنظمة الهندسية والبيئية (ESG & Q1)', standard_ref: 'معيار 106 ص 57 · س1', content: `كفاءة المرافق والأنظمة الهندسية (MEP): ${input.mep_power_water_sewage || input.utilities} · المصاعد: ${input.elevator_efficiency || 'قياسي'} · المؤشرات البيئية والضوضاء: ${input.environmental_quality || 'متوازن'} · الحالة الإنشائية والعمر الفعلي: ${input.structural_state} (${effectiveAge} سنة من عمر اقتصادي ${econLife} سنة)${input.outdoor_area_m2 ? ` · مساحة خارجية/حديقة: ${input.outdoor_area_m2} م²` : ''}${input.ceiling_height_m ? ` · ارتفاع السقف: ${input.ceiling_height_m}م` : ''} · التوجيه والإضاءة: ${esgSolarPart} · ${esgTransitPart}.` },
    { number: 14, title: 'الافتراضات والافتراضات الخاصة والشروط المقيدة', standard_ref: 'معيار 101 و104', content: band14Content },
    { number: 15, title: 'النتائج التفصيلية لكل أسلوب', standard_ref: 'معيار 103 وتطبيق 1', content: `السوق: ${marketResult.indicated_total ? marketResult.indicated_total.toLocaleString('ar-EG') + ' ج' : 'غير متاح'} | الدخل (رسملة مباشرة): ${incomeResult.direct_cap_value ? incomeResult.direct_cap_value.toLocaleString('ar-EG') + ' ج' : 'غير متاح'} | الدخل (DCF): ${incomeResult.dcf_total_value ? incomeResult.dcf_total_value.toLocaleString('ar-EG') + ' ج' : 'غير متاح'} | التكلفة: ${costResult.depreciated_replacement_value.toLocaleString('ar-EG')} ج.` },
    { number: 16, title: 'مؤشر القيمة والتوفيق المهني والأساس المنطقي', standard_ref: 'تطبيق 1 · 4-7-1', content: sufficientData ? `نطاق استرشادي من ${Math.round(finalPpmMin * input.area_m2).toLocaleString('ar-EG')} إلى ${Math.round(finalPpmMax * input.area_m2).toLocaleString('ar-EG')} ج (بدرجة ثقة ${confScore}% — تباين الأساليب ${spreadPct}%). ${closestReason}${incomeOnlyMarketWarning ? ' ' + incomeOnlyMarketWarning : ''}` : 'بيانات غير كافية لإصدار نطاق موثوق.' },
    { number: 17, title: 'بيان الامتثال لمعايير قرار 191', standard_ref: 'معيار 106 ص 57', content: 'تم إعداد هذا المؤشر الاسترشادي وفق بنود قرار الهيئة العامة للرقابة المالية رقم 191 لسنة 2026، ويتطلب مراجعة واعتماد وتوقيع المقيم المرخص لإصدار شهادة الخبير النهائية.' },
    { number: 18, title: 'تاريخ إصدار المسودة وإصدار المعاملات', standard_ref: 'معيار 106 ص 57', content: `${new Date().toISOString().slice(0, 10)} — إصدار إعدادات الوزارة النشط #${settingsVersion}` },
  ];

  // Build Q1 8-Category Geographic Proximity Matrix from subject coordinates or zone center
  const refLat = hasGps ? input.lat! : (allProperties.find((p) => p.zone_id === zoneRow.id)?.lat ?? 30.02);
  const refLng = hasGps ? input.lng! : (allProperties.find((p) => p.zone_id === zoneRow.id)?.lng ?? 31.47);
  const proxCategories = ['وسط المدينة', 'طريق سريع', 'محور ومونوريل', 'مدرسة دولية', 'جامعة', 'مستشفى وصيدليات', 'مول تجاري', 'نادي وحديقة'] as const;
  const proximityMatrix = proxCategories
    .map((cat) => {
      const candidates = NEW_CAIRO_LANDMARKS.filter((l) => l.category === cat);
      if (candidates.length === 0) return null;
      const best = candidates
        .map((l) => ({ landmark: l.name, distance_m: haversineMeters(refLat, refLng, l.lat, l.lng) }))
        .sort((a, b) => a.distance_m - b.distance_m)[0];
      return { category: String(cat), landmark: best.landmark, distance_m: best.distance_m };
    })
    .filter((x): x is { category: string; landmark: string; distance_m: number } => x !== null);

  const midTotalVal = Math.round(anchorMidPpm * input.area_m2);
  const annualRentMid = adjustedRentRange ? adjustedRentRange.mid * 12 : null;
  const expectedGrossYieldPct =
    annualRentMid && midTotalVal > 0 ? Number(((annualRentMid / midTotalVal) * 100).toFixed(2)) : null;
  const expectedNetYieldPct =
    expectedGrossYieldPct !== null ? Number((expectedGrossYieldPct * (1 - vacancyPct / 100) * (1 - opexPct / 100)).toFixed(2)) : null;

  return {
    output_label: 'مؤشر قيمة استرشادي',
    legal_disclaimer:
      'هذا المخرج «مؤشر قيمة استرشادي» ناتج عن أداة مساعدة، وليس «قيمة سوقية معتمدة». القرار النهائي والتوفيق والتوقيع مسؤولية المقيم العقاري المرخص ولجنة التقييم وفق قرار الرقابة المالية رقم 191 لسنة 2026.',
    settings_version: settingsVersion,
    scope: normalizedScope,
    basis_effects: basisEffects,
    reconciliation: reconciliationSummary,
    zone: {
      id: zoneRow.id,
      city: zoneRow.city,
      name: zoneRow.name,
      code: zoneRow.code,
      last_updated: zoneRow.last_updated,
      admin_hierarchy: getZoneAdminHierarchy(zoneRow.id, zoneRow.city),
    },
    pipeline,
    confidence: {
      score: confScore,
      level: confLevel,
      reason: confReason,
      forced_low_under_5: forcedLowUnder5,
    },
    indicative_summary: {
      sufficient_data: sufficientData,
      insufficient_reason: sufficientData
        ? null
        : 'عدد الحالات المماثلة أقل من الحد الأدنى الموثوق حتى بعد التوسع، لذا يمتنع النظام عن إصدار رقم وهمي ويوجه الحالة لمعاينة ميدانية.',
      price_range: sufficientData
        ? {
            min: Math.round(finalPpmMin * input.area_m2),
            mid: Math.round(anchorMidPpm * input.area_m2),
            max: Math.round(finalPpmMax * input.area_m2),
          }
        : null,
      ppm_range: sufficientData
        ? { min: finalPpmMin, mid: anchorMidPpm, max: finalPpmMax }
        : null,
      rent_range_monthly: adjustedRentRange,
      rent_range_annual: adjustedRentRange
        ? {
            min: adjustedRentRange.min * 12,
            mid: adjustedRentRange.mid * 12,
            max: adjustedRentRange.max * 12,
          }
        : null,
      q1_profile: {
        adjustment_pct: q1AdjPct,
        factors: q1Factors,
        expected_gross_yield_pct: expectedGrossYieldPct,
        expected_net_yield_pct: expectedNetYieldPct,
        proximity_matrix: proximityMatrix,
      },
      closest_approach: closestApproach,
      closest_approach_reason: closestReason,
      micro_location: {
        gps_applied: hasGps,
        adjustment_pct: microAdjPct,
        nearest_landmark: nearestLandmarkName,
        nearest_distance_m: nearestLandmarkDistM,
        note: microLocationNote,
      },
      arabic_explanation:
        avmPred?.arabic_explanation ||
        'البيانات غير كافية لإصدار تفسير إحصائي موثوق؛ يُوصى بإجراء معاينة ميدانية موثقة.',
    },
    avm: avmPred,
    approaches: {
      market: marketResult,
      income: incomeResult,
      cost: costResult,
    },
    report_18_items: report18,
  };
}
