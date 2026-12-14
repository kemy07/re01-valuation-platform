import React, { useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  Code2,
  ShieldCheck,
  Sliders,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { StageTransition } from '../components/MotionPrimitives.tsx';
import { InspectorPage } from './InspectorPage.tsx';
import { GovernancePage } from './GovernancePage.tsx';
import { MarketPulsePage } from './MarketPulsePage.tsx';
import { SettingsPage } from './SettingsPage.tsx';
import { AuditLogPage } from './AuditLogPage.tsx';
import { ApiPortalPage } from './ApiPortalPage.tsx';
import { UsersPermissionsPage } from './UsersPermissionsPage.tsx';
import type { UserRole, ZoneRow } from '../types/index.ts';

type AdminSubTab = 'governance' | 'users' | 'inspector' | 'pulse' | 'settings' | 'audit' | 'api';

interface MinistryAdminHubPageProps {
  zones: ZoneRow[];
  onDataUpdated: () => void;
}

export function MinistryAdminHubPage({ zones, onDataUpdated }: MinistryAdminHubPageProps) {
  const { user, hasRole } = useAuth();
  const { t } = useLanguage();
  const defaultTab: AdminSubTab =
    user?.role === 'inspector' ? 'inspector' : user?.role === 'agency' ? 'api' : 'governance';
  const [subTab, setSubTab] = useState<AdminSubTab>(defaultTab);

  const allTabs: Array<{ id: AdminSubTab; label: string; icon: React.ReactNode; roles: UserRole[] }> = [
    { id: 'governance', label: t('الاعتماد', 'Approvals'), icon: <UserCheck className="w-3.5 h-3.5" />, roles: ['director', 'reviewer'] },
    { id: 'users', label: t('المستخدمون', 'Users'), icon: <Users className="w-3.5 h-3.5" />, roles: ['director', 'reviewer'] },
    { id: 'inspector', label: t('المعاين الميداني', 'Field PWA'), icon: <ClipboardCheck className="w-3.5 h-3.5" />, roles: ['inspector', 'reviewer', 'director'] },
    { id: 'pulse', label: t('نبض السوق', 'Market Pulse'), icon: <Activity className="w-3.5 h-3.5" />, roles: ['director', 'reviewer'] },
    { id: 'settings', label: t('الإعدادات', 'Parameters'), icon: <Sliders className="w-3.5 h-3.5" />, roles: ['director', 'reviewer'] },
    { id: 'audit', label: t('التدقيق', 'Audit Log'), icon: <ShieldCheck className="w-3.5 h-3.5" />, roles: ['director', 'reviewer'] },
    { id: 'api', label: t('التكامل والأمن', 'API & Compliance'), icon: <Code2 className="w-3.5 h-3.5" />, roles: ['director', 'reviewer', 'inspector', 'agency'] },
  ];
  const tabs = allTabs.filter((tab) => tab.roles.some((r) => hasRole(r)));

  const currentTab = tabs.some((tab) => tab.id === subTab) ? subTab : tabs[0]?.id || 'api';

  return (
    <div className="space-y-5">
      {/* Clean Single-Line Underline Navigation (Zero Nested Box Headers) */}
      <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar text-xs">
        {tabs.map((tab) => {
          const active = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2.5 border-b-2 font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 -mb-px ${
                active
                  ? 'border-emerald-500 text-emerald-400'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <StageTransition stageKey={currentTab}>
        {currentTab === 'users' && <UsersPermissionsPage />}
        {currentTab === 'governance' && <GovernancePage zones={zones} onDataUpdated={onDataUpdated} />}
        {currentTab === 'inspector' && <InspectorPage zones={zones} onInspectionSynced={onDataUpdated} />}
        {currentTab === 'pulse' && <MarketPulsePage />}
        {currentTab === 'settings' && <SettingsPage onSettingsUpdated={onDataUpdated} />}
        {currentTab === 'audit' && <AuditLogPage />}
        {currentTab === 'api' && <ApiPortalPage />}
      </StageTransition>
    </div>
  );
}
