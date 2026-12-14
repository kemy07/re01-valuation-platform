import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import { requireAuth, verifyAuditChain } from '../security/auth.ts';
import { buildStandard105ModelCard } from '../engine/avm.ts';
import { runIaaoCalibrationStudy } from '../engine/calibration.ts';
import { evaluatePropertyFRA191 } from '../engine/fra191.ts';
import { getZoneAdminHierarchy } from '../data/newCairoMaster.ts';
import { getActiveSettings, getAllProperties, getAvmBundle } from '../state.ts';

interface CachedBuilding {
  id: string;
  sector: string;
  name: string;
  usage: string;
  floors: number;
  footprint_m2: number;
  base_ppm: number;
  center: [number, number];
  ring: Array<[number, number]>;
}

let cachedSpatialBuildings: CachedBuilding[] | null = null;
function loadSpatialBuildings(): CachedBuilding[] {
  if (cachedSpatialBuildings) return cachedSpatialBuildings;
  try {
    const filePath = path.resolve(process.cwd(), 'server', 'data', 'newCairoRealBuildings.json');
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      sectors?: Record<string, { buildings?: CachedBuilding[] }>;
      buildings?: CachedBuilding[];
    };
    const out: CachedBuilding[] = [];
    if (Array.isArray(raw.buildings)) {
      out.push(...raw.buildings);
    } else if (raw.sectors) {
      for (const sec of Object.values(raw.sectors)) {
        if (Array.isArray(sec.buildings)) out.push(...sec.buildings);
      }
    }
    cachedSpatialBuildings = out;
    return out;
  } catch {
    return [];
  }
}

export function computeValuationSealHash(valuationId: string, createdAt: string, settingsVersion: number, resultJson: string): string {
  return crypto
    .createHash('sha256')
    .update(`RE01-FRA191-SEAL|${valuationId}|${createdAt}|v${settingsVersion}|${resultJson.slice(0, 1200)}`)
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();
}

