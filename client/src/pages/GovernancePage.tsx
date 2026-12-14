import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  FileUp,
  Radio,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, getStoredToken } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { PropertyItem, WorkflowItem, ZoneRow } from '../types/index.ts';

interface GovernancePageProps {
  zones: ZoneRow[];
  onDataUpdated: () => void;
}

const STATUS_AR: Record<string, { label: string; cls: string }> = {
  draft: { label: '1. مسودة', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/40' },
  reviewed: { label: '2. راجعها المختص (بانتظار المدير)', cls: 'bg-amber-500/20 text-amber-400 border-amber-500/40' },
  approved: { label: '3. معتمدة', cls: 'bg-teal-500/20 text-teal-400 border-teal-500/40' },
  published: { label: '4. منشورة عبر API وWebSockets', cls: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' },
  rejected: { label: 'مرفوضة بمسبّب', cls: 'bg-red-500/20 text-red-400 border-red-500/40' },
};

export function GovernancePage({ zones, onDataUpdated }: GovernancePageProps) {
  const { hasRole } = useAuth();
  const { t, tr } = useLanguage();
  const isDirector = hasRole('director');
  const isReviewer = hasRole('reviewer');

  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Inline Institutional Governance Action Modal (replaces browser window.prompt)
  const [actionModal, setActionModal] = useState<
    | { kind: 'approve'; wf: WorkflowItem }
    | { kind: 'reject'; wf: WorkflowItem }
    | { kind: 'exclude'; prop: PropertyItem }
    | null
  >(null);
  const [modalReason, setModalReason] = useState('');
  const [retrainAsGeneralRule, setRetrainAsGeneralRule] = useState(true);
  const [modalSubmitting, setModalSubmitting] = useState(false);

  // Proposal form (Reviewer)
  const [zoneId, setZoneId] = useState('nc-lotus');
  const [fieldName, setFieldName] = useState('residential_avg');
  const [newVal, setNewVal] = useState(47200);
  const [reason, setReason] = useState('');

  // Real CSV / Excel Market Data Importer (Kaggle / Aqarmap / NUCA / Ministry Excel)
  const [csvText, setCsvText] = useState('');
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [importReason, setImportReason] = useState('استيراد بيانات سوق حقيقية للقاهرة الجديدة (CSV / Excel)');
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvSummary, setCsvSummary] = useState<{
    total_rows_read: number;
    inserted_active: number;
    flagged_outliers: number;
    skipped_duplicates: number;
    rejected_invalid: number;
    zones_updated: string[];
    zones_created?: string[];
    ai_retrained: {
      total_dataset_rows: number;
      rf_mape_pct: number;
      ensemble_mape_pct: number;
      baseline_mape_pct: number;
      anomalies_detected: number;
    };
    sample_issues: string[];
  } | null>(null);

  const loadData = async () => {
    try {
      const [wfRes, prRes] = await Promise.all([
        apiFetch<{ workflows: WorkflowItem[] }>('/api/v1/workflows'),
        apiFetch<{ properties: PropertyItem[] }>('/api/v1/properties'),
      ]);
      setWorkflows(wfRes.workflows);
      setProperties(prRes.properties);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر تحميل البيانات');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const targetZone = zones.find((z) => z.id === zoneId);
  const currentFieldVal = Number((targetZone as unknown as Record<string, unknown>)?.[fieldName] || 0);
  const previewPct = currentFieldVal > 0 ? Number((((newVal - currentFieldVal) / currentFieldVal) * 100).toFixed(2)) : 0;

  const submitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/v1/workflows', {
        method: 'POST',
        body: JSON.stringify({
          zone_id: zoneId,
          field_name: fieldName,
          new_value: Number(newVal),
          reason,
        }),
      });
      setMsg(res.message);
      setReason('');
      await loadData();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'فشل تسجيل التعديل');
    }
  };

  const openApproveModal = (wf: WorkflowItem) => {
    setActionModal({ kind: 'approve', wf });
    setModalReason('اعتماد نهائي بعد مطابقة الصفقات الموثّقة ونشر فوري للمؤشر عبر المنظومة');
    setRetrainAsGeneralRule(true);
  };

  const openRejectModal = (wf: WorkflowItem) => {
    setActionModal({ kind: 'reject', wf });
    setModalReason('يتطلب معاينات ميدانية إضافية وصفقات موثّقة قبل اعتماد تعديل المؤشر');
  };

  const openExcludeModal = (prop: PropertyItem) => {
    setActionModal({ kind: 'exclude', prop });
    setModalReason(
      prop.is_excluded
        ? 'إعادة تفعيل الحالة بناءً على توثيق ميداني جديد يؤكد صحة القيمة'
        : 'سعر شاذ غير متسق مع متوسط صفقات النطاق المتجانس وبلا توثيق ميداني'
    );
  };

  const submitActionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal || modalReason.trim().length < 4) return;
    setModalSubmitting(true);
    setMsg(null);
    setErr(null);
    try {
      if (actionModal.kind === 'approve') {
        const res = await apiFetch<{ message: string }>(`/api/v1/workflows/${actionModal.wf.id}/approve`, {
          method: 'POST',
          body: JSON.stringify({
            reason: modalReason.trim(),
            retrain_as_general_rule: retrainAsGeneralRule,
          }),
        });
        setMsg(res.message);
        await loadData();
        onDataUpdated();
      } else if (actionModal.kind === 'reject') {
        await apiFetch(`/api/v1/workflows/${actionModal.wf.id}/reject`, {
          method: 'POST',
          body: JSON.stringify({ reason: modalReason.trim() }),
        });
        setMsg('تم رفض الطلب وتوثيق المسبّب الفني في سجل التدقيق التشفيري.');
        await loadData();
      } else {
        await apiFetch(`/api/v1/properties/${actionModal.prop.id}/exclude`, {
          method: 'POST',
          body: JSON.stringify({
            is_excluded: !actionModal.prop.is_excluded,
            reason: modalReason.trim(),
          }),
        });
        setMsg(`تم تحديث حالة السجل ${actionModal.prop.id} وتوثيق القرار في سجل التدقيق.`);
        await loadData();
        onDataUpdated();
      }
      setActionModal(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر تنفيذ القرار المؤسسي');
    } finally {
      setModalSubmitting(false);
    }
  };

  const triggerControlledRetrain = async () => {
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ message: string; validation: { mape_pct: number; interval_coverage_pct: number } }>(
        '/api/v1/avm/retrain',
        {
          method: 'POST',
          body: JSON.stringify({ reason: 'اعتماد بشري لإعادة تدريب النموذج بعد مراجعة التعديلات الموثقة' }),
        }
      );
      setMsg(`${res.message} (MAPE: ${res.validation.mape_pct}% · تغطية النطاق: ${res.validation.interval_coverage_pct}%)`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'فشل إعادة التدريب');
    }
  };

  const handleCsvFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
    };
    reader.readAsText(file, 'utf-8');
  };

  const downloadCsvTemplate = async () => {
    setErr(null);
    try {
      const token = getStoredToken();
      const res = await fetch('/api/v1/properties/import-template', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('تعذر تحميل قالب CSV');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'new_cairo_real_data_template.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر تحميل القالب');
    }
  };

  const loadSampleRealCsv = async () => {
    setErr(null);
    try {
      const token = getStoredToken();
      const res = await fetch('/api/v1/properties/import-template', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const txt = await res.text();
      setCsvText(txt.replace(/^\uFEFF/, ''));
      setCsvFileName('دفعة_سوق_القاهرة_الجديدة_2026.csv');
    } catch {
      setErr('تعذر تحميل العينة');
    }
  };

  const handleRealCsvImport = async () => {
    if (!csvText.trim()) return;
    setMsg(null);
    setErr(null);
    setCsvSummary(null);
    setCsvLoading(true);
    try {
      const res = await apiFetch<{ message: string; summary: NonNullable<typeof csvSummary> }>(
        '/api/v1/properties/import-csv',
        {
          method: 'POST',
          body: JSON.stringify({ source_note: importReason, csv_text: csvText }),
        }
      );
      setMsg(res.message);
      setCsvSummary(res.summary);
      setCsvText('');
      setCsvFileName(null);
      await loadData();
      onDataUpdated();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر استيراد ملف CSV');
    } finally {
      setCsvLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 5-Stage Pipeline Visual Header */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-teal-400" />
              <span>{t('دورة الاعتماد على مرحلتين والنشر الفوري (من مسودة لقرار منشور)', 'Two-Stage Approval & Real-Time Publication Workflow')}</span>
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {t(
                'المراجع يقترح تعديلًا بمسبّب مكتوب (ولا يعتمد على نفسه) ← مدير التقييم يعتمد وينشر لحظيًا عبر WebSockets والـ API.',
                'Technical Reviewer proposes a documented update (no self-approval) → Valuation Director approves & publishes live via WebSockets & G2G API.'
              )}
            </p>
          </div>
          {isDirector && (
            <button
              type="button"
              onClick={triggerControlledRetrain}
              className="px-3.5 py-2 rounded-xl bg-teal-600/20 border border-teal-500/40 text-teal-400 hover:bg-teal-600 hover:text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Cpu className="w-4 h-4" />
              <span>{t('اعتماد إعادة تدريب AVM (تعلم محكوم بشريًا)', 'Approve Human-Governed AVM Retrain')}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          {[
            { num: '1', label: t('مسودة حساب آلي', 'Automated Draft') },
            { num: '2', label: t('مراجعة فنية', 'Technical Review') },
            { num: '3', label: t('تعديل مسبّب مكتوب', 'Documented Rationale') },
            { num: '4', label: t('اعتماد على مرحلتين', '2-Stage Approval') },
            { num: '5', label: t('نشر فوري للمؤشر', 'Live Publication') },
          ].map((st) => (
            <div key={st.num} className="p-2.5 rounded-xl elevated-box flex items-center gap-2 font-bold text-[11px]">
              <span className="w-5 h-5 rounded-md bg-teal-500/15 border border-teal-500/35 text-teal-400 font-mono text-[10px] flex items-center justify-center shrink-0">
                {st.num}
              </span>
              <span className="truncate">{st.label}</span>
            </div>
          ))}
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-400 text-xs font-bold">
          {err}
        </div>
      )}

      {/* Workflows Table + Reviewer Proposal Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Pending & Published Workflows */}
        <div className="xl:col-span-8 surface-card rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-extrabold">
            {t(`طلبات تعديل مؤشرات المناطق (${workflows.length})`, `Zone Valuation Change Requests (${workflows.length})`)}
          </h2>
          <div className="space-y-3">
            {workflows.map((wf) => {
              const st = STATUS_AR[wf.status] || STATUS_AR.draft;
              return (
                <div
                  key={wf.id}
                  className={`p-4 rounded-xl elevated-box space-y-2.5 text-xs ${
                    wf.requires_alert && wf.status !== 'published' ? 'border-amber-500/50' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-teal-400 bidi-ltr">{wf.id}</span>
                      <span className="font-extrabold text-sm">{tr(wf.zone_name)}</span>
                      {wf.requires_alert === 1 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/45 text-amber-400 font-extrabold flex items-center gap-1 text-[11px] whitespace-nowrap">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>
                            تنبيه تغير{' '}
                            <span className="bidi-num">
                              {wf.change_pct > 0 ? `+${wf.change_pct}%` : `${wf.change_pct}%`}
                            </span>{' '}
                            (فوق 5%)
                          </span>
                        </span>
                      )}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="p-2 rounded-lg surface-card">
                      <span className="text-[var(--text-muted)]">المؤشر: </span>
                      <strong>{wf.field_label}</strong>
                    </div>
                    <div className="p-2 rounded-lg surface-card tabular-nums">
                      <span className="text-[var(--text-muted)]">من </span>
                      <strong>{wf.old_value.toLocaleString('ar-EG')}</strong>
                      <span className="text-[var(--text-muted)]"> ← إلى </span>
                      <strong className="text-teal-400">{wf.new_value.toLocaleString('ar-EG')} ج/م²</strong>
                    </div>
                    <div className="p-2 rounded-lg surface-card">
                      <span className="text-[var(--text-muted)]">المقترح: </span>
                      <strong>{wf.proposed_by_name}</strong>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-teal-500/5 border border-[var(--border-subtle)] leading-relaxed">
                    <strong className="text-[var(--text-muted)]">المسبّب المكتوب: </strong>
                    {wf.reason}
                  </div>

                  {isDirector && (wf.status === 'reviewed' || wf.status === 'draft') && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openApproveModal(wf)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>اعتماد المرحلة 2 ونشر لحظي عبر WebSockets</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openRejectModal(wf)}
                        className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/35 text-red-400 hover:bg-red-500/25 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>رفض بمسبّب</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Side: Reviewer Reasoned Proposal Form + Bulk Import */}
        <div className="xl:col-span-4 space-y-4">
          <form onSubmit={submitProposal} className="surface-card rounded-2xl p-4 space-y-3 text-xs">
            <div className="font-extrabold text-sm flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-400" />
              <span>اقتراح تعديل مسبّب لمؤشر منطقة (دور المراجع)</span>
            </div>
            {!isReviewer && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px]">
                لضمان فصل الصلاحيات (اعتماد مرحلتين)، المراجع الفني فقط يرفع التعديل، ومدير التقييم يعتمده وينشره.
              </div>
            )}

            <div>
              <label className="block font-bold mb-1">المنطقة المتجانسة</label>
              <select
                value={zoneId}
                onChange={(e) => {
                  setZoneId(e.target.value);
                  const z = zones.find((x) => x.id === e.target.value);
                  if (z?.residential_avg) setNewVal(Math.round(z.residential_avg * 1.06));
                }}
                className="w-full px-3 py-2 rounded-xl elevated-box"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.city} — {z.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">المؤشر المراد تعديله</label>
              <select value={fieldName} onChange={(e) => setFieldName(e.target.value)} className="w-full px-3 py-2 rounded-xl elevated-box">
                <option value="residential_avg">متوسط السكني (ج/م²)</option>
                <option value="commercial_avg">متوسط التجاري (ج/م²)</option>
                <option value="admin_avg">متوسط الإداري (ج/م²)</option>
                <option value="land_avg">متوسط الأراضي (ج/م²)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">
                القيمة المقترحة (الحالي: {currentFieldVal ? currentFieldVal.toLocaleString('ar-EG') : 'غير متاح'})
              </label>
              <input
                type="number"
                min={5000}
                step={500}
                value={newVal}
                onChange={(e) => setNewVal(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl elevated-box"
              />
              {Math.abs(previewPct) >= 5 && (
                <div className="mt-1 text-[11px] text-amber-400 font-bold">
                  ⚠ نسبة التغير ({previewPct}%) تتجاوز 5% — سيتفعّل تنبيه قبل النشر!
                </div>
              )}
            </div>

            <div>
              <label className="block font-bold mb-1">المسبّب الفني المكتوب (إلزامي)</label>
              <textarea
                rows={2}
                required
                minLength={8}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مثال: استنادًا إلى 5 صفقات موثقة ومعاينتين ميدانيتين خلال ديسمبر..."
                className="w-full px-3 py-2 rounded-xl elevated-box"
              />
            </div>

            <button
              type="submit"
              disabled={!isReviewer}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-45 text-white font-extrabold cursor-pointer"
            >
              رفع التعديل المسبّب لمدير التقييم
            </button>
          </form>

          {/* Real CSV / Excel Market Data Importer + Automated Cleaning & Live AI Retraining */}
          <div className="surface-card rounded-2xl p-4 space-y-3 text-xs border-teal-500/35">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-sm flex items-center gap-1.5 text-teal-400">
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>استيراد بيانات سوق حقيقية (CSV / Excel)</span>
              </div>
              <button
                type="button"
                onClick={downloadCsvTemplate}
                className="px-2.5 py-1 rounded-lg elevated-box hover:border-teal-400 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3 text-teal-400" />
                <span>قالب Excel/CSV</span>
              </button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
              ارفع أي ملف CSV حقيقي لأي مدينة أو محافظة في مصر (القاهرة الجديدة، الشيخ زايد، العاصمة الإدارية، 6 أكتوبر، المعادي، الإسكندرية، العلمين وغيرها) — سيقوم المحرك آليًا
              بـ <strong>إنشاء النطاقات الجديدة تلقائيًا، تنظيف المكرر، عزل الشاذ، وإعادة تدريب نماذج Random Forest وGBDT فورًا</strong>.
            </p>
            <input
              type="text"
              value={importReason}
              onChange={(e) => setImportReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl elevated-box"
              placeholder="مصدر الملف وتاريخه (مثال: بيانات سوق القاهرة الجديدة — ديسمبر 2026)"
            />

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex-1 px-3 py-2 rounded-xl elevated-box hover:border-teal-400 font-bold flex items-center justify-center gap-1.5 cursor-pointer border-dashed border-2">
                <FileUp className="w-3.5 h-3.5 text-amber-400" />
                <span>{csvFileName ? `📄 ${csvFileName}` : 'اختر ملف CSV من جهازك'}</span>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFilePicked} className="hidden" />
              </label>
              <button
                type="button"
                onClick={loadSampleRealCsv}
                className="px-3 py-2 rounded-xl elevated-box hover:border-amber-400 text-amber-300 font-bold flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>عينة حقيقية جاهزة</span>
              </button>
            </div>

            <textarea
              rows={3}
              dir="ltr"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="title,district,usage,area_m2,price_total,source_type,recorded_date..."
              className="w-full px-3 py-2 rounded-xl elevated-box font-mono text-[10.5px]"
            />

            <button
              type="button"
              onClick={handleRealCsvImport}
              disabled={!csvText.trim() || csvLoading}
              className="w-full py-2.5 rounded-xl bg-gradient-to-l from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 disabled:opacity-45 text-white font-extrabold cursor-pointer shadow"
            >
              {csvLoading ? 'جاري التنظيف الآلي وإعادة تدريب نماذج AI...' : 'تنظيف واستيراد البيانات + إعادة تدريب الذكاء الاصطناعي فورًا'}
            </button>

            {csvSummary && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-2">
                <div className="font-extrabold text-emerald-400 flex items-center justify-between">
                  <span>تقرير التنظيف الآلي وإعادة تدريب الذكاء الاصطناعي</span>
                  <span className="font-mono text-[10px]">
                    Ensemble MAPE: {csvSummary.ai_retrained.ensemble_mape_pct}%
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                  <div className="elevated-box rounded-lg p-1.5">
                    <div className="text-[var(--text-muted)]">أُدرجت صالحة</div>
                    <div className="font-extrabold text-emerald-400 text-xs">{csvSummary.inserted_active}</div>
                  </div>
                  <div className="elevated-box rounded-lg p-1.5">
                    <div className="text-[var(--text-muted)]">شاذ معزول</div>
                    <div className="font-extrabold text-red-400 text-xs">{csvSummary.flagged_outliers}</div>
                  </div>
                  <div className="elevated-box rounded-lg p-1.5">
                    <div className="text-[var(--text-muted)]">مكرر محذوف</div>
                    <div className="font-extrabold text-amber-400 text-xs">{csvSummary.skipped_duplicates}</div>
                  </div>
                  <div className="elevated-box rounded-lg p-1.5">
                    <div className="text-[var(--text-muted)]">RF MAPE</div>
                    <div className="font-extrabold text-teal-400 text-xs">{csvSummary.ai_retrained.rf_mape_pct}%</div>
                  </div>
                </div>
                {csvSummary.zones_created && csvSummary.zones_created.length > 0 && (
                  <div className="p-2 rounded-lg bg-teal-500/12 border border-teal-500/35 text-[10.5px] font-bold text-teal-400">
                    تم التوسّع تلقائيًا وإنشاء نطاقات متجانسة جديدة: {csvSummary.zones_created.join(' · ')}
                  </div>
                )}
                {csvSummary.sample_issues.length > 0 && (
                  <ul className="m-0 pr-4 space-y-0.5 text-[10px] text-amber-300">
                    {csvSummary.sample_issues.map((iss, i) => (
                      <li key={i}>{iss}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Outliers & Case Review Table */}
      <div className="surface-card rounded-2xl p-4 space-y-3 text-xs">
        <h2 className="text-sm font-extrabold">مراجعة الحالات واستبعاد القيم الشاذة (بمسبّب مكتوب)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="py-2 px-2">الرمز</th>
                <th className="py-2 px-2">بيان العقار</th>
                <th className="py-2 px-2">المصدر</th>
                <th className="py-2 px-2">سعر المتر</th>
                <th className="py-2 px-2">حالة التضمين</th>
                <th className="py-2 px-2">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {properties.slice(0, 14).map((p) => (
                <tr key={p.id} className={p.is_excluded ? 'opacity-65' : ''}>
                  <td className="py-2 px-2 font-mono whitespace-nowrap">
                    <span className="bidi-ltr">{p.id}</span>
                  </td>
                  <td className="py-2 px-2 font-bold">{p.title}</td>
                  <td className="py-2 px-2 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.source_type === 'معاينة ميدانية'
                          ? 'bg-sky-500/20 text-sky-400'
                          : p.source_type === 'صفقة موثقة'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-amber-500/20 text-amber-400'
                      }`}
                    >
                      {p.source_type}
                    </span>
                  </td>
                  <td className="py-2 px-2 font-bold tabular-nums whitespace-nowrap">
                    {p.price_per_m2.toLocaleString('ar-EG')} ج/م²
                  </td>
                  <td className="py-2 px-2">
                    {p.is_excluded ? (
                      <span className="text-red-400 font-bold">مستبعدة ({p.exclude_reason})</span>
                    ) : (
                      <span className="text-emerald-400 font-bold">نشطة بالمؤشر</span>
                    )}
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openExcludeModal(p)}
                      className="px-2.5 py-1 rounded-lg elevated-box hover:border-amber-400 font-bold cursor-pointer"
                    >
                      {p.is_excluded ? 'إعادة تفعيل' : 'استبعاد شاذ'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Institutional Inline Governance Action Modal (Approval + Continuous Learning Gate / Reject / Exclude) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={submitActionModal}
            className="modal-surface rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl border border-teal-500/40 text-xs"
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-400" />
                  <span>
                    {actionModal.kind === 'approve'
                      ? `اعتماد المرحلة 2 ونشر المؤشر (${actionModal.wf.zone_name})`
                      : actionModal.kind === 'reject'
                        ? `رفض طلب تعديل المؤشر (${actionModal.wf.zone_name})`
                        : actionModal.prop.is_excluded
                          ? `إعادة تفعيل الحالة (${actionModal.prop.id})`
                          : `استبعاد حالة شاذة من المؤشر (${actionModal.prop.id})`}
                  </span>
                </h3>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5 m-0">
                  يُوثّق القرار والمسبّب الفني فورًا في سلسلة التدقيق التشفيرية <span className="bidi-ltr font-mono">SHA-256</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="p-1.5 rounded-lg elevated-box hover:border-red-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionModal.kind === 'approve' && (
              <div className="space-y-2">
                <div className="font-extrabold text-[11.5px] text-teal-400">
                  حوكمة التعلم المستمر للنموذج (قرار الرقابة المالية 191 — ص 18):
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <label
                    className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition ${
                      retrainAsGeneralRule
                        ? 'bg-teal-500/15 border-teal-500/60'
                        : 'elevated-box hover:border-teal-500/35'
                    }`}
                  >
                    <input
                      type="radio"
                      name="retrain_gate"
                      checked={retrainAsGeneralRule}
                      onChange={() => setRetrainAsGeneralRule(true)}
                      className="mt-0.5 accent-teal-500"
                    />
                    <div>
                      <div className="font-extrabold">اعتماد التعديل كقاعدة عامة وإعادة تدريب النموذج (AVM)</div>
                      <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5">
                        يُعمّم السعر المعتمد ويُحدّث أوزان النماذج الخمسة ومعايرة IAAO فور النشر.
                      </div>
                    </div>
                  </label>
                  <label
                    className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition ${
                      !retrainAsGeneralRule
                        ? 'bg-amber-500/15 border-amber-500/60'
                        : 'elevated-box hover:border-amber-500/35'
                    }`}
                  >
                    <input
                      type="radio"
                      name="retrain_gate"
                      checked={!retrainAsGeneralRule}
                      onChange={() => setRetrainAsGeneralRule(false)}
                      className="mt-0.5 accent-amber-500"
                    />
                    <div>
                      <div className="font-extrabold">توثيقه كحالة استثنائية خاصة (لا يُعمّم على النموذج)</div>
                      <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5">
                        يُنشر تعديل النطاق محليًا مع حفظ المبرّر دون التأثير على تدريب الذكاء الاصطناعي العام.
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            )}

            <div>
              <label className="block font-extrabold mb-1">المسبّب الفني والقرار المكتوب (إلزامي)</label>
              <textarea
                rows={3}
                required
                minLength={4}
                value={modalReason}
                onChange={(e) => setModalReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl elevated-box leading-relaxed"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-xl elevated-box font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={modalSubmitting || modalReason.trim().length < 4}
                className={`px-5 py-2 rounded-xl text-white font-extrabold cursor-pointer disabled:opacity-50 ${
                  actionModal.kind === 'approve'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : actionModal.kind === 'reject'
                      ? 'bg-red-600 hover:bg-red-500'
                      : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {modalSubmitting
                  ? 'جاري التوثيق...'
                  : actionModal.kind === 'approve'
                    ? 'اعتماد ونشر لحظي'
                    : actionModal.kind === 'reject'
                      ? 'تأكيد الرفض المسبّب'
                      : actionModal.prop.is_excluded
                        ? 'تأكيد إعادة التفعيل'
                        : 'تأكيد استبعاد الحالة'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
