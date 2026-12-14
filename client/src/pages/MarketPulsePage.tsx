import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, ShieldCheck, TrendingUp } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { useLanguage } from '../context/LanguageContext.tsx';

interface PulseZone {
  zone_id: string;
  city: string;
  name: string;
  demand_index: number;
  supply_count: number;
  demand_supply_gap: number;
  gap_status: string;
  price_qoq_pct: number;
  rent_qoq_pct: number;
  price_3y_pct?: number;
  residential_avg: number | null;
  confidence: number;
  trend_3y?: Array<{ label: string; ppm: number }>;
  trend_6m: number[];
}

interface PulseAnomaly {
  id: string;
  zone: string;
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
}

interface MarketPulseResponse {
  safety_rule: string;
  updated_at: string;
  zones: PulseZone[];
  anomalies: PulseAnomaly[];
}

function MiniSparkline({ values, id }: { values: number[]; id: string }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const coords = values.map((v, i) => ({
    x: (i / Math.max(1, values.length - 1)) * 94 + 3,
    y: 25 - ((v - min) / span) * 19,
  }));
  const pts = coords.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPts = `3,28 ${pts} 97,28`;
  const last = coords[coords.length - 1];
  const gradId = `spk-${id}`;
  return (
    <svg viewBox="0 0 100 30" className="w-24 h-7">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon fill={`url(#${gradId})`} points={areaPts} />
      <polyline fill="none" stroke="#14b8a6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
      {last && <circle cx={last.x} cy={last.y} r="2.3" fill="#2dd4bf" />}
    </svg>
  );
}

interface IaaoCalibrationCheck {
  metric: string;
  label: string;
  value: string;
  iaao_target: string;
  passed: boolean;
  interpretation: string;
}

interface IaaoCalibrationReport {
  standard_ref: string;
  sample_count: number;
  median_ratio: number;
  cod_pct: number;
  prd: number;
  prb: number;
  drift_pct: number;
  drift_status: string;
  overall_compliant: boolean;
  checks: IaaoCalibrationCheck[];
  recommendation: string;
}

