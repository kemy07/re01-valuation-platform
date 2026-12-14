import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Building2, Compass, Layers, MapPin, RotateCw } from 'lucide-react';
import type { BuildingProps, Geo3dBundle } from '../types/index.ts';
import { useTheme } from '../context/ThemeContext.tsx';

interface Map3DViewProps {
  geo: Geo3dBundle | null;
  selectedCity: string;
  selectedUsage: string;
  selectedZoneId: string;
  onSelectCity: (city: string) => void;
  onSelectZone?: (zoneId: string) => void;
  onSelectBuilding?: (building: BuildingProps) => void;
  pickerMode?: boolean;
  pickedCoords?: { lng: number; lat: number } | null;
  onPickLocation?: (coords: { lng: number; lat: number; zoneId?: string }) => void;
  heightClass?: string;
}

function buildLocalStyle(geo: Geo3dBundle, isDark: boolean, colorMode: 'price' | 'usage', selectedUsage: string): maplibregl.StyleSpecification {
  const bg = isDark ? '#070f1d' : '#e8eff5';
  const zoneFill = isDark ? '#12263f' : '#d5e4ee';
  const zoneLine = isDark ? '#2dd4bf' : '#0f766e';
  const parkFill = isDark ? '#0b3a2e' : '#b7e4c7';
  const roadCasing = isDark ? '#040811' : '#cbd5e1';
  const roadPrimary = isDark ? '#d97706' : '#0f766e';
  const roadSecondary = isDark ? '#1e3a5f' : '#94a3b8';

  const priceColorExpr: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['get', 'price_per_m2'],
    22000, '#0ea5e9',
    42000, '#14b8a6',
    58000, '#10b981',
    85000, '#f59e0b',
    125000, '#ef4444',
  ];

  const usageColorExpr: maplibregl.ExpressionSpecification = [
    'match',
    ['get', 'usage'],
    'سكني', '#14b8a6',
    'تجاري', '#f59e0b',
    'إداري', '#3b82f6',
    'فندقي', '#a855f7',
    'صناعي', '#64748b',
    'أراضي', '#84cc16',
    '#14b8a6',
  ];

  const buildingFilter: maplibregl.FilterSpecification =
    selectedUsage && selectedUsage !== 'الكل'
      ? ['==', ['get', 'usage'], selectedUsage]
      : ['has', 'height'];

  return {
    version: 8,
    light: {
      anchor: 'viewport',
      color: isDark ? '#e2f1ff' : '#ffffff',
      intensity: isDark ? 0.52 : 0.42,
      position: [1.25, 195, 42],
    },
    sources: {
      zones: { type: 'geojson', data: geo.zones },
      parks: { type: 'geojson', data: geo.parks },
      roads: { type: 'geojson', data: geo.roads },
      buildings: { type: 'geojson', data: geo.buildings },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': bg } },
      {
        id: 'zones-fill',
        type: 'fill',
        source: 'zones',
        paint: {
          'fill-color': zoneFill,
          'fill-opacity': isDark ? 0.45 : 0.55,
        },
      },
      {
        id: 'zones-outline',
        type: 'line',
        source: 'zones',
        paint: {
          'line-color': zoneLine,
          'line-width': 1.8,
          'line-dasharray': [3, 2],
          'line-opacity': 0.85,
        },
      },
      {
        id: 'parks-fill',
        type: 'fill',
        source: 'parks',
        paint: {
          'fill-color': parkFill,
          'fill-opacity': 0.85,
        },
      },
      {
        id: 'parks-outline',
        type: 'line',
        source: 'parks',
        paint: {
          'line-color': '#10b981',
          'line-width': 1.2,
          'line-opacity': 0.7,
        },
      },
      {
        id: 'roads-casing',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': roadCasing,
          'line-width': ['match', ['get', 'class'], 'primary', 9, 5],
          'line-opacity': 0.85,
        },
      },
      {
        id: 'roads-core',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get', 'class'], 'primary', roadPrimary, roadSecondary],
          'line-width': ['match', ['get', 'class'], 'primary', 3.5, 2],
          'line-opacity': 0.9,
        },
      },
      {
        id: 'buildings-3d',
        type: 'fill-extrusion',
        source: 'buildings',
        filter: buildingFilter,
        paint: {
          'fill-extrusion-color': colorMode === 'price' ? priceColorExpr : usageColorExpr,
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-base': ['get', 'base_height'],
          'fill-extrusion-opacity': 0.92,
          'fill-extrusion-vertical-gradient': true,
        },
      },
    ],
  };
}

