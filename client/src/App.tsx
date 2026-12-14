import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { Layout, type NavTab } from './components/Layout.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { RealMapPage, type ResolvedMapLocation } from './pages/RealMapPage.tsx';
import { SmartValuationWizardPage } from './pages/SmartValuationWizardPage.tsx';
import { DigitalTwinCommandPage } from './pages/DigitalTwinCommandPage.tsx';
import { MinistryAdminHubPage } from './pages/MinistryAdminHubPage.tsx';
import { apiFetch, connectLiveWebSocket } from './lib/api.ts';
import type { BuildingProps, ZoneRow } from './types/index.ts';

function AuthenticatedShell() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('realmap');
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [settingsVersion, setSettingsVersion] = useState<number>(4);
  const [wsConnected, setWsConnected] = useState(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [selectedMapLocation, setSelectedMapLocation] = useState<ResolvedMapLocation | null>(null);

  const refreshCoreData = useCallback(async () => {
    if (!user) return;
    try {
      const zRes = await apiFetch<{ zones: ZoneRow[]; settings_version: number }>('/api/v1/zones');
      setZones(zRes.zones);
      setSettingsVersion(zRes.settings_version);
    } catch {
      // keep cached zones when offline
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    // Start cleanly on the Real Map for everyone (or Admin Hub -> Inspector for inspector role!)
    if (user.role === 'inspector') setActiveTab('admin');
    else setActiveTab('realmap');
    refreshCoreData();
  }, [user, refreshCoreData]);

  useEffect(() => {
    if (!user) return;
    const disconnect = connectLiveWebSocket(
      (msg) => {
        if (msg.type === 'ZONE_PUBLISHED') {
          const p = msg.payload;
          setLiveToast(
            `تحديث فوري معتمد: تم نشر مؤشر «${p.zone_name}» الجديد (${Number(p.new_value).toLocaleString('ar-EG')} ج/م²) بواسطة ${p.approved_by}.`
          );
          refreshCoreData();
        } else if (msg.type === 'INSPECTION_SYNCED') {
          const p = msg.payload;
          setLiveToast(`معاينة ميدانية جديدة في «${p.zone_name}» بواسطة ${p.inspector} (الثقة الآن ${p.new_confidence}%).`);
          refreshCoreData();
        } else if (msg.type === 'SETTINGS_UPDATED') {
          const p = msg.payload;
          setLiveToast(`تم اعتماد إصدار إعدادات الوزارة الجديد #${p.version} بواسطة ${p.updated_by}.`);
          refreshCoreData();
        } else if (msg.type === 'USER_UPDATED') {
          const p = msg.payload;
          setLiveToast(`تحديث صلاحيات: تم ${p.action === 'created' ? 'إضافة المستخدم' : 'تحديث صلاحيات'} «${p.user_name}» (${p.role}) بواسطة ${p.actor}.`);
        }
      },
      setWsConnected
    );
    return disconnect;
  }, [user, refreshCoreData]);

  const handleBuildingFrom3D = (b: BuildingProps) => {
    const z = zones.find((x) => x.id === b.zone_id);
    setSelectedMapLocation({
      lat: b.lat || z?.center_lat || 30.015,
      lng: b.lng || z?.center_lng || 31.468,
      inside_exact_zone: true,
      zone: {
        id: b.zone_id,
        city: 'القاهرة الجديدة',
        name: b.zone_name,
        shortName: b.zone_name,
        code: z?.code ?? 'NC-01',
        residential_avg: z?.residential_avg ?? b.price_per_m2,
        commercial_avg: z?.commercial_avg ?? null,
        admin_avg: z?.admin_avg ?? null,
        industrial_avg: z?.industrial_avg ?? null,
        land_avg: z?.land_avg ?? null,
        confidence: z?.confidence ?? 84,
        source_citation: 'مؤشرات القاهرة الجديدة — التجمع الخامس',
        last_updated: z?.last_updated ?? '2026-12-08',
      },
      live_zone: z || null,
      nearby_landmarks: [],
      suggested_view: 'إطلالة كاملة على حديقة/محور',
      apartment_prefill: {
        title: b.title,
        usage: (['سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي'].includes(b.usage) ? b.usage : 'سكني') as
          | 'سكني'
          | 'تجاري'
          | 'إداري'
          | 'صناعي'
          | 'فندقي'
          | 'أراضي',
        property_type: b.usage === 'تجاري' ? 'محل تجاري' : b.usage === 'إداري' ? 'مكتب إداري' : 'شقة',
        area_m2: b.typical_area_m2 || 155,
        floor: Math.min(b.floors || 4, 3),
        rooms: 3,
        finishing: 'تشطيب كامل',
        view_type: 'إطلالة كاملة على حديقة/محور',
        year_built: b.year_built || 2021,
        utilities: 'مرافق كاملة ومصعد',
        structural_state: 'جيدة',
      },
    });
    setActiveTab('valuation');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070e1a] text-slate-200 flex items-center justify-center text-sm font-bold">
        جاري تهيئة منظومة التقييم العقاري الذكي (RE-01)...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Layout
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      wsConnected={wsConnected}
      liveToast={liveToast}
      onDismissToast={() => setLiveToast(null)}
    >
      {activeTab === 'realmap' && (
        <RealMapPage
          onProceedToValuation={(loc) => {
            setSelectedMapLocation(loc);
            setActiveTab('valuation');
          }}
        />
      )}
      {activeTab === 'valuation' && (
        <SmartValuationWizardPage
          zones={zones}
          mapLocation={selectedMapLocation}
          onGoToMap={() => setActiveTab('realmap')}
        />
      )}
      {activeTab === 'simulator3d' && (
        <DigitalTwinCommandPage
          zones={zones}
          settingsVersion={settingsVersion}
          onStartValuationForBuilding={handleBuildingFrom3D}
        />
      )}
      {activeTab === 'admin' && (
        <MinistryAdminHubPage zones={zones} onDataUpdated={refreshCoreData} />
      )}
    </Layout>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'حدث خطأ غير متوقع في عرض الشاشة' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#070e1a] text-slate-100 flex items-center justify-center p-6"
        >
          <div className="max-w-lg w-full rounded-2xl bg-[#0e1a2e] border border-amber-500/40 p-6 space-y-4 text-right shadow-2xl">
            <h2 className="text-base font-extrabold text-amber-400">
              تعذّر عرض هذه الشاشة (تم منع توقف المنظومة تلقائيًا)
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              قد يكون الخادم المحلي يعمل بنسخة قديمة في الذاكرة بعد التحديث. أعد تشغيل{' '}
              <code className="text-teal-300">START_OFFLINE.bat</code> ثم اضغط إعادة تحميل.
            </p>
            <div
              dir="ltr"
              className="p-3 rounded-xl bg-black/40 border border-slate-700 text-[11px] font-mono text-red-300 break-words"
            >
              {this.state.message}
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-bold cursor-pointer"
              >
                رجوع
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                إعادة تحميل المنظومة
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <AppErrorBoundary>
      <LanguageProvider>
        <ThemeProvider>
          <AuthProvider>
            <AuthenticatedShell />
          </AuthProvider>
        </ThemeProvider>
      </LanguageProvider>
    </AppErrorBoundary>
  );
}
export default App;
