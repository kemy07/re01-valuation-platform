import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpenCheck,
  Building,
  CheckCircle2,
  Code2,
  FileSpreadsheet,
  Play,
  Plug,
  Printer,
  ShieldCheck,
  Target,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { useLanguage } from '../context/LanguageContext.tsx';

interface ModelCardData {
  standard_ref: string;
  document_title: string;
  model_name: string;
  target_variable: string;
  active_settings_version: number;
  selection_rationale: string;
  active_models?: Array<{ name: string; type: string; fra191_clause: string; role: string }>;
  inputs: string[];
  outputs: string[];
  usage_limitations: string[];
  quality_control_metrics: {
    train_count: number;
    val_count?: number;
    test_count: number;
    split_ratio?: string;
    cutoff_date: string;
    val_cutoff_date?: string;
    val_mape_pct?: number;
    mape_pct: number;
    r2_score?: number;
    interval_coverage_pct: number;
    pinball_loss_q50: number;
    trained_at: string;
  };
}

interface SecurityComplianceData {
  guideline_ref: string;
  cybersecurity_controls: Array<{
    id: string;
    title_ar: string;
    title_en: string;
    status: string;
    detail_ar: string;
    detail_en: string;
  }>;
  data_split_governance: {
    policy: string;
    split_ratio: string;
    train_count: number;
    val_count: number;
    test_count: number;
    val_mape_pct: number;
    test_mape_pct: number;
  };
  audit_chain_status: {
    valid: boolean;
    total_entries: number;
  };
  open_source_licenses: Array<{
    component: string;
    category: string;
    license: string;
    source: string;
  }>;
}

interface ImpactKpi {
  id: string;
  title_ar: string;
  title_en: string;
  baseline_estimated: string;
  projected_with_re01: string;
  expected_improvement: string;
  basis: string;
}

interface ImpactAnalysisData {
  criterion_ref: string;
  methodology_note: string;
  live_system_evidence: {
    active_records: number;
    homogeneous_zones: number;
    asset_types_covered: number;
    usage_breakdown: Array<{ usage: string; cnt: number }>;
    model_mape_pct: number;
    model_r2_score: number;
    iaao_cod_pct: number;
    iaao_compliant: boolean;
  };
  kpis: ImpactKpi[];
}

interface BenchmarkRow {
  id: string;
  label: string;
  zone_name: string;
  city: string;
  admin_code: string;
  usage: string;
  area_m2: number;
  reference_market_value: number;
  predicted_market_mid: number;
  predicted_market_min: number;
  predicted_market_max: number;
  abs_error_pct: number;
  signed_error_pct: number;
  ratio: number;
  in_p10_p90_range: boolean;
  reference_annual_rent: number | null;
  predicted_annual_rent: number | null;
  rent_abs_error_pct: number | null;
  confidence_score: number;
  matched_cases: number;
}

interface BenchmarkEvalResponse {
  evaluated_at: string;
  elapsed_ms: number;
  total_tested: number;
  summary: {
    market_mape_pct: number;
    market_mdape_pct: number;
    rent_mape_pct: number | null;
    median_ratio: number;
    iaao_cod_pct: number;
    range_coverage_pct: number;
    iaao_passed: boolean;
  };
  by_usage: Array<{ usage: string; count: number; market_mape_pct: number; rent_mape_pct: number | null }>;
  results: BenchmarkRow[];
}

