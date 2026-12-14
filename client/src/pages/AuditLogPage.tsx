import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { AuditEntry } from '../types/index.ts';

interface AuditIntegrity {
  valid: boolean;
  total_entries: number;
  broken_at_id: number | null;
  latest_hash: string | null;
}

const ROLE_AR_LABEL: Record<string, string> = {
  director: 'مدير التقييم',
  reviewer: 'مراجع فني',
  inspector: 'مفتش ميداني',
  agency: 'جهة حكومية (G2G)',
  system: 'النظام التلقائي',
};

export function AuditLogPage() {
  const { t } = useLanguage();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [integrity, setIntegrity] = useState<AuditIntegrity | null>(null);
  const [roleFilter, setRoleFilter] = useState('الكل');
  const [loading, setLoading] = useState(true);

  const loadAudit = async () => {
    setLoading(true);
    try {
      const qs = roleFilter !== 'الكل' ? `?role=${encodeURIComponent(roleFilter)}` : '';
      const res = await apiFetch<{ entries: AuditEntry[]; integrity: AuditIntegrity }>(`/api/v1/audit${qs}`);
      setEntries(res.entries);
      setIntegrity(res.integrity);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAudit();
  }, [roleFilter]);

  return (
    <div className="space-y-5">
      {/* Cryptographic Chain Integrity Banner */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              integrity?.valid
                ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-400'
                : 'bg-red-500/15 border border-red-500/35 text-red-400'
            }`}
          >
            {integrity?.valid ? <ShieldCheck className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
          </div>
          <div>
            <h1 className="text-base font-extrabold">
              {t('سجل التدقيق التشفيري غير القابل للمسح (Audit Log)', 'Immutable Cryptographic Audit Log (SHA-256 Chain)')}
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(
                'كل تقييم، معاينة، تعديل، أو اعتماد يُسجّل فوق النسخة القديمة بربط تشفيري SHA-256 يثبت من غيّر ماذا ولماذا ومتى.',
                'Every valuation, inspection, setting update, and approval is chained via SHA-256 hashing for tamper-evident accountability.'
              )}
            </p>
            {integrity && (
              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
                <span className="font-extrabold text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {integrity.valid
                      ? t(`سلسلة التدقيق سليمة 100% (${integrity.total_entries} سجل متسلسل)`, `SHA-256 Chain 100% Verified (${integrity.total_entries} linked entries)`)
                      : t(`تنبيه: خلل في السجل رقم ${integrity.broken_at_id}`, `Warning: chain break at #${integrity.broken_at_id}`)}
                  </span>
                </span>
                {integrity.latest_hash && (
                  <span className="font-mono text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                    <Lock className="w-3 h-3 text-amber-400" />
                    <span>{t('آخر بصمة:', 'Latest Hash:')} {integrity.latest_hash.slice(0, 18)}...</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={loadAudit}
          className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t('إعادة التحقق التشفيري الآن', 'Re-Verify Cryptographic Chain')}</span>
        </button>
      </div>

      {/* Role Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold text-[var(--text-muted)]">{t('تصفية حسب الدور:', 'Filter by Role:')}</span>
        {[
          { val: 'الكل', label: t('كل الأدوار', 'All Roles') },
          { val: 'director', label: t('مدير التقييم', 'Director') },
          { val: 'reviewer', label: t('المراجع الفني', 'Reviewer') },
          { val: 'inspector', label: t('المفتش الميداني', 'Inspector') },
          { val: 'agency', label: t('الجهات الحكومية (G2G)', 'Gov Agencies (G2G)') },
        ].map((f) => (
          <button
            key={f.val}
            type="button"
            onClick={() => setRoleFilter(f.val)}
            className={`px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${
              roleFilter === f.val ? 'bg-teal-600 text-white border-teal-500' : 'elevated-box text-[var(--text-muted)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Audit Log Table */}
      <div className="surface-card rounded-2xl p-4 overflow-x-auto">
        <table className="w-full text-xs text-right border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <th className="py-2.5 px-2">#</th>
              <th className="py-2.5 px-2">التاريخ والوقت</th>
              <th className="py-2.5 px-2">الإجراء</th>
              <th className="py-2.5 px-2">من قام به</th>
              <th className="py-2.5 px-2">المسبّب المكتوب</th>
              <th className="py-2.5 px-2">الإصدار</th>
              <th className="py-2.5 px-2">بصمة SHA-256</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {entries.map((row) => (
              <tr key={row.id} className="hover:bg-teal-500/5">
                <td className="py-2.5 px-2 font-mono text-[var(--text-muted)]">
                  <span className="bidi-ltr">{row.id}</span>
                </td>
                <td className="py-2.5 px-2 tabular-nums whitespace-nowrap text-[var(--text-muted)]">
                  <span className="bidi-ltr font-mono text-[11px]">
                    {row.timestamp.replace('T', ' ').slice(0, 16)}
                  </span>
                </td>
                <td className="py-2.5 px-2 font-bold">
                  <div>{row.action}</div>
                  <div className="text-[10px] font-mono text-teal-400">
                    <span className="bidi-ltr">
                      {row.entity_type} · {row.entity_id}
                    </span>
                  </div>
                </td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  <div className="font-bold">{row.actor_name}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {ROLE_AR_LABEL[row.actor_role] || row.actor_role}
                  </div>
                </td>
                <td className="py-2.5 px-2 max-w-xs leading-relaxed">{row.reason}</td>
                <td className="py-2.5 px-2 font-mono font-bold text-amber-400 whitespace-nowrap">
                  <span className="bidi-ltr">{row.settings_version ? `v${row.settings_version}` : '—'}</span>
                </td>
                <td className="py-2.5 px-2 font-mono text-[10px] text-emerald-400 whitespace-nowrap" title={row.entry_hash}>
                  <span className="bidi-ltr">{row.entry_hash.slice(0, 14)}…</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
