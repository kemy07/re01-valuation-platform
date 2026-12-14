import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, History, Save, ShieldAlert, Sliders } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { SettingItem } from '../types/index.ts';

interface SettingsHistoryRow {
  version: number;
  created_by: string;
  created_by_role: string;
  reason: string;
  is_active: number;
  created_at: string;
}

interface SettingsPageProps {
  onSettingsUpdated: () => void;
}

export function SettingsPage({ onSettingsUpdated }: SettingsPageProps) {
  const { hasRole } = useAuth();
  const { t } = useLanguage();
  const isDirector = hasRole('director');

  const [activeVersion, setActiveVersion] = useState<number>(4);
  const [config, setConfig] = useState<Record<string, SettingItem>>({});
  const [history, setHistory] = useState<SettingsHistoryRow[]>([]);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadSettings = async () => {
    try {
      const res = await apiFetch<{
        active: { version: number; config: Record<string, SettingItem> };
        history: SettingsHistoryRow[];
      }>('/api/v1/settings');
      setActiveVersion(res.active.version);
      setConfig(res.active.config);
      setHistory(res.history);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر تحميل الإعدادات');
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const updateScalar = (key: string, val: string) => {
    const num = Number(val);
    setConfig((prev) => ({
      ...prev,
      [key]: { ...prev[key], value: Number.isNaN(num) ? prev[key].value : num },
    }));
  };

  const updateArray = (key: string, val: string) => {
    const nums = val
      .split('/')
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n));
    if (nums.length > 0) {
      setConfig((prev) => ({
        ...prev,
        [key]: { ...prev[key], value: nums },
      }));
    }
  };

  const toggleVisibility = (key: string) => {
    setConfig((prev) => ({
      ...prev,
      [key]: { ...prev[key], visible_to_agencies: !prev[key].visible_to_agencies },
    }));
  };

  const handleSaveNewVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      const updates: Record<string, { value: number | number[]; visible_to_agencies: boolean }> = {};
      for (const [k, item] of Object.entries(config)) {
        updates[k] = { value: item.value, visible_to_agencies: Boolean(item.visible_to_agencies) };
      }
      const res = await apiFetch<{ version: number; message: string }>('/api/v1/settings', {
        method: 'POST',
        body: JSON.stringify({ reason, updates }),
      });
      setMsg(res.message);
      setReason('');
      await loadSettings();
      onSettingsUpdated();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر حفظ الإصدار الجديد');
    } finally {
      setSaving(false);
    }
  };

  const categories = Array.from(new Set(Object.values(config).map((c) => c.category)));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-extrabold flex items-center gap-2">
            <Sliders className="w-5 h-5 text-amber-400" />
            <span>{t('شاشة إعدادات الوزارة — كل نسبة بإصدار ومن غيّرها', 'Ministry Policy Parameters — Versioned & Audited')}</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t(
              'تسلّم المنصة المنهجية والمعادلات المعتمدة، وتتولى وزارة المالية ضبط كافة النسب والمعاملات بإصدارات مؤرّخة؛ تُحسب التقييمات الجديدة وفق الإصدار النشط مع حفظ التقييمات السابقة على إصداراتها دون تعديل صامت.',
              'All valuation ratios & governance caps are version-controlled by the Ministry; past valuations remain cryptographically anchored to their original version.'
            )}
          </p>
        </div>
        <span className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400 text-xs font-extrabold whitespace-nowrap">
          الإصدار النشط حاليًا: <span className="bidi-ltr font-mono">#{activeVersion}</span>
        </span>
      </div>

      {!isDirector && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs flex items-center gap-2 text-amber-400 font-bold">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>عرض للقراءة فقط — تعديل وإصدار معاملات الوزارة صلاحية حصرية لدور «مدير التقييم».</span>
        </div>
      )}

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

      <form onSubmit={handleSaveNewVersion} className="space-y-4">
        {categories.map((cat) => (
          <div key={cat} className="surface-card rounded-2xl p-4 space-y-3">
            <h2 className="text-sm font-extrabold text-teal-400 border-b border-[var(--border-subtle)] pb-2">{cat}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {Object.values(config)
                .filter((item) => item.category === cat)
                .map((item) => (
                  <div key={item.key} className="p-3.5 rounded-xl elevated-box space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-extrabold">{item.label}</div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">{item.description}</div>
                      </div>
                      <button
                        type="button"
                        disabled={!isDirector}
                        onClick={() => toggleVisibility(item.key)}
                        className={`shrink-0 px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:cursor-default ${
                          item.visible_to_agencies
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                            : 'bg-slate-500/15 border-slate-500/35 text-[var(--text-muted)]'
                        }`}
                        title="تحديد هل يشارك هذا المعامل مع الجهات الحكومية عبر G2G API أم يظل داخليًا لوزارة المالية فقط"
                      >
                        {item.visible_to_agencies ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{item.visible_to_agencies ? 'مشارك (G2G API)' : 'داخلي للوزارة فقط'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {Array.isArray(item.value) ? (
                        <input
                          type="text"
                          dir="ltr"
                          disabled={!isDirector}
                          defaultValue={item.value.join(' / ')}
                          onBlur={(e) => updateArray(item.key, e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-lg surface-card font-mono font-bold text-left"
                        />
                      ) : (
                        <input
                          type="number"
                          step="0.05"
                          disabled={!isDirector}
                          value={item.value}
                          onChange={(e) => updateScalar(item.key, e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-lg surface-card font-mono font-bold"
                        />
                      )}
                      <span className="text-[var(--text-muted)] font-bold min-w-[34px] text-center">{item.unit}</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        ))}

        {isDirector && (
          <div className="surface-card rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3 text-xs">
            <div className="flex-1">
              <label className="block font-extrabold mb-1">سبب اعتماد الإصدار الجديد (#{activeVersion + 1}) — إلزامي لسجل التدقيق</label>
              <input
                type="text"
                required
                minLength={6}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مثال: تحديث سقف الضبط الكلي ومعدل الرسملة وفق قرار لجنة التقييم الدورية..."
                className="w-full px-3.5 py-2.5 rounded-xl elevated-box"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جاري الحفظ...' : `اعتماد الإصدار #${activeVersion + 1}`}</span>
            </button>
          </div>
        )}
      </form>

      {/* Version History */}
      <div className="surface-card rounded-2xl p-4 space-y-3 text-xs">
        <h2 className="text-sm font-extrabold flex items-center gap-2">
          <History className="w-4 h-4 text-teal-400" />
          <span>سجل إصدارات معاملات الوزارة</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="py-2 px-2">الإصدار</th>
                <th className="py-2 px-2">الحالة</th>
                <th className="py-2 px-2">من اعتمد التعديل</th>
                <th className="py-2 px-2">السبب الموثّق</th>
                <th className="py-2 px-2">التاريخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {history.map((h) => (
                <tr key={h.version}>
                  <td className="py-2 px-2 font-mono font-extrabold text-amber-400 whitespace-nowrap">
                    <span className="bidi-ltr">v{h.version}</span>
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap">
                    {h.is_active ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-[10px]">نشط</span>
                    ) : (
                      <span className="text-[var(--text-muted)]">مؤرشف (للتقييمات السابقة)</span>
                    )}
                  </td>
                  <td className="py-2 px-2 font-bold">{h.created_by}</td>
                  <td className="py-2 px-2">{h.reason}</td>
                  <td className="py-2 px-2 text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                    <span className="bidi-ltr font-mono">{h.created_at.slice(0, 10)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
