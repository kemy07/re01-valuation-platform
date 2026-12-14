import React, { useMemo, useState } from 'react';
import { AlertTriangle, Building2, Calculator, CheckCircle2, Layers, Shield, TrendingUp } from 'lucide-react';
import { Map3DView } from '../components/Map3DView.tsx';
import type { BuildingProps, Geo3dBundle, ZoneRow } from '../types/index.ts';

interface MapDashboardPageProps {
  zones: ZoneRow[];
  geo: Geo3dBundle | null;
  settingsVersion: number;
  onStartValuationForBuilding: (b: BuildingProps) => void;
}

const USAGES = ['الكل', 'سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي'];

function fmtPrice(val: number | null): React.ReactNode {
  if (val === null || val === undefined) {
    return (
      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-500 font-bold text-[11px]">
        غير متاح
      </span>
    );
  }
  return <span className="font-bold tabular-nums">{val.toLocaleString('ar-EG')}</span>;
}

export function MapDashboardPage({
  zones,
  geo,
  settingsVersion,
  onStartValuationForBuilding,
}: MapDashboardPageProps) {
  const [cityFilter, setCityFilter] = useState<string>('القاهرة الجديدة');
  const [usageFilter, setUsageFilter] = useState<string>('الكل');
  const [minConf, setMinConf] = useState<number>(0);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('nc-90s');
  const [selectedBuilding, setSelectedBuilding] = useState<BuildingProps | null>(null);

  const filteredZones = useMemo(() => {
    return zones.filter((z) => {
      if (cityFilter !== 'الكل' && z.city !== cityFilter) return false;
      if (z.confidence < minConf) return false;
      return true;
    });
  }, [zones, cityFilter, minConf]);

  const activeZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) || filteredZones[0] || null,
    [zones, selectedZoneId, filteredZones]
  );

  const totalCases = useMemo(() => zones.reduce((s, z) => s + z.case_count, 0), [zones]);
  const avgConfidence = useMemo(
    () => (zones.length ? Math.round(zones.reduce((s, z) => s + z.confidence, 0) / zones.length) : 0),
    [zones]
  );

  return (
    <div className="space-y-5">
      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--text-muted)]">المناطق المتجانسة المعتمدة</div>
            <div className="text-2xl font-extrabold mt-1 tabular-nums">{zones.length}</div>
            <div className="text-[11px] text-teal-400 font-semibold">القاهرة الجديدة · الشيخ زايد</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-teal-500/15 flex items-center justify-center text-teal-400">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--text-muted)]">الحالات الموثّقة في المحرك</div>
            <div className="text-2xl font-extrabold mt-1 tabular-nums">{totalCases}+</div>
            <div className="text-[11px] text-emerald-400 font-semibold">صفقات ومعاينات وإيجارات منفصلة</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--text-muted)]">متوسط درجة الموثوقية</div>
            <div className="text-2xl font-extrabold mt-1 tabular-nums">{avgConfidence}%</div>
            <div className="text-[11px] text-amber-400 font-semibold">يُظهر «غير متاح» عند نقص البيانات</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-400">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--text-muted)]">إصدار معاملات الوزارة النشط</div>
            <div className="text-2xl font-extrabold mt-1 tabular-nums">#{settingsVersion}</div>
            <div className="text-[11px] text-sky-400 font-semibold">قرار الرقابة المالية 191 / 2026</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 flex items-center justify-center text-sky-400">
            <Shield className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters Row */}
      <div className="surface-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[var(--text-muted)]">الاستخدام:</span>
          {USAGES.map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUsageFilter(u)}
              className={`px-3 py-1.5 rounded-xl font-semibold transition cursor-pointer border ${
                usageFilter === u
                  ? 'bg-teal-600 text-white border-teal-500'
                  : 'elevated-box text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[var(--text-muted)] font-semibold">الثقة:</span>
          {[
            { label: 'كل المناطق', val: 0 },
            { label: 'ثقة +75%', val: 75 },
          ].map((opt) => (
            <button
              key={opt.val}
              type="button"
              onClick={() => setMinConf(opt.val)}
              className={`px-2.5 py-1.5 rounded-xl font-semibold cursor-pointer border ${
                minConf === opt.val
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                  : 'elevated-box text-[var(--text-muted)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3D Map + Inspector Side Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8">
          <Map3DView
            geo={geo}
            selectedCity={cityFilter}
            selectedUsage={usageFilter}
            selectedZoneId={selectedZoneId}
            onSelectCity={(c) => {
              setCityFilter(c);
              const firstInCity = zones.find((z) => z.city === c);
              if (firstInCity) setSelectedZoneId(firstInCity.id);
              setSelectedBuilding(null);
            }}
            onSelectZone={(zId) => {
              setSelectedZoneId(zId);
              setSelectedBuilding(null);
            }}
            onSelectBuilding={(b) => {
              setSelectedBuilding(b);
              setSelectedZoneId(b.zone_id);
            }}
          />
        </div>

        {/* Right Side Details Card */}
        <div className="xl:col-span-4 space-y-4">
          {selectedBuilding ? (
            <div className="surface-card rounded-2xl p-4 space-y-3 border-teal-500/40">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-teal-500/15 flex items-center justify-center text-teal-400 shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold">{selectedBuilding.title}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {selectedBuilding.city} · {selectedBuilding.zone_name}
                    </div>
                  </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold shrink-0">
                  استرشادي
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="elevated-box rounded-xl p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">مؤشر سعر المتر</div>
                  <div className="text-base font-extrabold text-teal-400 tabular-nums">
                    {Number(selectedBuilding.price_per_m2).toLocaleString('ar-EG')} ج/م²
                  </div>
                </div>
                <div className="elevated-box rounded-xl p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">الاستخدام والأدوار</div>
                  <div className="text-sm font-bold">
                    {selectedBuilding.usage} · {selectedBuilding.floors || 'أرض'} دور
                  </div>
                </div>
                <div className="elevated-box rounded-xl p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">الارتفاع ثلاثي الأبعاد</div>
                  <div className="font-bold">{selectedBuilding.height} متر</div>
                </div>
                <div className="elevated-box rounded-xl p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">سنة البناء / الثقة</div>
                  <div className="font-bold">{selectedBuilding.year_built} · {selectedBuilding.confidence}%</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStartValuationForBuilding(selectedBuilding)}
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Calculator className="w-4 h-4" />
                <span>احسب تقييم قرار 191 الكامل لهذا العقار</span>
              </button>
            </div>
          ) : activeZone ? (
            <div className="surface-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-teal-400 font-bold">منطقة متجانسة · {activeZone.code}</div>
                  <h3 className="text-base font-extrabold">{activeZone.name}</h3>
                  <div className="text-xs text-[var(--text-muted)]">{activeZone.city} · آخر تحديث {activeZone.last_updated}</div>
                </div>
                <div className="text-center px-3 py-1.5 rounded-xl elevated-box">
                  <div className="text-[10px] text-[var(--text-muted)]">الثقة</div>
                  <div className={`text-sm font-extrabold ${activeZone.confidence >= 75 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {activeZone.confidence}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="elevated-box rounded-xl p-2.5 flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">سكني</span>
                  {fmtPrice(activeZone.residential_avg)}
                </div>
                <div className="elevated-box rounded-xl p-2.5 flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">تجاري</span>
                  {fmtPrice(activeZone.commercial_avg)}
                </div>
                <div className="elevated-box rounded-xl p-2.5 flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">إداري</span>
                  {fmtPrice(activeZone.admin_avg)}
                </div>
                <div className="elevated-box rounded-xl p-2.5 flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">أراضي</span>
                  {fmtPrice(activeZone.land_avg)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/25 text-xs text-[var(--text-muted)]">
                اضغط على أي <strong className="text-[var(--text-main)]">مبنى ثلاثي الأبعاد</strong> في الخريطة لعرض تفاصيله وتقييمه مباشرة بمحرك قرار 191.
              </div>
            </div>
          ) : null}

          {/* Statistical Honesty Notice Box (mirrors PDF p. 11) */}
          <div className="surface-card rounded-2xl p-4 border-amber-500/30 space-y-2">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-extrabold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>الصدق الإحصائي (لاحظ المنطقة الصناعية الجديدة)</span>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0">
              درجة الثقة <strong>54%</strong> وخانات السكني والإداري مكتوب فيها <strong>«غير متاح»</strong>. ده المطلوب في قرار 191: المنظومة تصرّح بعدم كفاية البيانات بدل ما تخمّن رقم وهمي.
            </p>
          </div>
        </div>
      </div>

      {/* Homogeneous Zones Table */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold">جدول الخريطة السعرية للمناطق المتجانسة (ج/م² — استرشادي)</h2>
          <div className="flex gap-1.5 text-xs">
            {['الكل', 'القاهرة الجديدة', 'الشيخ زايد'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCityFilter(c)}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer border ${
                  cityFilter === c
                    ? 'bg-teal-600 text-white border-teal-500'
                    : 'elevated-box text-[var(--text-muted)]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="py-2.5 px-2">المنطقة المتجانسة</th>
                <th className="py-2.5 px-2">المدينة</th>
                <th className="py-2.5 px-2">سكني ج/م²</th>
                <th className="py-2.5 px-2">تجاري ج/م²</th>
                <th className="py-2.5 px-2">إداري ج/م²</th>
                <th className="py-2.5 px-2">أراضي ج/م²</th>
                <th className="py-2.5 px-2">الحالات</th>
                <th className="py-2.5 px-2">الثقة</th>
                <th className="py-2.5 px-2">آخر تحديث</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredZones.map((z) => (
                <tr
                  key={z.id}
                  onClick={() => {
                    setSelectedZoneId(z.id);
                    setCityFilter(z.city);
                    setSelectedBuilding(null);
                  }}
                  className={`cursor-pointer transition hover:bg-teal-500/5 ${
                    selectedZoneId === z.id ? 'bg-teal-500/10' : ''
                  }`}
                >
                  <td className="py-2.5 px-2 font-bold">{z.name}</td>
                  <td className="py-2.5 px-2 text-[var(--text-muted)]">{z.city}</td>
                  <td className="py-2.5 px-2">{fmtPrice(z.residential_avg)}</td>
                  <td className="py-2.5 px-2">{fmtPrice(z.commercial_avg)}</td>
                  <td className="py-2.5 px-2">{fmtPrice(z.admin_avg)}</td>
                  <td className="py-2.5 px-2">{fmtPrice(z.land_avg)}</td>
                  <td className="py-2.5 px-2 font-bold tabular-nums">{z.case_count}</td>
                  <td className="py-2.5 px-2">
                    <span
                      className={`font-extrabold tabular-nums ${
                        z.confidence >= 78 ? 'text-emerald-400' : z.confidence >= 65 ? 'text-teal-400' : 'text-amber-400'
                      }`}
                    >
                      {z.confidence}%
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-[var(--text-muted)] tabular-nums">{z.last_updated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
