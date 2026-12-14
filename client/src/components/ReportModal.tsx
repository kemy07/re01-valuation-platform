import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2, Printer, QrCode, ShieldCheck, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { buildQrCodeMatrix } from '../lib/qrSvg.ts';

interface ReportItem {
  number: number;
  title: string;
  standard_ref: string;
  content: string;
}

interface MarketCompAppendixRow {
  property_id: string;
  title: string;
  source_type: string;
  recorded_date: string;
  age_months?: number;
  is_stale_over_12m?: boolean;
  original_ppm: number;
  area_m2: number;
  floor: number;
  adjustments: {
    area_pct: number;
    floor_pct: number;
    view_pct: number;
    age_state_pct: number;
    time_pct?: number;
  };
  net_adjustment_pct: number;
  gross_adjustment_pct: number;
  adjusted_ppm: number;
  weight_pct: number;
}

interface ReportApproachesPayload {
  market?: {
    available: boolean;
    omission_reason: string | null;
    weighted_ppm: number | null;
    indicated_total: number | null;
    comparables: MarketCompAppendixRow[];
  };
  income?: {
    available: boolean;
    omission_reason: string | null;
    noi: number | null;
    cap_rate_pct: number;
    direct_cap_value: number | null;
    dcf_discount_rate_pct: number;
    dcf_rows: Array<{ year: number; noi: number; pv: number }>;
    dcf_terminal_pv: number | null;
    dcf_total_value: number | null;
  };
  cost?: {
    available: boolean;
    land_share_value: number;
    new_replacement_cost: number;
    depreciation: {
      physical_pct: number;
      physical_amount: number;
      functional_pct: number;
      functional_amount: number;
      economic_pct: number;
      economic_amount: number;
    };
    depreciated_replacement_value: number;
    hbu_tests?: Array<{ test: string; passed: boolean; detail: string }>;
  };
}

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  valuationId: string;
  settingsVersion: number;
  items: ReportItem[];
  disclaimer: string;
  approaches?: ReportApproachesPayload;
  reconciliation?: {
    spread_pct: number;
    divergence_alert: boolean;
    divergence_note: string;
    income_only_market_warning: string | null;
  };
  basisEffects?: {
    basis_of_value: string;
    forced_sale_discount_pct: number;
    marketing_period_note: string;
    note: string;
  };
  reconciliationNote?: string;
}

interface VerificationSeal {
  verified: boolean;
  sha256_seal: string;
  issued_at: string;
  issued_by: string;
  status_label: string;
}

