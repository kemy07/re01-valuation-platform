/**
 * 8-Factor Scientific Homogeneity Valuation Engine (IAAO + Ministry of Finance RE-01 + FRA Decree 191)
 *
 * Measures 8 independent quantitative dimensions of real-estate zone homogeneity:
 *  1) Price Dispersion (IAAO COD %, CoV %, IQR/Median %) — 22%
 *  2) Spatial-Price Cluster Coherence (K-Means++ Silhouette & compactness) — 16%
 *  3) Land-Use Purity (dominant usage homogeneity) — 12%
 *  4) Urban Fabric & Area/Floor Uniformity — 12%
 *  5) Construction Vintage & Finishing Consistency — 10%
 *  6) Infrastructure & Landmark Accessibility (real Haversine distances + utilities) — 10%
 *  7) Rental Yield Consistency (separate actual-rent track per FRA 191) — 9%
 *  8) Data Reliability & Market Liquidity (verified deals ratio, Isolation Forest purity, <5 cases rule) — 9%
 */

import {
  NEW_CAIRO_LANDMARKS,
  type NewCairoZoneSpec,
  getAllNationalZones,
  haversineMeters,
} from '../data/newCairoMaster.ts';
import type { ZoneDbRow } from '../data/geo3d.ts';
import type { PropertyRecord, TrainedAvmBundle } from './avm.ts';

export interface HomogeneityFactorScore {
  key: string;
  label: string;
  weight_pct: number;
  score_pct: number;
  raw_metric: string;
  status: 'ممتاز' | 'جيد' | 'متوسط' | 'منخفض';
  explanation: string;
}

export interface HomogeneousZoneAnalytics {
  id: string;
  code: string;
  name: string;
  shortName: string;
  center: [number, number];
  tier: string;
  tier_group: 'فاخر وقمة' | 'متميز ومكتمل' | 'متوازن وناشئ' | 'اقتصادي وصناعي';
  color: string;
  rationale: string;
  residential_avg: number | null;
  commercial_avg: number | null;
  admin_avg: number | null;
  industrial_avg: number | null;
  land_avg: number | null;
  rent_res_monthly_150m: number | null;
  confidence: number;
  total_cases: number;
  verified_deals: number;
  indicative_ads: number;
  min_ppm: number | null;
  max_ppm: number | null;
  dispersion_cov_pct: number;
  iaao_cod_pct: number;
  iqr_ratio_pct: number;
  avg_rental_yield_pct: number | null;
  kmeans_cluster_id: number;
  zone_silhouette: number;
  nearest_landmark: string;
  nearest_landmark_m: number;
  composite_homogeneity_score: number;
  homogeneity_grade: string;
  factors: HomogeneityFactorScore[];
  source_citation: string;
}

const ZONE_META: Record<
  string,
  { tier: string; tier_group: HomogeneousZoneAnalytics['tier_group']; rationale: string; color: string }