const CONSUMERS = [
  {
    nameAr: 'مصلحة الضرائب العقارية (داخل وزارة المالية — س15)',
    nameEn: 'Real Estate Tax Authority — RETA (MOF · Q15)',
    endpoint: '/api/v1/tax-export?agency=real_estate_tax',
    descAr: 'مؤشر القيمة السوقية والإيجارية الاسترشادية الموحّد مع الربط الإداري (محافظة/قسم/شياخة) — بدون تقدير ضرائب (س22).',
    descEn: 'Unified indicative market & rental index with official administrative codes — strictly no tax calculation (Q22).',
  },
  {
    nameAr: 'مصلحة الضرائب المصرية (داخل وزارة المالية — س15)',
    nameEn: 'Egyptian Tax Authority — ETA (MOF · Q15)',
    endpoint: '/api/v1/tax-export?agency=egyptian_tax',
    descAr: 'مرجع استرشادي مفسّر لفحص القيم المعلنة ومراجعة التظلمات والمنازعات التقييمية.',
    descEn: 'Explainable indicative benchmark for reviewing declared asset values, appeals & valuation disputes.',
  },
  {
    nameAr: 'جهاز إدارة والتصرف في الأموال المستردة والمتحفظ عليها (س15)',
    nameEn: 'Recovered & Confiscated Funds Authority (MOF · Q15)',
    endpoint: '/api/v1/tax-export?agency=recovered_assets',
    descAr: 'تقدير القيمة السوقية والإيجارية وقيمة التصفية لأصول البيع والمزادات والإدارة المستردة.',
    descEn: 'Market, rental & liquidation value guidance for recovered-asset sales, auctions, and portfolio management.',
  },
  {
    nameAr: 'الهيئة العامة للخدمات الحكومية (داخل وزارة المالية — س15)',
    nameEn: 'General Authority for Government Services — GAGS (MOF · Q15)',
    endpoint: '/api/v1/tax-export?agency=gov_services',
    descAr: 'تسعير استرشادي لطروحات ومزادات الأصول الحكومية مع مسودة تقرير 18 بنداً وفق قرار 191.',
    descEn: 'Indicative guidance for public asset auctions & leases with 18-item FRA 191 draft reports.',
  },
  {
    nameAr: 'مصلحة الشهر العقاري والتوثيق (تكامل خارجي مسموح — س17)',
    nameEn: 'Real Estate Publicity & Registry (External Connector · Q17)',
    endpoint: '/api/v1/tax-export?agency=real_estate_registry',
    descAr: 'آلية ربط قياسية عبر الرقم القومي العقاري والكود الإداري لتبادل المؤشرات المجهّلة والتحقق من الحقوق.',
    descEn: 'Standard JSON/OpenAPI linkage via National Property ID & admin codes for ownership & deal verification.',
  },
  {
    nameAr: 'منصة مصر العقارية — Egypt MLS (تكامل خارجي مسموح — س17)',
    nameEn: 'Egypt Real Estate Platform — MLS (External Connector · Q17)',
    endpoint: '/api/v1/tax-export?agency=egypt_mls',
    descAr: 'ربط وتكامل لتبادل مؤشرات العرض والطلب وتوحيد تصنيف النطاقات المتجانسة والوحدات.',
    descEn: 'Interoperable connector exchanging supply/demand pulse and homogeneous zone classifications.',
  },
  {
    nameAr: 'دليل جميع عقود الربط الحكومي (G2G Connectors Catalog)',
    nameEn: 'Full G2G & External Connectors Catalog',
    endpoint: '/api/v1/g2g-connectors',
    descAr: 'مصفوفة الجهات الأربع داخل الوزارة + الجهات الخارجية (الشهر العقاري وMLS) وأغراض الاستخدام المعتمدة.',
    descEn: 'Complete contract directory covering all 4 MOF authorities + external Registry & Egypt MLS.',
  },
  {
    nameAr: 'البث المكاني للنوافذ الجغرافية (Spatial BBOX · PostGIS Ready)',
    nameEn: 'Spatial Viewport BBOX API (PostGIS Ready)',
    endpoint: '/api/v1/spatial/buildings?minLng=31.425&minLat=30.002&maxLng=31.442&maxLat=30.016&limit=25',
    descAr: 'استعلام مكاني يعيد مضلعات GeoJSON للمباني داخل نافذة الخريطة ومهيأ للترحيل الفوري لـ PostGIS.',
    descEn: 'Viewport-bounded GeoJSON building footprints ready for direct PostGIS / Vector Tiles deployment.',
  },
  {
    nameAr: 'دراسة المعايرة الدولية ومراقبة الانحراف (IAAO Ratio Study)',
    nameEn: 'International IAAO Ratio Study & Drift Audit',
    endpoint: '/api/v1/calibration-study',
    descAr: 'مؤشرات العدالة الأفقية والرأسية (COD, PRD, PRB, Median Ratio) ومراقبة انحراف السوق (Drift).',
    descEn: 'Automated COD, PRD, PRB, Median Assessment Ratio, and concept-drift compliance monitor.',
  },
  {
    nameAr: 'مواصفات OpenAPI 3.0 الكاملة',
    nameEn: 'OpenAPI 3.0 Full Specification',
    endpoint: '/api/v1/openapi.json',
    descAr: 'عقد التكامل القياسي للربط المباشر مع بوابة وزارة المالية وتطبيق المعاين الميداني Offline.',
    descEn: 'Standard OpenAPI 3.0 contract for MOF portal integration and Offline Field Inspector PWA.',
  },
];

// Clean CSV parser so judges can upload/paste known-value reference CSV sheets directly (Q18!)
function parseBenchmarkCsvText(raw: string): Array<Record<string, unknown>> {
  const lines = raw
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) throw new Error('CSV must include header row + at least 1 property row');
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const usageMap: Record<string, string> = {
    residential: 'سكني',
    commercial: 'تجاري',
    admin: 'إداري',
    administrative: 'إداري',
    industrial: 'صناعي',
    hotel: 'فندقي',
    hospitality: 'فندقي',
    land: 'أراضي',
  };
  return lines.slice(1).map((line, idx) => {
    const cols = line.split(',').map((c) => c.trim());
    const get = (keys: string[]) => {
      for (const k of keys) {
        const i = headers.indexOf(k);
        if (i >= 0 && cols[i] !== undefined) return cols[i];
      }
      return '';
    };
    const rawUsage = get(['usage', 'asset_type', 'النوع', 'الاستخدام']) || 'سكني';
    const usage = usageMap[rawUsage.toLowerCase()] || rawUsage;
    const area = Number(get(['area_m2', 'area', 'المساحة'])) || 150;
    const refVal = Number(get(['reference_market_value', 'market_value', 'reference_value', 'price', 'القيمة_المرجعية']));
    const refRent = Number(get(['reference_annual_rent', 'annual_rent', 'الإيجار_السنوي'])) || undefined;
    if (!Number.isFinite(refVal) || refVal < 50000) {
      throw new Error(`Row ${idx + 2}: missing valid reference_market_value`);
    }
    return {
      id: get(['id', 'code']) || `CSV-${idx + 1}`,
      label: get(['label', 'title', 'name', 'الوصف']) || `${usage} ${area}m²`,
      zone_id: get(['zone_id', 'zone', 'النطاق']) || 'nc-narges',
      usage,
      property_type: get(['property_type', 'type']) || (usage === 'تجاري' ? 'محل تجاري' : usage === 'إداري' ? 'مكتب إداري' : usage === 'صناعي' ? 'مصنع مجهز' : usage === 'فندقي' ? 'وحدة فندقية مخدومة' : usage === 'أراضي' ? 'أرض بناء سكنية' : 'شقة'),
      area_m2: area,
      floor: Number(get(['floor', 'الدور'])) || 1,
      rooms: Number(get(['rooms', 'الغرف'])) || 3,
      finishing: get(['finishing', 'التشطيب']) || 'تشطيب كامل',
      view_type: get(['view_type', 'view', 'الإطلالة']) || 'شارع رئيسي',
      year_built: Number(get(['year_built', 'year', 'سنة_البناء'])) || 2022,
      reference_market_value: refVal,
      reference_annual_rent: refRent,
    };
  });
}

