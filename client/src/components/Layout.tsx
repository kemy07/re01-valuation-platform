import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calculator,
  GitBranch,
  Globe,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { MinistryRe01Crest } from './ArchIcons.tsx';
import { AlgorithmExplainerModal } from './AlgorithmExplainerModal.tsx';
import { StageTransition } from './MotionPrimitives.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type { UserRole } from '../types/index.ts';

export type NavTab = 'realmap' | 'valuation' | 'simulator3d' | 'admin';

interface LayoutProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  wsConnected: boolean;
  liveToast: string | null;
  onDismissToast: () => void;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<UserRole, { ar: string; en: string }> = {
  director: { ar: 'مدير التقييم', en: 'Valuation Director' },
  reviewer: { ar: 'مراجع فني', en: 'Technical Reviewer' },
  inspector: { ar: 'مفتش ميداني', en: 'Field Inspector' },
  agency: { ar: 'جهة حكومية', en: 'Gov Entity (G2G)' },
};

export function Layout({
  activeTab,
  onChangeTab,
  wsConnected,
  liveToast,
  onDismissToast,
  children,
}: LayoutProps) {
  const { user, logout, hasRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [explainerOpen, setExplainerOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setMobileMenuOpen(false);
  }, [activeTab]);

  const allNavItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    roles: UserRole[];
  }> = [
    {
      id: 'realmap',
      label: t('الخريطة السعرية', 'Price Map'),
      icon: <MapIcon className="w-[18px] h-[18px]" />,
      roles: ['director', 'reviewer', 'inspector', 'agency'],
    },
    {
      id: 'valuation',
      label: t('التقييم الاسترشادي', 'Smart Valuation'),
      icon: <Calculator className="w-[18px] h-[18px]" />,
      roles: ['director', 'reviewer', 'inspector', 'agency'],
    },
    {
      id: 'simulator3d',
      label: t('محاكي الأثر 3D', '3D Simulator'),
      icon: <Building2 className="w-[18px] h-[18px]" />,
      roles: ['director', 'reviewer', 'inspector', 'agency'],
    },
    {
      id: 'admin',
      label: t('الحوكمة والربط', 'Governance & API'),
      icon: <ShieldCheck className="w-[18px] h-[18px]" />,
      roles: ['director', 'reviewer', 'inspector', 'agency'],
    },
  ];

  const navItems = allNavItems.filter((item) => item.roles.some((r) => hasRole(r)));
  const activeMeta = navItems.find((n) => n.id === activeTab) || navItems[0];
  const roleMeta = user ? ROLE_LABELS[user.role] || ROLE_LABELS.agency : ROLE_LABELS.agency;
  const userInitial = user?.name?.trim().replace(/^(أ\.|م\.|د\.)\s*/, '').charAt(0) || 'م';

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between">
      <div className="p-4 space-y-6">
        {/* Clean Minimal Brand Header */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <MinistryRe01Crest className="w-8 h-8 shrink-0" />
            <div className="min-w-0">
              <div className="text-[13.5px] font-extrabold text-[var(--text-main)] leading-tight truncate">
                {t('رقيب للتقييم العقاري', 'Raqeeb RE-01')}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] font-semibold truncate">
                {t('وزارة المالية · G2G', 'Ministry of Finance')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
            aria-label={t('إغلاق القائمة', 'Close menu')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Single-Line Navigation */}
        <nav className="flex flex-col gap-1" aria-label={t('التنقل الرئيسي', 'Primary navigation')}>
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-[13.5px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-primary-soft)] text-emerald-400 font-extrabold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] font-semibold'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Subtle Engine Blueprint Link */}
        <div className="pt-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setExplainerOpen(true);
            }}
            className="w-full px-3 py-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 text-[12.5px] font-semibold cursor-pointer transition-colors"
          >
            <GitBranch className="w-4 h-4 shrink-0 text-amber-400" />
            <span className="truncate">{t('خريطة الخوارزمية', 'AI Engine Blueprint')}</span>
          </button>
        </div>
      </div>

      {/* Compact User Footer */}
      {user && (
        <div className="p-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[var(--accent-primary-soft)] text-emerald-400 font-extrabold text-xs flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--text-main)] truncate">{user.name}</div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {lang === 'en' ? roleMeta.en : roleMeta.ar}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title={t('تبديل الحساب', 'Switch Account')}
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Slim Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[224px] lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto shrink-0 sidebar-shell flex-col no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-[248px] max-w-[82vw] h-full sidebar-shell overflow-y-auto shadow-xl anim-sheet-enter">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Ultra-Clean 52px Topbar */}
        <header className="topbar-shell px-4 sm:px-6 h-[52px] flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] cursor-pointer shrink-0"
              aria-label={t('فتح القائمة', 'Open menu')}
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-[15px] font-extrabold text-[var(--text-main)] truncate m-0">
              {activeMeta?.label}
            </h1>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${wsConnected ? 'bg-emerald-500' : 'bg-slate-500'}`}
              title={wsConnected ? t('متصل لحظيًا', 'Live sync active') : t('وضع أوفلاين', 'Offline mode')}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExplainerOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5 text-amber-400" />
              <span>{t('آلية المحرك', 'AI Model')}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] flex items-center gap-1.5 transition-colors cursor-pointer"
              title={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="bidi-ltr">{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              aria-label={theme === 'dark' ? t('الوضع النهاري', 'Light mode') : t('الوضع الداكن', 'Dark mode')}
              title={theme === 'dark' ? t('الوضع النهاري', 'Light mode') : t('الوضع الداكن', 'Dark mode')}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Minimal Floating Toast */}
        {liveToast && (
          <div className="mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-xl surface-card border-emerald-500/35 flex items-center justify-between gap-3 text-xs font-semibold text-emerald-400 no-print anim-stage-enter">
            <span>{liveToast}</span>
            <button
              type="button"
              onClick={onDismissToast}
              className="text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1480px] w-full mx-auto">
          <StageTransition stageKey={activeTab}>{children}</StageTransition>
        </main>
      </div>

      <AlgorithmExplainerModal open={explainerOpen} onClose={() => setExplainerOpen(false)} />
    </div>
  );
}