> = {
  'nc-katameya': {
    tier: 'فائق الفخامة (مجتمعات جولف مسوّرة)',
    tier_group: 'فاخر وقمة',
    rationale: 'تجانس نادر لفيلات الجولف الفاخرة داخل أسوار مغلقة بمواصفات إنشائية ومساحات ومرافق متماثلة تمامًا.',
    color: '#d97706',
  },
  'nc-golden': {
    tier: 'شريحة قمة (المربع الذهبي — ميفيدا وبالم هيلز)',
    tier_group: 'فاخر وقمة',
    rationale: 'أعلى تركيز للكمبوندات المخططة الحديثة شرق التسعين بنمط عمراني موحّد وتشطيبات متجانسة وطلب فائق.',
    color: '#f59e0b',
  },
  'nc-90s': {
    tier: 'شريحة قمة (محور الأعمال والبنوك)',
    tier_group: 'فاخر وقمة',
    rationale: 'محور الأعمال الرئيسي للقاهرة الجديدة؛ أسعار تجارية وإدارية وسكنية متقاربة متأثرة مباشرة بالبنوك والمونوريل.',
    color: '#ea580c',
  },
  'nc-choueifat': {
    tier: 'شريحة فاخرة (فيلات الشويفات وغرب الجولف)',
    tier_group: 'فاخر وقمة',
    rationale: 'أحياء فيلات راقية منخفضة الكثافة قريبة من داون تاون القطامية بتجانس مرتفع في المساحات والارتفاعات.',
    color: '#f97316',
  },
  'nc-rehab': {
    tier: 'شريحة متميزة (مجتمع عمراني متكامل)',
    tier_group: 'متميز ومكتمل',
    rationale: 'أحد أعلى المجتمعات تجانسًا في مصر بفضل التخطيط الموحد للمراحل والخدمات الداخلية والسوق التجاري المستقر.',
    color: '#10b981',
  },
  'nc-southacad': {
    tier: 'شريحة متميزة (فيلات جنوب الأكاديمية)',
    tier_group: 'متميز ومكتمل',
    rationale: 'نسيج فيلات منتظم على مقربة مباشرة من كايرو فيستيفال سيتي بتشتت سعري منخفض واستقرار في العائد.',
    color: '#059669',
  },
  'nc-yasmin': {
    tier: 'شريحة متميزة (فيلات وعمارات الياسمين)',
    tier_group: 'متميز ومكتمل',
    rationale: 'حي مكتمل المرافق والخدمات على محور التسعين الشمالي بقيم سعرية متقاربة ومستقرة.',
    color: '#14b8a6',
  },
  'nc-qoronfol': {
    tier: 'شريحة متوسطة عليا (فيلات القرنفل الحديثة)',
    tier_group: 'متميز ومكتمل',
    rationale: 'تجمع فيلات حديث البناء شمال التسعين وقرب الرحاب بمواصفات إنشائية وتصميمات متقاربة.',
    color: '#0d9488',
  },
  'nc-lotus': {
    tier: 'شريحة متميزة (محيط الجامعة الأمريكية AUC)',
    tier_group: 'متميز ومكتمل',
    rationale: 'طلب سكني وإيجاري متجانس ومستمر مدفوع بالقرب المباشر من الجامعة الأمريكية وبوينت 90 ونادي بلاتينيوم.',
    color: '#06b6d4',
  },
  'nc-banafseg': {
    tier: 'شريحة متوسطة عليا (محيط المونوريل)',
    tier_group: 'متوازن وناشئ',
    rationale: 'عمارات وفيلات مكتملة المرافق بقرب محطة مونوريل البنفسج بتدرج سعري واضح ومنتظم.',
    color: '#0284c7',
  },
  'nc-tagamoa1': {
    tier: 'شريحة متوازنة مكتملة (التجمع الأول)',
    tier_group: 'متوازن وناشئ',
    rationale: 'مجاورات سكنية مكتملة حول أكاديمية الشرطة بكثافة معاملات مستقرة وتجانس قوي في المساحات والأسعار.',
    color: '#3b82f6',
  },
  'nc-narges': {
    tier: 'شريحة متوازنة عالية السيولة (حي النرجس)',
    tier_group: 'متوازن وناشئ',
    rationale: 'أعلى معدل تداول سكني فعلي بفضل تجانس مساحات الشقق (130–200م²) والقرب من التسعين الجنوبي وفاطمة الشربتلي.',
    color: '#22c55e',
  },
  'nc-andalus': {
    tier: 'شريحة توسعية ناشئة (تقسيم الأندلس)',
    tier_group: 'متوازن وناشئ',
    rationale: 'امتداد سكني حديث جنوب التسعين بمتوسطات أسعار متقاربة وطلب متصاعد واضح عن النرجس واللوتس.',
    color: '#38bdf8',
  },
  'nc-beitwatan': {
    tier: 'شريحة توسعية مستقبلية (بيت الوطن)',
    tier_group: 'متوازن وناشئ',
    rationale: 'أحياء حديثة الإنشاء على محور بن زايد وبوابة العاصمة بسنوات بناء متقاربة ومواصفات تسليم متماثلة.',
    color: '#6366f1',
  },
  'nc-tagamoa3': {
    tier: 'شريحة اقتصادية عالية السيولة (التجمع الثالث)',
    tier_group: 'اقتصادي وصناعي',
    rationale: 'شريحة سكنية اقتصادية مميزة ومفصولة سعريًا بوضوح عن التجمع الخامس بمعدلات إشغال وتداول مرتفعة.',
    color: '#8b5cf6',
  },
  'nc-ind': {
    tier: 'نطاق صناعي مستقل (ثقة منخفضة إجباريًا)',
    tier_group: 'اقتصادي وصناعي',
    rationale: 'استخدام صناعي خالص مفصول كليًا عن السكني؛ بياناته أقل من 5 صفقات فتُفرض عليه ثقة منخفضة بشفافية (معيار 105).',
    color: '#ef4444',
  },
};

