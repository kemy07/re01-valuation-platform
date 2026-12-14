import React, { useMemo } from 'react';
import { CheckCircle2, FileText, Printer, QrCode, Scale, ShieldAlert, X } from 'lucide-react';
import { buildQrCodeMatrix } from '../lib/qrSvg.ts';

export interface ScenarioSnapshot {
  label: string;
  sectorName: string;
  timelineYear: 0 | 1 | 3 | 5;
  settingsVersion: number;
  interventionsSummary: string[];
  law119Warnings: string[];
  affectedCount: number;
  avgResidentialDeltaPct: number;
  avgCommercialDeltaPct: number;
  totalBlockedFloors: number;
  totalWealthChangeEgp: number;
  annualRentalUpliftEgp: number;
  benefitedUnits: number;
  harmedUnits: number;
  harmCompensationEgp: number;
  noiseAffectedBuildings: number;
}

interface ScenarioDecisionModalProps {
  open: boolean;
  onClose: () => void;
  scenarioA: ScenarioSnapshot | null;
  scenarioB: ScenarioSnapshot | null;
}

function fmtCompactMoney(egp: number): string {
  const sign = egp > 0 ? '+' : egp < 0 ? '-' : '';
  const abs = Math.abs(egp);
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)} مليار ج`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)} مليون ج`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000).toLocaleString('ar-EG')} ألف ج`;
  return `${sign}${Math.round(abs).toLocaleString('ar-EG')} ج`;
}

export function ScenarioDecisionModal({
  open,
  onClose,
  scenarioA,
  scenarioB,
}: ScenarioDecisionModalProps) {
  const memoId = useMemo(() => `URB-${Date.now().toString().slice(-6)}`, [open]);
  const qrMatrix = useMemo(
    () =>
      buildQrCodeMatrix(
        `RE01-URBAN|${memoId}|v${scenarioB?.settingsVersion || scenarioA?.settingsVersion || 4}|FRA191`
      ),
    [memoId, scenarioA?.settingsVersion, scenarioB?.settingsVersion]
  );

  if (!open || (!scenarioA && !scenarioB)) return null;

  const primary = scenarioB || scenarioA!;
  const hasBoth = Boolean(scenarioA && scenarioB);

  // Score both scenarios on Indicative Market + Rental Value - View Harm - Law 119 Violations
  const scoreScenario = (s: ScenarioSnapshot) =>
    s.totalWealthChangeEgp / 1_000_000 +
    s.annualRentalUpliftEgp / 500_000 -
    s.totalBlockedFloors * 0.85 -
    s.harmedUnits * 0.12 -
    s.law119Warnings.length * 4;

  const winnerText = hasBoth
    ? scoreScenario(scenarioB!) >= scoreScenario(scenarioA!)
      ? `يتفوّق «${scenarioB!.label}» صافيًا من حيث القيمة السوقية والإيجارية الاسترشادية وتوازن الجوار (صافي تغير القيمة السوقية ${fmtCompactMoney(scenarioB!.totalWealthChangeEgp)} مقابل ${fmtCompactMoney(scenarioA!.totalWealthChangeEgp)}، مع ${scenarioB!.totalBlockedFloors} دور محجوب مقابل ${scenarioA!.totalBlockedFloors}).`
      : `يتفوّق «${scenarioA!.label}» صافيًا من حيث القيمة السوقية والإيجارية الاسترشادية وتقليل ضرر حجب الرؤية (صافي تغير القيمة السوقية ${fmtCompactMoney(scenarioA!.totalWealthChangeEgp)} مقابل ${fmtCompactMoney(scenarioB!.totalWealthChangeEgp)}).`
    : `مذكرة استشراف أثر عمراني لسيناريو واحد («${primary.label}») — يمكنك حفظ سيناريو A من شاشة المحاكي ثم تعديل التدخلات لمقارنة بديلين جنبًا إلى جنب.`;

  const rows: Array<{
    metric: string;
    valA: string;
    valB: string;
    highlight?: boolean;
  }> = [
    {
      metric: 'التدخلات العمرانية الموضوعة',
      valA: scenarioA?.interventionsSummary.join(' + ') || 'بدون تدخلات',
      valB: scenarioB?.interventionsSummary.join(' + ') || 'بدون تدخلات',
    },
    {
      metric: 'متوسط تغيّر السكني (%)',
      valA: scenarioA ? `${scenarioA.avgResidentialDeltaPct > 0 ? '+' : ''}${scenarioA.avgResidentialDeltaPct}%` : '—',
      valB: scenarioB ? `${scenarioB.avgResidentialDeltaPct > 0 ? '+' : ''}${scenarioB.avgResidentialDeltaPct}%` : '—',
    },
    {
      metric: 'إجمالي تغيّر الثروة العقارية بالحي',
      valA: scenarioA ? fmtCompactMoney(scenarioA.totalWealthChangeEgp) : '—',
      valB: scenarioB ? fmtCompactMoney(scenarioB.totalWealthChangeEgp) : '—',
      highlight: true,
    },
    {
      metric: 'أثر القيمة الإيجارية السنوية الاسترشادية (بدون حساب ضرائب — RE-01)',
      valA: scenarioA ? fmtCompactMoney(scenarioA.annualRentalUpliftEgp) : '—',
      valB: scenarioB ? fmtCompactMoney(scenarioB.annualRentalUpliftEgp) : '—',
      highlight: true,
    },
    {
      metric: 'الوحدات المستفيدة / المتضررة',
      valA: scenarioA ? `${scenarioA.benefitedUnits.toLocaleString('ar-EG')} مستفيدة / ${scenarioA.harmedUnits.toLocaleString('ar-EG')} متضررة` : '—',
      valB: scenarioB ? `${scenarioB.benefitedUnits.toLocaleString('ar-EG')} مستفيدة / ${scenarioB.harmedUnits.toLocaleString('ar-EG')} متضررة` : '—',
    },
    {
      metric: 'الأدوار المحجوبة رؤيتها (Ray-Casting 360°)',
      valA: scenarioA ? `${scenarioA.totalBlockedFloors} دور` : '—',
      valB: scenarioB ? `${scenarioB.totalBlockedFloors} دور` : '—',
    },
    {
      metric: 'تقدير ضرر حجب الرؤية / الضوضاء الملاصقة',
      valA: scenarioA ? `${fmtCompactMoney(-scenarioA.harmCompensationEgp)} (${scenarioA.noiseAffectedBuildings} مبنى بضوضاء)` : '—',
      valB: scenarioB ? `${fmtCompactMoney(-scenarioB.harmCompensationEgp)} (${scenarioB.noiseAffectedBuildings} مبنى بضوضاء)` : '—',
    },
    {
      metric: 'الامتثال لقانون البناء الموحد 119 لسنة 2008',
      valA: scenarioA ? (scenarioA.law119Warnings.length === 0 ? 'متوافق بالكامل ✓' : `${scenarioA.law119Warnings.length} ملاحظة ارتفاع ⚠`) : '—',
      valB: scenarioB ? (scenarioB.law119Warnings.length === 0 ? 'متوافق بالكامل ✓' : `${scenarioB.law119Warnings.length} ملاحظة ارتفاع ⚠`) : '—',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="surface-card rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm">
                مذكرة قرار عمراني استرشادية — {hasBoth ? 'مقارنة سيناريو A مقابل سيناريو B' : primary.label}
              </h3>
              <p className="text-xs text-[var(--text-muted)] m-0">
                القطاع: {primary.sectorName} · مرجع المذكرة: {memoId} · إصدار معاملات الوزارة #{primary.settingsVersion}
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
              <span>طباعة مذكرة القرار PDF</span>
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
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/35 leading-relaxed">
            <strong className="text-amber-400">وسم الحوكمة الإلزامي (قرار 191 لسنة 2026): </strong>
            جميع أرقام هذه المذكرة ناتجة عن «سيناريو محاكاة — مش سعر منشور» لأغراض دعم القرار العمراني والمالي لوزارة المالية، ولا تعدّل الأسعار الاسترشادية المعتمدة على الخريطة.
          </div>

          {/* Side-by-Side Comparison Table */}
          <div className="elevated-box rounded-2xl overflow-hidden border border-[var(--border-subtle)]">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-teal-500/10 text-[var(--text-main)]">
                  <th className="py-2.5 px-3 font-extrabold">المؤشر العمراني والمالي</th>
                  {scenarioA && (
                    <th className="py-2.5 px-3 font-extrabold text-sky-400">
                      سيناريو A ({scenarioA.label} · سنة {scenarioA.timelineYear})
                    </th>
                  )}
                  {scenarioB && (
                    <th className="py-2.5 px-3 font-extrabold text-teal-400">
                      {hasBoth ? `سيناريو B (${scenarioB.label} · سنة ${scenarioB.timelineYear})` : `${scenarioB.label} (سنة ${scenarioB.timelineYear})`}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rows.map((r) => (
                  <tr key={r.metric} className={r.highlight ? 'bg-emerald-500/[0.06] font-bold' : ''}>
                    <td className="py-2.5 px-3 font-bold text-[var(--text-muted)]">{r.metric}</td>
                    {scenarioA && <td className="py-2.5 px-3 tabular-nums">{r.valA}</td>}
                    {scenarioB && <td className="py-2.5 px-3 tabular-nums font-extrabold text-[var(--text-main)]">{r.valB}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Decision Verdict */}
          <div className="p-4 rounded-2xl bg-teal-500/10 border border-teal-500/30 space-y-1.5">
            <div className="font-extrabold text-teal-400 flex items-center gap-1.5">
              <FileText className="w-4 h-4" />
              <span>التوصية الاسترشادية للقرار العمراني والمالي</span>
            </div>
            <p className="m-0 leading-relaxed">{winnerText}</p>
          </div>

          {/* Law 119/2008 Compliance Details if any */}
          {primary.law119Warnings.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/35 space-y-1">
              <div className="font-extrabold text-amber-400 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                <span>ملاحظات قانون البناء الموحد 119 لسنة 2008:</span>
              </div>
              {primary.law119Warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          {/* QR Seal Footer */}
          <div className="p-4 rounded-2xl elevated-box border border-teal-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-extrabold text-teal-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>مذكرة دعم قرار عمراني — وزارة المالية (مسار RE-01)</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                تمت محاكاة الأثر بالمسافة المستمرة وحجب الأفق 360° ومؤشر الضوضاء وحاسبة قانون الضريبة العقارية 196 لسنة 2008 مع فحص حرم الطرق والأرصفة.
              </div>
            </div>
            <div className="flex flex-col items-center gap-1 shrink-0">
              <div className="p-1.5 rounded-xl bg-white border border-slate-300">
                <svg
                  viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                  className="w-20 h-20 block"
                  shapeRendering="crispEdges"
                  aria-label="رمز تحقق مذكرة القرار"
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
                <span>{memoId}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