const SAMPLE_JUDGE_CSV = `id,label,zone_id,usage,area_m2,floor,reference_market_value,reference_annual_rent
JDG-1,Narges Apt 165m2,nc-narges,سكني,165,3,5600000,288000
JDG-2,Teseen Retail 95m2,nc-90s,تجاري,95,0,25800000,2100000
JDG-3,New Capital Office 120m2,nac-capital,إداري,120,4,16400000,1200000
JDG-4,6th Oct Factory 750m2,oct-6th,صناعي,750,0,21500000,1950000
JDG-5,Zayed Hotel Suite 95m2,sz-zayed,فندقي,95,6,12400000,1240000
JDG-6,Beit Al-Watan Land 480m2,nc-beitwatan,أراضي,480,0,11600000,460000`;

export function ApiPortalPage() {
  const { lang, t, tr, fmtMoney, fmtNum } = useLanguage();
  const [subTab, setSubTab] = useState<'api' | 'benchmark' | 'impact' | 'model' | 'security'>('api');
  const [selectedEndpoint, setSelectedEndpoint] = useState('/api/v1/g2g-connectors');
  const [responseJson, setResponseJson] = useState<string>('');
  const [running, setRunning] = useState(false);

  const [modelCard, setModelCard] = useState<ModelCardData | null>(null);
  const [impactData, setImpactData] = useState<ImpactAnalysisData | null>(null);
  const [secData, setSecData] = useState<SecurityComplianceData | null>(null);

  // Judge Benchmark Lab (Q18 — Supports One-Click 12-Asset Suite + JSON + CSV File Upload!)
  const [customInput, setCustomInput] = useState<string>(SAMPLE_JUDGE_CSV);
  const [inputMode, setInputMode] = useState<'csv' | 'json'>('csv');
  const [benchLoading, setBenchLoading] = useState(false);
  const [benchError, setBenchError] = useState<string | null>(null);
  const [benchResult, setBenchResult] = useState<BenchmarkEvalResponse | null>(null);
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const runEndpoint = async (ep: string) => {
    setSelectedEndpoint(ep);
    setRunning(true);
    try {
      const data = await apiFetch<unknown>(ep);
      setResponseJson(JSON.stringify(data, null, 2));
    } catch (e) {
      setResponseJson(JSON.stringify({ error: e instanceof Error ? e.message : 'Error' }, null, 2));
    } finally {
      setRunning(false);
    }
  };

  const runJudgeBenchmark = async (useCustom = false, overrideRaw?: string) => {
    setBenchLoading(true);
    setBenchError(null);
    try {
      let items: unknown[];
      if (useCustom) {
        const raw = (overrideRaw ?? customInput).trim();
        if (!raw) throw new Error(t('يرجى إدخال بيانات CSV أو JSON صالحة', 'Please provide valid CSV or JSON benchmark data'));
        if (raw.startsWith('[') || raw.startsWith('{')) {
          const parsed = JSON.parse(raw);
          items = Array.isArray(parsed) ? parsed : parsed.items;
        } else {
          items = parseBenchmarkCsvText(raw);
        }
        if (!Array.isArray(items) || items.length === 0) {
          throw new Error(t('لم يتم العثور على صفوف صالحة للتقييم', 'No valid benchmark rows found'));
        }
      } else {
        const sample = await apiFetch<{ items: unknown[] }>('/api/v1/benchmark/sample');
        items = sample.items;
      }
      const res = await apiFetch<BenchmarkEvalResponse>('/api/v1/benchmark/evaluate', {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
      setBenchResult(res);
    } catch (e) {
      setBenchError(e instanceof Error ? e.message : t('تعذر تشغيل اختبار التحقق المرجعي', 'Benchmark evaluation failed'));
    } finally {
      setBenchLoading(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const txt = String(reader.result || '');
      setInputMode(txt.trim().startsWith('[') || txt.trim().startsWith('{') ? 'json' : 'csv');
      setCustomInput(txt);
      setShowCustomEditor(true);
      runJudgeBenchmark(true, txt);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  useEffect(() => {
    runEndpoint('/api/v1/g2g-connectors');
    apiFetch<ModelCardData>('/api/v1/model-card').then(setModelCard).catch(() => {});
    apiFetch<ImpactAnalysisData>('/api/v1/impact-analysis').then(setImpactData).catch(() => {});
    apiFetch<SecurityComplianceData>('/api/v1/security-compliance').then(setSecData).catch(() => {});
  }, []);

  useEffect(() => {
    if (subTab === 'benchmark' && !benchResult && !benchLoading) {
      runJudgeBenchmark(false);
    }
  }, [subTab]);

  return (
    <div className="space-y-5">
      {/* Clean Single-Row Sub-Navigation Pills (Zero Redundant Outer Banner) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="seg-track p-0.5 rounded-xl flex flex-wrap items-center gap-0.5 text-xs">
          {[
            { id: 'api' as const, label: t('واجهات G2G', 'G2G APIs'), icon: <Plug className="w-3.5 h-3.5" /> },
            { id: 'benchmark' as const, label: t('معمل الدقة', 'Accuracy Lab'), icon: <Target className="w-3.5 h-3.5" /> },
            { id: 'impact' as const, label: t('الأثر المؤسسي 30%', '30% Impact'), icon: <TrendingUp className="w-3.5 h-3.5" /> },
            { id: 'model' as const, label: t('توثيق الموديل', 'Model Card'), icon: <BookOpenCheck className="w-3.5 h-3.5" /> },
            { id: 'security' as const, label: t('الأمن والتراخيص', 'Security & Licenses'), icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                subTab === tab.id ? 'btn-sovereign' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <span className="text-[11px] text-[var(--text-muted)] font-semibold hidden sm:inline">
          {t('بوابة الجهات الحكومية (G2G) · توثيق تقني وأمن سيبراني', 'G2G Integration · Benchmarks · Security & Open-Source Disclosure')}
        </span>
      </div>

      {/* TAB 1: G2G + EXTERNAL CONNECTORS */}
      {subTab === 'api' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-5 space-y-2.5 max-h-[640px] overflow-y-auto pe-1">
            {CONSUMERS.map((c) => (
              <div
                key={c.endpoint}
                className={`surface-card rounded-2xl p-3.5 space-y-1.5 text-xs transition ${
                  selectedEndpoint === c.endpoint ? 'border-teal-500/60 ring-1 ring-teal-500/30' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold flex items-center gap-1.5">
                    <Building className="w-4 h-4 text-teal-400 shrink-0" />
                    <span>{lang === 'en' ? c.nameEn : c.nameAr}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => runEndpoint(c.endpoint)}
                    className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Play className="w-3 h-3" />
                    <span>{t('تجربة', 'Run')}</span>
                  </button>
                </div>
                <div className="font-mono text-[11px] text-amber-400" dir="ltr">
                  GET {c.endpoint}
                </div>
                <p className="text-[var(--text-muted)] m-0 leading-relaxed">{lang === 'en' ? c.descEn : c.descAr}</p>
              </div>
            ))}
          </div>

          <div className="xl:col-span-7 surface-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold">
                {t('استجابة الخادم الحية (JSON — متضمنة الربط الإداري س13):', 'Live Server JSON Response (with Official Admin Hierarchy — Q13):')}
              </span>
              <span className="font-mono text-teal-400" dir="ltr">
                {running ? 'Loading...' : `GET ${selectedEndpoint}`}
              </span>
            </div>
            <pre
              dir="ltr"
              data-dark-frame="true"
              className="p-4 rounded-xl bg-[#07101f] text-emerald-300 border border-slate-800 text-[11px] font-mono overflow-x-auto max-h-[560px] leading-relaxed whitespace-pre-wrap break-words text-left"
            >
              {responseJson}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 2: JUDGE REFERENCE BENCHMARK LAB (Q18 + Q21 + CSV UPLOAD!) */}
      {subTab === 'benchmark' && (
        <div className="space-y-4 text-xs">
          <div className="surface-card rounded-2xl p-4 space-y-3 border-emerald-500/35">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold flex items-center gap-2 text-emerald-400">
                  <Target className="w-4 h-4" />
                  <span>
                    {t(
                      'معمل اختبار دقة لجنة التحكيم على العقارات معلومة القيمة (س18 + تغطية الـ 6 أنواع س21)',
                      'Judging Panel Known-Value Accuracy Benchmark Lab (Q18 + All 6 Asset Types Q21)'
                    )}
                  </span>
                </h2>
                <p className="text-[var(--text-muted)] m-0 mt-1">
                  {t(
                    'يتيح للجنة التحكيم اختبار محرك RE-01 دفعةً واحدة على عقارات مرجعية معلومة القيمة (أو رفع ملف CSV خاص باللجنة) ومقارنة القيمة السوقية والإيجارية التقديرية بالمرجعية فوراً.',
                    'Allows judges to batch-test RE-01 on known-value reference properties (via 12-asset built-in suite, CSV upload, or JSON paste) and inspect Market/Rental error and IAAO compliance instantly.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json,.txt"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={benchLoading}
                  onClick={() => runJudgeBenchmark(false)}
                  className="px-4 py-2 rounded-xl btn-sovereign font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {benchLoading
                      ? t('جاري التقييم...', 'Evaluating...')
                      : t('تشغيل اختبار الـ 12 عقاراً (الأنواع الـ 6)', 'Run 12-Property 6-Asset Suite')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t('رفع ملف CSV للجنة', 'Upload Judge CSV')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomEditor((v) => !v)}
                  className="px-3.5 py-2 rounded-xl elevated-box font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-teal-400" />
                  <span>
                    {showCustomEditor
                      ? t('إخفاء المحرر', 'Hide Editor')
                      : t('لصق CSV / JSON مخصص', 'Paste Custom CSV / JSON')}
                  </span>
                </button>
              </div>
            </div>

            {showCustomEditor && (
              <div className="elevated-box rounded-xl p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-teal-400">
                    {t(
                      'الصق جدول CSV (أو مصفوفة JSON) يحتوي على العقارات المرجعية (reference_market_value + reference_annual_rent):',
                      'Paste CSV rows (or JSON array) with known-value properties (reference_market_value + optional reference_annual_rent):'
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('csv');
                        setCustomInput(SAMPLE_JUDGE_CSV);
                      }}
                      className="px-2.5 py-1 rounded-lg elevated-box text-[11px] font-bold cursor-pointer"
                    >
                      {t('قالب CSV نموذجي', 'Load CSV Template')}
                    </button>
                    <button
                      type="button"
                      disabled={benchLoading}
                      onClick={() => runJudgeBenchmark(true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer"
                    >
                      {t('تشغيل التقييم على الملف المدخل', `Evaluate Custom ${inputMode.toUpperCase()}`)}
                    </button>
                  </div>
                </div>
                <textarea
                  dir="ltr"
                  rows={7}
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#07101f] text-emerald-300 border border-slate-700 font-mono text-[11px]"
                />
              </div>
            )}

            {benchError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-400 font-bold">
                {benchError}
              </div>
            )}
          </div>

          {benchResult && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                <div className="kpi-glass rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">{t('خطأ القيمة السوقية (MAPE)', 'Market Value MAPE')}</div>
                  <div className="text-lg font-extrabold text-emerald-400 tabular-nums mt-0.5 bidi-ltr">
                    {benchResult.summary.market_mape_pct}%
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {t('الوسيط MdAPE:', 'Median MdAPE:')} {benchResult.summary.market_mdape_pct}%
                  </div>
                </div>
                <div className="kpi-glass rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">{t('خطأ الإيجار السنوي (MAPE)', 'Annual Rent MAPE')}</div>
                  <div className="text-lg font-extrabold text-amber-400 tabular-nums mt-0.5 bidi-ltr">
                    {benchResult.summary.rent_mape_pct !== null ? `${benchResult.summary.rent_mape_pct}%` : '—'}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">{t('مسار إيجار منفصل (س6)', 'Separate Rent Track (Q6)')}</div>
                </div>
                <div className="kpi-glass rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">{t('معامل التشتت IAAO COD', 'IAAO Dispersion COD')}</div>
                  <div className="text-lg font-extrabold text-teal-400 tabular-nums mt-0.5 bidi-ltr">
                    {benchResult.summary.iaao_cod_pct}%
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">{t('الحد الدولي ≤ 15%', 'IAAO Standard ≤ 15%')}</div>
                </div>
                <div className="kpi-glass rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">{t('وسيط نسبة التقييم', 'Median Assessment Ratio')}</div>
                  <div className="text-lg font-extrabold text-sky-400 tabular-nums mt-0.5 bidi-ltr">
                    {benchResult.summary.median_ratio}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">{t('المعيار 0.90 – 1.10', 'Target 0.90 – 1.10')}</div>
                </div>
                <div className="kpi-glass rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">{t('تغطية نطاق P10–P90', 'P10–P90 Coverage')}</div>
                  <div className="text-lg font-extrabold text-purple-400 tabular-nums mt-0.5 bidi-ltr">
                    {benchResult.summary.range_coverage_pct}%
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {benchResult.total_tested} {t('عقاراً في', 'assets in')} {benchResult.elapsed_ms}ms
                  </div>
                </div>
                <div className="kpi-glass rounded-xl p-3 flex flex-col justify-between">
                  <div className="text-[var(--text-muted)]">{t('حالة مطابقة اللجنة', 'IAAO Audit Verdict')}</div>
                  <div
                    className={`mt-1 px-2.5 py-1 rounded-lg font-extrabold inline-flex items-center gap-1 w-fit ${
                      benchResult.summary.iaao_passed
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-amber-500/20 text-amber-400'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{benchResult.summary.iaao_passed ? t('مطابق IAAO', 'IAAO Passed') : t('قيد المعايرة', 'Calibrating')}</span>
                  </div>
                </div>
              </div>

              <div className="surface-card rounded-2xl p-4 space-y-2.5">
                <h3 className="text-xs font-extrabold text-teal-400 flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4" />
                  <span>
                    {t('نتائج الدقة موزّعة على كافة أنواع العقارات الستة المطلوبة (س21)', 'Accuracy Breakdown Across All 6 Required Asset Classes (Q21)')}
                  </span>
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {benchResult.by_usage.map((u) => (
                    <div key={u.usage} className="elevated-box rounded-xl p-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold">{tr(u.usage)}</span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {u.count} {t('حالة', 'n')}
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-emerald-400 tabular-nums bidi-ltr">
                        MAPE {u.market_mape_pct}%
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {t('إيجار:', 'Rent:')} {u.rent_mape_pct !== null ? `${u.rent_mape_pct}%` : '—'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-card rounded-2xl p-4 overflow-x-auto">
                <table className="w-full text-right border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="py-2 px-2">{t('العقار المرجعي والربط الإداري', 'Reference Asset & Admin Code')}</th>
                      <th className="py-2 px-2">{t('النوع', 'Type')}</th>
                      <th className="py-2 px-2">{t('السوقي المرجعي', 'Reference Value')}</th>
                      <th className="py-2 px-2">{t('تقدير RE-01 (الأوسط)', 'RE-01 Predicted')}</th>
                      <th className="py-2 px-2">{t('نسبة الخطأ', 'Error %')}</th>
                      <th className="py-2 px-2">{t('داخل النطاق P10–P90', 'Inside P10–P90')}</th>
                      <th className="py-2 px-2">{t('الإيجار السنوي (مرجعي / مقدّر)', 'Annual Rent (Ref / Est)')}</th>
                      <th className="py-2 px-2">{t('الثقة', 'Conf.')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {benchResult.results.map((row) => (
                      <tr key={row.id} className="hover:bg-teal-500/5">
                        <td className="py-2.5 px-2">
                          <div className="font-bold">{tr(row.label)}</div>
                          <div className="text-[10px] text-[var(--text-muted)] font-mono">
                            {tr(row.city)} · {row.admin_code} · {row.area_m2} m²
                          </div>
                        </td>
                        <td className="py-2.5 px-2">
                          <span className="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-400 font-bold">
                            {tr(row.usage)}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 font-bold tabular-nums">{fmtMoney(row.reference_market_value)}</td>
                        <td className="py-2.5 px-2 font-extrabold text-teal-400 tabular-nums">
                          {fmtMoney(row.predicted_market_mid)}
                        </td>
                        <td
                          className={`py-2.5 px-2 font-extrabold tabular-nums bidi-ltr ${
                            row.abs_error_pct <= 10
                              ? 'text-emerald-400'
                              : row.abs_error_pct <= 18
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }`}
                        >
                          {row.signed_error_pct >= 0 ? `+${row.signed_error_pct}%` : `${row.signed_error_pct}%`}
                        </td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              row.in_p10_p90_range
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-amber-500/15 text-amber-400'
                            }`}
                          >
                            {row.in_p10_p90_range ? t('داخل النطاق ✓', 'In Range ✓') : t('خارج النطاق', 'Outside')}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 tabular-nums">
                          <div>
                            {fmtMoney(row.reference_annual_rent)} / <strong className="text-amber-400">{fmtMoney(row.predicted_annual_rent)}</strong>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-extrabold text-emerald-400 tabular-nums">{row.confidence_score}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: EXPECTED IMPACT ON MINISTRY OF FINANCE PERFORMANCE (Q19 — 30% SCORE WEIGHT) */}
      {subTab === 'impact' && impactData && (
        <div className="space-y-4 text-xs">
          <div className="surface-card rounded-2xl p-5 border-sky-500/35 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-sky-400 font-extrabold flex items-center gap-1.5">
                  <Award className="w-4 h-4" />
                  <span>
                    {t(
                      impactData.criterion_ref,
                      'Stage 1 Criterion: Impact on Ministry of Finance Performance (30% Weight — Q19)'
                    )}
                  </span>
                </div>
                <h2 className="text-base font-extrabold mt-1">
                  {t(
                    'نموذج قياس الأثر المؤسسي المتوقع لمنظومة RE-01 على أداء وزارة المالية والجهات التابعة',
                    'Projected Institutional Impact Model of RE-01 on Egyptian Ministry of Finance Operations'
                  )}
                </h2>
                <p className="text-[var(--text-muted)] m-0 mt-1 leading-relaxed">
                  {t(
                    impactData.methodology_note,
                    'Per official Q19 guidance (no internal MOF baseline provided), projections are grounded in IAAO Mass Appraisal Benchmarks, live platform execution telemetry, and public e-government references.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print px-3.5 py-2 rounded-xl btn-sovereign font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('طباعة ملخص الأثر للعرض', 'Print Executive Brief')}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-2">
              <div className="kpi-glass rounded-xl p-3">
                <div className="text-[var(--text-muted)]">{t('إجمالي السجلات النشطة', 'Active Clean Records')}</div>
                <div className="text-lg font-extrabold text-emerald-400 tabular-nums">
                  {fmtNum(impactData.live_system_evidence.active_records)}
                </div>
              </div>
              <div className="kpi-glass rounded-xl p-3">
                <div className="text-[var(--text-muted)]">{t('تغطية أنواع العقارات', 'Asset Classes Covered')}</div>
                <div className="text-lg font-extrabold text-teal-400 tabular-nums">
                  {impactData.live_system_evidence.asset_types_covered} / 6 {t('أنواع', 'Types')}
                </div>
              </div>
              <div className="kpi-glass rounded-xl p-3">
                <div className="text-[var(--text-muted)]">{t('المناطق المتجانسة', 'Homogeneous Zones')}</div>
                <div className="text-lg font-extrabold text-sky-400 tabular-nums">
                  {impactData.live_system_evidence.homogeneous_zones} {t('نطاقاً', 'Zones')}
                </div>
              </div>
              <div className="kpi-glass rounded-xl p-3">
                <div className="text-[var(--text-muted)]">{t('دقة التفسير R² / MAPE', 'Live R² / MAPE')}</div>
                <div className="text-lg font-extrabold text-amber-400 tabular-nums bidi-ltr">
                  {(impactData.live_system_evidence.model_r2_score * 100).toFixed(1)}% / {impactData.live_system_evidence.model_mape_pct}%
                </div>
              </div>
              <div className="kpi-glass rounded-xl p-3">
                <div className="text-[var(--text-muted)]">{t('تشتت العدالة IAAO COD', 'IAAO Equity COD')}</div>
                <div className="text-lg font-extrabold text-emerald-400 tabular-nums bidi-ltr">
                  {impactData.live_system_evidence.iaao_cod_pct}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="font-bold text-[var(--text-muted)]">
                {t('توزيع قاعدة البيانات الحية حسب النوع (س21):', 'Live Database Breakdown by Asset Class (Q21):')}
              </span>
              {impactData.live_system_evidence.usage_breakdown.map((u) => (
                <span key={u.usage} className="px-2.5 py-1 rounded-full elevated-box font-extrabold text-[11px]">
                  {tr(u.usage)}: <span className="text-teal-400 tabular-nums">{fmtNum(u.cnt)}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {impactData.kpis.map((kpi) => (
              <div key={kpi.id} className="surface-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">{lang === 'en' ? kpi.title_en : kpi.title_ar}</h3>
                    <div className="text-[10.5px] text-[var(--text-muted)] font-mono">
                      {lang === 'en' ? kpi.title_ar : kpi.title_en}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-extrabold text-[10.5px] whitespace-nowrap">
                    {kpi.expected_improvement}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div className="elevated-box rounded-xl p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)] font-bold">
                      {t('خط الأساس التقديري (قبل RE-01)', 'Estimated Baseline (Pre-RE-01)')}
                    </div>
                    <div className="font-semibold mt-0.5 text-amber-400">{kpi.baseline_estimated}</div>
                  </div>
                  <div className="elevated-box rounded-xl p-2.5 border-emerald-500/30">
                    <div className="text-[10px] text-[var(--text-muted)] font-bold">
                      {t('الأداء المستهدف مع منظومة RE-01', 'Projected Performance with RE-01')}
                    </div>
                    <div className="font-bold mt-0.5 text-emerald-400">{kpi.projected_with_re01}</div>
                  </div>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                  <strong>{t('الأساس المنهجي: ', 'Methodological Basis: ')}</strong>
                  {kpi.basis}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: STANDARD 105 MODEL CARD */}
      {subTab === 'model' && modelCard && (
        <div className="surface-card rounded-2xl p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <div className="space-y-1">
              <div className="text-amber-400 font-bold flex items-center gap-1.5">
                <BookOpenCheck className="w-4 h-4" />
                <span>{modelCard.standard_ref}</span>
              </div>
              <h2 className="text-lg font-extrabold">{t(modelCard.document_title, 'Independent AVM Model Documentation (FRA 191 Standard 105)')}</h2>
              <div className="text-[var(--text-muted)]">{modelCard.model_name}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-bold whitespace-nowrap">
                {t('إصدار الإعدادات', 'Policy Version')} <span className="bidi-ltr font-mono">#{modelCard.active_settings_version}</span>
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print px-3.5 py-1.5 rounded-xl btn-sovereign font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('طباعة بطاقة التوثيق (PDF)', 'Print Model Card (PDF)')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="kpi-glass rounded-xl p-3">
              <div className="text-[var(--text-muted)]">{t('تقسيم البيانات (70 / 15 / 15)', 'Chronological 70 / 15 / 15 Split')}</div>
              <div className="text-sm font-extrabold text-emerald-400 mt-1 tabular-nums">
                <span className="bidi-num">{fmtNum(modelCard.quality_control_metrics.train_count)}</span>{' '}
                / <span className="bidi-num">{fmtNum(modelCard.quality_control_metrics.val_count ?? 0)}</span>{' '}
                / <span className="bidi-num">{fmtNum(modelCard.quality_control_metrics.test_count)}</span>
              </div>
              <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5">
                {t('تدريب / تدقيق ومعايرة / اختبار', 'Train / Validation / Test')}
              </div>
            </div>
            <div className="kpi-glass rounded-xl p-3">
              <div className="text-[var(--text-muted)]">{t('متوسط الخطأ (MAPE)', 'Out-of-Time MAPE')}</div>
              <div className="text-base font-extrabold text-emerald-400 mt-1 tabular-nums">
                <span className="bidi-ltr">{modelCard.quality_control_metrics.mape_pct}%</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{t('اختبار زمني على أحدث الصفقات', 'Strict temporal holdout')}</div>
            </div>
            <div className="kpi-glass rounded-xl p-3">
              <div className="text-[var(--text-muted)]">{t('تغطية نطاق 10%–90%', 'P10–P90 Interval Coverage')}</div>
              <div className="text-base font-extrabold text-amber-400 mt-1 tabular-nums">
                <span className="bidi-ltr">{modelCard.quality_control_metrics.interval_coverage_pct}%</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{t('الهدف الإحصائي التعاقدي ~80%', 'Conformal target ~80%')}</div>
            </div>
            <div className="kpi-glass rounded-xl p-3">
              <div className="text-[var(--text-muted)]">{t('خسارة Pinball (q=0.5)', 'Pinball Loss (q=0.5)')}</div>
              <div className="text-base font-extrabold text-sky-400 mt-1 font-mono">
                <span className="bidi-ltr">{modelCard.quality_control_metrics.pinball_loss_q50}</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{t('على مقياس لوغاريتم سعر المتر', 'Log price-per-m² scale')}</div>
            </div>
          </div>

          {modelCard.active_models && (
            <div className="elevated-box rounded-xl p-4 space-y-2.5">
              <h3 className="font-extrabold text-sm text-teal-400">
                {t('سجل نماذج الذكاء الاصطناعي العاملة وتوافقها مع قرار 191 وهاكاثون RE-01', 'Active 5-Model AI Inventory Mapped to FRA 191 & RE-01')}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="py-2 px-2">{t('النموذج', 'Model')}</th>
                      <th className="py-2 px-2">{t('التصنيف والمكتبة', 'Type & Library')}</th>
                      <th className="py-2 px-2">{t('بند قرار 191 / RE-01', 'FRA 191 / RE-01 Ref')}</th>
                      <th className="py-2 px-2">{t('الدور الفعلي', 'Role')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {modelCard.active_models.map((m) => (
                      <tr key={m.name}>
                        <td className="py-2 px-2 font-extrabold">{m.name}</td>
                        <td className="py-2 px-2 text-teal-400 font-semibold">{m.type}</td>
                        <td className="py-2 px-2 text-amber-400 font-semibold">{m.fra191_clause}</td>
                        <td className="py-2 px-2 text-[var(--text-muted)]">{m.role}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="elevated-box rounded-xl p-4 space-y-2">
              <h3 className="font-extrabold text-teal-400">{t('مبرر اختيار النموذج والمتغير المستهدف', 'Model Selection Rationale & Target')}</h3>
              <p className="leading-relaxed m-0">{modelCard.selection_rationale}</p>
              <p className="text-[var(--text-muted)] m-0">
                <strong>{t('المتغير المستهدف:', 'Target Variable:')}</strong> {modelCard.target_variable}
              </p>
            </div>

            <div className="elevated-box rounded-xl p-4 space-y-2">
              <h3 className="font-extrabold text-amber-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>{t('القيود الإلزامية على الاستخدام (معيار 105)', 'Mandatory Usage Limitations (Std 105)')}</span>
              </h3>
              <ul className="m-0 ps-4 space-y-1.5 leading-relaxed">
                {modelCard.usage_limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CYBERSECURITY, ZERO-PII POLICY & OPEN-SOURCE LICENSES (ITIDA Technical Guidelines Dec 10, 2026) */}
      {subTab === 'security' && secData && (
        <div className="space-y-5 text-xs anim-stage-enter">
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
              <div>
                <h2 className="text-base font-extrabold text-[var(--text-main)] m-0 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>{t('الأمن السيبراني، حجب البيانات الشخصية، وتراخيص المصادر', 'Cybersecurity, Zero-PII Policy & Open-Source Licenses')}</span>
                </h2>
                <p className="text-[11.5px] text-[var(--text-muted)] m-0 mt-1">
                  {t(secData.guideline_ref, 'Technical Execution Compliance — ITIDA / MOF Impact Hackathon (Dec 10, 2026)')}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[var(--accent-primary-soft)] text-emerald-400 font-bold text-[11px]">
                {t('سلسلة التدقيق SHA-256:', 'Audit Chain:')}{' '}
                {secData.audit_chain_status.valid
                  ? `${t('سليمة 100%', 'Verified 100%')} (${secData.audit_chain_status.total_entries})`
                  : t('تحتاج فحص', 'Check Needed')}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {secData.cybersecurity_controls.map((ctrl) => (
                <div key={ctrl.id} className="p-4 rounded-xl elevated-box space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[var(--text-main)]">
                      {lang === 'en' ? ctrl.title_en : ctrl.title_ar}
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  </div>
                  <p className="text-[11.5px] text-[var(--text-muted)] m-0 leading-relaxed">
                    {lang === 'en' ? ctrl.detail_en : ctrl.detail_ar}
                  </p>
                </div>
              ))}
            </div>

            {/* 3-Way Public Data Split Governance */}
            <div className="p-4 rounded-xl elevated-box flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-extrabold text-[var(--text-main)]">
                  {t('تقسيم البيانات العامة: تدريب / تدقيق ومعايرة / اختبار', 'Public Data Split: Train / Validation / Test')}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{secData.data_split_governance.policy}</div>
              </div>
              <div className="flex items-center gap-4 tabular-nums font-extrabold">
                <span>
                  <span className="text-[var(--text-muted)] font-semibold">{t('تدريب:', 'Train:')} </span>
                  <span className="text-emerald-400">{fmtNum(secData.data_split_governance.train_count)}</span>
                </span>
                <span>
                  <span className="text-[var(--text-muted)] font-semibold">{t('تدقيق:', 'Val:')} </span>
                  <span className="text-amber-400">{fmtNum(secData.data_split_governance.val_count)}</span>
                </span>
                <span>
                  <span className="text-[var(--text-muted)] font-semibold">{t('اختبار:', 'Test:')} </span>
                  <span className="text-sky-400">{fmtNum(secData.data_split_governance.test_count)}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Open-Source Software & Data Sources Disclosure Table */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[var(--text-main)] m-0">
              {t('الإفصاح عن المكونات مفتوحة المصدر وتراخيص البيانات العامة', 'Open-Source Software & Public Dataset License Disclosure')}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="py-2.5 px-3">{t('المكوّن / المصدر', 'Component / Source')}</th>
                    <th className="py-2.5 px-3">{t('التصنيف', 'Category')}</th>
                    <th className="py-2.5 px-3">{t('الترخيص', 'License')}</th>
                    <th className="py-2.5 px-3">{t('المرجع', 'Reference')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {secData.open_source_licenses.map((lic) => (
                    <tr key={lic.component}>
                      <td className="py-2.5 px-3 font-bold text-[var(--text-main)]">{lic.component}</td>
                      <td className="py-2.5 px-3 text-[var(--text-muted)]">{lic.category}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-md bg-[var(--accent-primary-soft)] text-emerald-400 font-mono text-[11px] font-bold">
                          {lic.license}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text-muted)] bidi-ltr">{lic.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