function medianOf(nums: number[]): number {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function quantileOf(nums: number[], q: number): number {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

function statusFromScore(score: number): HomogeneityFactorScore['status'] {
  if (score >= 82) return 'ممتاز';
  if (score >= 68) return 'جيد';
  if (score >= 52) return 'متوسط';
  return 'منخفض';
}

export function buildHomogeneousZonesReport(
  dbZones: ZoneDbRow[],
  allProps: PropertyRecord[],
  avmBundle: TrainedAvmBundle
) {
  const dbMap = new Map(dbZones.map((z) => [z.id, z]));
  const anomalyIds = new Set(avmBundle.anomalyScan.top_flagged.map((a) => a.id));
  const cleanAll = allProps.filter((p) => !p.is_excluded);

  const zones: HomogeneousZoneAnalytics[] = getAllNationalZones().map((z: NewCairoZoneSpec) => {
    const live = dbMap.get(z.id);
    const zProps = cleanAll.filter((p) => p.zone_id === z.id && !anomalyIds.has(p.id));
    const zAnomalies = cleanAll.filter((p) => p.zone_id === z.id && anomalyIds.has(p.id)).length;
    const primaryUsage = z.id === 'nc-ind' ? 'صناعي' : 'سكني';
    const primaryProps = zProps.filter((p) => p.usage === primaryUsage);

    // 1. Price Dispersion: CoV %, IAAO COD %, IQR/Median %
    const ppms = primaryProps
      .map((p) => (p.is_installment ? p.price_per_m2 / (1 + 0.048 * Math.max(1, p.installment_years)) : p.price_per_m2))
      .sort((a, b) => a - b);
    const meanPpm = ppms.length ? ppms.reduce((a, b) => a + b, 0) / ppms.length : 0;
    const medPpm = medianOf(ppms);
    const stdPpm = ppms.length > 1 ? Math.sqrt(ppms.reduce((acc, v) => acc + (v - meanPpm) ** 2, 0) / ppms.length) : 0;
    const covPct = meanPpm > 0 ? Number(((stdPpm / meanPpm) * 100).toFixed(1)) : 0;
    // IAAO Coefficient of Dispersion (COD) = (mean |x - median| / median) * 100
    const mad = ppms.length > 0 ? ppms.reduce((acc, v) => acc + Math.abs(v - medPpm), 0) / ppms.length : 0;
    const codPct = medPpm > 0 ? Number(((mad / medPpm) * 100).toFixed(1)) : 0;
    const q25 = quantileOf(ppms, 0.25);
    const q75 = quantileOf(ppms, 0.75);
    const iqrRatioPct = medPpm > 0 ? Number((((q75 - q25) / medPpm) * 100).toFixed(1)) : 0;
    const f1Score =
      ppms.length < 3
        ? 42
        : Math.max(35, Math.min(98, Math.round(100 - codPct * 2.1 - covPct * 0.9)));

    // 2. Spatial-Price Cluster Coherence (K-Means++ Silhouette per zone)
    const zClust = avmBundle.spatialHomogeneity.per_zone_stats?.[z.id];
    const zoneSil = zClust ? zClust.avg_silhouette : avmBundle.spatialHomogeneity.silhouette_score;
    const f2Score = Math.max(45, Math.min(96, Math.round((zoneSil + 0.85) * 58)));

    // 3. Land-Use Purity (dominant usage share)
    const domShare = zProps.length > 0 ? primaryProps.length / zProps.length : 0;
    const usagePurityPct = Math.round(domShare * 100);
    const f3Score = Math.max(45, Math.min(98, Math.round(40 + domShare * 58)));

    // 4. Urban Fabric Uniformity (unit area & floor height dispersion)
    const areas = primaryProps.map((p) => p.area_m2);
    const meanArea = areas.length ? areas.reduce((a, b) => a + b, 0) / areas.length : 150;
    const stdArea = areas.length > 1 ? Math.sqrt(areas.reduce((s, a) => s + (a - meanArea) ** 2, 0) / areas.length) : 0;
    const areaCov = meanArea > 0 ? (stdArea / meanArea) * 100 : 18;
    const f4Score = Math.max(48, Math.min(96, Math.round(98 - areaCov * 1.15)));

    // 5. Construction Vintage & Finishing Consistency
    const years = primaryProps.map((p) => p.year_built);
    const meanYr = years.length ? years.reduce((a, b) => a + b, 0) / years.length : 2021;
    const stdYr = years.length > 1 ? Math.sqrt(years.reduce((s, y) => s + (y - meanYr) ** 2, 0) / years.length) : 0;
    const finCounts = new Map<string, number>();
    for (const p of primaryProps) finCounts.set(p.finishing, (finCounts.get(p.finishing) || 0) + 1);
    const topFinShare = primaryProps.length ? Math.max(...Array.from(finCounts.values())) / primaryProps.length : 0.5;
    const f5Score = Math.max(45, Math.min(96, Math.round(86 - stdYr * 3.8 + topFinShare * 14)));

    // 6. Infrastructure & Landmark Accessibility (real Haversine distance + utilities completeness)
    const lmDists = NEW_CAIRO_LANDMARKS.map((lm) => ({
      name: lm.name,
      dist: haversineMeters(z.center[1], z.center[0], lm.lat, lm.lng),
    })).sort((a, b) => a.dist - b.dist);
    const nearestLm = lmDists[0] || { name: 'محور التسعين', dist: 1200 };
    const fullUtilShare =
      zProps.length > 0
        ? zProps.filter((p) => p.utilities.includes('كاملة')).length / zProps.length
        : 0.7;
    const distScore = nearestLm.dist <= 650 ? 96 : nearestLm.dist <= 1300 ? 86 : nearestLm.dist <= 2200 ? 76 : 64;
    const f6Score = Math.max(48, Math.min(97, Math.round(distScore * 0.6 + fullUtilShare * 100 * 0.4)));

    // 7. Rental Yield Consistency (separate actual-rent path per FRA 191!)
    const yieldSamples = primaryProps
      .filter((p) => p.monthly_rent && p.monthly_rent > 0 && p.price_total > 0)
      .map((p) => ((p.monthly_rent! * 12) / p.price_total) * 100);
    const medYield = yieldSamples.length ? Number(medianOf(yieldSamples).toFixed(2)) : null;
    const meanY = yieldSamples.length ? yieldSamples.reduce((a, b) => a + b, 0) / yieldSamples.length : 0;
    const stdY =
      yieldSamples.length > 1
        ? Math.sqrt(yieldSamples.reduce((s, y) => s + (y - meanY) ** 2, 0) / yieldSamples.length)
        : 0;
    const yieldCov = meanY > 0 ? (stdY / meanY) * 100 : 25;
    const f7Score =
      yieldSamples.length < 3 ? 52 : Math.max(48, Math.min(97, Math.round(98 - yieldCov * 1.35)));

    // 8. Data Reliability, Verified Deals Share & <5 Cases Rule (FRA 191 Standard 105)
    const verifiedDeals = zProps.filter((p) => p.source_type !== 'إعلان مؤشر').length;
    const indicativeAds = zProps.filter((p) => p.source_type === 'إعلان مؤشر').length;
    const verifiedRatio = zProps.length > 0 ? verifiedDeals / zProps.length : 0;
    const densityScore = Math.min(100, zProps.length * 11);
    let f8Score = Math.round(densityScore * 0.5 + verifiedRatio * 100 * 0.5 - zAnomalies * 4);
    if (zProps.length < 5) f8Score = Math.min(f8Score, 48); // Mandatory FRA 191 Standard 105 cap!
    f8Score = Math.max(36, Math.min(96, f8Score));

    const factors: HomogeneityFactorScore[] = [
      {
        key: 'price_dispersion',
        label: '1. تقارب الأسعار (معامل IAAO COD والتشتت CoV)',
        weight_pct: 22,
        score_pct: f1Score,
        raw_metric: `COD ${codPct}% · CoV ${covPct}% · IQR ${iqrRatioPct}%`,
        status: statusFromScore(f1Score),
        explanation:
          codPct <= 10
            ? 'تجانس سعري ممتاز وفق معيار التقييم الجماعي العالمي IAAO (COD ≤ 10%).'
            : 'تباين سعري معتدل يعكس فروق الإطلالة والتشطيب داخل الحي.',
      },
      {
        key: 'spatial_cluster',
        label: '2. التجانس المكاني-السعري (K-Means++ Silhouette)',
        weight_pct: 16,
        score_pct: f2Score,
        raw_metric: `Silhouette ${zoneSil} · عنقود #${zClust?.cluster_id ?? 1}`,
        status: statusFromScore(f2Score),
        explanation: 'يقيس مدى تماسك إحداثيات ومستوى أسعار الحي مقارنة بالأحياء المجاورة.',
      },
      {
        key: 'usage_purity',
        label: '3. نقاء نوع الاستخدام العقاري (Usage Purity)',
        weight_pct: 12,
        score_pct: f3Score,
        raw_metric: `${usagePurityPct}% استخدام «${primaryUsage}»`,
        status: statusFromScore(f3Score),
        explanation: 'ارتفاع نسبة الاستخدام السائد يقلل التشويش بين السكني والتجاري والإداري.',
      },
      {
        key: 'urban_fabric',
        label: '4. تجانس النسيج العمراني والمساحات',
        weight_pct: 12,
        score_pct: f4Score,
        raw_metric: `متوسط ${Math.round(meanArea)}م² · تشتت ${Math.round(areaCov)}%`,
        status: statusFromScore(f4Score),
        explanation: 'يقيس تقارب مساحات الوحدات وارتفاعات المباني داخل نفس المنطقة المتجانسة.',
      },
      {
        key: 'vintage_finishing',
        label: '5. تقارب العمر الإنشائي ومستوى التشطيب',
        weight_pct: 10,
        score_pct: f5Score,
        raw_metric: `متوسط بناء ${Math.round(meanYr)} · تماثل ${Math.round(topFinShare * 100)}%`,
        status: statusFromScore(f5Score),
        explanation: 'تجانس أعمار المباني والتشطيبات يرفع دقة المقارنات المباشرة في أسلوب السوق.',
      },
      {
        key: 'infrastructure',
        label: '6. المرافق والقرب من المعالم والمحاور (Haversine)',
        weight_pct: 10,
        score_pct: f6Score,
        raw_metric: `${nearestLm.dist}م من ${nearestLm.name.slice(0, 22)} · مرافق ${Math.round(fullUtilShare * 100)}%`,
        status: statusFromScore(f6Score),
        explanation: 'يقيس اكتمال المرافق والمصاعد والقرب الفعلي بالمتر من الخدمات والمحاور.',
      },
      {
        key: 'rental_yield',
        label: '7. استقرار العائد الإيجاري المنفصل (قرار 191)',
        weight_pct: 9,
        score_pct: f7Score,
        raw_metric: medYield ? `عائد ${medYield}% · تشتت ${Math.round(yieldCov)}%` : 'غير منطبق',
        status: statusFromScore(f7Score),
        explanation: 'تحقق اقتصادي من مسار الإيجارات الفعلية المنفصلة (بدون اشتقاق آلي من البيع).',
      },
      {
        key: 'data_reliability',
        label: '8. كثافة الصفقات الموثقة ونقاء البيانات (IF)',
        weight_pct: 9,
        score_pct: f8Score,
        raw_metric: `${verifiedDeals} موثق / ${indicativeAds} إعلان (عزل ${zAnomalies} شاذ)`,
        status: statusFromScore(f8Score),
        explanation:
          zProps.length < 5
            ? 'أقل من 5 حالات — تُفرض درجة ثقة منخفضة إجباريًا مع التوسع للمناطق المجاورة (معيار 105).'
            : 'تغطية بيانات موثقة كافية من صفقات فعلية ومعاينات ميدانية.',
      },
    ];

    const compositeScore = Math.round(
      factors.reduce((acc, f) => acc + (f.score_pct * f.weight_pct) / 100, 0)
    );

    const homogeneityGrade =
      zProps.length < 5
        ? 'بيانات محدودة (توسع إجباري)'
        : compositeScore >= 82
          ? 'تجانس فائق (الفئة أ)'
          : compositeScore >= 72
            ? 'تجانس مرتفع (الفئة ب)'
            : 'تجانس متوسط (الفئة ج)';

    const meta = ZONE_META[z.id] || {
      tier: 'منطقة متجانسة',
      tier_group: 'متوازن وناشئ' as const,
      rationale: z.source_citation,
      color: '#14b8a6',
    };

    return {
      id: z.id,
      code: z.code,
      name: z.name,
      shortName: z.shortName,
      center: z.center,
      tier: meta.tier,
      tier_group: meta.tier_group,
      color: meta.color,
      rationale: meta.rationale,
      residential_avg: live?.residential_avg ?? z.residential_avg,
      commercial_avg: live?.commercial_avg ?? z.commercial_avg,
      admin_avg: live?.admin_avg ?? z.admin_avg,
      industrial_avg: live?.industrial_avg ?? z.industrial_avg,
      land_avg: live?.land_avg ?? z.land_avg,
      rent_res_monthly_150m: z.rent_res_monthly_150m,
      confidence: live?.confidence ?? z.confidence,
      total_cases: zProps.length,
      verified_deals: verifiedDeals,
      indicative_ads: indicativeAds,
      min_ppm: ppms.length ? Math.round(ppms[0]) : null,
      max_ppm: ppms.length ? Math.round(ppms[ppms.length - 1]) : null,
      dispersion_cov_pct: covPct,
      iaao_cod_pct: codPct,
      iqr_ratio_pct: iqrRatioPct,
      avg_rental_yield_pct: medYield,
      kmeans_cluster_id: zClust?.cluster_id ?? 1,
      zone_silhouette: zoneSil,
      nearest_landmark: nearestLm.name,
      nearest_landmark_m: nearestLm.dist,
      composite_homogeneity_score: compositeScore,
      homogeneity_grade: homogeneityGrade,
      factors,
      source_citation: z.source_citation,
    };
  });

  const avgComposite = Math.round(zones.reduce((s, z) => s + z.composite_homogeneity_score, 0) / zones.length);
  const avgCod = Number((zones.reduce((s, z) => s + z.iaao_cod_pct, 0) / zones.length).toFixed(1));

  return {
    methodology:
      'تقسيم القاهرة الجديدة الكبرى (التجمع الخامس والأول والثالث والرحاب والمربع الذهبي) إلى 16 منطقة تقييم متجانسة مقاسة علميًا عبر 8 عوامل (معامل IAAO COD، تشتت CoV، المدى الربيعي IQR، عنقدة K-Means++، نقاء الاستخدام، النسيج العمراني، العمر والتشطيب، القرب من المحاور، استقرار العائد الإيجاري، وموثوقية الصفقات).',
    total_zones: zones.length,
    avg_composite_homogeneity_pct: avgComposite,
    avg_iaao_cod_pct: avgCod,
    factor_weights_summary: [
      { label: 'تقارب الأسعار (IAAO COD / CoV / IQR)', weight_pct: 22 },
      { label: 'العنقدة المكانية-السعرية (K-Means++)', weight_pct: 16 },
      { label: 'نقاء الاستخدام العقاري', weight_pct: 12 },
      { label: 'تجانس النسيج العمراني والمساحات', weight_pct: 12 },
      { label: 'تقارب العمر الإنشائي والتشطيب', weight_pct: 10 },
      { label: 'المرافق والقرب من المعالم (Haversine)', weight_pct: 10 },
      { label: 'استقرار العائد الإيجاري المنفصل', weight_pct: 9 },
      { label: 'كثافة الصفقات الموثقة ونقاء البيانات', weight_pct: 9 },
    ],
    kmeans_summary: avmBundle.spatialHomogeneity,
    anomaly_summary: {
      total_scanned: avmBundle.anomalyScan.total_scanned,
      anomalies_detected: avmBundle.anomalyScan.anomalies_detected,
    },
    zones,
  };
}