export function MarketPulsePage() {
  const { t, tr, fmtNum } = useLanguage();
  const [data, setData] = useState<MarketPulseResponse | null>(null);
  const [calibration, setCalibration] = useState<IaaoCalibrationReport | null>(null);
  const [cityFilter, setCityFilter] = useState('الكل');

  useEffect(() => {
    apiFetch<MarketPulseResponse>('/api/v1/market-pulse').then(setData).catch(() => {});
    apiFetch<IaaoCalibrationReport>('/api/v1/calibration-study').then(setCalibration).catch(() => {});
  }, []);

  if (!data) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center text-xs">
        {t('جاري تحميل مؤشرات نبض السوق...', 'Loading market pulse & IAAO telemetry...')}
      </div>
    );
  }

  const cities = Array.from(new Set(data.zones.map((z) => z.city)));
  const zones = cityFilter === 'الكل' ? data.zones : data.zones.filter((z) => z.city === cityFilter);
  const maxDemand = Math.max(...zones.map((z) => z.demand_index), 1000);

  return (
    <div className="space-y-4">
      {/* Header & Safety Rule */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-extrabold flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-400" />
              <span>
                {t('نبض السوق العقاري — الطلب والمعروض ورصد الشذوذ المبكر', 'Real Estate Market Pulse — Demand, Supply & Anomaly Radar')}
              </span>
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
              {t(
                'مؤشرات مجمّعة ومجهّلة على مستوى المناطق المتجانسة لقياس فجوة الطلب والمعروض قبل انعكاسها السعري.',
                'Aggregated anonymized zone-level indicators tracking demand-supply gaps & 3-year price evolution.'
              )}
            </p>
          </div>
          {cities.length > 1 && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              {['الكل', ...cities].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCityFilter(c)}
                  className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                    cityFilter === c ? 'btn-sovereign' : 'elevated-box text-[var(--text-muted)]'
                  }`}
                >
                  {tr(c)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs flex items-center gap-2 text-emerald-400 font-bold">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{t(data.safety_rule, 'Governance Rule: Aggregated search demand never alters official prices automatically without verified deals & licensed appraiser review.')}</span>
        </div>
      </div>

      {/* Automated International IAAO Ratio Study & Concept Drift Calibration Monitor */}
      {calibration && calibration.checks.length > 0 && (
        <div className="surface-card rounded-2xl p-4 space-y-3 border-teal-500/35 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold flex items-center gap-2 text-teal-400">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {t('دراسة المعايرة الدولية (IAAO Ratio Study) ومراقبة انحراف النموذج (Drift)', 'International IAAO Ratio Study & Concept Drift Calibration Monitor')}
                </span>
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">{t(calibration.standard_ref, 'IAAO Standard on Ratio Studies (Horizontal & Vertical Equity Audit)')}</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full border font-extrabold text-[11px] ${
                calibration.overall_compliant
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                  : 'bg-amber-500/15 border-amber-500/35 text-amber-400'
              }`}
            >
              {calibration.overall_compliant
                ? t('مطابق لمعايير IAAO الدولية', 'IAAO Internationally Compliant')
                : calibration.drift_status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {calibration.checks.map((chk) => (
              <div key={chk.metric} className="kpi-glass rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-bold text-[var(--text-muted)]">{chk.metric}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold ${
                      chk.passed ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {chk.passed ? t('مطابق', 'Passed') : t('مراقبة', 'Monitor')}
                  </span>
                </div>
                <div className="text-base font-extrabold tabular-nums text-teal-400">
                  <span className="bidi-ltr">{chk.value}</span>
                </div>
                <div className="text-[10.5px] font-bold">{chk.label}</div>
                <div className="text-[9.5px] text-[var(--text-muted)]">
                  {t('المعيار:', 'Target:')} <span className="bidi-ltr font-mono">{chk.iaao_target}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="text-[11px] text-[var(--text-muted)] bg-teal-500/[0.06] border border-teal-500/20 rounded-xl px-3 py-2">
            <strong className="text-teal-400">{t('توصية لجنة المعايرة الآلية: ', 'Automated Calibration Note: ')}</strong>
            {calibration.recommendation}
          </div>
        </div>
      )}

      {/* Early Anomaly Alerts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {data.anomalies.map((anm) => (
          <div
            key={anm.id}
            className={`surface-card rounded-2xl p-4 space-y-1.5 text-xs border ${
              anm.severity === 'high'
                ? 'border-red-500/40'
                : anm.severity === 'medium'
                  ? 'border-amber-500/40'
                  : 'border-sky-500/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--text-muted)]">{tr(anm.zone)}</span>
              <AlertTriangle
                className={`w-4 h-4 ${
                  anm.severity === 'high' ? 'text-red-400' : anm.severity === 'medium' ? 'text-amber-400' : 'text-sky-400'
                }`}
              />
            </div>
            <div className="font-extrabold text-sm">{anm.title}</div>
            <p className="text-[var(--text-muted)] m-0 leading-relaxed">{anm.detail}</p>
          </div>
        ))}
      </div>

      {/* Demand vs Supply Matrix + 3-Year Historical Price Trend (Q1) */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-extrabold flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-teal-400" />
          <span>
            {t('مؤشر الطلب مقابل المعروض واتجاه الأسعار والإيجارات خلال 3 سنوات (2024–2026)', 'Demand vs Supply Index & 3-Year Historical Price Trend (2024–2026)')}
          </span>
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="py-2.5 px-2">{t('المنطقة المتجانسة', 'Homogeneous Zone')}</th>
                <th className="py-2.5 px-2">{t('كثافة الطلب (مجمّع ومجهّل)', 'Demand Intensity (Aggregated)')}</th>
                <th className="py-2.5 px-2">{t('فجوة الطلب/العرض', 'Demand/Supply Gap')}</th>
                <th className="py-2.5 px-2">{t('تغير البيع (ربع سنوي)', 'Sale QoQ %')}</th>
                <th className="py-2.5 px-2">{t('تغير الإيجار', 'Rent QoQ %')}</th>
                <th className="py-2.5 px-2">{t('نمو 3 سنوات (2024–2026)', '3-Year Growth')}</th>
                <th className="py-2.5 px-2">{t('المسار التاريخي', '3Y Trend')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {zones.map((z) => {
                const barW = Math.round((z.demand_index / maxDemand) * 100);
                return (
                  <tr key={z.zone_id} className="hover:bg-teal-500/5">
                    <td className="py-3 px-2">
                      <div className="font-bold">{tr(z.name)}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">{tr(z.city)}</div>
                    </td>
                    <td className="py-3 px-2 min-w-[180px]">
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="font-bold tabular-nums">
                          {fmtNum(z.demand_index)} {t('استعلام', 'queries')}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {t('عرض:', 'Supply:')} {fmtNum(z.supply_count)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-500/20 overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-l from-teal-400 to-emerald-500" style={{ width: `${barW}%` }} />
                      </div>
                    </td>
                    <td className="py-3 px-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-extrabold text-[11px] whitespace-nowrap inline-flex items-center gap-1 ${
                          z.demand_supply_gap >= 2.0
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-teal-500/15 text-teal-400'
                        }`}
                      >
                        <span className="bidi-ltr">{z.demand_supply_gap}x</span>
                        <span>· {tr(z.gap_status)}</span>
                      </span>
                    </td>
                    <td className="py-3 px-2 font-extrabold text-emerald-400 tabular-nums whitespace-nowrap">
                      <span className="bidi-num">+{z.price_qoq_pct}%</span>
                    </td>
                    <td className="py-3 px-2 font-extrabold text-amber-400 tabular-nums whitespace-nowrap">
                      <span className="bidi-num">+{z.rent_qoq_pct}%</span>
                    </td>
                    <td className="py-3 px-2 font-extrabold text-teal-400 tabular-nums whitespace-nowrap">
                      <span className="bidi-num">+{z.price_3y_pct ?? 55}%</span>
                    </td>
                    <td className="py-3 px-2">
                      <MiniSparkline values={z.trend_3y ? z.trend_3y.map((pt) => pt.ppm) : z.trend_6m} id={z.zone_id} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