export function Map3DView({
  geo,
  selectedCity,
  selectedUsage,
  selectedZoneId,
  onSelectCity,
  onSelectZone,
  onSelectBuilding,
  pickerMode = false,
  pickedCoords = null,
  onPickLocation,
  heightClass = 'h-[470px]',
}: Map3DViewProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const pinMarkerRef = useRef<maplibregl.Marker | null>(null);
  const [colorMode, setColorMode] = useState<'price' | 'usage'>('price');
  const [is3D, setIs3D] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);

  const cityKey = selectedCity === 'الشيخ زايد' ? 'الشيخ زايد' : 'القاهرة الجديدة';

  // Initialize MapLibre instance
  useEffect(() => {
    if (!containerRef.current || !geo) return;
    if (mapRef.current) return;

    try {
      const view = geo.cities[cityKey] || geo.cities['القاهرة الجديدة'];
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: buildLocalStyle(geo, theme === 'dark', colorMode, selectedUsage),
        center: view.center,
        zoom: view.zoom,
        pitch: is3D ? view.pitch : 0,
        bearing: view.bearing,
        attributionControl: false,
      });

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');

      map.on('mouseenter', 'buildings-3d', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'buildings-3d', () => {
        map.getCanvas().style.cursor = pickerMode ? 'crosshair' : '';
      });

      map.on('click', (e) => {
        const feats = map.queryRenderedFeatures(e.point, { layers: ['buildings-3d'] });
        if (feats.length > 0 && feats[0].properties) {
          const props = feats[0].properties as unknown as BuildingProps;
          onSelectBuilding?.(props);
          if (pickerMode && onPickLocation) {
            onPickLocation({ lng: e.lngLat.lng, lat: e.lngLat.lat, zoneId: props.zone_id });
          }
          return;
        }
        const zFeats = map.queryRenderedFeatures(e.point, { layers: ['zones-fill'] });
        const zId = zFeats[0]?.properties?.id as string | undefined;
        if (zId) onSelectZone?.(zId);
        if (pickerMode && onPickLocation) {
          onPickLocation({ lng: Number(e.lngLat.lng.toFixed(6)), lat: Number(e.lngLat.lat.toFixed(6)), zoneId: zId });
        }
      });

      mapRef.current = map;
      setMapError(null);
    } catch (err) {
      setMapError(err instanceof Error ? err.message : 'تعذر تشغيل محرك WebGL 3D في هذا المتصفح');
    }

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      pinMarkerRef.current?.remove();
      pinMarkerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [geo ? 'ready' : 'wait']);

  // Update local style cleanly on theme / colorMode / usage / geo refresh
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo) return;
    map.setStyle(buildLocalStyle(geo, theme === 'dark', colorMode, selectedUsage));
  }, [geo, theme, colorMode, selectedUsage]);

  // Update floating RTL HTML zone badges (100% offline, zero font PBF server needed!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const f of geo.zones.features) {
      const p = f.properties as Record<string, unknown>;
      const zId = String(p.id);
      const resAvg = p.residential_avg as number | null;
      const indAvg = p.industrial_avg as number | null;
      const mainAvg = resAvg ?? indAvg;
      const conf = Number(p.confidence || 0);
      const isSelected = zId === selectedZoneId;

      const el = document.createElement('div');
      el.className = 'zone-map-badge';
      el.innerHTML = `
        <div style="
          padding: 4px 10px;
          border-radius: 10px;
          background: ${theme === 'dark' ? 'rgba(9, 19, 34, 0.92)' : 'rgba(255, 255, 255, 0.95)'};
          border: 1.5px solid ${isSelected ? '#f59e0b' : '#14b8a6'};
          color: ${theme === 'dark' ? '#f1f5f9' : '#0f172a'};
          box-shadow: 0 6px 18px rgba(0,0,0,0.28);
          font-size: 11px;
          line-height: 1.35;
          text-align: center;
          white-space: nowrap;
        ">
          <div style="font-weight: 700;">${p.name}</div>
          <div style="font-size: 10px; color: ${mainAvg ? '#14b8a6' : '#f59e0b'}; font-weight: 700;">
            ${mainAvg ? `${mainAvg.toLocaleString('ar-EG')} ج/م²` : 'بيانات محدودة'} · ثقة ${conf}%
          </div>
        </div>
      `;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectZone?.(zId);
        map.flyTo({
          center: [Number(p.center_lng), Number(p.center_lat)],
          zoom: 14.5,
          pitch: is3D ? 58 : 0,
          duration: 850,
        });
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([Number(p.center_lng), Number(p.center_lat)])
        .addTo(map);
      markersRef.current.push(marker);
    }
  }, [geo, theme, selectedZoneId, is3D]);

  // Fly smoothly when city changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo) return;
    const view = geo.cities[cityKey];
    if (!view) return;
    map.flyTo({
      center: view.center,
      zoom: view.zoom,
      pitch: is3D ? view.pitch : 0,
      bearing: view.bearing,
      duration: 1100,
    });
  }, [cityKey, geo ? 'ready' : 'wait']);

  // Render picked GPS pin marker in picker mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pinMarkerRef.current?.remove();
    pinMarkerRef.current = null;
    if (pickedCoords) {
      const el = document.createElement('div');
      el.innerHTML = `<div style="width:18px;height:18px;border-radius:999px;background:#f59e0b;border:3px solid #ffffff;box-shadow:0 0 0 6px rgba(245,158,11,0.35);"></div>`;
      pinMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([pickedCoords.lng, pickedCoords.lat])
        .addTo(map);
    }
  }, [pickedCoords]);

  const toggleTilt = () => {
    const next = !is3D;
    setIs3D(next);
    mapRef.current?.easeTo({ pitch: next ? 55 : 0, duration: 550 });
  };

  const rotateCamera = () => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ bearing: map.getBearing() + 35, duration: 600 });
  };

  if (mapError) {
    return (
      <div className={`w-full ${heightClass} rounded-2xl surface-card flex items-center justify-center p-6 text-center`}>
        <div className="space-y-2 max-w-md">
          <Building2 className="w-8 h-8 mx-auto text-amber-500" />
          <div className="font-bold text-sm">تعذّر تهيئة عرض WebGL 3D</div>
          <div className="text-xs text-[var(--text-muted)]">{mapError}</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#070f1d]`}>
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Right Controls Bar */}
      <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center gap-1.5">
        <div className="flex rounded-xl overflow-hidden border border-white/15 bg-[#091322]/90 backdrop-blur-md text-xs shadow-lg">
          {['القاهرة الجديدة', 'الشيخ زايد'].map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => onSelectCity(city)}
              className={`px-3 py-1.5 font-semibold transition cursor-pointer ${
                cityKey === city
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {city}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={toggleTilt}
          className="px-2.5 py-1.5 rounded-xl border border-white/15 bg-[#091322]/90 backdrop-blur-md text-xs text-slate-100 hover:border-teal-400 transition cursor-pointer flex items-center gap-1 shadow-lg"
          title="التبديل بين العرض ثلاثي الأبعاد والثنائي"
        >
          <Compass className="w-3.5 h-3.5 text-teal-400" />
          <span>{is3D ? 'منظور 3D' : 'منظور 2D'}</span>
        </button>

        <button
          type="button"
          onClick={rotateCamera}
          className="px-2.5 py-1.5 rounded-xl border border-white/15 bg-[#091322]/90 backdrop-blur-md text-xs text-slate-100 hover:border-teal-400 transition cursor-pointer flex items-center gap-1 shadow-lg"
          title="تدوير الكاميرا 3D"
        >
          <RotateCw className="w-3.5 h-3.5 text-amber-400" />
          <span>تدوير</span>
        </button>

        <button
          type="button"
          onClick={() => setColorMode((m) => (m === 'price' ? 'usage' : 'price'))}
          className="px-2.5 py-1.5 rounded-xl border border-white/15 bg-[#091322]/90 backdrop-blur-md text-xs text-slate-100 hover:border-teal-400 transition cursor-pointer flex items-center gap-1 shadow-lg"
        >
          <Layers className="w-3.5 h-3.5 text-emerald-400" />
          <span>{colorMode === 'price' ? 'التلوين: حراري بالسعر' : 'التلوين: حسب الاستخدام'}</span>
        </button>
      </div>

      {/* Picker Hint */}
      {pickerMode && (
        <div className="absolute top-14 right-3 z-10 px-3 py-1.5 rounded-xl bg-amber-500/95 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-lg">
          <MapPin className="w-3.5 h-3.5" />
          <span>اضغط على أي مبنى أو قطعة أرض على الخريطة الـ 3D لتحديد موقع العقار تلقائيًا</span>
        </div>
      )}

      {/* Bottom Legend + Offline Seal */}
      <div className="absolute bottom-3 right-3 left-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto px-3 py-1.5 rounded-xl border border-white/15 bg-[#091322]/90 backdrop-blur-md text-[11px] text-slate-200 flex flex-wrap items-center gap-3 shadow-lg">
          {colorMode === 'price' ? (
            <>
              <span className="font-bold text-slate-400">سعر المتر:</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" /> 22–35 ألف</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-teal-500 inline-block" /> 35–55 ألف</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> 55–95 ألف</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-red-500 inline-block" /> +100 ألف</span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-teal-500 inline-block" /> سكني</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> تجاري</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" /> إداري</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-purple-500 inline-block" /> فندقي</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-slate-500 inline-block" /> صناعي</span>
              <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-lime-500 inline-block" /> أراضي</span>
            </>
          )}
        </div>

        <div className="pointer-events-auto px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-semibold backdrop-blur-md">
          خريطة 3D محلية · أوفلاين 100%
        </div>
      </div>
    </div>
  );
}
