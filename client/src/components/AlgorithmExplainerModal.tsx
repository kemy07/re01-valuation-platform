import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  Filter,
  GitBranch,
  Layers,
  Scale,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { AnimatedNumber } from './MotionPrimitives.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';

interface EngineBlueprintResponse {
  dataset: {
    total_records: number;
    active_records: number;
    quarantined_outliers: number;
    verified_records: number;
    installment_records: number;
    zones_count: number;
    cities_count: number;
    audit_entries: number;
    portals: string[];
    portal_2026_benchmarks: Record<string, number | null>;
  };
  ml_validation: {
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
    tournament: Array<{
      model_id: string;
      name: string;
      mape_pct: number;
      r2_score: number;
      rmse_ppm: number;
      is_winner: boolean;
    }>;
    isolation_forest_flagged: number;
    kmeans_homogeneity_pct: number;
    kmeans_silhouette: number;
  };
  iaao: {
    sample_count: number;
    median_ratio: number;
    cod_pct: number;
    prd: number;
    prb: number;
    drift_pct: number;
    overall_compliant: boolean;
  };
}

interface AlgorithmExplainerModalProps {
  open: boolean;
  onClose: () => void;
}

export function AlgorithmExplainerModal({ open, onClose }: AlgorithmExplainerModalProps) {
  const { t, fmtNum } = useLanguage();
  const [data, setData] = useState<EngineBlueprintResponse | null>(null);
  const [activeStage, setActiveStage] = useState(0);

  useEffect(() => {
    if (!open) return;
    apiFetch<EngineBlueprintResponse>('/api/v1/engine-blueprint')
      .then(setData)
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const stages = [
    {
      num: 1,
      title: 'جمع البيانات الحقيقية وتوحيد العملة والزمن',
      short: 'البيانات الخام',
      icon: <Database className="w-4 h-4" />,
      summary:
        'تبدأ المنظومة بسحب ودمج بيانات سوق حقيقي من بوابات العقار المصرية مع الصفقات الموثقة والمعاينات الميدانية، ثم تحويل أسعار التقسيط إلى «قيمة نقدية معادلة» (Annuity PV) حتى نقارن الكاش بالكاش بعدالة تامة.',
      why: 'لا يمكن مقارنة شقة تقسيط على 7 سنوات بشقة كاش مباشرةً؛ معادلة القيمة الحالية النقدية (قرار 191 — معيار 104 و410) تزيل تشوّه التمويل قبل أي حساب.',
      liveStats: data
        ? [
            { lbl: 'إجمالي السجلات الحقيقية', val: `${data.dataset.total_records.toLocaleString('ar-EG')} سجل` },
            { lbl: 'السجلات النشطة النظيفة', val: `${data.dataset.active_records.toLocaleString('ar-EG')} سجل` },
            { lbl: 'التغطية الجغرافية', val: `${data.dataset.zones_count} نطاقًا في ${data.dataset.cities_count} مدن` },
            { lbl: 'سجلات تقسيط محوّلة لـ PV', val: `${data.dataset.installment_records.toLocaleString('ar-EG')} وحدة` },
          ]
        : [],
    },
    {
      num: 2,
      title: 'التنظيف الآلي وعزل القيم الشاذة (Isolation Forest + IQR)',
      short: 'عزل الشاذ',
      icon: <Filter className="w-4 h-4" />,
      summary:
        'تمر كل السجلات على طبقتين دفاعيتين: عزل إحصائي على مستوى الكمبوند والنطاق (IQR Guard) لمنع إعلانات «المقدم فقط» والأسعار الوهمية، يتبعه نموذج غير خاضع للإشراف (Isolation Forest — 48 شجرة) لاصطياد أي شذوذ متبقي.',
      why: 'في السوق المصري تحتوي الإعلانات الخام على أخطاء بشرية أو أسعار مضخمة بنسبة +100%؛ عزلها آليًا يمنع تلوّث متوسط الحي ويحمي نموذج الذكاء الاصطناعي.',
      liveStats: data
        ? [
            { lbl: 'إعلانات شاذة معزولة تلقائيًا', val: `${data.dataset.quarantined_outliers.toLocaleString('ar-EG')} حالة` },
            { lbl: 'رصد Isolation Forest الحي', val: `${data.ml_validation.isolation_forest_flagged} حالة إضافية` },
            { lbl: 'فصل الصفقات عن الإعلانات', val: 'مفعّل 100% (بند 410)' },
            { lbl: 'مراجعة بشرية للعزل', val: 'بمسبّب مكتوب + SHA-256' },
          ]
        : [],
    },
    {
      num: 3,
      title: 'تقسيم النطاقات المتجانسة علميًا (K-Means++ + IAAO)',
      short: 'النطاقات المتجانسة',
      icon: <Layers className="w-4 h-4" />,
      summary:
        'بدلًا من التقسيم الإداري العشوائي، تقيس خوارزمية K-Means++ مع 8 عوامل علمية (تشتت السعر COD، التماسك المكاني، نقاء الاستخدام، المساحة، العمر، المرافق، العائد الإيجاري، وكثافة الصفقات) مدى تجانس كل منطقة.',
      why: 'متطلب أساسي في هاكاثون وزارة المالية (RE-01): تحديد النطاقات التي تتحرك أسعارها معًا لضمان عدالة المؤشر السعري بين الوحدات المتشابهة.',
      liveStats: data
        ? [
            { lbl: 'النطاقات المتجانسة المعتمدة', val: `${data.dataset.zones_count} نطاقًا متجانسًا` },
            { lbl: 'مؤشر التجانس المكاني K-Means++', val: `${data.ml_validation.kmeans_homogeneity_pct}%` },
            { lbl: 'معامل Silhouette العلمي', val: `${data.ml_validation.kmeans_silhouette}` },
            { lbl: 'قاعدة الصدق الإحصائي', val: 'ثقة منخفضة إجباريًا لو < 5 صفقات' },
          ]
        : [],
    },
    {
      num: 4,
      title: 'المحرك الهجين: الأساليب الثلاثة (قرار 191) + 3 نماذج AI',
      short: 'الحساب والتعلم الآلي',
      icon: <Cpu className="w-4 h-4" />,
      summary:
        'تعمل المنظومة بمسارين متوازيين شفافين: (أ) الأساليب الهندسية الثلاثة لقرار 191 (السوق بضبط 5 عوامل، الدخل بالرسملة وDCF 5 سنوات، والتكلفة بإهلاك متسلسل)، و(ب) محرك ذكاء اصطناعي جغرافي هرمي (Geo-Hierarchical Ensemble) يدمج Random Forest + Depth-3 Quantile GBDT + Spatial Kriging.',
      why: 'لا نعتمد على صندوق أسود أبدًا: إذا انحرف تقدير الذكاء الاصطناعي بأكثر من 22% عن صفقات أسلوب السوق الموثقة، تتفعل «بوابة الحماية» (Fallback) وتلتزم بنطاق السوق بشفافية.',
      liveStats: data
        ? [
            {
              lbl: 'التقسيم الزمني (70 / 15 / 15)',
              val: `${data.ml_validation.train_count.toLocaleString('ar-EG')} تدريب / ${(data.ml_validation.val_count ?? 0).toLocaleString('ar-EG')} تدقيق / ${data.ml_validation.test_count.toLocaleString('ar-EG')} اختبار`,
            },
            { lbl: 'متوسط الخطأ Out-of-Time (MAPE)', val: `${data.ml_validation.mape_pct}%` },
            { lbl: 'معامل التحديد (R²)', val: `${data.ml_validation.r2_score}` },
            { lbl: 'تغطية النطاق 10%–90%', val: `${data.ml_validation.interval_coverage_pct}%` },
          ]
        : [],
    },
    {
      num: 5,
      title: 'قابلية التفسير (TreeSHAP) والمعايرة الدولية (IAAO)',
      short: 'التفسير والمعايرة',
      icon: <Scale className="w-4 h-4" />,
      summary:
        'كل تقييم يصدر معه تفكيك رياضي فوري (TreeSHAP) يشرح تأثير 5 عوامل بالعربية (الموقع، المساحة، الإطلالة، الدور والتشطيب، العمر وحالة السوق)، مع فحص دوري آلي لمعايير التقييم الجماعي الدولية (IAAO Ratio Study).',
      why: 'لجنة التقييم بوزارة المالية والجهات الحكومية المستعلمة (TAX-02 وأجهزة المدن) بحاجة لفهم «لماذا خرج هذا الرقم؟» وليس مجرد رقم جامد، ولإثبات عدم وجود تحيز ضد الوحدات الاقتصادية أو الفاخرة (PRD وPRB).',
      liveStats: data
        ? [
            { lbl: 'وسيط النسبة للسوق (Median)', val: `${data.iaao.median_ratio} (هدف 0.90–1.10)` },
            { lbl: 'معامل التشتت (IAAO COD)', val: `${data.iaao.cod_pct}% (هدف ≤ 15%)` },
            { lbl: 'العدالة الرأسية (PRD / PRB)', val: `${data.iaao.prd} / ${data.iaao.prb}` },
            { lbl: 'حالة الامتثال الدولي', val: data.iaao.overall_compliant ? 'مطابق 5 / 5 معايير IAAO' : 'قيد المراقبة' },
          ]
        : [],
    },
    {
      num: 6,
      title: 'اتخاذ القرار البشري والحوكمة التشفيرية (SHA-256)',
      short: 'القرار والحوكمة',
      icon: <ShieldCheck className="w-4 h-4" />,
      summary:
        'تُخرج المنظومة دائمًا «مؤشر قيمة استرشادي» بنطاق (أدنى – أوسط – أعلى) دون متوسط حسابي آلي بين الأساليب الثلاثة؛ يراجع المقيّم المرخّص الترجيح ويعتمد النشر على مرحلتين، ويُختم كل تقرير وقرار ببصمة SHA-256 ورمز QR أوفلاين.',
      why: 'تنفيذًا حرفيًا لقرار الرقابة المالية 191 لسنة 2026: الذكاء الاصطناعي أداة مساعدة ترفع السرعة والعدالة، بينما تظل المسؤولية المهنية والقانونية للمقيّم المعتمد ووزارة المالية.',
      liveStats: data
        ? [
            { lbl: 'سجلات التدقيق الموثقة SHA-256', val: `${data.dataset.audit_entries} سجل متسلسل` },
            { lbl: 'دورة الاعتماد المؤسسي', val: 'مرحلتان (مراجع ← مدير تقييم)' },
            { lbl: 'تعلّم مستمر محكوم بشريًا', val: 'قاعدة عامة أم حالة استثنائية' },
            { lbl: 'العمل دون إنترنت', val: '100% أوفلاين (SQLite + QR)' },
          ]
        : [],
    },
  ];

  const current = stages[activeStage];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="modal-surface anim-modal-pop rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-400 text-[11px] font-extrabold">
              <GitBranch className="w-3.5 h-3.5" />
              <span>{t('خريطة الخوارزمية ومسار اتخاذ القرار الحي (RE-01)', 'Live AI Algorithm Blueprint & Decision Pipeline (RE-01)')}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-main)]">
              {t('كيف تحوّل المنظومة آلاف البيانات الخام إلى قرار تقييم موثوق؟', 'How RE-01 Transforms 28,000+ Market Records into Explainable Valuations')}
            </h2>
            <p className="text-xs text-[var(--text-muted)] m-0">
              {t(
                'اضغط على أي مرحلة من المراحل الست لمعاينة المعادلة، سبب الاعتماد عليها في القرار، والأرقام الحية من قاعدة البيانات الآن.',
                'Click any of the 6 stages below to inspect equations, FRA 191 compliance rules, and live database telemetry.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl elevated-box hover:border-rose-500/50 hover:text-rose-400 cursor-pointer shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Executive Headline KPIs */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="kpi-glass rounded-2xl p-3.5">
              <div className="text-[10.5px] font-bold text-[var(--text-muted)]">{t('قاعدة البيانات الحقيقية', 'Real Market Database')}</div>
              <div className="text-xl font-extrabold text-emerald-400 mt-1">
                <AnimatedNumber value={data.dataset.total_records} />
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                {data.dataset.zones_count} {t('نطاقًا', 'zones')} · {data.dataset.cities_count} {t('مدينة مصرية', 'Egyptian cities')}
              </div>
            </div>
            <div className="kpi-glass rounded-2xl p-3.5">
              <div className="text-[10.5px] font-bold text-[var(--text-muted)]">{t('دقة التنبؤ الزمني (R²)', 'Out-of-Time Accuracy (R²)')}</div>
              <div className="text-xl font-extrabold text-amber-400 mt-1 bidi-ltr">
                {(data.ml_validation.r2_score * 100).toFixed(1)}%
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                {t(`على ${fmtNum(data.ml_validation.test_count)} عقارًا غير مرئي للموديل`, `Across ${fmtNum(data.ml_validation.test_count)} unseen holdout listings`)}
              </div>
            </div>
            <div className="kpi-glass rounded-2xl p-3.5">
              <div className="text-[10.5px] font-bold text-[var(--text-muted)]">{t('تغطية النطاق P10–P90', 'P10–P90 Interval Coverage')}</div>
              <div className="text-xl font-extrabold text-emerald-400 mt-1 bidi-ltr">
                {data.ml_validation.interval_coverage_pct}%
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{t('معايرة Conformal Jackknife+', 'Conformal Jackknife+ Calibration')}</div>
            </div>
            <div className="kpi-glass rounded-2xl p-3.5">
              <div className="text-[10.5px] font-bold text-[var(--text-muted)]">{t('معايرة IAAO الدولية', 'IAAO Ratio Study')}</div>
              <div className="text-sm font-extrabold text-emerald-400 mt-1.5 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{data.iaao.overall_compliant ? t('مطابق 5 / 5', '5 / 5 Passed') : t('قيد المراقبة', 'Monitoring')}</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                COD <span className="bidi-ltr">{data.iaao.cod_pct}%</span> · Median{' '}
                <span className="bidi-ltr">{data.iaao.median_ratio}</span>
              </div>
            </div>
          </div>
        )}

        {/* Interactive 6-Stage Horizontal Pipeline Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {stages.map((st, idx) => {
            const active = idx === activeStage;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => setActiveStage(idx)}
                className={`p-3 rounded-2xl text-right border transition-all cursor-pointer flex flex-col gap-2 ${
                  active
                    ? 'btn-sovereign shadow-md -translate-y-0.5'
                    : 'elevated-box hover:border-emerald-500/45 text-[var(--text-main)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`w-6 h-6 rounded-lg text-[11px] font-extrabold flex items-center justify-center ${
                      active ? 'bg-white/20 text-white' : 'bg-emerald-500/15 text-emerald-400'
                    }`}
                  >
                    {st.num}
                  </span>
                  <span className={active ? 'text-white' : 'text-emerald-400'}>{st.icon}</span>
                </div>
                <div className="text-[11.5px] font-extrabold leading-snug">{st.short}</div>
              </button>
            );
          })}
        </div>

        {/* Active Stage Deep-Dive Card */}
        <div key={activeStage} className="anim-stage-enter surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
              {current.icon}
            </span>
            <div>
              <div className="text-[11px] font-bold text-amber-400">المرحلة {current.num} من 6</div>
              <h3 className="text-base font-extrabold text-[var(--text-main)]">{current.title}</h3>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs leading-relaxed">
            <div className="p-4 rounded-2xl elevated-box space-y-1.5">
              <div className="font-extrabold text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>كيف تعمل الخوارزمية هنا؟</span>
              </div>
              <p className="m-0 text-[var(--text-main)]">{current.summary}</p>
            </div>
            <div className="p-4 rounded-2xl elevated-box space-y-1.5">
              <div className="font-extrabold text-amber-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>لماذا اعتمدنا عليها في اتخاذ القرار؟</span>
              </div>
              <p className="m-0 text-[var(--text-main)]">{current.why}</p>
            </div>
          </div>

          {current.liveStats.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              {current.liveStats.map((s) => (
                <div key={s.lbl} className="p-3 rounded-xl elevated-box">
                  <div className="text-[10px] text-[var(--text-muted)] font-bold">{s.lbl}</div>
                  <div className="text-xs font-extrabold text-[var(--text-main)] mt-1">{s.val}</div>
                </div>
              ))}
            </div>
          )}

          {/* Live Model Tournament table when viewing Stage 4 */}
          {activeStage === 3 && data?.ml_validation.tournament && (
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              <div className="text-xs font-extrabold text-emerald-400">
                بطولة النماذج الحية على {data.ml_validation.test_count} عقارًا حقيقيًا خارج عينة التدريب:
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-right border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="py-1.5 px-2">النموذج</th>
                      <th className="py-1.5 px-2">MAPE</th>
                      <th className="py-1.5 px-2">R²</th>
                      <th className="py-1.5 px-2">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.ml_validation.tournament.map((m) => (
                      <tr key={m.model_id}>
                        <td className="py-1.5 px-2 font-bold">{m.name}</td>
                        <td className="py-1.5 px-2 font-mono bidi-ltr">{m.mape_pct}%</td>
                        <td className="py-1.5 px-2 font-mono bidi-ltr">{m.r2_score}</td>
                        <td className="py-1.5 px-2">
                          {m.is_winner ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-extrabold text-[10px]">
                              الأفضل (معتمد)
                            </span>
                          ) : m.model_id === 'baseline' ? (
                            <span className="text-[var(--text-muted)]">مرجع تقليدي</span>
                          ) : (
                            <span className="text-[var(--text-muted)]">عضو بالدمج</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={activeStage === 0}
            onClick={() => setActiveStage((s) => Math.max(0, s - 1))}
            className="px-4 py-2 rounded-xl elevated-box font-bold text-xs cursor-pointer disabled:opacity-40"
          >
            ← المرحلة السابقة
          </button>
          <div className="text-[11px] text-[var(--text-muted)] font-bold">
            مصادر البيانات المجمّعة: {data?.dataset.portals?.join(' · ') || 'Dubizzle Egypt · PropertyFinder · Aqarmap'}
          </div>
          {activeStage < stages.length - 1 ? (
            <button
              type="button"
              onClick={() => setActiveStage((s) => Math.min(stages.length - 1, s + 1))}
              className="px-4 py-2 rounded-xl btn-sovereign font-bold text-xs cursor-pointer"
            >
              المرحلة التالية →
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl btn-sovereign font-bold text-xs cursor-pointer"
            >
              فهمت — العودة للمنصة
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