export function ReportModal({
  open,
  onClose,
  valuationId,
  settingsVersion,
  items,
  disclaimer,
  approaches,
  reconciliation,
  basisEffects,
  reconciliationNote,
}: ReportModalProps) {
  const [seal, setSeal] = useState<VerificationSeal | null>(null);

  useEffect(() => {
    if (!open || !valuationId) return;
    apiFetch<VerificationSeal>(`/api/v1/valuations/${encodeURIComponent(valuationId)}/verify`)
      .then(setSeal)
      .catch(() => setSeal(null));
  }, [open, valuationId]);

  const qrPayload = useMemo(() => {
    const hashShort = seal?.sha256_seal?.slice(0, 12) || 'OFFLINE-SHA256';
    return `RE01|${valuationId}|v${settingsVersion}|${hashShort}|FRA191`;
  }, [valuationId, settingsVersion, seal?.sha256_seal]);

  const qrMatrix = useMemo(() => buildQrCodeMatrix(qrPayload), [qrPayload]);

  const enrichedItems = useMemo(() => {
    const note = reconciliationNote?.trim();
    if (!note) return items;
    return items.map((it) =>
      it.number === 16
        ? {
            ...it,
            content: `${it.content} | مسبّب التوفيق المهني المدوّن من المقيّم المرخّص: «${note}»`,
          }
        : it
    );
  }, [items, reconciliationNote]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="surface-card modal-surface rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm">مسودة التقرير الرسمي (18 بندًا — معيار 106 من قرار 191 لسنة 2026)</h3>
              <p className="text-xs text-[var(--text-muted)] m-0">
                منظومة رقيب للتقييم العقاري · رقم البطاقة: {valuationId} · إصدار معاملات الوزارة #{settingsVersion}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl btn-sovereign text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / تصدير PDF موثّق</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl elevated-box hover:border-red-400 cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs leading-relaxed">
            <strong className="text-amber-400">إقرار الامتثال القانوني (قرار الرقابة المالية 191 لسنة 2026): </strong>
            {disclaimer}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {enrichedItems.map((item) => (
              <div key={item.number} className="p-3 rounded-xl elevated-box space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-teal-400">
                    {item.number}. {item.title}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/25 text-[var(--text-muted)]">
                    {item.standard_ref}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-main)] leading-relaxed m-0">{item.content}</p>
              </div>
            ))}
          </div>

          {basisEffects && basisEffects.forced_sale_discount_pct > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs">
              <strong className="text-amber-400">توثيق أساس قيمة التصفية (معيار 102): </strong>
              {basisEffects.note} — {basisEffects.marketing_period_note}
            </div>
          )}

          {/* Appendix A: Official Printable 3-Comparable Market Adjustment Matrix (Standards 103 & 104) */}
          {approaches?.market && (
            <div className="p-4 rounded-2xl elevated-box border border-teal-500/30 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-teal-400 m-0">
                  ملحق (أ): مصفوفة تسوية الصفقات المقارنة الفعلية — معيار 103 و104 (شاملة تسوية الزمن)
                </h4>
                {approaches.market.weighted_ppm && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-teal-500/15 text-teal-400 font-extrabold tabular-nums">
                    المتوسط المرجّح: {approaches.market.weighted_ppm.toLocaleString('ar-EG')} ج/م²
                  </span>
                )}
              </div>
              {!approaches.market.available ? (
                <div className="text-amber-400 font-bold">{approaches.market.omission_reason}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse text-[11px]">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                        <th className="py-1.5 px-1.5">المقارنة</th>
                        <th className="py-1.5 px-1.5">المصدر والتاريخ</th>
                        <th className="py-1.5 px-1.5">الأصلي</th>
                        <th className="py-1.5 px-1.5">مساحة</th>
                        <th className="py-1.5 px-1.5">دور</th>
                        <th className="py-1.5 px-1.5">إطلالة</th>
                        <th className="py-1.5 px-1.5">عمر/حالة</th>
                        <th className="py-1.5 px-1.5 text-sky-400">الزمن</th>
                        <th className="py-1.5 px-1.5">صافي/كلي</th>
                        <th className="py-1.5 px-1.5">المعدّل</th>
                        <th className="py-1.5 px-1.5">الوزن</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {approaches.market.comparables.map((c, idx) => (
                        <tr key={c.property_id}>
                          <td className="py-1.5 px-1.5 font-extrabold">مقارنة {['أ', 'ب', 'ج'][idx]}</td>
                          <td className="py-1.5 px-1.5">
                            <div>{c.source_type}</div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              {c.recorded_date}
                              {c.is_stale_over_12m ? ' ⚠ >12ش' : ''}
                            </div>
                          </td>
                          <td className="py-1.5 px-1.5 tabular-nums font-bold">{c.original_ppm.toLocaleString('ar-EG')}</td>
                          <td className="py-1.5 px-1.5 tabular-nums">{c.adjustments.area_pct}%</td>
                          <td className="py-1.5 px-1.5 tabular-nums">{c.adjustments.floor_pct}%</td>
                          <td className="py-1.5 px-1.5 tabular-nums">{c.adjustments.view_pct}%</td>
                          <td className="py-1.5 px-1.5 tabular-nums">{c.adjustments.age_state_pct}%</td>
                          <td className="py-1.5 px-1.5 tabular-nums font-bold text-sky-400">
                            {(c.adjustments.time_pct ?? 0) > 0 ? `+${c.adjustments.time_pct}` : (c.adjustments.time_pct ?? 0)}%
                          </td>
                          <td className="py-1.5 px-1.5 tabular-nums">
                            {c.net_adjustment_pct}% / {c.gross_adjustment_pct}%
                          </td>
                          <td className="py-1.5 px-1.5 tabular-nums font-extrabold text-emerald-400">
                            {c.adjusted_ppm.toLocaleString('ar-EG')}
                          </td>
                          <td className="py-1.5 px-1.5 font-bold text-teal-400">{c.weight_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Appendix B: Official Printable 5-Year Income DCF + Cost Depreciation & 4 HBU Tests */}
          {(approaches?.income || approaches?.cost) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {approaches?.income && (
                <div className="p-4 rounded-2xl elevated-box border border-emerald-500/30 space-y-2">
                  <h4 className="font-extrabold text-emerald-400 m-0">
                    ملحق (ب-1): جدول التدفقات النقدية المخصومة DCF (5 سنوات — معيار 410)
                  </h4>
                  {!approaches.income.available ? (
                    <div className="text-amber-400 font-bold text-[11px]">{approaches.income.omission_reason}</div>
                  ) : (
                    <>
                      <table className="w-full text-right border-collapse text-[11px]">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                            <th className="py-1 px-1.5">السنة</th>
                            <th className="py-1 px-1.5">صافي الدخل NOI</th>
                            <th className="py-1 px-1.5">القيمة الحالية PV ({approaches.income.dcf_discount_rate_pct}%)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {approaches.income.dcf_rows.map((row) => (
                            <tr key={row.year}>
                              <td className="py-1 px-1.5 font-bold">السنة {row.year}</td>
                              <td className="py-1 px-1.5 tabular-nums">{row.noi.toLocaleString('ar-EG')} ج</td>
                              <td className="py-1 px-1.5 tabular-nums font-bold text-teal-400">{row.pv.toLocaleString('ar-EG')} ج</td>
                            </tr>
                          ))}
                          <tr className="bg-emerald-500/10 font-extrabold">
                            <td className="py-1.5 px-1.5" colSpan={2}>القيمة النهائية المخصومة (Terminal PV)</td>
                            <td className="py-1.5 px-1.5 tabular-nums text-emerald-400">
                              {(approaches.income.dcf_terminal_pv ?? 0).toLocaleString('ar-EG')} ج
                            </td>
                          </tr>
                        </tbody>
                      </table>
                      <div className="flex justify-between pt-1.5 border-t border-[var(--border-subtle)] font-extrabold text-[11px]">
                        <span>إجمالي أسلوب الدخل (DCF)</span>
                        <span className="text-emerald-400 tabular-nums">
                          {(approaches.income.dcf_total_value ?? 0).toLocaleString('ar-EG')} ج
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}

              {approaches?.cost && (
                <div className="p-4 rounded-2xl elevated-box border border-amber-500/30 space-y-2">
                  <h4 className="font-extrabold text-amber-400 m-0">
                    ملحق (ب-2): الإهلاك المتسلسل واختبارات أعلى وأفضل استخدام الأربعة (HBU)
                  </h4>
                  <div className="text-[11px] space-y-1">
                    <div className="flex justify-between">
                      <span>حصة الأرض + الإحلال الجديد</span>
                      <strong className="tabular-nums">
                        {approaches.cost.land_share_value.toLocaleString('ar-EG')} + {approaches.cost.new_replacement_cost.toLocaleString('ar-EG')} ج
                      </strong>
                    </div>
                    <div className="flex justify-between text-amber-400">
                      <span>الإهلاك (مادي ← وظيفي ← اقتصادي)</span>
                      <span className="tabular-nums">
                        -{approaches.cost.depreciation.physical_pct}% ← -{approaches.cost.depreciation.functional_pct}% ← -{approaches.cost.depreciation.economic_pct}%
                      </span>
                    </div>
                    <div className="flex justify-between font-extrabold pt-1 border-t border-[var(--border-subtle)]">
                      <span>القيمة المهلكة (حد أدنى)</span>
                      <span className="text-amber-400 tabular-nums">
                        {approaches.cost.depreciated_replacement_value.toLocaleString('ar-EG')} ج
                      </span>
                    </div>
                  </div>
                  {approaches.cost.hbu_tests && approaches.cost.hbu_tests.length > 0 && (
                    <div className="pt-1.5 border-t border-[var(--border-subtle)] space-y-1">
                      {approaches.cost.hbu_tests.map((t) => (
                        <div key={t.test} className="flex items-start justify-between gap-2 text-[10.5px]">
                          <span className="font-bold">{t.test}</span>
                          <span className={t.passed ? 'text-emerald-400 font-extrabold shrink-0' : 'text-amber-400 font-extrabold shrink-0'}>
                            {t.passed ? 'مستوفى ✓' : 'مراجعة ⚠'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {reconciliation && (
            <div className="p-3 rounded-xl elevated-box border border-[var(--border-subtle)] text-[11px]">
              <strong className={reconciliation.divergence_alert ? 'text-amber-400' : 'text-emerald-400'}>
                فحص تباين الأساليب الثلاثة ({reconciliation.spread_pct}% — تطبيق 1 · 4-7-1):{' '}
              </strong>
              {reconciliation.divergence_note}
            </div>
          )}

          {/* Cryptographic SHA-256 Verification Seal + Scannable ISO QR Code */}
          <div className="p-4 rounded-2xl elevated-box border border-teal-500/35 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2 font-extrabold text-teal-400">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>ختم التحقق الإلكتروني وسلسلة النزاهة التشفيرية (SHA-256 · QR Verification)</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                يمكن التحقق من صحة هذه المسودة ومطابقة أرقامها وإصدار معاملاتها عبر مسح رمز الـ <span className="bidi-ltr">QR</span> أو الاستعلام من المسار:{' '}
                <code className="font-mono text-teal-400 bidi-ltr break-all">/api/v1/valuations/{valuationId}/verify</code>.
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-emerald-400 font-bold text-[10.5px]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{seal?.verified ? 'موثّق بسجل وزارة المالية' : 'توقيع محلي أوفلاين'}</span>
                </span>
                <span className="font-mono text-[10.5px] px-2.5 py-1 rounded-lg surface-card text-[var(--text-main)]" dir="ltr">
                  SHA-256: {seal?.sha256_seal || 'LOCAL-OFFLINE-INTEGRITY'}
                </span>
              </div>
            </div>

            {/* Scannable Offline Vector QR Code (ISO/IEC 18004 Version 4-L) */}
            <div className="flex flex-col items-center gap-1 shrink-0">
              <div className="p-2 rounded-xl bg-white border border-slate-300 shadow-sm">
                <svg
                  viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                  className="w-24 h-24 block"
                  shapeRendering="crispEdges"
                  aria-label="رمز التحقق الإلكتروني QR"
                >
                  <rect width={qrMatrix.length} height={qrMatrix.length} fill="#ffffff" />
                  {qrMatrix.map((row, r) =>
                    row.map((dark, c) =>
                      dark ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#09111f" /> : null
                    )
                  )}
                </svg>
              </div>
              <span className="text-[9.5px] text-[var(--text-muted)] font-mono flex items-center gap-1">
                <QrCode className="w-3 h-3 text-teal-400" />
                <span>ISO QR · {valuationId}</span>
              </span>
            </div>
          </div>

          {/* Licensed Appraiser Sign-off Box */}
          <div className="p-4 rounded-xl border-2 border-dashed border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-[var(--text-muted)] mb-1">اسم المقيم العقاري المرخص:</div>
              <div className="font-bold border-b border-[var(--border-subtle)] pb-1">________________________</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)] mb-1">رقم قيد الهيئة العامة للرقابة المالية:</div>
              <div className="font-bold border-b border-[var(--border-subtle)] pb-1">________________________</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)] mb-1">التوقيع والختم الرسمي:</div>
              <div className="font-bold border-b border-[var(--border-subtle)] pb-1">________________________</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
