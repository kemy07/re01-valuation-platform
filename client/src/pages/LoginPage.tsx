import React, { useEffect, useState } from 'react';
import { Globe, KeyRound, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { MinistryRe01Crest } from '../components/ArchIcons.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { apiFetch } from '../lib/api.ts';

const QUICK_ACCOUNTS = [
  {
    shortAr: 'مدير التقييم',
    shortEn: 'Director',
    email: 'director@mof.gov.eg',
    pass: 'Director@2026',
  },
  {
    shortAr: 'مراجع فني',
    shortEn: 'Reviewer',
    email: 'reviewer@mof.gov.eg',
    pass: 'Reviewer@2026',
  },
  {
    shortAr: 'مفتش ميداني',
    shortEn: 'Inspector',
    email: 'inspector@mof.gov.eg',
    pass: 'Inspector@2026',
  },
  {
    shortAr: 'جهة حكومية',
    shortEn: 'Gov Entity',
    email: 'agency@mof.gov.eg',
    pass: 'Agency@2026',
  },
];

interface LiveAccount {
  id: string;
  email: string;
  name: string;
  role: string;
  department: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useLanguage();
  const [email, setEmail] = useState('director@mof.gov.eg');
  const [password, setPassword] = useState('Director@2026');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [customAccounts, setCustomAccounts] = useState<LiveAccount[]>([]);

  useEffect(() => {
    const defaultEmails = new Set(QUICK_ACCOUNTS.map((a) => a.email.toLowerCase()));
    apiFetch<{ accounts: LiveAccount[] }>('/api/auth/demo-accounts')
      .then((res) => {
        const added = (res.accounts || []).filter((a) => !defaultEmails.has(a.email.toLowerCase()));
        setCustomAccounts(added);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('فشل تسجيل الدخول', 'Sign-in failed'));
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (em: string, pw: string) => {
    setEmail(em);
    setPassword(pw);
    setError(null);
    setBusy(true);
    try {
      await login(em, pw);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('فشل تسجيل الدخول', 'Sign-in failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-5 sm:p-8">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <MinistryRe01Crest className="w-8 h-8" />
          <span className="text-sm font-extrabold text-[var(--text-main)]">
            {t('وزارة المالية المصرية · RE-01', 'Egyptian Ministry of Finance · RE-01')}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleLang}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="bidi-ltr">{lang === 'ar' ? 'English' : 'العربية'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
            aria-label={t('تبديل المظهر', 'Toggle theme')}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Clean Centered Split Layout */}
      <main className="w-full max-w-5xl mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center anim-stage-enter">
        {/* Presentation Column (Pure Typography, Zero Box Soup) */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-primary-soft)] text-emerald-400 text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('منصة الجهات الحكومية (G2G) · قرار 191 لسنة 2026', 'Government G2G Platform · FRA Decree 191/2026')}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--text-main)] leading-tight tracking-tight m-0">
            {t('منظومة التقييم العقاري الذكي', 'Smart Real Estate Valuation Platform')}
          </h1>

          <p className="text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed m-0 max-w-lg">
            {t(
              'مؤشرات قيمة سوقية وإيجارية استرشادية موحّدة لجهات وزارة المالية الأربع والتكامل مع الشهر العقاري ومنصة مصر العقارية، بتفسير شفاف وتغطية شاملة لكافة أنواع الأصول.',
              'Unified indicative market & annual rental benchmarks for MOF authorities, Registry & Egypt MLS — explainable, offline-ready, and covering all 6 asset classes.'
            )}
          </p>

          {/* 3 Clean Hairline Key Figures */}
          <div className="grid grid-cols-3 gap-6 pt-4 border-t border-[var(--border-subtle)]">
            <div>
              <div className="text-xl sm:text-2xl font-extrabold text-[var(--text-main)] tabular-nums bidi-ltr">28,884</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('سجل سوقي حقيقي', 'Market records')}</div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-extrabold text-[var(--text-main)] tabular-nums">32</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('نطاق متجانس · 14 مدينة', 'Zones · 14 cities')}</div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-extrabold text-emerald-400 tabular-nums">6 / 6</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">{t('أنواع الأصول العقارية', 'Asset classes')}</div>
            </div>
          </div>
        </div>

        {/* Clean Minimal Auth Card */}
        <div className="lg:col-span-6">
          <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6 max-w-md mx-auto">
            <div>
              <h2 className="text-lg font-extrabold text-[var(--text-main)] m-0 flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-400" />
                <span>{t('تسجيل الدخول', 'Sign In')}</span>
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
                {t('أدخل بيانات الحساب أو اختر دورًا سريعًا للعرض.', 'Sign in with your account or pick a demo role.')}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  {t('البريد الإلكتروني', 'Email')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 pl-3.5 pr-10 rounded-xl text-sm text-left"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  {t('كلمة المرور', 'Password')}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    required
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 pl-3.5 pr-10 rounded-xl text-sm text-left"
                  />
                </div>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl btn-sovereign font-extrabold text-sm cursor-pointer disabled:opacity-50"
              >
                {busy ? t('جاري التحقق...', 'Signing in...') : t('دخول للمنظومة', 'Sign In')}
              </button>
            </form>

            {/* Clean Single-Row Role Pills */}
            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="text-[11px] font-bold text-[var(--text-muted)]">
                {t('دخول سريع بحسابات الأدوار', 'Quick role sign-in')}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {QUICK_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={busy}
                    onClick={() => quickLogin(acc.email, acc.pass)}
                    className="px-3 py-2 rounded-xl elevated-box hover:border-emerald-500/50 text-xs font-bold text-[var(--text-main)] text-center cursor-pointer transition-colors"
                  >
                    {lang === 'en' ? acc.shortEn : acc.shortAr}
                  </button>
                ))}
              </div>

              {customAccounts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {customAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword('');
                        setError(null);
                      }}
                      className="px-2.5 py-1 rounded-lg elevated-box hover:border-emerald-500/50 text-[11px] text-emerald-400 font-semibold cursor-pointer"
                    >
                      {acc.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-5xl mx-auto text-center text-[11px] text-[var(--text-muted)]">
        {t(
          'أداة دعم قرار حكومية · جميع التقديرات استرشادية والاعتماد النهائي للمقيّم المرخّص.',
          'Government decision-support tool · Indicative outputs only; final sign-off by licensed appraiser.'
        )}
      </footer>
    </div>
  );
}
