import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BrainCircuit,
  Calculator,
  CheckCircle2,
  FileText,
  GitBranch,
  MapPin,
  Mic,
  MicOff,
  Scale,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { ShapChart, type ShapFactorItem } from '../components/ShapChart.tsx';
import { ReportModal } from '../components/ReportModal.tsx';
import { NavAiValuationSvg } from '../components/ArchIcons.tsx';
import { ConfidenceRing, StageTransition } from '../components/MotionPrimitives.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { ResolvedMapLocation } from './RealMapPage.tsx';
import type { ZoneRow } from '../types/index.ts';

interface SmartValuationWizardPageProps {
  zones: ZoneRow[];
  mapLocation: ResolvedMapLocation | null;
  onGoToMap: () => void;
}

interface ExtractedChip {
  field: string;
  label: string;
  value: string | number;
  confidence: number;
}

interface ArabicParseRes {
  extracted: Record<string, unknown>;
  chips: ExtractedChip[];
  summary_note: string;
  engine_used?: string;
  gemini_enhanced?: boolean;
  pii_redacted_count?: number;
  pii_detected_types?: string[];
  sanitized_text?: string;
}

interface GeminiStatusRes {
  configured: boolean;
  mode: string;
  active_models: { fast_extraction: string; executive_reasoning: string };
}

interface TestPredPoint {
  id: string;
  district: string;
  usage: string;
  date: string;
  actual_ppm: number;
  predicted_ppm: number;
  rf_ppm: number;
  gbdt_ppm: number;
  p10_ppm: number;
  p90_ppm: number;
  error_pct: number;
  inside_interval: boolean;
}

interface ModelTournamentEntry {
  model_id: string;
  name: string;
  library: string;
  role: string;
  mape_pct: number;
  r2_score: number;
  rmse_ppm: number;
  is_winner: boolean;
}

interface ValuationApiRes {
  id: string;
  created_at: string;
  result: {
    output_label: string;
    legal_disclaimer: string;
    settings_version: number;
    basis_effects?: {
      basis_of_value: string;
      adjustment_pct: number;
      forced_sale_discount_pct: number;
      governing_approach: string;
      marketing_period_note: string;
      note: string;
    };
    reconciliation?: {
      spread_pct: number;
      divergence_alert: boolean;
      divergence_note: string;
      approaches_compared: Array<{ name: string; value: number }>;
      income_only_market_warning: string | null;
    };
    zone: {
      id: string;
      city: string;
      name: string;
      code: string;
      last_updated: string;
      admin_hierarchy?: {
        governorate: string;
        district_section: string;
        shiyakha: string;
        admin_code: string;
      };
    };
    pipeline: {
      raw_count: number;
      duplicates_removed: number;
      outliers_flagged: number;
      installments_converted: number;
      installment_pv_formula?: string;
      indicative_ads_separated: number;
      clean_pool_count: number;
      matched_count: number;
      expanded_to_nearby: boolean;
      expansion_note: string | null;
    };
    confidence: { score: number; level: string; reason: string; forced_low_under_5: boolean };
    indicative_summary: {
      sufficient_data: boolean;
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
    avm: {
      ppm_p10: number;
      ppm_p50: number;
      ppm_p90: number;
      rf_ppm: number;
      gbdt_ppm: number;
      model_agreement_pct: number;
      shap_factors: ShapFactorItem[];
      fallback_used: boolean;
      fallback_reason: string | null;
      anomaly_scan: {
        algorithm: string;
        total_scanned: number;
        anomalies_detected: number;
        top_flagged: Array<{ id: string; title: string; district: string; anomaly_score: number; reason: string }>;
      };
      spatial_homogeneity: {
        algorithm: string;
        k_clusters: number;
        silhouette_score: number;
        homogeneity_pct: number;
      };
      validation: {
        train_count: number;
        val_count?: number;
        test_count: number;
        split_ratio?: string;
        cutoff_date: string;
        val_mape_pct?: number;
        mape_pct: number;
        r2_score: number;
        interval_coverage_pct: number;
        pinball_loss_q50: number;
        tournament: ModelTournamentEntry[];
        test_predictions: TestPredPoint[];
      };
    } | null;
    approaches: {
      market: {
        available: boolean;
        omission_reason: string | null;
        weighted_ppm: number | null;
        indicated_total: number | null;
        gross_cap_policy_pct: number;
        weights_note: string;
        comparables: Array<{
          property_id: string;
          title: string;
          source_type: string;
          source_label: string;
          recorded_date: string;
          age_months?: number;
          is_stale_over_12m?: boolean;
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
            time_pct?: number;
            time_reason?: string;
          };
          net_adjustment_pct: number;
          gross_adjustment_pct: number;
          net_to_gross_ratio_pct: number;
          exceeds_cap: boolean;
          adjusted_ppm: number;
          weight_pct: number;
          reading: string;
        }>;
      };
      income: {
        available: boolean;
        omission_reason: string | null;
        actual_rent_samples: number;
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
        dcf_rows: Array<{ year: number; noi: number; pv: number }>;
        dcf_terminal_pv: number | null;
        dcf_total_value: number | null;
        compliance_note: string;
      };
      cost: {
        available: boolean;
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
        hbu_note: string | null;
        hbu_tests?: Array<{ test: string; passed: boolean; detail: string }>;
      };
    };
    report_18_items: Array<{ number: number; title: string; standard_ref: string; content: string }>;
  };
}

function fmtMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return 'غير متاح';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} مليون ج`;
  return `${Math.round(n).toLocaleString('ar-EG')} ج`;
}

export function SmartValuationWizardPage({
  zones,
  mapLocation,
  onGoToMap,
}: SmartValuationWizardPageProps) {
  const { lang, t, tr, fmtMoney: fmtBiMoney, fmtNum } = useLanguage();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [resultSubTab, setResultSubTab] = useState<'ai' | 'ledger' | 'compare' | 'trace'>('ai');

  // Step 1: Location + Scope 101 & Basis 102
  const [zoneId, setZoneId] = useState('nc-narges');
  const [lat, setLat] = useState<number>(30.0145);
  const [lng, setLng] = useState<number>(31.4682);
  const [purpose, setPurpose] = useState('مرجع القيمة الاسترشادية — مصلحة الضرائب العقارية');
  const [basisOfValue, setBasisOfValue] = useState('القيمة السوقية');
  const [intendedUsers, setIntendedUsers] = useState('مصلحة الضرائب العقارية — وزارة المالية');
  const [valuationDate, setValuationDate] = useState('2026-12-09');
  const [propertyRights, setPropertyRights] = useState('ملكية مسجلة خالية (شهر عقاري)');
  const [specialAssumptions, setSpecialAssumptions] = useState('');
  const [reconciliationNote, setReconciliationNote] = useState('');

  // Step 2: AI NLP + 9 Property Fields
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiChips, setAiChips] = useState<ExtractedChip[]>([]);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [piiRedactedCount, setPiiRedactedCount] = useState(0);
  const [parsingAi, setParsingAi] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [geminiStatus, setGeminiStatus] = useState<GeminiStatusRes | null>(null);
  const [geminiBrief, setGeminiBrief] = useState<{ text: string; engine: string } | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);

  useEffect(() => {
    apiFetch<GeminiStatusRes>('/api/v1/ai/gemini-status')
      .then(setGeminiStatus)
      .catch(() => {});
  }, []);

  // Scroll smoothly to top whenever wizard step changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step]);

  const startArabicVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('المتصفح الحالي لا يدعم الإدخال الصوتي المباشر؛ يمكنك كتابة الوصف العربي في الخانة مباشرة.');
      return;
    }
    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      rec.lang = 'ar-EG';
      rec.interimResults = false;
      setListeningVoice(true);
      setError(null);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setAiPrompt(transcript);
          runAiArabicParse(transcript);
        }
      };
      rec.onerror = () => {
        setListeningVoice(false);
      };
      rec.onend = () => {
        setListeningVoice(false);
      };
      rec.start();
    } catch {
      setListeningVoice(false);
    }
  };

  const [usage, setUsage] = useState<'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي'>('سكني');
  const [propertyType, setPropertyType] = useState('شقة');
  const [areaM2, setAreaM2] = useState(165);
  const [floor, setFloor] = useState(4);
  const [rooms, setRooms] = useState(3);
  const [finishing, setFinishing] = useState('تشطيب كامل');
  const [viewType, setViewType] = useState('إطلالة جزئية');
  const [yearBuilt, setYearBuilt] = useState(2021);
  const [utilities, setUtilities] = useState('مرافق كاملة ومصعد');
  const [structuralState, setStructuralState] = useState('جيدة');
  // Official Hackathon Q1 Optional Detailed Parameters
  const [showQ1Advanced, setShowQ1Advanced] = useState(false);
  const [outdoorAreaM2, setOutdoorAreaM2] = useState(0);
  const [ceilingHeightM, setCeilingHeightM] = useState(3.0);
  const [totalBuildingFloors, setTotalBuildingFloors] = useState(6);
  const [wallFloorMaterials, setWallFloorMaterials] = useState('قياسي (خرسانة + سيراميك ودهانات حديثة)');
  const [elevatorEfficiency, setElevatorEfficiency] = useState('مصعد قياسي');
  const [mepStatus, setMepStatus] = useState('قياسية مستقرة (كهرباء ومياه وصرف)');
  const [envQuality, setEnvQuality] = useState('متوسطة (محور حضري)');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [valuation, setValuation] = useState<ValuationApiRes | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  // Auto-populate coordinates, district & individual apartment specs whenever user picks a unit on the Real Map!
  useEffect(() => {
    if (!mapLocation) return;
    setZoneId(mapLocation.zone.id);
    setLat(mapLocation.lat);
    setLng(mapLocation.lng);
    if (mapLocation.apartment_prefill) {
      const ap = mapLocation.apartment_prefill;
      setUsage(ap.usage);
      setPropertyType(ap.property_type);
      setAreaM2(ap.area_m2);
      setFloor(ap.floor);
      setRooms(ap.rooms);
      setFinishing(ap.finishing);
      setViewType(ap.view_type);
      setYearBuilt(ap.year_built);
      setUtilities(ap.utilities);
      setStructuralState(ap.structural_state);
    } else {
      if (mapLocation.suggested_view) setViewType(mapLocation.suggested_view);
      if (mapLocation.zone.id === 'nc-ind') {
        setUsage('صناعي');
        setPropertyType('وحدة صناعية');
      }
    }
    setStep(1);
  }, [mapLocation]);

  const activeZone = zones.find((z) => z.id === zoneId) || zones[0];

  const runAiArabicParse = async (sampleText?: string) => {
    const txt = (sampleText ?? aiPrompt).trim();
    if (!txt) return;
    if (sampleText) setAiPrompt(sampleText);
    setParsingAi(true);
    setError(null);
    try {
      const res = await apiFetch<ArabicParseRes>('/api/v1/ai/parse-arabic', {
        method: 'POST',
        body: JSON.stringify({ text: txt }),
      });
      setAiChips(res.chips);
      setAiNote(res.summary_note);
      setPiiRedactedCount(res.pii_redacted_count || 0);
      if (res.pii_redacted_count && res.sanitized_text) {
        setAiPrompt(res.sanitized_text);
      }
      const ex = res.extracted;
      if (typeof ex.zone_id === 'string') setZoneId(ex.zone_id);
      if (typeof ex.lat === 'number') setLat(ex.lat);
      if (typeof ex.lng === 'number') setLng(ex.lng);
      if (typeof ex.usage === 'string') setUsage(ex.usage as typeof usage);
      if (typeof ex.property_type === 'string') setPropertyType(ex.property_type);
      if (typeof ex.area_m2 === 'number') setAreaM2(ex.area_m2);
      if (typeof ex.floor === 'number') setFloor(ex.floor);
      if (typeof ex.rooms === 'number') setRooms(ex.rooms);
      if (typeof ex.finishing === 'string') setFinishing(ex.finishing);
      if (typeof ex.view_type === 'string') setViewType(ex.view_type);
      if (typeof ex.year_built === 'number') setYearBuilt(ex.year_built);
      if (typeof ex.utilities === 'string') setUtilities(ex.utilities);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تحليل الوصف');
    } finally {
      setParsingAi(false);
    }
  };

  const runValuation = async () => {
    if (!activeZone) return;
    setLoading(true);
    setError(null);
    setReviewMsg(null);
    try {
      const data = await apiFetch<ValuationApiRes>('/api/v1/valuate', {
        method: 'POST',
        body: JSON.stringify({
          scope: {
            purpose,
            intended_users: intendedUsers,
            basis_of_value: basisOfValue,
            valuation_date: valuationDate,
            currency: 'الجنيه المصري (EGP)',
            property_rights: propertyRights,
            special_assumptions: specialAssumptions.trim() || undefined,
          },
          property: {
            zone_id: activeZone.id,
            city: activeZone.city,
            usage,
            property_type: propertyType,
            area_m2: Number(areaM2),
            floor: Number(floor),
            rooms: Number(rooms),
            finishing,
            view_type: viewType,
            year_built: Number(yearBuilt),
            utilities,
            structural_state: structuralState,
            lat,
            lng,
            outdoor_area_m2: outdoorAreaM2 > 0 ? Number(outdoorAreaM2) : undefined,
            ceiling_height_m: Number(ceilingHeightM),
            total_building_floors: Number(totalBuildingFloors),
            wall_floor_materials: wallFloorMaterials,
            elevator_efficiency: elevatorEfficiency,
            mep_power_water_sewage: mepStatus,
            environmental_quality: envQuality,
          },
        }),
      });
      setValuation(data);
      setGeminiBrief(null);
      setReconciliationNote('');
      setStep(3);
      setResultSubTab('ai');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تشغيل محرك التقييم');
    } finally {
      setLoading(false);
    }
  };

  const runGeminiBrief = async () => {
    if (!valuation) return;
    const res = valuation.result;
    setBriefLoading(true);
    try {
      const out = await apiFetch<{ brief: string; engine_used: string }>('/api/v1/ai/gemini-brief', {
        method: 'POST',
        body: JSON.stringify({
          lang,
          zoneName: res.zone.name,
          city: res.zone.city,
          usage,
          areaM2,
          basisOfValue,
          marketMin: res.indicative_summary.price_range?.min ?? null,
          marketMid: res.indicative_summary.price_range?.mid ?? null,
          marketMax: res.indicative_summary.price_range?.max ?? null,
          annualRentMin: res.indicative_summary.rent_range_monthly ? res.indicative_summary.rent_range_monthly.min * 12 : null,
          annualRentMax: res.indicative_summary.rent_range_monthly ? res.indicative_summary.rent_range_monthly.max * 12 : null,
          confidenceScore: res.confidence.score,
          closestApproach: res.indicative_summary.closest_approach,
          topFactors: res.avm?.shap_factors || [],
        }),
      });
      setGeminiBrief({ text: out.brief, engine: out.engine_used });
    } catch {
      // keep clean silently
    } finally {
      setBriefLoading(false);
    }
  };

  const requestReview = async () => {
    if (!valuation) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/v1/valuations/${valuation.id}/request-review`, {
        method: 'POST',
        body: JSON.stringify({ note: 'طلب اعتماد ومراجعة من مقيم مرخص' }),
      });
      setReviewMsg(res.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'فشل إرسال الطلب');
    }
  };

  const r = valuation?.result;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Ultra-Clean Inline 3-Step Progress Bar (Zero Heavy Banner Cards) */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
        {[
          { num: 1 as const, title: t('الموقع والنطاق', 'Location & Scope') },
          { num: 2 as const, title: t('مواصفات العقار', 'Property Specs') },
          { num: 3 as const, title: t('نتيجة التقييم', 'Valuation Result') },
        ].map((s, idx) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <React.Fragment key={s.num}>
              <button
                type="button"
                disabled={s.num === 3 && !valuation}
                onClick={() => setStep(s.num)}
                className={`flex items-center gap-2.5 text-xs sm:text-[13px] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'text-[var(--text-main)] font-extrabold'
                    : done
                      ? 'text-emerald-400 font-bold'
                      : 'text-[var(--text-muted)] font-semibold hover:text-[var(--text-main)]'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0 transition-colors ${
                    active
                      ? 'bg-[var(--accent-primary)] text-white'
                      : done
                        ? 'bg-[var(--accent-primary-soft)] text-emerald-400'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  }`}
                >
                  {done ? <CheckCircle2 className="w-4 h-4" /> : s.num}
                </span>
                <span className="whitespace-nowrap">{s.title}</span>
              </button>
              {idx < 2 && <div className="flex-1 h-px bg-[var(--border-subtle)] mx-2 hidden sm:block" />}
            </React.Fragment>
          );
        })}
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold">
          {error}
        </div>
      )}

      {/* ================= STEP 1: LOCATION & SCOPE ================= */}
      {step === 1 && (
        <div className="anim-stage-enter surface-card rounded-2xl p-6 space-y-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-main)] m-0">
                {t('الموقع ونطاق التقييم', 'Location & Valuation Scope')}
              </h2>
              <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
                {t('حدّد النطاق والغرض وأساس القيمة وفق قرار الرقابة المالية 191.', 'Define zone, purpose, and basis of value per FRA Decree 191.')}
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToMap}
              className="px-3.5 py-2 rounded-xl elevated-box hover:border-emerald-500/40 font-bold flex items-center gap-1.5 cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-main)]"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t('اختيار من الخريطة', 'Pick on Map')}</span>
            </button>
          </div>

          {/* Zone + Coordinates Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-6">
              <label className="block font-bold text-[var(--text-secondary)] mb-1.5">
                {t('النطاق المتجانس', 'Homogeneous Zone')}
              </label>
              <select
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl font-semibold"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {tr(z.city)} — {tr(z.name)} ({z.confidence}%)
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <div className="text-[11px] text-[var(--text-muted)] font-semibold mb-1.5">{t('خط العرض', 'Latitude')}</div>
              <div className="h-10 px-3 rounded-xl elevated-box flex items-center font-mono font-bold text-amber-400 text-xs" dir="ltr">
                {lat.toFixed(5)}° N
              </div>
            </div>
            <div className="md:col-span-3">
              <div className="text-[11px] text-[var(--text-muted)] font-semibold mb-1.5">{t('خط الطول', 'Longitude')}</div>
              <div className="h-10 px-3 rounded-xl elevated-box flex items-center font-mono font-bold text-amber-400 text-xs" dir="ltr">
                {lng.toFixed(5)}° E
              </div>
            </div>
          </div>

          {/* Scope & Basis Fields (Crisp Concise Labels) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[var(--text-secondary)] mb-1.5">
                {t('الغرض من التقييم', 'Valuation Purpose')}
              </label>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full h-10 px-3 rounded-xl font-semibold"
              >
                <option value="مرجع القيمة الاسترشادية — مصلحة الضرائب العقارية">
                  {t('مرجع استرشادي — الضرائب العقارية', 'Benchmark — Real Estate Tax Authority')}
                </option>
                <option value="مراجعة وفحص القيمة الاسترشادية — مصلحة الضرائب المصرية">
                  {t('مراجعة وفحص — الضرائب المصرية', 'Audit — Egyptian Tax Authority')}
                </option>
                <option value="تقييم للتصرف والبيع — جهاز إدارة والتصرف في الأموال المستردة والمتحفظ عليها">
                  {t('بيع وتصرف — الأموال المستردة', 'Disposition — Recovered Funds Authority')}
                </option>
                <option value="طروحات ومزادات الأصول الحكومية — الهيئة العامة للخدمات الحكومية">
                  {t('مزادات — الخدمات الحكومية', 'Auctions — Gov Services Authority')}
                </option>
                <option value="فحص التظلمات والمنازعات التقييمية">
                  {t('فحص التظلمات والمنازعات', 'Appeals & Disputes Review')}
                </option>
                <option value="تقدير القيمة الإيجارية العادلة لأصول حكومية">
                  {t('تقدير القيمة الإيجارية العادلة', 'Fair Annual Rental Value')}
                </option>
                <option value="حصر وتقييم أملاك الدولة وأجهزة المدن الجديدة (NUCA)">
                  {t('أملاك الدولة وأجهزة المدن (NUCA)', 'State Assets & NUCA')}
                </option>
                <option value="تقدير تكلفة إحلال وتأمين منشآت عامة">
                  {t('تكلفة إحلال وتأمين منشآت', 'Replacement Cost & Insurance')}
                </option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[var(--text-secondary)] mb-1.5">
                {t('أساس القيمة', 'Basis of Value')}
              </label>
              <select
                value={basisOfValue}
                onChange={(e) => setBasisOfValue(e.target.value)}
                className="w-full h-10 px-3 rounded-xl font-semibold"
              >
                <option value="القيمة السوقية">{tr('القيمة السوقية')}</option>
                <option value="القيمة العادلة">{tr('القيمة العادلة')}</option>
                <option value="القيمة الاستثمارية">{tr('القيمة الاستثمارية')}</option>
                <option value="تكلفة الإحلال">{tr('تكلفة الإحلال')}</option>
                <option value="قيمة التصفية">{tr('قيمة التصفية')}</option>
              </select>
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)] m-0">
                {basisOfValue === 'قيمة التصفية'
                  ? t('خصم بيع إجباري -20% وفترة تسويق 30–60 يومًا.', 'Applies -20% forced-sale discount (30–60d window).')
                  : basisOfValue === 'القيمة الاستثمارية'
                    ? t('يتصدّر أسلوب الدخل والتدفقات المخصومة (DCF).', 'Income Approach & 5-Year DCF govern.')
                    : basisOfValue === 'تكلفة الإحلال'
                      ? t('يحكم أسلوب التكلفة المهلكة كأساس رئيسي.', 'Depreciated Replacement Cost governs.')
                      : basisOfValue === 'القيمة العادلة'
                        ? t('القيمة التوازنية بين طرفين مطّلعين (IFRS 13).', 'Orderly exchange value (IFRS 13).')
                        : t('نطاق السوق المفتوح المعتمد على صفقات موثقة.', 'Open-market standard from verified sales.')}
              </p>
            </div>
            <div>
              <label className="block font-bold text-[var(--text-secondary)] mb-1.5">
                {t('الجهة الطالبة', 'Requesting Entity')}
              </label>
              <select
                value={intendedUsers}
                onChange={(e) => setIntendedUsers(e.target.value)}
                className="w-full h-10 px-3 rounded-xl font-semibold"
              >
                <option value="مصلحة الضرائب العقارية — وزارة المالية">
                  {t('مصلحة الضرائب العقارية', 'Real Estate Tax Authority (RETA)')}
                </option>
                <option value="مصلحة الضرائب المصرية — وزارة المالية">
                  {t('مصلحة الضرائب المصرية', 'Egyptian Tax Authority (ETA)')}
                </option>
                <option value="جهاز إدارة والتصرف في الأموال المستردة والمتحفظ عليها">
                  {t('جهاز الأموال المستردة', 'Recovered Funds Authority')}
                </option>
                <option value="الهيئة العامة للخدمات الحكومية">
                  {t('الهيئة العامة للخدمات الحكومية', 'Gov Services Authority (GAGS)')}
                </option>
                <option value="مصلحة الشهر العقاري والتوثيق (ربط تكاملي خارجي)">
                  {t('مصلحة الشهر العقاري والتوثيق', 'Real Estate Registry')}
                </option>
                <option value="منصة مصر العقارية (MLS) وهيئة المجتمعات العمرانية">
                  {t('منصة مصر العقارية (MLS)', 'Egypt MLS & NUCA')}
                </option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[var(--text-secondary)] mb-1.5">
                {t('تاريخ التقييم', 'Valuation Date')}
              </label>
              <input
                type="date"
                value={valuationDate}
                onChange={(e) => setValuationDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl font-semibold"
              />
            </div>
            <div>
              <label className="block font-bold text-[var(--text-secondary)] mb-1.5">
                {t('حقوق الملكية والحيازة', 'Ownership Rights')}
              </label>
              <select
                value={propertyRights}
                onChange={(e) => setPropertyRights(e.target.value)}
                className="w-full h-10 px-3 rounded-xl font-semibold"
              >
                <option value="ملكية مسجلة خالية (شهر عقاري)">{t('ملكية مسجلة (شهر عقاري)', 'Registered Freehold')}</option>
                <option value="تخصيص وتعاقد هيئة المجتمعات العمرانية">{t('تخصيص هيئة المجتمعات العمرانية', 'NUCA Allocation Contract')}</option>
                <option value="عقار مؤجر بعقد سارٍ (حق مؤجّر)">{t('عقار مؤجر بعقد سارٍ', 'Leased Property (Lessor Right)')}</option>
                <option value="حق انتفاع محدد المدة">{t('حق انتفاع محدد المدة', 'Fixed-Term Usufruct')}</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[var(--text-secondary)] mb-1.5">
                {t('افتراضات خاصة (اختياري)', 'Special Assumptions (Optional)')}
              </label>
              <input
                type="text"
                value={specialAssumptions}
                onChange={(e) => setSpecialAssumptions(e.target.value)}
                placeholder={t('مثال: استلام الوحدة خالية أو اكتمال المرافق', 'e.g., Vacant possession assumed')}
                className="w-full h-10 px-3 rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="h-10 px-6 rounded-xl btn-sovereign font-extrabold text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
            >
              <span>{t('التالي: مواصفات العقار', 'Next: Property Specs')}</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 2: AI ASSISTANT + CLEAN SPECS FORM ================= */}
      {step === 2 && (
        <div className="anim-stage-enter space-y-5 text-xs">
          {/* Clean Compact AI Natural-Language Assistant */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-[var(--text-main)] flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-emerald-400" />
                <span>{t('التعبئة الذكية من وصف نصي أو صوتي (اختياري)', 'Smart Fill from Text or Voice (Optional)')}</span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] font-semibold">
                {geminiStatus?.configured
                  ? t('Gemini 3.5 Flash-Lite + حجب PII', 'Gemini 3.5 Flash-Lite + PII Guard')
                  : t('محرك محلي + جاهز لـ Gemini 3.5/4', 'Local AI · Gemini Ready · PII Guard')}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={t(
                  'مثال: شقة 175م في حي النرجس الدور الرابع 3 غرف سوبر لوكس 2021',
                  'e.g., 175m² apartment in Narges, 4th floor, 3 rooms, super lux 2021'
                )}
                className="flex-1 h-10 px-3.5 rounded-xl text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={startArabicVoiceInput}
                title={t('وصف صوتي لحظي دون تسجيل', 'Live ephemeral voice input')}
                className={`h-10 px-3.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition ${
                  listeningVoice
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                    : 'elevated-box hover:border-emerald-500/40 text-[var(--text-secondary)]'
                }`}
              >
                {listeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{listeningVoice ? t('يستمع...', 'Listening...') : t('صوتي', 'Voice')}</span>
              </button>
              <button
                type="button"
                disabled={parsingAi}
                onClick={() => runAiArabicParse()}
                className="h-10 px-5 rounded-xl btn-sovereign font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{parsingAi ? t('يحلل...', 'Parsing...') : t('تحليل', 'Parse')}</span>
              </button>
            </div>

            {/* Clean Quick Examples */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[var(--text-muted)]">{t('أمثلة:', 'Try:')}</span>
              {[
                {
                  short: t('شقة 175م — النرجس', '175m² Apt — Narges'),
                  full: 'شقة 175 متر في النرجس الدور الرابع 3 غرف بتبص على حديقة تشطيب سوبر لوكس مبني 2021 وفيها أسانسير',
                },
                {
                  short: t('محل 90م — التسعين', '90m² Retail — 90th St'),
                  full: 'محل تجاري 90 متر على محور التسعين الدور الأرضي واجهة شارع رئيسي تشطيب كامل 2023',
                },
                {
                  short: t('شقة 150م — بيت الوطن', '150m² Apt — Beit Al-Watan'),
                  full: 'شقة 150 متر في بيت الوطن الدور التاني 3 غرف نصف تشطيب مبني 2024',
                },
              ].map((ex) => (
                <button
                  key={ex.short}
                  type="button"
                  onClick={() => runAiArabicParse(ex.full)}
                  className="px-2.5 py-1 rounded-lg elevated-box hover:border-emerald-500/40 text-[var(--text-muted)] hover:text-[var(--text-main)] font-semibold cursor-pointer transition-colors"
                >
                  {ex.short}
                </button>
              ))}
            </div>

            {piiRedactedCount > 0 && (
              <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 text-[11px] font-bold">
                {t(
                  `حماية الخصوصية: تم حجب ${piiRedactedCount} بيان شخصي تلقائيًا قبل المعالجة دون تخزينه.`,
                  `Privacy Guard: Automatically redacted ${piiRedactedCount} sensitive PII item(s) before processing (zero retention).`
                )}
              </div>
            )}

            {aiChips.length > 0 && (
              <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                {aiChips.map((ch) => (
                  <span
                    key={ch.field}
                    className="px-2.5 py-1 rounded-lg bg-[var(--accent-primary-soft)] text-emerald-400 font-bold text-[11px]"
                  >
                    {ch.label}: {ch.value}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Clean Structured Property Form */}
          <div className="surface-card rounded-2xl p-6 space-y-5">
            <h2 className="text-sm font-extrabold text-[var(--text-main)] m-0">
              {t('مواصفات العقار', 'Property Specifications')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('نوع الاستخدام', 'Asset Class')}</label>
                <select
                  value={usage}
                  onChange={(e) => {
                    const u = e.target.value as typeof usage;
                    setUsage(u);
                    if (u === 'تجاري') setPropertyType('محل تجاري');
                    else if (u === 'إداري') setPropertyType('مكتب إداري');
                    else if (u === 'صناعي') setPropertyType('وحدة صناعية');
                    else if (u === 'فندقي') setPropertyType('وحدة فندقية');
                    else if (u === 'أراضي') setPropertyType('أرض فضاء');
                    else setPropertyType('شقة');
                  }}
                  className="w-full h-10 px-3 rounded-xl font-semibold"
                >
                  <option value="سكني">{tr('سكني')}</option>
                  <option value="تجاري">{tr('تجاري')}</option>
                  <option value="إداري">{tr('إداري')}</option>
                  <option value="صناعي">{tr('صناعي')}</option>
                  <option value="فندقي">{tr('فندقي')}</option>
                  <option value="أراضي">{tr('أراضي')}</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('نوع العقار', 'Property Type')}</label>
                <input type="text" value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className="w-full h-10 px-3 rounded-xl font-semibold" />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('المساحة (م²)', 'Area (m²)')}</label>
                <input type="number" min={20} max={50000} value={areaM2} onChange={(e) => setAreaM2(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl font-semibold" />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('الدور', 'Floor')}</label>
                <input type="number" min={0} max={40} value={floor} onChange={(e) => setFloor(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl font-semibold" />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('عدد الغرف', 'Rooms')}</label>
                <input type="number" min={0} max={20} value={rooms} onChange={(e) => setRooms(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl font-semibold" />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('التشطيب', 'Finishing')}</label>
                <select value={finishing} onChange={(e) => setFinishing(e.target.value)} className="w-full h-10 px-3 rounded-xl font-semibold">
                  <option value="سوبر لوكس">{tr('سوبر لوكس')}</option>
                  <option value="تشطيب كامل">{tr('تشطيب كامل')}</option>
                  <option value="نصف تشطيب">{tr('نصف تشطيب')}</option>
                  <option value="طوب أحمر / محارة">{tr('طوب أحمر / محارة')}</option>
                  <option value="أرض فضاء">{tr('أرض فضاء')}</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('الإطلالة', 'View')}</label>
                <select value={viewType} onChange={(e) => setViewType(e.target.value)} className="w-full h-10 px-3 rounded-xl font-semibold">
                  <option value="إطلالة كاملة على حديقة/محور">{t('إطلالة كاملة على حديقة', 'Full Park View')}</option>
                  <option value="إطلالة جزئية">{tr('إطلالة جزئية')}</option>
                  <option value="شارع رئيسي">{tr('شارع رئيسي')}</option>
                  <option value="خلفي / منور">{tr('خلفي / منور')}</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('سنة البناء', 'Year Built')}</label>
                <input type="number" min={1960} max={2026} value={yearBuilt} onChange={(e) => setYearBuilt(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl font-semibold" />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">{t('المرافق', 'Utilities')}</label>
                <select value={utilities} onChange={(e) => setUtilities(e.target.value)} className="w-full h-10 px-3 rounded-xl font-semibold">
                  <option value="مرافق كاملة ومصعد">{tr('مرافق كاملة ومصعد')}</option>
                  <option value="مرافق كاملة">{tr('مرافق كاملة')}</option>
                  <option value="تحت الترفيق">{tr('تحت الترفيق')}</option>
                </select>
              </div>
            </div>

            {/* Clean Hairline Collapsible Advanced Criteria (Zero Inner Box Clutter, Single-Line Selects) */}
            <div className="pt-4 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setShowQ1Advanced((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-bold text-[var(--text-secondary)] hover:text-emerald-400 cursor-pointer transition-colors"
              >
                <span>{t('معايير هندسية وبيئية متقدمة (اختياري)', 'Advanced Engineering & Environmental Specs (Optional)')}</span>
                <span className="text-[11px] text-emerald-400">
                  {showQ1Advanced ? t('إخفاء', 'Hide') : t('إظهار (7 حقول)', 'Show (7 fields)')}
                </span>
              </button>
              {showQ1Advanced && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                      {t('المساحة الخارجية (م²)', 'Outdoor Area (m²)')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      value={outdoorAreaM2}
                      onChange={(e) => setOutdoorAreaM2(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                      {t('ارتفاع السقف (م)', 'Ceiling Height (m)')}
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.4}
                      max={10}
                      value={ceilingHeightM}
                      onChange={(e) => setCeilingHeightM(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                      {t('أدوار المبنى', 'Building Floors')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={totalBuildingFloors}
                      onChange={(e) => setTotalBuildingFloors(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                      {t('مواد البناء والتشطيب', 'Materials Quality')}
                    </label>
                    <select
                      value={wallFloorMaterials}
                      onChange={(e) => setWallFloorMaterials(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl font-semibold"
                    >
                      <option value="خرسانة مسلحة + رخام وبورسلين فاخر وعزل">
                        {t('فاخر (رخام وبورسلين وعزل)', 'Luxury Marble & Insulation')}
                      </option>
                      <option value="قياسي (خرسانة + سيراميك ودهانات حديثة)">
                        {t('قياسي (سيراميك ودهانات حديثة)', 'Standard Modern Finishes')}
                      </option>
                      <option value="بناء قديم يحتاج تجديد للأرضيات والجدران">
                        {t('قديم يحتاج تجديد', 'Aging — Needs Renovation')}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                      {t('المصاعد', 'Elevator')}
                    </label>
                    <select
                      value={elevatorEfficiency}
                      onChange={(e) => setElevatorEfficiency(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl font-semibold"
                    >
                      <option value="مصعد حديث فعّال">{t('مصعد حديث فعّال', 'Modern Elevator')}</option>
                      <option value="مصعد قياسي">{t('مصعد قياسي', 'Standard Elevator')}</option>
                      <option value="بدون مصعد">{t('بدون مصعد', 'No Elevator')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                      {t('الأنظمة الهندسية (MEP)', 'MEP Systems')}
                    </label>
                    <select
                      value={mepStatus}
                      onChange={(e) => setMepStatus(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl font-semibold"
                    >
                      <option value="ممتازة (قدرة كهربائية ومياه وصرف متكاملة)">
                        {t('ممتازة ومتكاملة', 'Excellent Full MEP')}
                      </option>
                      <option value="قياسية مستقرة (كهرباء ومياه وصرف)">
                        {t('قياسية مستقرة', 'Standard Stable MEP')}
                      </option>
                      <option value="تحتاج تدعيم للقدرة الكهربائية أو الصرف">
                        {t('تحتاج تدعيم', 'Needs Upgrade')}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                      {t('البيئة والضوضاء', 'Environment & Noise')}
                    </label>
                    <select
                      value={envQuality}
                      onChange={(e) => setEnvQuality(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl font-semibold"
                    >
                      <option value="هادئة ومنخفضة التلوث الهوائي">
                        {t('هادئة ومنخفضة التلوث', 'Quiet & Clean Air')}
                      </option>
                      <option value="متوسطة (محور حضري)">
                        {t('متوسطة (محور حضري)', 'Moderate Urban Axis')}
                      </option>
                      <option value="قريبة من نشاط صناعي / ضوضاء مرتفعة">
                        {t('ضوضاء مرتفعة / صناعي', 'High Noise / Industrial')}
                      </option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="h-10 px-4 rounded-xl elevated-box font-bold flex items-center gap-1.5 cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-main)]"
              >
                <ArrowRight className="w-4 h-4" />
                <span>{t('السابق', 'Back')}</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={runValuation}
                className="h-10 px-6 rounded-xl btn-sovereign font-extrabold text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
              >
                <BrainCircuit className="w-4 h-4" />
                <span>
                  {loading
                    ? t('جاري التقييم...', 'Evaluating...')
                    : t('إصدار التقييم الاسترشادي', 'Generate Valuation')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= STEP 3: VISIBLE AI + ORGANIZED CALCULATION LEDGER ================= */}
      {step === 3 && r && valuation && (
        <div className="space-y-4 text-xs">
          {/* Warn gracefully if an outdated server instance is still running on port 4100 */}
          {r.avm && (!r.avm.anomaly_scan || !r.avm.validation?.tournament?.length) && (
            <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                الخادم المحلي يعمل بنسخة قديمة في الذاكرة — أغلق نافذة التشغيل القديمة وشغّل <code>START_OFFLINE.bat</code> مرة أخرى لتفعيل حزمة الذكاء الاصطناعي الجديدة (Random Forest + Quantile GBDT + Isolation Forest + K-Means++).
              </span>
            </div>
          )}

          {/* Executive Verdict Summary Card */}
          <div className="surface-card rounded-2xl p-5 border-teal-500/40 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 font-extrabold">
                    {tr(r.output_label)}
                  </span>
                  <span className="font-mono text-[var(--text-muted)]">
                    {valuation.id} · ({(lat ?? 30.0145).toFixed(4)}, {(lng ?? 31.4682).toFixed(4)}) · v#{r.settings_version}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold mt-1">
                  {tr(propertyType)} {areaM2} {t('م²', 'm²')} — {tr(r.zone.name)} ({tr(r.zone.city)})
                </h2>
                {r.zone.admin_hierarchy && (
                  <div className="text-[11px] text-teal-400/90 mt-0.5 font-semibold">
                    {t('الربط الإداري للتكامل (س13):', 'Official Admin Hierarchy (Q13):')}{' '}
                    {lang === 'en'
                      ? `${tr(r.zone.admin_hierarchy.governorate)} → ${tr(r.zone.admin_hierarchy.district_section)}`
                      : `${r.zone.admin_hierarchy.governorate} ← ${r.zone.admin_hierarchy.district_section} ← ${r.zone.admin_hierarchy.shiyakha}`}{' '}
                    · <span className="font-mono bidi-ltr">{r.zone.admin_hierarchy.admin_code}</span>
                  </div>
                )}
                {r.indicative_summary.q1_profile && r.indicative_summary.q1_profile.factors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {r.indicative_summary.q1_profile.factors.map((f, idx) => (
                      <span
                        key={idx}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          f.delta_pct >= 0
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                        }`}
                        title={f.detail}
                      >
                        {f.label}: {f.delta_pct >= 0 ? `+${f.delta_pct}%` : `${f.delta_pct}%`}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="px-3.5 py-2 rounded-xl btn-sovereign font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{t('التقرير الرسمي (18 بندًا)', 'Official 18-Item Report')}</span>
                </button>
                <button
                  type="button"
                  onClick={requestReview}
                  className="px-3.5 py-2 rounded-xl elevated-box hover:border-amber-400 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t('طلب اعتماد مقيم مرخص', 'Request Licensed Approval')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-3 py-2 rounded-xl elevated-box font-bold cursor-pointer"
                >
                  {t('تعديل البيانات', 'Edit Inputs')}
                </button>
              </div>
            </div>

            {reviewMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-bold">
                ✔ {reviewMsg}
              </div>
            )}

            {/* Flagship Equal-Scale Dual-Track Verdict Hero (Market Value + Annual Rental Value per Q6/Q11 + Yield Q1 #9 + Confidence Ring) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              {/* Track 1: Indicative Market Value Hero */}
              <div className="md:col-span-5 verdict-hero-emerald rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)] font-extrabold">
                    {t('القيمة السوقية الاسترشادية (P10–P90)', 'Indicative Market Value (P10–P90)')}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 font-bold text-[10px]">
                    {tr(r.indicative_summary.closest_approach)}
                  </span>
                </div>
                {r.indicative_summary.price_range ? (
                  <>
                    <div className="text-xl sm:text-2xl font-extrabold text-emerald-400 tabular-nums tracking-tight">
                      {fmtBiMoney(r.indicative_summary.price_range.min)} – {fmtBiMoney(r.indicative_summary.price_range.max)}
                    </div>
                    <div className="space-y-1 pt-0.5">
                      <div className="spectrum-rail">
                        <span
                          className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-emerald-500 shadow"
                          style={{ left: '50%', transform: 'translate(-50%, -50%)' }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] tabular-nums">
                        <span>
                          {t('أدنى:', 'Min:')} {fmtNum(r.indicative_summary.ppm_range?.min)} {t('ج/م²', 'EGP/m²')}
                        </span>
                        <span className="font-bold text-[var(--text-main)]">
                          {t('الوسيط:', 'Mid:')} {fmtNum(r.indicative_summary.ppm_range?.mid)} {t('ج/م²', 'EGP/m²')}
                        </span>
                        <span>
                          {t('أعلى:', 'Max:')} {fmtNum(r.indicative_summary.ppm_range?.max)} {t('ج/م²', 'EGP/m²')}
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-sm font-bold text-amber-400">
                    {t('بيانات غير كافية — بدون رقم وهمي', 'Insufficient data — no synthetic estimate')}
                  </div>
                )}
              </div>

              {/* Track 2: Equal-Scale Annual Rental Value + Expected Investment Yield (Q6 + Q11 + Q1 #9) */}
              <div className="md:col-span-4 verdict-hero-gold rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)] font-extrabold">
                    {t('القيمة الإيجارية السنوية (مسار منفصل)', 'Indicative Annual Rental Value')}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 font-bold text-[10px]">
                    {t('مسار مستقل — س6', 'Separate Track · Q6')}
                  </span>
                </div>
                {r.indicative_summary.rent_range_monthly ? (
                  <>
                    <div className="text-xl sm:text-2xl font-extrabold text-amber-400 tabular-nums tracking-tight">
                      {fmtBiMoney(r.indicative_summary.rent_range_monthly.min * 12)} –{' '}
                      {fmtBiMoney(r.indicative_summary.rent_range_monthly.max * 12)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-[var(--text-muted)] pt-0.5">
                      <span>
                        ({fmtNum(r.indicative_summary.rent_range_monthly.min)} –{' '}
                        {fmtNum(r.indicative_summary.rent_range_monthly.max)} {t('ج/شهر', 'EGP/mo')})
                      </span>
                      {r.indicative_summary.q1_profile?.expected_gross_yield_pct && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 font-extrabold bidi-ltr">
                          {t('عائد استثماري:', 'Yield:')} {r.indicative_summary.q1_profile.expected_gross_yield_pct}%
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {t('عينات إيجار فعلية بالمنطقة:', 'Actual local rent samples:')}{' '}
                      <strong className="text-[var(--text-main)]">{r.approaches.income.actual_rent_samples}</strong>
                      {r.indicative_summary.q1_profile?.expected_net_yield_pct
                        ? ` · ${t('صافي العائد المتوقع', 'Net Yield')}: ${r.indicative_summary.q1_profile.expected_net_yield_pct}%`
                        : ''}
                    </div>
                  </>
                ) : (
                  <div className="text-sm font-bold text-amber-400 pt-1">
                    {t('غير منطبق على هذا النوع العقاري', 'Not applicable to this asset type')}
                  </div>
                )}
              </div>

              {/* Executive Radial Confidence Gauge Card */}
              <div className="md:col-span-3 kpi-glass rounded-2xl p-4 flex items-center gap-3 border-t-2 border-t-sky-500">
                <ConfidenceRing score={r.confidence.score} size={64} strokeWidth={5.5} label={t('ثقة', 'Conf')} />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[10.5px] text-[var(--text-muted)] font-bold">
                    {t('الموثوقية (معيار 105)', 'Confidence (Std 105)')}
                  </div>
                  <div className={`text-sm font-extrabold ${r.confidence.score >= 75 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {tr(r.confidence.level)}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] leading-snug line-clamp-2">{r.confidence.reason}</div>
                </div>
              </div>
            </div>

            {/* Q1 Item #1: 8-Category Geographic Proximity Matrix (Distances to City Center, Highway, Transit, Schools, Univ, Hospital, Mall, Park) */}
            {r.indicative_summary.q1_profile?.proximity_matrix && r.indicative_summary.q1_profile.proximity_matrix.length > 0 && (
              <div className="elevated-box rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-extrabold text-teal-400 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      {t(
                        'مصفوفة القرب الجغرافي والمرافق الحيوية (تغطية 8 محاور موقعية — س1)',
                        '8-Category Geographic Proximity Matrix (Q1 Location Criteria)'
                      )}
                    </span>
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">Haversine WGS84</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                  {r.indicative_summary.q1_profile.proximity_matrix.map((pm) => (
                    <div key={pm.category} className="surface-card rounded-xl p-2 text-center space-y-0.5">
                      <div className="text-[9.5px] font-bold text-[var(--text-muted)] truncate">{tr(pm.category)}</div>
                      <div className="text-xs font-extrabold text-emerald-400 tabular-nums bidi-ltr">
                        {pm.distance_m >= 1000 ? `${(pm.distance_m / 1000).toFixed(1)} km` : `${pm.distance_m} m`}
                      </div>
                      <div className="text-[9px] text-[var(--text-muted)] truncate" title={pm.landmark}>
                        {pm.landmark}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {r.basis_effects && r.basis_effects.basis_of_value !== 'القيمة السوقية' && (
              <div
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 font-bold ${
                  r.basis_effects.forced_sale_discount_pct > 0
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                    : 'bg-sky-500/12 border-sky-500/35 text-sky-400'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 shrink-0" />
                  <span>{r.basis_effects.note}</span>
                </div>
                {r.basis_effects.forced_sale_discount_pct > 0 && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 font-mono text-[11px]">
                    خصم التصفية: -{r.basis_effects.forced_sale_discount_pct}%
                  </span>
                )}
              </div>
            )}

            {r.indicative_summary.micro_location?.gps_applied && (
              <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-300 flex items-center gap-2 font-bold">
                <MapPin className="w-4 h-4 shrink-0 text-amber-400" />
                <span>تقييم على مستوى الشقة (GPS): {r.indicative_summary.micro_location.note}</span>
              </div>
            )}

            {r.pipeline.expansion_note && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{r.pipeline.expansion_note}</span>
              </div>
            )}
          </div>

          {/* Clean Underline Result Tabs */}
          <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar text-xs">
            {[
              { id: 'ai' as const, label: t('الذكاء الاصطناعي وSHAP', 'AI & SHAP'), icon: <BrainCircuit className="w-3.5 h-3.5" /> },
              { id: 'compare' as const, label: t('الأساليب الثلاثة', '3 Approaches'), icon: <Scale className="w-3.5 h-3.5" /> },
              { id: 'ledger' as const, label: t('سجل الحسابات', 'Calculation Ledger'), icon: <Calculator className="w-3.5 h-3.5" /> },
              { id: 'trace' as const, label: t('مسار القرار', 'Decision Trace'), icon: <GitBranch className="w-3.5 h-3.5" /> },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setResultSubTab(tab.id)}
                className={`px-3.5 py-2.5 border-b-2 font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 -mb-px ${
                  resultSubTab === tab.id
                    ? 'border-emerald-500 text-emerald-400'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* VIEW D: PER-PROPERTY LIVE DECISION TRACE («لماذا خرج هذا الرقم بالتحديد؟») */}
          {resultSubTab === 'trace' && (
            <StageTransition stageKey="trace" className="surface-card rounded-3xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-emerald-400 flex items-center gap-2">
                  <GitBranch className="w-4 h-4" />
                  <span>تتبّع مسار اتخاذ القرار لهذه الوحدة خطوة بخطوة</span>
                </h3>
                <p className="text-[11px] text-[var(--text-muted)] mt-1 m-0">
                  ملخص شفاف يوضّح كيف انتقلت البيانات من السجل الخام حتى صدور المؤشر الاسترشادي المعتمد.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
                {[
                  {
                    step: '1',
                    title: 'تنظيف وفحص النطاق',
                    metric: `${r.pipeline.raw_count} خام ← ${r.pipeline.clean_pool_count} نظيف`,
                    detail: `عزل ${r.pipeline.outliers_flagged} شاذ · تحويل ${r.pipeline.installments_converted} تقسيط لـ PV · فصل ${r.pipeline.indicative_ads_separated} إعلان`,
                  },
                  {
                    step: '2',
                    title: 'المماثلة الهندسية (قرار 191)',
                    metric: `${r.pipeline.matched_count} حالة مطابقة`,
                    detail: r.approaches.market.available
                      ? `أقرب 3 صفقات موثّقة بعد ضبط 5 عوامل = ${fmtMoney(r.approaches.market.indicated_total)}`
                      : r.approaches.market.omission_reason || 'أسلوب السوق غير متاح',
                  },
                  {
                    step: '3',
                    title: 'التحقق بالدخل والتكلفة',
                    metric: r.approaches.income.available ? fmtMoney(r.approaches.income.direct_cap_value) : fmtMoney(r.approaches.cost.depreciated_replacement_value),
                    detail: `التكلفة بعد 3 إهلاكات متسلسلة = ${fmtMoney(r.approaches.cost.depreciated_replacement_value)} · التباين = ${r.reconciliation?.spread_pct ?? 0}%`,
                  },
                  {
                    step: '4',
                    title: 'الذكاء الاصطناعي الهرمي',
                    metric: r.avm ? `${r.avm.ppm_p50.toLocaleString('ar-EG')} ج/م²` : '—',
                    detail: r.avm
                      ? `دمج RF + GBDT + Spatial Kriging بتوافق ${r.avm.model_agreement_pct}% (${r.avm.fallback_used ? 'تفعيل حماية السوق' : 'داخل النطاق الآمن'})`
                      : 'تقييم هندسي مباشر',
                  },
                  {
                    step: '5',
                    title: 'النتيجة الاسترشادية والثقة',
                    metric: `ثقة ${r.confidence.score}% (${r.confidence.level})`,
                    detail: `أقرب أسلوب مرشّح: ${r.indicative_summary.closest_approach} — والقرار النهائي للترجيح بيد المقيّم المرخّص.`,
                  },
                ].map((s, idx) => (
                  <div
                    key={s.step}
                    style={{ '--stagger-idx': idx } as React.CSSProperties}
                    className="kpi-glass anim-stagger rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-400 font-mono font-extrabold text-[11px] flex items-center justify-center">
                        {s.step}
                      </span>
                      <span className="text-[10px] font-bold text-amber-400">مرحلة {s.step}</span>
                    </div>
                    <div className="font-extrabold text-[11.5px]">{s.title}</div>
                    <div className="text-xs font-extrabold text-emerald-400 tabular-nums">{s.metric}</div>
                    <p className="text-[10.5px] text-[var(--text-muted)] leading-relaxed m-0">{s.detail}</p>
                  </div>
                ))}
              </div>
            </StageTransition>
          )}

          {/* VIEW A: VISIBLE MULTI-MODEL AI LAB */}
          {resultSubTab === 'ai' && r.avm && (
            <div className="space-y-4">
              {/* Dual-Model Ensemble Agreement + Unsupervised ML Proof Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="surface-card rounded-2xl p-3.5 space-y-1">
                  <div className="text-[10px] text-[var(--text-muted)] font-bold">Random Forest (45 شجرة CART)</div>
                  <div className="text-base font-extrabold text-teal-400 tabular-nums">
                    {(r.avm.rf_ppm ?? r.avm.ppm_p50 ?? 0).toLocaleString('ar-EG')} ج/م²
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">مكتبة ml-random-forest الفعلية (Residual ML)</div>
                </div>
                <div className="surface-card rounded-2xl p-3.5 space-y-1">
                  <div className="text-[10px] text-[var(--text-muted)] font-bold">Quantile GBDT (انحدار كمّي)</div>
                  <div className="text-base font-extrabold text-sky-400 tabular-nums">
                    {(r.avm.gbdt_ppm ?? r.avm.ppm_p50 ?? 0).toLocaleString('ar-EG')} ج/م²
                  </div>
                  <div className="text-[10px] text-emerald-400 font-bold">
                    توافق النماذج: {r.avm.model_agreement_pct ?? 95}%
                  </div>
                </div>
                <div className="surface-card rounded-2xl p-3.5 space-y-1">
                  <div className="text-[10px] text-[var(--text-muted)] font-bold">Isolation Forest (كشف الشذوذ)</div>
                  <div className="text-base font-extrabold text-amber-400 tabular-nums">
                    عزل {r.avm.anomaly_scan?.anomalies_detected ?? 0} شاذ من {r.avm.anomaly_scan?.total_scanned ?? 0}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">48 شجرة عزل غير مُشرفة (معيار 104)</div>
                </div>
                <div className="surface-card rounded-2xl p-3.5 space-y-1">
                  <div className="text-[10px] text-[var(--text-muted)] font-bold">K-Means++ (التجانس المكاني)</div>
                  <div className="text-base font-extrabold text-emerald-400 tabular-nums">
                    تجانس {r.avm.spatial_homogeneity?.homogeneity_pct ?? 0}%
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] font-mono">
                    Silhouette: {r.avm.spatial_homogeneity?.silhouette_score ?? '—'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* SHAP & Explanation */}
                <div className="lg:col-span-5 surface-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-extrabold text-sm text-teal-400 flex items-center gap-2">
                      <BrainCircuit className="w-4 h-4" />
                      <span>{t('تفسير الذكاء الاصطناعي (TreeSHAP)', 'AI Explanation (TreeSHAP)')}</span>
                    </div>
                    <button
                      type="button"
                      disabled={briefLoading}
                      onClick={runGeminiBrief}
                      className="px-2.5 py-1 rounded-lg elevated-box hover:border-emerald-500/40 text-[11px] font-bold text-emerald-400 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{briefLoading ? t('يولّد...', 'Writing...') : t('موجز Gemini 4', 'Gemini 4 Brief')}</span>
                    </button>
                  </div>
                  <div className="p-3.5 rounded-xl elevated-box leading-relaxed text-[var(--text-secondary)]">
                    {r.indicative_summary.arabic_explanation}
                  </div>
                  {geminiBrief && (
                    <div className="p-3.5 rounded-xl bg-[var(--accent-primary-soft)] border border-emerald-500/25 space-y-1.5 anim-stage-enter">
                      <div className="flex items-center justify-between text-[10.5px] font-bold text-emerald-400">
                        <span>{t('الموجز التنفيذي للقرار', 'Executive Decision Brief')}</span>
                        <span className="font-mono bidi-ltr">{geminiBrief.engine}</span>
                      </div>
                      <p className="text-[11.5px] text-[var(--text-main)] leading-relaxed m-0">{geminiBrief.text}</p>
                    </div>
                  )}
                  <ShapChart factors={r.avm.shap_factors || []} />
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-center">
                    <div className="elevated-box rounded-xl p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">الحد الأدنى P10</div>
                      <div className="font-extrabold text-sky-400 tabular-nums">{(r.avm.ppm_p10 ?? 0).toLocaleString('ar-EG')}</div>
                    </div>
                    <div className="elevated-box rounded-xl p-2.5 border-teal-500/40">
                      <div className="text-[10px] text-[var(--text-muted)]">الوسيط المدمج</div>
                      <div className="font-extrabold text-teal-400 tabular-nums">{(r.avm.ppm_p50 ?? 0).toLocaleString('ar-EG')}</div>
                    </div>
                    <div className="elevated-box rounded-xl p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">الحد الأعلى P90</div>
                      <div className="font-extrabold text-amber-400 tabular-nums">{(r.avm.ppm_p90 ?? 0).toLocaleString('ar-EG')}</div>
                    </div>
                  </div>
                </div>

                {/* Model Tournament + Real Out-of-Time Actual vs. Predicted */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Live Model Tournament */}
                  <div className="surface-card rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-extrabold text-sm">مقارنة أداء نماذج الذكاء الاصطناعي (اختبار زمني حقيقي)</div>
                      <span className="px-2.5 py-1 rounded-lg bg-teal-500/12 text-teal-400 font-bold text-[11px] bidi-ltr">
                        R² = {r.avm.validation?.r2_score ?? '—'} · P10–P90: {r.avm.validation?.interval_coverage_pct ?? 0}%
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-right border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                            <th className="py-1.5 px-2">النموذج</th>
                            <th className="py-1.5 px-2 whitespace-nowrap">الخطأ <span className="bidi-ltr">MAPE</span></th>
                            <th className="py-1.5 px-2 whitespace-nowrap"><span className="bidi-ltr">R²</span></th>
                            <th className="py-1.5 px-2 whitespace-nowrap"><span className="bidi-ltr">RMSE</span> (ج/م²)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {(r.avm.validation?.tournament || []).map((m) => (
                            <tr key={m.model_id} className={m.is_winner ? 'bg-emerald-500/10' : ''}>
                              <td className="py-2 px-2">
                                <div className="font-bold flex items-center gap-1.5">
                                  <span>{m.name}</span>
                                  {m.is_winner && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px]">الأفضل</span>
                                  )}
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)]">{m.library}</div>
                              </td>
                              <td className="py-2 px-2 font-extrabold tabular-nums text-teal-400">{m.mape_pct}%</td>
                              <td className="py-2 px-2 font-mono font-bold">{m.r2_score}</td>
                              <td className="py-2 px-2 tabular-nums">{(m.rmse_ppm ?? 0).toLocaleString('ar-EG')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Actual vs AI Predicted Samples */}
                  <div className="surface-card rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-extrabold text-sm">
                        السعر الفعلي مقابل تنبؤ <span className="bidi-ltr">Random Forest</span> و <span className="bidi-ltr">Quantile GBDT</span>
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        اختبار على أحدث {r.avm.validation?.test_count ?? 0} حالة بعد{' '}
                        <span className="bidi-ltr font-mono">{r.avm.validation?.cutoff_date ?? '—'}</span>
                      </span>
                    </div>
                    <div className="overflow-x-auto max-h-52 overflow-y-auto">
                      <table className="w-full text-right border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                            <th className="py-1.5 px-2">الحي</th>
                            <th className="py-1.5 px-2">الفعلي</th>
                            <th className="py-1.5 px-2">RF</th>
                            <th className="py-1.5 px-2">GBDT</th>
                            <th className="py-1.5 px-2">المدمج</th>
                            <th className="py-1.5 px-2">النطاق</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {(r.avm.validation?.test_predictions || []).slice(0, 7).map((pt) => (
                            <tr key={pt.id}>
                              <td className="py-1.5 px-2 font-bold">{pt.district}</td>
                              <td className="py-1.5 px-2 font-bold tabular-nums">{(pt.actual_ppm ?? 0).toLocaleString('ar-EG')}</td>
                              <td className="py-1.5 px-2 text-sky-400 tabular-nums">{(pt.rf_ppm ?? pt.predicted_ppm ?? 0).toLocaleString('ar-EG')}</td>
                              <td className="py-1.5 px-2 text-amber-400 tabular-nums">{(pt.gbdt_ppm ?? pt.predicted_ppm ?? 0).toLocaleString('ar-EG')}</td>
                              <td className="py-1.5 px-2 font-extrabold text-teal-400 tabular-nums">{(pt.predicted_ppm ?? 0).toLocaleString('ar-EG')}</td>
                              <td className="py-1.5 px-2">
                                {pt.inside_interval ? <span className="text-emerald-400 font-bold">✔</span> : <span className="text-amber-400">~</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW B: ORGANIZED CALCULATION LEDGER (STEP-BY-STEP FORMULAS) */}
          {resultSubTab === 'ledger' && (
            <div className="space-y-4">
              {/* Step A: Cleaning Funnel */}
              <div className="surface-card rounded-2xl p-4 space-y-2.5">
                <h3 className="font-extrabold text-sm text-teal-400">أولًا: شلال تنظيف البيانات والمماثلة (قبل الحساب)</h3>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  <div className="elevated-box rounded-xl p-2.5"><div className="text-base font-extrabold">{r.pipeline.raw_count}</div><div className="text-[10px] text-[var(--text-muted)]">حالة خام</div></div>
                  <div className="elevated-box rounded-xl p-2.5"><div className="text-base font-extrabold text-amber-400">-{r.pipeline.duplicates_removed}</div><div className="text-[10px] text-[var(--text-muted)]">مكرر صور</div></div>
                  <div className="elevated-box rounded-xl p-2.5"><div className="text-base font-extrabold text-red-400">-{r.pipeline.outliers_flagged}</div><div className="text-[10px] text-[var(--text-muted)]">سعر شاذ</div></div>
                  <div className="elevated-box rounded-xl p-2.5"><div className="text-base font-extrabold text-sky-400">{r.pipeline.installments_converted}</div><div className="text-[10px] text-[var(--text-muted)]">تحويل تقسيط</div></div>
                  <div className="elevated-box rounded-xl p-2.5"><div className="text-base font-extrabold text-purple-400">{r.pipeline.indicative_ads_separated}</div><div className="text-[10px] text-[var(--text-muted)]">إعلان مفصول</div></div>
                  <div className="elevated-box rounded-xl p-2.5 border-teal-500/40"><div className="text-base font-extrabold text-emerald-400">{r.pipeline.matched_count}</div><div className="text-[10px] text-[var(--text-muted)]">حالة مماثلة</div></div>
                </div>
                {r.pipeline.installment_pv_formula && (
                  <div className="p-2.5 rounded-xl elevated-box text-[11px] text-[var(--text-muted)]">
                    <strong className="text-sky-400">تحويل الأقساط إلى كاش فعلي: </strong>
                    {r.pipeline.installment_pv_formula}
                  </div>
                )}
              </div>

              {/* Step B: Market Formula Ledger */}
              <div className="surface-card rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <h3 className="font-extrabold text-sm text-teal-400">ثانيًا: معادلة أسلوب السوق (صفقات فعلية فقط — معيار 103)</h3>
                  {r.approaches.market.indicated_total && (
                    <span className="px-3 py-1 rounded-lg bg-teal-500/15 text-teal-400 font-extrabold">
                      الناتج = {fmtMoney(r.approaches.market.indicated_total)} ({r.approaches.market.weighted_ppm?.toLocaleString('ar-EG')} ج/م²)
                    </span>
                  )}
                </div>
                {!r.approaches.market.available ? (
                  <div className="p-3 rounded-xl bg-amber-500/10 text-amber-400 font-bold">{r.approaches.market.omission_reason}</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {r.approaches.market.comparables.map((c, idx) => (
                      <div key={c.property_id} className="elevated-box rounded-xl p-3.5 space-y-2">
                        <div className="flex justify-between font-extrabold">
                          <span>المقارنة {['أ', 'ب', 'ج'][idx]}</span>
                          <span className="text-teal-400">وزن {c.weight_pct}%</span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-1.5">
                          <span>{c.source_type} · {c.recorded_date}</span>
                          {typeof c.distance_m === 'number' && (
                            <span className="text-amber-400 font-bold">· على بُعد {c.distance_m}م</span>
                          )}
                          {c.is_stale_over_12m && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-400 font-bold text-[10px]">
                              أقدم من 12 شهرًا ({c.age_months} شهر — معيار 104)
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 border-y border-[var(--border-subtle)] py-2">
                          <div className="flex justify-between"><span>السعر الأصلي</span><strong className="tabular-nums">{c.original_ppm.toLocaleString('ar-EG')} ج/م²</strong></div>
                          <div className="flex justify-between"><span>ضبط المساحة ({c.area_m2}م²)</span><span>{c.adjustments.area_pct}%</span></div>
                          <div className="flex justify-between"><span>ضبط الدور ({c.floor})</span><span>{c.adjustments.floor_pct}%</span></div>
                          <div className="flex justify-between"><span>ضبط الإطلالة</span><span>{c.adjustments.view_pct}%</span></div>
                          <div className="flex justify-between"><span>ضبط العمر والحالة</span><span>{c.adjustments.age_state_pct}%</span></div>
                          <div className="flex justify-between text-sky-400 font-bold">
                            <span>ضبط الزمن وظروف السوق ({c.age_months ?? 0} شهر)</span>
                            <span>{(c.adjustments.time_pct ?? 0) > 0 ? `+${c.adjustments.time_pct}` : (c.adjustments.time_pct ?? 0)}%</span>
                          </div>
                        </div>
                        <div className="flex justify-between font-bold">
                          <span>صافي / كلي ({c.net_to_gross_ratio_pct}%)</span>
                          <span>{c.net_adjustment_pct}% / {c.gross_adjustment_pct}%</span>
                        </div>
                        <div className="flex justify-between font-extrabold text-emerald-400">
                          <span>السعر المعدّل</span>
                          <span className="tabular-nums">{c.adjusted_ppm.toLocaleString('ar-EG')} ج/م²</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Step C & D Side-by-Side: Income Waterfall & Cost Sequential Depreciation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="surface-card rounded-2xl p-4 space-y-2">
                  <h3 className="font-extrabold text-sm text-emerald-400">ثالثًا: شلال أسلوب الدخل (رسملة + DCF بمعدل خصم واحد)</h3>
                  {!r.approaches.income.available ? (
                    <div className="p-3 rounded-xl bg-amber-500/10 text-amber-400 font-bold">{r.approaches.income.omission_reason}</div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex justify-between p-2 rounded-lg elevated-box"><span>1. إجمالي الدخل السنوي (100%)</span><strong className="tabular-nums">{r.approaches.income.gross_annual_income?.toLocaleString('ar-EG')} ج</strong></div>
                      <div className="flex justify-between p-2 rounded-lg elevated-box text-amber-400"><span>2. ناقص عدم إشغال ({r.approaches.income.vacancy_loss_pct}%)</span><strong className="tabular-nums">-{r.approaches.income.vacancy_loss_amount?.toLocaleString('ar-EG')} ج</strong></div>
                      <div className="flex justify-between p-2 rounded-lg elevated-box text-amber-400"><span>3. ناقص تشغيل ({r.approaches.income.operating_expense_pct}%)</span><strong className="tabular-nums">-{r.approaches.income.operating_expense_amount?.toLocaleString('ar-EG')} ج</strong></div>
                      <div className="flex justify-between p-2 rounded-lg elevated-box font-bold"><span>4. صافي دخل التشغيل (NOI)</span><strong className="tabular-nums">{r.approaches.income.noi?.toLocaleString('ar-EG')} ج</strong></div>
                      <div className="flex justify-between p-2.5 rounded-lg bg-emerald-500/15 font-extrabold text-emerald-400"><span>5. الرسملة (÷ {r.approaches.income.cap_rate_pct}%)</span><span>{fmtMoney(r.approaches.income.direct_cap_value)}</span></div>
                      <div className="flex justify-between p-2.5 rounded-lg bg-teal-500/15 font-extrabold text-teal-400"><span>6. التدفقات المخصومة DCF ({r.approaches.income.dcf_discount_rate_pct}%)</span><span>{fmtMoney(r.approaches.income.dcf_total_value)}</span></div>
                    </div>
                  )}
                </div>

                <div className="surface-card rounded-2xl p-4 space-y-2">
                  <h3 className="font-extrabold text-sm text-amber-400">رابعًا: شلال أسلوب التكلفة (إهلاك مادي ← وظيفي ← اقتصادي)</h3>
                  <div className="space-y-1.5">
                    <div className="flex justify-between p-2 rounded-lg elevated-box"><span>1. حصة الأرض ({r.approaches.cost.land_value_per_m2.toLocaleString('ar-EG')} ج/م²)</span><strong className="tabular-nums">{r.approaches.cost.land_share_value.toLocaleString('ar-EG')} ج</strong></div>
                    <div className="flex justify-between p-2 rounded-lg elevated-box"><span>2. تكلفة الإحلال الجديدة</span><strong className="tabular-nums">{r.approaches.cost.new_replacement_cost.toLocaleString('ar-EG')} ج</strong></div>
                    <div className="flex justify-between p-2 rounded-lg elevated-box text-amber-400"><span>3. ناقص إهلاك مادي ({r.approaches.cost.depreciation.physical_pct}%)</span><strong className="tabular-nums">-{r.approaches.cost.depreciation.physical_amount.toLocaleString('ar-EG')} ج</strong></div>
                    <div className="flex justify-between p-2 rounded-lg elevated-box text-amber-400"><span>4. ناقص تقادم وظيفي ({r.approaches.cost.depreciation.functional_pct}%)</span><strong className="tabular-nums">-{r.approaches.cost.depreciation.functional_amount.toLocaleString('ar-EG')} ج</strong></div>
                    <div className="flex justify-between p-2 rounded-lg elevated-box text-amber-400"><span>5. ناقص تقادم اقتصادي ({r.approaches.cost.depreciation.economic_pct}%)</span><strong className="tabular-nums">-{r.approaches.cost.depreciation.economic_amount.toLocaleString('ar-EG')} ج</strong></div>
                    <div className="flex justify-between p-2.5 rounded-lg bg-amber-500/15 font-extrabold text-amber-400"><span>6. تكلفة الإحلال المهلكة (حد أدنى)</span><span>{fmtMoney(r.approaches.cost.depreciated_replacement_value)}</span></div>
                  </div>
                  {r.approaches.cost.hbu_tests && r.approaches.cost.hbu_tests.length > 0 && (
                    <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
                      <div className="font-extrabold text-[11px] text-teal-400">
                        اختبارات أعلى وأفضل استخدام الأربعة (HBU — تطبيق 1 · 4-4-5)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {r.approaches.cost.hbu_tests.map((t) => (
                          <div key={t.test} className="p-2.5 rounded-xl elevated-box space-y-1">
                            <div className="flex items-center justify-between gap-1 font-bold text-[11px]">
                              <span>{t.test}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                  t.passed
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-amber-500/20 text-amber-400'
                                }`}
                              >
                                {t.passed ? 'مستوفى' : 'مراجعة'}
                              </span>
                            </div>
                            <p className="text-[10.5px] text-[var(--text-muted)] leading-relaxed m-0">{t.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* VIEW C: SIDE-BY-SIDE RECONCILIATION */}
          {resultSubTab === 'compare' && (
            <div className="surface-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <Scale className="w-4 h-4 text-teal-400" />
                <span>مقارنة الأساليب الثلاثة بوضوح (بدون خلط آلي — التوفيق بيد المقيم المرخص)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { name: 'أسلوب السوق (مصفوفة الضبط)', val: r.approaches.market.indicated_total, note: 'الأقوى عند توافر صفقات فعلية', accent: 'border-teal-500/50 text-teal-400' },
                  { name: 'أسلوب الدخل (الرسملة)', val: r.approaches.income.direct_cap_value, note: 'تحقق من العائد الإيجاري الفعلي', accent: 'border-emerald-500/50 text-emerald-400' },
                  { name: 'أسلوب الدخل (DCF)', val: r.approaches.income.dcf_total_value, note: 'تدفقات 5 سنوات بمعدل خصم واحد', accent: 'border-sky-500/50 text-sky-400' },
                  { name: 'أسلوب التكلفة (إحلال مهلك)', val: r.approaches.cost.depreciated_replacement_value, note: 'حد أدنى منطقي للسعر', accent: 'border-amber-500/50 text-amber-400' },
                ].map((card) => (
                  <div key={card.name} className={`elevated-box rounded-xl p-4 border space-y-1 ${card.accent}`}>
                    <div className="text-[11px] text-[var(--text-muted)] font-bold">{card.name}</div>
                    <div className="text-lg font-extrabold">{fmtMoney(card.val)}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{card.note}</div>
                  </div>
                ))}
              </div>

              {r.reconciliation && (
                <div
                  className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 font-bold ${
                    r.reconciliation.divergence_alert
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                      : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-400'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{r.reconciliation.divergence_note}</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-lg surface-card font-mono text-[11px]">
                    تباين الأساليب: {r.reconciliation.spread_pct}%
                  </span>
                </div>
              )}

              {r.reconciliation?.income_only_market_warning && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-400 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{r.reconciliation.income_only_market_warning}</span>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/25 leading-relaxed">
                <strong>الترجيح الموصى به للمقيم المرخص: </strong>
                {r.indicative_summary.closest_approach} — {r.indicative_summary.closest_approach_reason}
              </div>

              {/* Licensed Appraiser Professional Reconciliation Workbench (Band 16 of Official Report) */}
              <div className="elevated-box rounded-2xl p-4 space-y-2.5 border border-teal-500/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-extrabold text-xs text-teal-400">
                    بطاقة التوفيق المهني للمقيّم المرخّص (تطبيق 1 · 4-7-1 — تُدرج تلقائيًا في البند 16 من التقرير الرسمي)
                  </label>
                  {reconciliationNote.trim() && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-bold text-[10.5px]">
                      مُدرجة في التقرير الرسمي ✓
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={reconciliationNote}
                  onChange={(e) => setReconciliationNote(e.target.value)}
                  placeholder="اكتب مسبّب الترجيح المهني للأسلوب الأرجح (مثال: رُجّح أسلوب السوق لوفرة 3 صفقات موثقة حديثة مع توافق أسلوب الدخل واستخدام التكلفة كحد أدنى منطقي دون خلط آلي)..."
                  className="w-full px-3.5 py-2.5 rounded-xl surface-card text-xs leading-relaxed focus:outline-none focus:border-teal-400"
                />
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <span className="text-[var(--text-muted)] font-bold">صياغة جاهزة للمقيّم:</span>
                  {[
                    {
                      label: 'ترجيح أسلوب السوق (صفقات حديثة)',
                      text: 'تم ترجيح أسلوب السوق لوفرة صفقات فعلية موثقة وحديثة في نفس النطاق المتجانس مع استرشاد الدخل والتكلفة كتحقق موازٍ.',
                    },
                    {
                      label: 'ترجيح أسلوب الدخل (استثماري DCF)',
                      text: 'تم ترجيح أسلوب الدخل (DCF 5 سنوات) لتوافقه مع أساس القيمة الاستثمارية وواقع العقود الإيجارية بالمنطقة.',
                    },
                    {
                      label: 'اعتماد خصم التصفية (-20%)',
                      text: 'تم اعتماد مؤشر التصفية بعد تطبيق خصم البيع الإجباري (-20%) ومراعاة قصر فترة التسويق 30–60 يومًا.',
                    },
                  ].map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setReconciliationNote(tpl.text)}
                      className="px-2.5 py-1 rounded-lg surface-card hover:border-teal-400 text-[var(--text-muted)] hover:text-[var(--text-main)] font-semibold cursor-pointer transition"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Legal Disclaimer */}
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-[var(--text-muted)]">
            <strong className="text-amber-400">قرار الرقابة المالية 191 لسنة 2026: </strong>
            {r.legal_disclaimer}
          </div>
        </div>
      )}

      {r && valuation && (
        <ReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          valuationId={valuation.id}
          settingsVersion={r.settings_version}
          items={r.report_18_items}
          disclaimer={r.legal_disclaimer}
          approaches={r.approaches}
          reconciliation={r.reconciliation}
          basisEffects={r.basis_effects}
          reconciliationNote={reconciliationNote}
        />
      )}
    </div>
  );
}