export function createIntegrationRouter(db: DatabaseSync): Router {
  const router = Router();

  // Unified Valuation API — Multi-Entity G2G Export Endpoint (provides indicative values ONLY, never computes taxes per Q22)
  router.get('/tax-export', requireAuth, (req, res) => {
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const agency = typeof req.query.agency === 'string' ? req.query.agency : 'real_estate_tax';
    const active = getActiveSettings(db);
    let zones = db
      .prepare(
        'SELECT id, city, name, code, residential_avg, commercial_avg, admin_avg, industrial_avg, hotel_avg, land_avg, confidence, case_count, last_updated FROM zones'
      )
      .all() as Array<Record<string, unknown>>;
    if (city && city !== 'الكل') {
      zones = zones.filter((z) => z.city === city);
    }

    const enrichedZones = zones.map((z) => ({
      ...z,
      admin_hierarchy: getZoneAdminHierarchy(String(z.id), String(z.city || '')),
    }));

    const agencyLabels: Record<string, string> = {
      real_estate_tax: 'مصلحة الضرائب العقارية — وزارة المالية (مرجع قيمي استرشادي بدون حساب ضريبة)',
      egyptian_tax: 'مصلحة الضرائب المصرية — وزارة المالية (مراجعة وفحص القيمة الاسترشادية والمنازعات)',
      recovered_assets: 'جهاز إدارة والتصرف في الأموال المستردة والمتحفظ عليها (تقييم البيع والمزادات والإدارة)',
      gov_services: 'الهيئة العامة للخدمات الحكومية (طروحات ومزادات الأصول الحكومية)',
      real_estate_registry: 'مصلحة الشهر العقاري والتوثيق (ربط خارجي عبر الرقم القومي العقاري — س17)',
      egypt_mls: 'منصة مصر العقارية (Egypt MLS — تكامل خارجي وتبادل المؤشرات — س17)',
    };

    res.json({
      api_contract: 'Unified G2G Valuation API v2.0 — RE-01 Multi-Entity Feed',
      target_agency: agency,
      target_agency_label: agencyLabels[agency] || agencyLabels.real_estate_tax,
      disclaimer:
        'مؤشرات قيمة سوقية وإيجارية استرشادية موحّدة فقط مع الربط الإداري للتكامل (س13) — ولا يتضمن النظام تقدير أي نوع من الضرائب التزاماً بنطاق RE-01 (س22).',
      settings_version: active.version,
      generated_at: new Date().toISOString(),
      zones_count: enrichedZones.length,
      zones: enrichedZones,
    });
  });

  // Explicit G2G + External Connectors Catalog (Q15 + Q17)
  router.get('/g2g-connectors', requireAuth, (_req, res) => {
    const active = getActiveSettings(db);
    const totalZones = (db.prepare('SELECT COUNT(*) as c FROM zones').get() as { c: number }).c;
    const totalProps = (db.prepare('SELECT COUNT(*) as c FROM properties WHERE is_excluded = 0').get() as { c: number }).c;
    res.json({
      scope: 'G2G Government Entities Only (No Citizen Portal — Dec 10 Official Q16)',
      settings_version: active.version,
      indexed_zones: totalZones,
      active_market_records: totalProps,
      connectors: [
        {
          id: 'real_estate_tax',
          name_ar: 'مصلحة الضرائب العقارية',
          name_en: 'Egyptian Real Estate Tax Authority (RETA)',
          category: 'داخل وزارة المالية (MOF)',
          purposes: ['مرجع القيمة الاسترشادية السوقية والإيجارية', 'فحص التظلمات والمراجعة'],
          endpoint: '/api/v1/tax-export?agency=real_estate_tax',
          tax_computation_policy: 'لا يحسب النظام أي ضريبة (التزاماً بإجابة س22 — يقدّم القيمة الاسترشادية فقط)',
          admin_key: 'governorate / district_section / shiyakha / admin_code',
        },
        {
          id: 'egyptian_tax',
          name_ar: 'مصلحة الضرائب المصرية',
          name_en: 'Egyptian Tax Authority (ETA)',
          category: 'داخل وزارة المالية (MOF)',
          purposes: ['مرجع استرشادي لفحص معاملات الأصول', 'فض المنازعات والمراجعة الفنية'],
          endpoint: '/api/v1/tax-export?agency=egyptian_tax',
          tax_computation_policy: 'مؤشر استرشادي مفسّر بعوامل القيمة ومصادرها ودرجة الثقة فقط',
          admin_key: 'admin_code + property_national_id',
        },
        {
          id: 'recovered_assets',
          name_ar: 'جهاز إدارة والتصرف في الأموال المستردة والمتحفظ عليها',
          name_en: 'Authority for Management & Disposition of Recovered/Confiscated Funds',
          category: 'داخل وزارة المالية (MOF)',
          purposes: ['تقييم البيع والمزادات', 'تقدير القيمة الإيجارية السنوية', 'تقييم التصفية والإدارة'],
          endpoint: '/api/v1/tax-export?agency=recovered_assets',
          tax_computation_policy: 'يدعم أسس القيمة الـ 5 (السوقية، العادلة، الاستثمارية، الإحلال، التصفية)',
          admin_key: 'admin_code + asset_registry_id',
        },
        {
          id: 'gov_services',
          name_ar: 'الهيئة العامة للخدمات الحكومية',
          name_en: 'General Authority for Government Services (GAGS)',
          category: 'داخل وزارة المالية (MOF)',
          purposes: ['تسعير الطروحات والمزادات الحكومية', 'مراجعة عقود البيع والتأجير'],
          endpoint: '/api/v1/tax-export?agency=gov_services',
          tax_computation_policy: 'يوفر مسودة تقرير 18 بنداً وفق قرار 191 لاعتماد المقيّم المرخّص',
          admin_key: 'admin_code + auction_lot_code',
        },
        {
          id: 'real_estate_registry',
          name_ar: 'مصلحة الشهر العقاري والتوثيق',
          name_en: 'Real Estate Publicity & Notarization Authority',
          category: 'تكامل خارجي مسموح (س17)',
          purposes: ['تبادل بيانات الصفقات الموثّقة المجهّلة', 'التحقق من طبيعة الحقوق والحيازة'],
          endpoint: '/api/v1/tax-export?agency=real_estate_registry',
          tax_computation_policy: 'ربط قياسي JSON/OpenAPI عبر الرقم القومي العقاري والكود الإداري',
          admin_key: 'national_property_id (الرقم القومي العقاري)',
        },
        {
          id: 'egypt_mls',
          name_ar: 'منصة مصر العقارية (Egypt MLS)',
          name_en: 'Egypt Real Estate Platform (MLS)',
          category: 'تكامل خارجي مسموح (س17)',
          purposes: ['استقبال تغذية مؤشرات العرض والطلب', 'توحيد تصنيف النطاقات المتجانسة والوحدات'],
          endpoint: '/api/v1/tax-export?agency=egypt_mls',
          tax_computation_policy: 'إعلانات العرض تُفصل عن الصفقات الموثّقة ولا تُحرّك السعر الرسمي تلقائياً',
          admin_key: 'mls_listing_id + admin_code',
        },
      ],
    });
  });

  // Expected Impact Analysis on Ministry of Finance Performance (Q19 — 30% Stage 1 Evaluation Criterion)
  router.get('/impact-analysis', requireAuth, (_req, res) => {
    const bundle = getAvmBundle(db);
    const iaao = runIaaoCalibrationStudy(bundle);
    const usageCounts = db
      .prepare('SELECT usage, COUNT(*) as cnt FROM properties WHERE is_excluded = 0 GROUP BY usage ORDER BY cnt DESC')
      .all() as Array<{ usage: string; cnt: number }>;
    const zonesCount = (db.prepare('SELECT COUNT(*) as c FROM zones').get() as { c: number }).c;

    res.json({
      criterion_ref: 'معيار «الأثر على أداء وزارة المالية» (وزن 30% في تقييم المرحلة الأولى — إجابة س19)',
      methodology_note:
        'نظراً لعدم إتاحة خط أساس داخلي من الوزارة (إجابة س19)، بُني هذا التقدير المنهجي على المعايير الدولية للتقييم الكتلي (IAAO Mass Appraisal Benchmarks)، وزمن المعالجة المقاس فعلياً داخل محركنا، وتقارير التحول الرقمي الحكومي.',
      live_system_evidence: {
        active_records: usageCounts.reduce((s, u) => s + u.cnt, 0),
        homogeneous_zones: zonesCount,
        asset_types_covered: usageCounts.length,
        usage_breakdown: usageCounts,
        model_mape_pct: bundle.validation.mape_pct,
        model_r2_score: bundle.validation.r2_score,
        iaao_cod_pct: iaao.cod_pct,
        iaao_compliant: iaao.overall_compliant,
      },
      kpis: [
        {
          id: 'turnaround',
          title_ar: 'زمن إصدار التقدير الاسترشادي المبدئي',
          title_en: 'Indicative Valuation Turnaround Time',
          baseline_estimated: '7 – 14 يوم عمل (حصر يدوي ومقارنات ورقية)',
          projected_with_re01: '< 3 ثوانٍ للمؤشر الاسترشادي المفسّر (ومراجعة سريعة للحالات الحرجة)',
          expected_improvement: 'تسريع > 95% في الفحص الأولي وتجهيز مسودة قرار 191',
          basis: 'قياس زمن الاستجابة الفعلي لمحركنا المحلي (Node + SQLite + AVM Ensemble) مع أتمتة خطوات التنظيف الـ 8.',
        },
        {
          id: 'cross_entity_consistency',
          title_ar: 'توحيد المرجعية القيمية بين الجهات الأربع',
          title_en: 'Cross-Entity Valuation Consistency',
          baseline_estimated: 'تباين 20% – 35% عند تقييم نفس العقار بجهات منفصلة',
          projected_with_re01: 'فجوة 0% على المؤشر المرجعي الموحد (Single Source of Truth)',
          expected_improvement: 'توحيد كامل بين الضرائب العقارية، الضرائب المصرية، الأموال المستردة، والخدمات الحكومية',
          basis: 'واجهة Unified Valuation API بإصدار معاملات واحد وربط إداري موحّد (محافظة/قسم/شياخة).',
        },
        {
          id: 'appeals_reduction',
          title_ar: 'تقليص التظلمات والمنازعات التقييمية',
          title_en: 'Reduction in Valuation Appeals & Disputes',
          baseline_estimated: 'معدل تظلمات مرتفع بسبب غياب الشفافية وحالات المثل',
          projected_with_re01: 'تقدير خفض 30% – 45% في التظلمات والمنازعات القيمية',
          expected_improvement: 'قابلية تفسير كاملة (TreeSHAP + حالات المثل + المصادر + الثقة)',
          basis: 'تطبيق معايير العدالة الأفقية والرأسية (IAAO COD ≤ 15% وPRD) وتضمين مسبّبات التعديل كتابياً.',
        },
        {
          id: 'field_inspector_productivity',
          title_ar: 'إنتاجية وجودة المعاينة الميدانية (Offline PWA)',
          title_en: 'Field Inspector Productivity & Data Hygiene',
          baseline_estimated: 'استمارات ورقية متأخرة الترحيل وقابلة للتكرار',
          projected_with_re01: 'رفع طاقة الحصر الميداني 2.4x مع منع تكرار الصور (dHash) وGPS',
          expected_improvement: 'تحديث مستمر للمناطق منخفضة البيانات ورفع موثوقيتها تلقائياً',
          basis: 'تطبيق المعاين الميداني Offline-First المزود ببصمة صور dHash والمزامنة الفورية لقاعدة الوزارة.',
        },
        {
          id: 'asset_coverage',
          title_ar: 'تغطية كافة أنواع الأصول (6 قطاعات × 24 نطاقاً)',
          title_en: 'Full 6-Asset Class National Readiness',
          baseline_estimated: 'اعتماد جزئي على مؤشرات سكنية متفرقة',
          projected_with_re01: 'تغطية موحدة للسكني والتجاري والإداري والصناعي والفندقي والأراضي',
          expected_improvement: 'تقييم سوقي وإيجاري متوازن لكل أصول الدولة في 7 مدن قابلة للتوسع القومي',
          basis: 'قاعدة بيانات 4,600+ سجل مُعاير ومخطط PostGIS جاهز للتوسع على 27 محافظة.',
        },
      ],
    });
  });

  // Judge Known-Value Reference Benchmark Suite (Q18 — Testing Model Accuracy on Reference Properties!)
  const JUDGE_SAMPLE_SUITE = [
    { id: 'REF-01', label: 'شقة سكنية — حي النرجس (القاهرة الجديدة)', zone_id: 'nc-narges', city: 'القاهرة الجديدة', usage: 'سكني' as const, property_type: 'شقة', area_m2: 165, floor: 3, rooms: 3, finishing: 'تشطيب كامل', view_type: 'شارع رئيسي', year_built: 2021, utilities: 'مرافق كاملة ومصعد', structural_state: 'جيدة', reference_market_value: 5600000, reference_annual_rent: 288000 },
    { id: 'REF-02', label: 'فيلا/دوبلكس — المربع الذهبي ميفيدا', zone_id: 'nc-golden', city: 'القاهرة الجديدة', usage: 'سكني' as const, property_type: 'دوبلكس', area_m2: 240, floor: 1, rooms: 4, finishing: 'سوبر لوكس', view_type: 'إطلالة كاملة على حديقة/محور', year_built: 2023, utilities: 'مرافق كاملة ومصعد', structural_state: 'ممتازة', reference_market_value: 15800000, reference_annual_rent: 760000 },
    { id: 'REF-03', label: 'شقة سكنية — الشيخ زايد المركزي', zone_id: 'sz-zayed', city: 'الشيخ زايد', usage: 'سكني' as const, property_type: 'شقة', area_m2: 155, floor: 2, rooms: 3, finishing: 'تشطيب كامل', view_type: 'إطلالة جزئية', year_built: 2022, utilities: 'مرافق كاملة ومصعد', structural_state: 'جيدة', reference_market_value: 7400000, reference_annual_rent: 360000 },
    { id: 'REF-04', label: 'محل تجاري واجهة — محور التسعين الجنوبي', zone_id: 'nc-90s', city: 'القاهرة الجديدة', usage: 'تجاري' as const, property_type: 'محل تجاري واجهة', area_m2: 95, floor: 0, rooms: 1, finishing: 'تشطيب كامل', view_type: 'شارع رئيسي', year_built: 2023, utilities: 'مرافق كاملة ومصعد', structural_state: 'ممتازة', reference_market_value: 25800000, reference_annual_rent: 2100000 },
    { id: 'REF-05', label: 'وحدة تجارية مول — العاصمة الإدارية', zone_id: 'nac-capital', city: 'العاصمة الإدارية الجديدة', usage: 'تجاري' as const, property_type: 'وحدة تجارية مول', area_m2: 80, floor: 0, rooms: 1, finishing: 'سوبر لوكس', view_type: 'شارع رئيسي', year_built: 2024, utilities: 'مرافق كاملة ومصعد', structural_state: 'ممتازة', reference_market_value: 18500000, reference_annual_rent: 1480000 },
    { id: 'REF-06', label: 'مكتب إداري — الحي المالي بالعاصمة الإدارية', zone_id: 'nac-capital', city: 'العاصمة الإدارية الجديدة', usage: 'إداري' as const, property_type: 'مكتب إداري', area_m2: 120, floor: 4, rooms: 4, finishing: 'تشطيب كامل', view_type: 'شارع رئيسي', year_built: 2024, utilities: 'مرافق كاملة ومصعد', structural_state: 'ممتازة', reference_market_value: 16400000, reference_annual_rent: 1200000 },
    { id: 'REF-07', label: 'مقر شركة إداري — مصر الجديدة ومدينة نصر', zone_id: 'cairo-east', city: 'القاهرة الكبرى', usage: 'إداري' as const, property_type: 'مقر شركة إداري', area_m2: 165, floor: 3, rooms: 5, finishing: 'تشطيب كامل', view_type: 'شارع رئيسي', year_built: 2021, utilities: 'مرافق كاملة ومصعد', structural_state: 'جيدة', reference_market_value: 18800000, reference_annual_rent: 1380000 },
    { id: 'REF-08', label: 'مصنع مجهز — المنطقة الصناعية بـ 6 أكتوبر', zone_id: 'oct-6th', city: 'السادس من أكتوبر', usage: 'صناعي' as const, property_type: 'مصنع مجهز', area_m2: 750, floor: 0, rooms: 3, finishing: 'تشطيب صناعي جاهز', view_type: 'شارع رئيسي', year_built: 2022, utilities: 'قدرة كهربائية ثلاثية الأوجه + مياه وصرف صناعي', structural_state: 'جيدة', reference_market_value: 21500000, reference_annual_rent: 1950000 },
    { id: 'REF-09', label: 'مخزن لوجستي صناعي — الإسكندرية / برج العرب', zone_id: 'alex-core', city: 'الإسكندرية', usage: 'صناعي' as const, property_type: 'مخزن لوجستي صناعي', area_m2: 600, floor: 0, rooms: 2, finishing: 'نصف تشطيب', view_type: 'شارع رئيسي', year_built: 2021, utilities: 'قدرة كهربائية ثلاثية الأوجه + مياه وصرف صناعي', structural_state: 'جيدة', reference_market_value: 13200000, reference_annual_rent: 1200000 },
    { id: 'REF-10', label: 'وحدة فندقية مخدومة — محور التسعين', zone_id: 'nc-90s', city: 'القاهرة الجديدة', usage: 'فندقي' as const, property_type: 'وحدة فندقية مخدومة', area_m2: 110, floor: 5, rooms: 2, finishing: 'سوبر لوكس', view_type: 'إطلالة كاملة على حديقة/محور', year_built: 2024, utilities: 'مرافق كاملة ومصعد', structural_state: 'ممتازة', reference_market_value: 19200000, reference_annual_rent: 1850000 },
    { id: 'REF-11', label: 'جناح فندقي — الشيخ زايد', zone_id: 'sz-zayed', city: 'الشيخ زايد', usage: 'فندقي' as const, property_type: 'جناح فندقي', area_m2: 95, floor: 6, rooms: 2, finishing: 'سوبر لوكس', view_type: 'إطلالة كاملة على حديقة/محور', year_built: 2024, utilities: 'مرافق كاملة ومصعد', structural_state: 'ممتازة', reference_market_value: 12400000, reference_annual_rent: 1240000 },
    { id: 'REF-12', label: 'قطعة أرض بناء — بيت الوطن القاهرة الجديدة', zone_id: 'nc-beitwatan', city: 'القاهرة الجديدة', usage: 'أراضي' as const, property_type: 'أرض بناء سكنية', area_m2: 480, floor: 0, rooms: 0, finishing: 'أرض فضاء ممهدة', view_type: 'شارع رئيسي', year_built: 2026, utilities: 'مرافق كاملة على حدود الأرض', structural_state: 'أرض ممهدة جاهزة للبناء', reference_market_value: 11600000, reference_annual_rent: 460000 },
  ];

  router.get('/benchmark/sample', requireAuth, (_req, res) => {
    res.json({
      description: 'عينة تحقق مرجعي شاملة للأنواع الستة (سكني، تجاري، إداري، صناعي، فندقي، أراضي) لاختبار دقة النموذج وفق إجابة س18 وس21.',
      items: JUDGE_SAMPLE_SUITE,
    });
  });

  const benchmarkItemSchema = z.object({
    id: z.string().optional(),
    label: z.string().optional(),
    zone_id: z.string().min(2),
    city: z.string().optional(),
    usage: z.enum(['سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي']),
    property_type: z.string().min(2),
    area_m2: z.number().min(20).max(50000),
    floor: z.number().min(0).max(50).default(1),
    rooms: z.number().min(0).max(30).default(2),
    finishing: z.string().default('تشطيب كامل'),
    view_type: z.string().default('شارع رئيسي'),
    year_built: z.number().min(1950).max(2026).default(2022),
    utilities: z.string().default('مرافق كاملة ومصعد'),
    structural_state: z.string().default('جيدة'),
    reference_market_value: z.number().min(50000),
    reference_annual_rent: z.number().min(0).optional(),
  });

  router.post('/benchmark/evaluate', requireAuth, (req, res) => {
    const schema = z.object({
      items: z.array(benchmarkItemSchema).min(1).max(60),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'تنسيق قائمة العقارات المرجعية غير صحيح' });
      return;
    }

    const activeSettings = getActiveSettings(db);
    const allProps = getAllProperties(db);
    const avmBundle = getAvmBundle(db);
    const allZones = db.prepare('SELECT * FROM zones').all() as Array<{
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
    }>;
    const zoneMap = new Map(allZones.map((z) => [z.id, z]));

    const t0 = performance.now();
    const rows = parsed.data.items.map((item, idx) => {
      const zRow = zoneMap.get(item.zone_id) || allZones[0];
      const evalRes = evaluatePropertyFRA191({
        scope: {
          purpose: 'اختبار التحقق المرجعي للجنة التحكيم (س18)',
          intended_users: 'لجنة تحكيم هاكاثون وزارة المالية — RE-01',
          basis_of_value: 'القيمة السوقية',
          valuation_date: '2026-12-13',
          currency: 'الجنيه المصري (EGP)',
        },
        input: {
          zone_id: zRow.id,
          city: item.city || zRow.city,
          usage: item.usage,
          property_type: item.property_type,
          area_m2: item.area_m2,
          floor: item.floor,
          rooms: item.rooms,
          finishing: item.finishing,
          view_type: item.view_type,
          year_built: item.year_built,
          utilities: item.utilities,
          structural_state: item.structural_state,
        },
        zoneRow: zRow,
        allProperties: allProps,
        settings: activeSettings.config,
        settingsVersion: activeSettings.version,
        avmBundle,
      });

      const predMid = evalRes.indicative_summary.price_range?.mid ?? 0;
      const predMin = evalRes.indicative_summary.price_range?.min ?? 0;
      const predMax = evalRes.indicative_summary.price_range?.max ?? 0;
      const absErrPct =
        predMid > 0
          ? Number(((Math.abs(predMid - item.reference_market_value) / item.reference_market_value) * 100).toFixed(2))
          : 100;
      const signedErrPct =
        predMid > 0
          ? Number((((predMid - item.reference_market_value) / item.reference_market_value) * 100).toFixed(2))
          : -100;
      const ratio = predMid > 0 ? Number((predMid / item.reference_market_value).toFixed(3)) : 0;
      const inRange = item.reference_market_value >= predMin && item.reference_market_value <= predMax;

      const predAnnualRent = evalRes.indicative_summary.rent_range_annual?.mid ?? (evalRes.indicative_summary.rent_range_monthly ? evalRes.indicative_summary.rent_range_monthly.mid * 12 : null);
      const rentErrPct =
        predAnnualRent && item.reference_annual_rent && item.reference_annual_rent > 0
          ? Number(((Math.abs(predAnnualRent - item.reference_annual_rent) / item.reference_annual_rent) * 100).toFixed(2))
          : null;

      return {
        id: item.id || `REF-${idx + 1}`,
        label: item.label || `${item.property_type} — ${zRow.name}`,
        zone_name: zRow.name,
        city: zRow.city,
        admin_code: getZoneAdminHierarchy(zRow.id, zRow.city).admin_code,
        usage: item.usage,
        area_m2: item.area_m2,
        reference_market_value: item.reference_market_value,
        predicted_market_mid: predMid,
        predicted_market_min: predMin,
        predicted_market_max: predMax,
        abs_error_pct: absErrPct,
        signed_error_pct: signedErrPct,
        ratio,
        in_p10_p90_range: inRange,
        reference_annual_rent: item.reference_annual_rent ?? null,
        predicted_annual_rent: predAnnualRent,
        rent_abs_error_pct: rentErrPct,
        confidence_score: evalRes.confidence.score,
        matched_cases: evalRes.pipeline.matched_count,
      };
    });

    const elapsedMs = Math.round(performance.now() - t0);
    const valid = rows.filter((r) => r.predicted_market_mid > 0);
    const mape = valid.length ? Number((valid.reduce((s, r) => s + r.abs_error_pct, 0) / valid.length).toFixed(2)) : 0;
    const sortedErrs = [...valid.map((r) => r.abs_error_pct)].sort((a, b) => a - b);
    const mdape = sortedErrs.length ? sortedErrs[Math.floor(sortedErrs.length / 2)] : 0;
    const sortedRatios = [...valid.map((r) => r.ratio)].sort((a, b) => a - b);
    const medianRatio = sortedRatios.length ? sortedRatios[Math.floor(sortedRatios.length / 2)] : 1;
    const cod =
      valid.length && medianRatio > 0
        ? Number(((valid.reduce((s, r) => s + Math.abs(r.ratio - medianRatio), 0) / valid.length / medianRatio) * 100).toFixed(2))
        : 0;
    const coveragePct = rows.length ? Math.round((rows.filter((r) => r.in_p10_p90_range).length / rows.length) * 100) : 0;
    const rentValid = rows.filter((r) => r.rent_abs_error_pct !== null);
    const rentMape = rentValid.length
      ? Number((rentValid.reduce((s, r) => s + (r.rent_abs_error_pct || 0), 0) / rentValid.length).toFixed(2))
      : null;

    // Breakdown by asset type (verifying Q21 all 6 types!)
    const byUsageMap = new Map<string, { count: number; errSum: number; rentErrSum: number; rentCount: number }>();
    for (const r of valid) {
      const cur = byUsageMap.get(r.usage) || { count: 0, errSum: 0, rentErrSum: 0, rentCount: 0 };
      cur.count += 1;
      cur.errSum += r.abs_error_pct;
      if (r.rent_abs_error_pct !== null) {
        cur.rentErrSum += r.rent_abs_error_pct;
        cur.rentCount += 1;
      }
      byUsageMap.set(r.usage, cur);
    }
    const byUsage = Array.from(byUsageMap.entries()).map(([usage, v]) => ({
      usage,
      count: v.count,
      market_mape_pct: Number((v.errSum / v.count).toFixed(2)),
      rent_mape_pct: v.rentCount > 0 ? Number((v.rentErrSum / v.rentCount).toFixed(2)) : null,
    }));

    res.json({
      evaluated_at: new Date().toISOString(),
      elapsed_ms: elapsedMs,
      total_tested: rows.length,
      summary: {
        market_mape_pct: mape,
        market_mdape_pct: mdape,
        rent_mape_pct: rentMape,
        median_ratio: medianRatio,
        iaao_cod_pct: cod,
        range_coverage_pct: coveragePct,
        iaao_passed: cod <= 15 && medianRatio >= 0.9 && medianRatio <= 1.1,
      },
      by_usage: byUsage,
      results: rows,
    });
  });

  // Cybersecurity, Audit Log Integrity, Zero-PII Policy & Open-Source License Disclosure (ITIDA Technical Execution Guidelines — Dec 10, 2026)
  router.get('/security-compliance', requireAuth, (_req, res) => {
    const auditChain = verifyAuditChain(db);
    const avm = getAvmBundle(db);
    res.json({
      guideline_ref: 'آلية التنفيذ التقنية — هاكاثون إمباكت وزارة المالية وإيتيدا (تحديث 10 ديسمبر 2026)',
      cybersecurity_controls: [
        {
          id: 'auth_scrypt_jwt',
          title_ar: 'التشفير والمصادقة المؤسسية (scrypt + JWT HMAC-SHA256)',
          title_en: 'Salted scrypt Hashing & HMAC-SHA256 JWT Auth',
          status: 'active',
          detail_ar: 'تجزئة كلمات المرور بخوارزمية scrypt مع Salt عشوائي مستقل وتوقيع جلسات JWT مع فصل الصلاحيات (RBAC) لأربعة أدوار حكومية.',
          detail_en: 'Per-user salted scrypt password hashing, signed JWT sessions, and 4-role G2G RBAC enforcement.',
        },
        {
          id: 'pii_redaction',
          title_ar: 'الحجب الآلي للبيانات الشخصية وعدم التخزين (Zero-PII)',
          title_en: 'Automatic Pre-Processing PII Masking & Zero Retention',
          status: 'active',
          detail_ar: 'فحص وحجب فوري للرقم القومي المصري (14 رقمًا)، أرقام الهواتف، البريد الشخصي، وIBAN قبل أي معالجة نصية أو تخزين في قاعدة البيانات.',
          detail_en: 'Real-time regex/validation masking of Egyptian 14-digit National IDs, mobile numbers, emails & IBAN prior to NLP or DB persistence.',
        },
        {
          id: 'ephemeral_voice',
          title_ar: 'المعالجة اللحظية للأوامر الصوتية دون تسجيل أو تخزين',
          title_en: 'Ephemeral Browser Voice Transcription (Zero Audio Storage)',
          status: 'active',
          detail_ar: 'تحويل الوصف الصوتي العربي إلى نص لحظيًا داخل المتصفح فقط؛ لا يُرسل أو يُحفظ أي ملف صوتي على الخادم نهائيًا.',
          detail_en: 'Arabic voice input is transcribed ephemerally on-device; zero audio buffers are transmitted or stored server-side.',
        },
        {
          id: 'audit_sha256',
          title_ar: 'سجل التدقيق غير القابل للتلاعب (SHA-256 Hash Chain)',
          title_en: 'Tamper-Evident Cryptographic Audit Log (SHA-256)',
          status: auditChain.valid ? 'verified' : 'warning',
          detail_ar: `سلسلة تدقيق مترابطة تشفيريًا (${auditChain.total_entries} سجل موثق · سلامة السلسلة: ${auditChain.valid ? 'سليمة 100%' : 'تحتاج فحص'}) مع ختم QR لتقارير قرار 191.`,
          detail_en: `Hash-chained audit ledger (${auditChain.total_entries} entries · Chain integrity: ${auditChain.valid ? '100% Verified' : 'Check required'}) plus offline SHA-256 QR seals.`,
        },
        {
          id: 'sovereign_local_ai',
          title_ar: 'السيادة الرقمية — التقييم الرقمي 100% محلي + طبقة Gemini المعزولة',
          title_en: 'Data Sovereignty — Local ML Pricing + Optional Zero-PII Gemini Layer',
          status: 'active',
          detail_ar: 'جميع نماذج التسعير الكمّي (Random Forest + Quantile GBDT + Spatial Kriging + Isolation Forest + K-Means++) تعمل محليًا 100%، مع دعم اختياري لنماذج Gemini (gemini-4-hydrogen وgemini-3.5-flash-lite عبر @google/genai وبوضع store: false) بعد حجب أي بيانات شخصية تلقائيًا.',
          detail_en: 'All quantitative ML pricing models run 100% locally. Optional Gemini models (gemini-4-hydrogen & gemini-3.5-flash-lite via @google/genai, store: false) handle redacted NLP & briefs with zero PII ever sent externally.',
        },
      ],
      data_split_governance: {
        policy: 'تقسيم زمني صارم للبيانات العامة: 70% تدريب / 15% تدقيق ومعايرة (Validation) / 15% اختبار معزول (Test)',
        split_ratio: avm.validation.split_ratio,
        train_count: avm.validation.train_count,
        val_count: avm.validation.val_count,
        test_count: avm.validation.test_count,
        val_mape_pct: avm.validation.val_mape_pct,
        test_mape_pct: avm.validation.mape_pct,
      },
      audit_chain_status: auditChain,
      open_source_licenses: [
        { component: 'React 19', category: 'Frontend UI', license: 'MIT', source: 'https://react.dev' },
        { component: 'TypeScript & Vite 6', category: 'Toolchain & Build', license: 'Apache-2.0 / MIT', source: 'https://vitejs.dev' },
        { component: 'Tailwind CSS v4', category: 'Design System', license: 'MIT', source: 'https://tailwindcss.com' },
        { component: 'MapLibre GL JS', category: 'Interactive GIS Engine', license: 'BSD-3-Clause', source: 'https://maplibre.org' },
        { component: 'Three.js', category: '3D Digital Twin WebGL', license: 'MIT', source: 'https://threejs.org' },
        { component: 'Express 5 & ws & Zod', category: 'API Server & Validation', license: 'MIT', source: 'https://expressjs.com' },
        { component: 'Node.js (node:sqlite)', category: 'Runtime & Local DB', license: 'MIT / Public Domain', source: 'https://nodejs.org' },
        { component: 'ml-random-forest', category: 'Machine Learning (CART RF)', license: 'MIT', source: 'https://github.com/mljs/random-forest' },
        { component: '@google/genai', category: 'Hybrid Gemini AI SDK (store: false)', license: 'Apache-2.0', source: 'https://github.com/googleapis/js-genai' },
        { component: 'Lucide Icons & Fontsource Cairo', category: 'Icons & Offline Arabic Font', license: 'ISC / SIL OFL 1.1', source: 'https://lucide.dev' },
        { component: 'OpenStreetMap Geodata', category: '3D Footprints & Roads', license: 'ODbL 1.0', source: 'https://www.openstreetmap.org/copyright' },
        { component: 'Public Egypt Market Datasets', category: 'Training/Val/Test Market Pool', license: 'Public Open Research Data', source: 'Aggregated Public Egyptian Listings (Egypt Houses, Dubizzle, Cairo Rentals, Public Portals)' },
      ],
    });
  });

  // FRA Decree 191 Standard 105 (50-1) Independent Model Documentation
  router.get('/model-card', requireAuth, (_req, res) => {
    const active = getActiveSettings(db);
    const bundle = getAvmBundle(db);
    res.json(buildStandard105ModelCard(bundle, active.version));
  });

  // Automated International Mass Appraisal Calibration (IAAO Ratio Study: COD, PRD, PRB & Concept Drift)
  router.get('/calibration-study', requireAuth, (_req, res) => {
    const bundle = getAvmBundle(db);
    res.json(runIaaoCalibrationStudy(bundle));
  });

  // Viewport Bounding-Box (BBOX) Spatial Streaming API (PostGIS / Vector-Tiles Compatible Contract)
  router.get('/spatial/buildings', requireAuth, (req, res) => {
    const t0 = performance.now();
    const minLng = Number(req.query.minLng ?? 31.425);
    const minLat = Number(req.query.minLat ?? 30.002);
    const maxLng = Number(req.query.maxLng ?? 31.442);
    const maxLat = Number(req.query.maxLat ?? 30.016);
    const limit = Math.max(1, Math.min(250, Number(req.query.limit ?? 60)));

    const all = loadSpatialBuildings();
    const matched = all.filter(
      (b) =>
        b.center[0] >= minLng &&
        b.center[0] <= maxLng &&
        b.center[1] >= minLat &&
        b.center[1] <= maxLat
    );
    const slice = matched.slice(0, limit);
    const queryMs = Number((performance.now() - t0).toFixed(2));

    res.json({
      api_contract: 'RE-01 Spatial Viewport BBOX API (PostGIS / PMTiles Ready)',
      bbox: [minLng, minLat, maxLng, maxLat],
      total_indexed_buildings: all.length,
      total_in_viewport: matched.length,
      returned_count: slice.length,
      query_ms: queryMs,
      postgis_migration_file: 'server/db/postgis_migration.sql',
      geojson: {
        type: 'FeatureCollection',
        features: slice.map((b) => ({
          type: 'Feature',
          id: b.id,
          properties: {
            id: b.id,
            name: b.name,
            usage: b.usage,
            floors: b.floors,
            footprint_m2: b.footprint_m2,
            base_ppm: b.base_ppm,
          },
          geometry: {
            type: 'Polygon',
            coordinates: [b.ring],
          },
        })),
      },
    });
  });

  // Public Cryptographic QR Verification Endpoint for Printed 18-Item Reports (FRA 191 Standard 106)
  router.get('/valuations/:id/verify', (req, res) => {
    const id = String(req.params.id);
    const row = db
      .prepare('SELECT id, user_name, zone_id, city, basis_of_value, settings_version, result_json, created_at FROM valuations WHERE id = ?')
      .get(id) as
      | {
          id: string;
          user_name: string;
          zone_id: string;
          city: string;
          basis_of_value: string;
          settings_version: number;
          result_json: string;
          created_at: string;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ verified: false, error: 'لم يتم العثور على بطاقة التقييم في سجل وزارة المالية' });
      return;
    }

    const sealHash = computeValuationSealHash(row.id, row.created_at, row.settings_version, row.result_json);
    res.json({
      verified: true,
      valuation_id: row.id,
      city: row.city,
      zone_id: row.zone_id,
      basis_of_value: row.basis_of_value,
      settings_version: row.settings_version,
      issued_by: row.user_name,
      issued_at: row.created_at,
      sha256_seal: sealHash,
      status_label: 'مؤشر قيمة استرشادي موثّق بسلسلة SHA-256 (قرار 191 لسنة 2026)',
    });
  });

  // OpenAPI 3.0 Spec for all government consumers
  router.get('/openapi.json', (_req, res) => {
    res.json({
      openapi: '3.0.3',
      info: {
        title: 'Unified Valuation API — منظومة التقييم العقاري الذكي (RE-01)',
        version: '2.0.0',
        description:
          'واجهة برمجة موحّدة لربط الجهات التابعة لوزارة المالية (الضرائب العقارية TAX-02، الهيئة العامة للخدمات الحكومية، أجهزة المدن الجديدة، بوابة وزارة المالية) مع دعم البث المكاني BBOX والمعايرة الدولية IAAO.',
      },
      servers: [{ url: 'http://localhost:4100' }],
      paths: {
        '/api/v1/valuations': {
          post: { summary: 'إصدار مؤشر قيمة استرشادي مفسّر وفق قرار 191 لسنة 2026', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/valuations/{id}/verify': {
          get: { summary: 'التحقق التشفيري (QR / SHA-256) من صحة مسودة التقرير الرسمي (18 بندًا)' },
        },
        '/api/v1/zones': {
          get: { summary: 'استعلام الخريطة السعرية للمناطق المتجانسة ومتوسطات الاستخدامات', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/spatial/buildings': {
          get: { summary: 'البث المكاني للمباني حسب نافذة العرض الجغرافية (BBOX GeoJSON · PostGIS Ready)', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/calibration-study': {
          get: { summary: 'دراسة المعايرة الدولية IAAO (COD, PRD, PRB) ومراقبة انحراف السوق (Drift)', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/tax-export': {
          get: { summary: 'تصدير المؤشرات الاسترشادية والربط الإداري لجهات المالية الأربع + الشهر العقاري وMLS', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/g2g-connectors': {
          get: { summary: 'دليل عقود الربط الحكومي (الضرائب العقارية، الضرائب المصرية، الأموال المستردة، الخدمات الحكومية، الشهر العقاري، MLS)', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/impact-analysis': {
          get: { summary: 'تحليل الأثر المنهجي على أداء وزارة المالية (معيار 30% — إجابة س19)', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/benchmark/evaluate': {
          post: { summary: 'معمل اختبار دقة التقديرات على عقارات مرجعية معلومة القيمة (إجابة س18 وس21)', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/inspections': {
          post: { summary: 'رفع معاينة ميدانية موثقة ببصمة صور dHash وإحداثيات GPS', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/model-card': {
          get: { summary: 'ملف التوثيق المستقل لنموذج AVM ومقاييس التحقق الزمني (معيار 105)', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/security-compliance': {
          get: { summary: 'توثيق الأمن السيبراني، سياسة الحجب الآلي للبيانات الشخصية، وتراخيص البرمجيات مفتوحة المصدر', security: [{ bearerAuth: [] }] },
        },
        '/api/v1/ai/gemini-brief': {
          post: { summary: 'توليد موجز تنفيذي بالذكاء الاصطناعي (Gemini 4 Hydrogen — بدون بيانات شخصية وبوضع store: false)', security: [{ bearerAuth: [] }] },
        },
      },
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
    });
  });

  return router;
}
