import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  AlertTriangle,
  ArrowLeft,
  BrainCircuit,
  Building2,
  Compass,
  Crosshair,
  Globe2,
  Home,
  Layers,
  MapPin,
  Navigation,
  Satellite,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { AnimatedNumber, ConfidenceRing } from '../components/MotionPrimitives.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type { GeoFeatureCollection, ZoneRow } from '../types/index.ts';

const CITY_JUMPS: Array<{ id: string; label: string; labelEn: string; lng: number; lat: number; zoom: number }> = [
  { id: 'nc', label: 'القاهرة الجديدة', labelEn: 'New Cairo', lng: 31.474, lat: 30.022, zoom: 12.1 },
  { id: 'madinaty', label: 'مدينتي', labelEn: 'Madinaty', lng: 31.641, lat: 30.095, zoom: 13.0 },
  { id: 'zayed', label: 'الشيخ زايد', labelEn: 'Sheikh Zayed', lng: 30.985, lat: 30.044, zoom: 12.5 },
  { id: 'oct', label: '6 أكتوبر', labelEn: '6th October', lng: 30.922, lat: 29.972, zoom: 12.2 },
  { id: 'nac', label: 'العاصمة الإدارية', labelEn: 'New Capital', lng: 31.742, lat: 30.015, zoom: 12.4 },
  { id: 'mostakbal', label: 'المستقبل', labelEn: 'Mostakbal', lng: 31.652, lat: 30.046, zoom: 12.8 },
  { id: 'shorouk', label: 'الشروق', labelEn: 'El Shorouk', lng: 31.612, lat: 30.142, zoom: 12.7 },
  { id: 'obour', label: 'العبور', labelEn: 'El Obour', lng: 31.468, lat: 30.228, zoom: 12.6 },
  { id: 'badr', label: 'بدر والعاشر', labelEn: 'Badr & 10th Ind.', lng: 31.745, lat: 30.138, zoom: 12.4 },
  { id: 'giza', label: 'المهندسين والزمالك', labelEn: 'Zamalek & Dokki', lng: 31.212, lat: 30.052, zoom: 12.8 },
  { id: 'east', label: 'مصر الجديدة ونصر', labelEn: 'Heliopolis', lng: 31.338, lat: 30.078, zoom: 12.6 },
  { id: 'maadi', label: 'المعادي', labelEn: 'Maadi', lng: 31.278, lat: 29.972, zoom: 12.7 },
  { id: 'alex', label: 'الإسكندرية', labelEn: 'Alexandria', lng: 29.955, lat: 31.215, zoom: 12.2 },
  { id: 'ncoast', label: 'العلمين والساحل', labelEn: 'New Alamein', lng: 28.952, lat: 30.842, zoom: 10.8 },
  { id: 'sokhna', label: 'العين السخنة', labelEn: 'Ain Sokhna', lng: 32.345, lat: 29.598, zoom: 11.2 },
  { id: 'hurghada', label: 'الغردقة', labelEn: 'Hurghada', lng: 33.812, lat: 27.258, zoom: 11.4 },
];

export interface ApartmentPrefill {
  title?: string;
  usage: 'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي';
  property_type: string;
  area_m2: number;
  floor: number;
  rooms: number;
  finishing: string;
  view_type: string;
  year_built: number;
  utilities: string;
  structural_state: string;
}

export interface ResolvedMapLocation {
  lat: number;
  lng: number;
  inside_exact_zone: boolean;
  zone: {
    id: string;
    city: string;
    name: string;
    shortName: string;
    code: string;
    residential_avg: number | null;
    commercial_avg: number | null;
    admin_avg: number | null;
    industrial_avg: number | null;
    land_avg: number | null;
    confidence: number;
    source_citation: string;
    last_updated: string;
  };
  live_zone: ZoneRow | null;
  nearby_landmarks: Array<{
    id: string;
    name: string;
    category: string;
    distance_m: number;
  }>;
  suggested_view: string;
  apartment_prefill?: ApartmentPrefill;
}

interface MapApartmentPin {
  id: string;
  zone_id: string;
  district: string;
  title: string;
  usage: 'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي';
  property_type: string;
  area_m2: number;
  floor: number;
  rooms: number;
  finishing: string;
  view_type: string;
  year_built: number;
  utilities: string;
  structural_state: string;
  price_total: number;
  price_per_m2: number;
  monthly_rent: number | null;
  source_type: string;
  source_label: string;
  recorded_date: string;
  lat: number;
  lng: number;
  is_anomaly: boolean;
  distance_m?: number;
}

interface HomogeneityFactorScore {
  key: string;
  label: string;
  weight_pct: number;
  score_pct: number;
  raw_metric: string;
  status: 'ممتاز' | 'جيد' | 'متوسط' | 'منخفض';
  explanation: string;
}

interface HomogeneousZoneItem {
  id: string;
  code: string;
  name: string;
  shortName: string;
  center: [number, number];
  tier: string;
  tier_group: 'فاخر وقمة' | 'متميز ومكتمل' | 'متوازن وناشئ' | 'اقتصادي وصناعي';
  color: string;
  rationale: string;
  residential_avg: number | null;
  commercial_avg: number | null;
  admin_avg: number | null;
  industrial_avg: number | null;
  land_avg: number | null;
  rent_res_monthly_150m: number | null;
  confidence: number;
  total_cases: number;
  verified_deals: number;
  indicative_ads: number;
  min_ppm: number | null;
  max_ppm: number | null;
  dispersion_cov_pct: number;
  iaao_cod_pct: number;
  iqr_ratio_pct: number;
  avg_rental_yield_pct: number | null;
  kmeans_cluster_id: number;
  zone_silhouette: number;
  nearest_landmark: string;
  nearest_landmark_m: number;
  composite_homogeneity_score: number;
  homogeneity_grade: string;
  factors: HomogeneityFactorScore[];
  source_citation: string;
}

interface HomogeneousReport {
  methodology: string;
  total_zones: number;
  avg_composite_homogeneity_pct: number;
  avg_iaao_cod_pct: number;
  kmeans_summary: {
    algorithm: string;
    k_clusters: number;
    silhouette_score: number;
    homogeneity_pct: number;
  };
  anomaly_summary: {
    total_scanned: number;
    anomalies_detected: number;
  };
  zones: HomogeneousZoneItem[];
}

interface QuickApartmentValResult {
  id: string;
  result: {
    confidence: { score: number; level: string };
    indicative_summary: {
      price_range: { min: number; mid: number; max: number } | null;
      ppm_range: { min: number; mid: number; max: number } | null;
      rent_range_monthly: { min: number; mid: number; max: number } | null;
      micro_location?: {
        gps_applied: boolean;
        adjustment_pct: number;
        nearest_landmark: string | null;
        nearest_distance_m: number | null;
        note: string;
      };
    };
    avm?: {
      rf_ppm?: number;
      gbdt_ppm?: number;
      model_agreement_pct?: number;
    } | null;
  };
}

interface RealMapBundle {
  center: [number, number];
  zones: GeoFeatureCollection;
  landmarks: Array<{ id: string; name: string; category: string; lng: number; lat: number }>;
  osm_source: string;
  osm_roads: GeoFeatureCollection;
  osm_buildings: GeoFeatureCollection;
  dataset_meta?: {
    total_records: number;
    active_records: number;
    zones_count: number;
    cities_count: number;
    portals: string[];
  };
}

interface RealMapPageProps {
  onProceedToValuation: (loc: ResolvedMapLocation) => void;
}

type BasemapMode = 'streets' | 'dark' | 'satellite' | 'offline';
type MapAnalysisMode = 'apartments' | 'homogeneous';

function buildComparableLinksFc(
  target: { lat: number; lng: number } | null,
  comps: MapApartmentPin[]
) {
  if (!target || comps.length === 0) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: comps.map((c, idx) => ({
      type: 'Feature' as const,
      properties: { rank: idx + 1, distance_m: c.distance_m ?? 0 },
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [target.lng, target.lat],
          [c.lng, c.lat],
        ],
      },
    })),
  };
}

function buildRealMapStyle(
  bundle: RealMapBundle,
  mode: BasemapMode,
  analysisMode: MapAnalysisMode,
  compLinksFc: ReturnType<typeof buildComparableLinksFc>,
  isDark = true
): maplibregl.StyleSpecification {
  const sources: Record<string, maplibregl.SourceSpecification> = {
    zones: { type: 'geojson', data: bundle.zones as never },
    osmBuildings: { type: 'geojson', data: bundle.osm_buildings as never },
    osmRoads: { type: 'geojson', data: bundle.osm_roads as never },
    compLinks: { type: 'geojson', data: compLinksFc as never },
  };

  const bgColor =
    mode === 'streets'
      ? '#e6edf5'
      : mode === 'offline'
        ? isDark
          ? '#091324'
          : '#e8eff7'
        : '#091220';

  const layers: maplibregl.LayerSpecification[] = [
    { id: 'bg', type: 'background', paint: { 'background-color': bgColor } },
  ];

  if (mode === 'streets') {
    sources.esriStreets = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19,
    };
    layers.push({ id: 'streets-tiles', type: 'raster', source: 'esriStreets', paint: { 'raster-opacity': 0.97 } });
  } else if (mode === 'dark') {
    sources.esriDarkBase = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 16,
    };
    sources.esriDarkRef = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 16,
    };
    layers.push(
      { id: 'dark-tiles', type: 'raster', source: 'esriDarkBase', paint: { 'raster-opacity': 0.97 } },
      { id: 'dark-ref', type: 'raster', source: 'esriDarkRef', paint: { 'raster-opacity': 0.92 } }
    );
  } else if (mode === 'satellite') {
    sources.satRaster = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 18,
    };
    sources.satRoads = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 18,
    };
    sources.satLabels = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 18,
    };
    layers.push(
      { id: 'sat-tiles', type: 'raster', source: 'satRaster', paint: { 'raster-opacity': 0.97 } },
      { id: 'sat-roads', type: 'raster', source: 'satRoads', paint: { 'raster-opacity': 0.7 } },
      { id: 'sat-labels', type: 'raster', source: 'satLabels', paint: { 'raster-opacity': 0.92 } }
    );
  } else if (mode === 'offline') {
    layers.push({
      id: 'offline-buildings',
      type: 'fill',
      source: 'osmBuildings',
      paint: {
        'fill-color': isDark ? '#1e3a5f' : '#94a3b8',
        'fill-opacity': isDark ? 0.55 : 0.4,
      },
    });
  }

  const isHomogeneous = analysisMode === 'homogeneous';
  layers.push(
    {
      id: 'zones-fill',
      type: 'fill',
      source: 'zones',
      paint: {
        'fill-color': [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'residential_avg'], 22000],
          21000, '#8b5cf6',
          26000, '#6366f1',
          33000, '#22c55e',
          40000, '#14b8a6',
          52000, '#10b981',
          60000, '#f59e0b',
          68000, '#d97706',
        ],
        'fill-opacity': isHomogeneous ? (mode === 'offline' ? 0.44 : 0.34) : mode === 'offline' ? 0.25 : 0.11,
      },
    },
    {
      id: 'zones-border',
      type: 'line',
      source: 'zones',
      paint: {
        'line-color': isHomogeneous ? '#facc15' : mode === 'satellite' || mode === 'dark' ? '#fbbf24' : '#0f766e',
        'line-width': isHomogeneous ? 3 : 1.8,
        'line-dasharray': isHomogeneous ? [1, 0] : [3, 2],
      },
    },
    {
      id: 'local-corridors',
      type: 'line',
      source: 'osmRoads',
      paint: {
        'line-color': '#f59e0b',
        'line-width': mode === 'offline' ? 3 : 1.3,
        'line-opacity': mode === 'offline' ? 0.85 : 0.32,
      },
    },
    // Live glowing comparable-matching lines connecting clicked apartment -> top nearest verified comparables!
    {
      id: 'comp-links-glow',
      type: 'line',
      source: 'compLinks',
      paint: {
        'line-color': '#38bdf8',
        'line-width': 5.2,
        'line-opacity': 0.28,
      },
    },
    {
      id: 'comp-links-line',
      type: 'line',
      source: 'compLinks',
      paint: {
        'line-color': '#22d3ee',
        'line-width': 2.4,
        'line-dasharray': [3, 2],
        'line-opacity': 0.96,
      },
    }
  );

  return { version: 8, sources, layers };
}

function fmtDist(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(2)} كم`;
  return `${m} متر`;
}

function fmtMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return 'غير متاح';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} مليون ج`;
  return `${Math.round(n).toLocaleString('ar-EG')} ج`;
}

function usagePinColor(usage: string, isAnomaly: boolean): string {
  if (isAnomaly) return '#ef4444';
  if (usage === 'تجاري') return '#f59e0b';
  if (usage === 'إداري') return '#38bdf8';
  if (usage === 'أراضي') return '#a855f7';
  if (usage === 'صناعي') return '#fb7185';
  return '#10b981';
}

export function RealMapPage({ onProceedToValuation }: RealMapPageProps) {
  const { theme } = useTheme();
  const { lang, t, tr, fmtMoney: fmtBiMoney, fmtNum } = useLanguage();
  const isDark = theme === 'dark';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tileErrCountRef = useRef(0);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pinRef = useRef<maplibregl.Marker | null>(null);
  const zoneMarkersRef = useRef<maplibregl.Marker[]>([]);
  const aptMarkersRef = useRef<maplibregl.Marker[]>([]);
  const compMarkersRef = useRef<maplibregl.Marker[]>([]);

  const [bundle, setBundle] = useState<RealMapBundle | null>(null);
  const [basemap, setBasemap] = useState<BasemapMode>(() => (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'satellite'));
  const [autoOfflineNotice, setAutoOfflineNotice] = useState(false);
  const [mapMode, setMapMode] = useState<MapAnalysisMode>('apartments');
  const [usageFilter, setUsageFilter] = useState<string>('الكل');
  const [tierFilter, setTierFilter] = useState<string>('الكل');
  const [mapZoom, setMapZoom] = useState<number>(11.75);
  const [showAllPins, setShowAllPins] = useState<boolean>(false);

  const [apartments, setApartments] = useState<MapApartmentPin[]>([]);
  const [selectedApt, setSelectedApt] = useState<MapApartmentPin | null>(null);
  const [nearbyApts, setNearbyApts] = useState<MapApartmentPin[]>([]);
  const [homReport, setHomReport] = useState<HomogeneousReport | null>(null);
  const [selectedHomZoneId, setSelectedHomZoneId] = useState<string>('nc-narges');

  const [resolved, setResolved] = useState<ResolvedMapLocation | null>(null);
  const [resolving, setResolving] = useState(false);

  // Instant Apartment-Level Evaluator right inside the Map!
  const [unitUsage, setUnitUsage] = useState<'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي'>('سكني');
  const [unitType, setUnitType] = useState('شقة');
  const [unitArea, setUnitArea] = useState(160);
  const [unitFloor, setUnitFloor] = useState(4);
  const [unitRooms, setUnitRooms] = useState(3);
  const [unitFinishing, setUnitFinishing] = useState('تشطيب كامل');
  const [unitView, setUnitView] = useState('إطلالة جزئية');
  const [unitYear, setUnitYear] = useState(2021);
  const [quickValLoading, setQuickValLoading] = useState(false);
  const [quickVal, setQuickVal] = useState<QuickApartmentValResult | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'eval' | 'comps'>('eval');
  const [activeCityJump, setActiveCityJump] = useState<string>('nc');

  const placeGoldenPin = (lat: number, lng: number) => {
    const map = mapRef.current;
    if (!map) return;
    pinRef.current?.remove();
    const el = document.createElement('div');
    el.innerHTML = `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;">
        <div style="width:22px;height:22px;border-radius:999px;background:#f59e0b;border:3px solid #ffffff;box-shadow:0 0 0 8px rgba(245,158,11,0.35);"></div>
      </div>
    `;
    pinRef.current = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
  };

  const resolveCoords = async (lat: number, lng: number, clickedApt?: MapApartmentPin, overrideUsage?: string) => {
    setResolving(true);
    setQuickVal(null);
    const activeUsage = clickedApt?.usage || overrideUsage || unitUsage;
    if (clickedApt) {
      setSelectedApt(clickedApt);
      setUnitUsage(clickedApt.usage);
      setUnitType(clickedApt.property_type);
      setUnitArea(clickedApt.area_m2);
      setUnitFloor(clickedApt.floor);
      setUnitRooms(clickedApt.rooms);
      setUnitFinishing(clickedApt.finishing);
      setUnitView(clickedApt.view_type);
      setUnitYear(clickedApt.year_built);
    } else {
      setSelectedApt(null);
    }

    try {
      const [locData, nearData] = await Promise.all([
        apiFetch<ResolvedMapLocation>(`/api/v1/resolve-location?lat=${lat}&lng=${lng}`),
        apiFetch<{ apartments: MapApartmentPin[] }>(`/api/v1/map-apartments?lat=${lat}&lng=${lng}`),
      ]);
      setResolved(locData);
      setSelectedHomZoneId(locData.zone.id);
      let targetUsage = activeUsage;
      if (!clickedApt && locData.suggested_view) setUnitView(locData.suggested_view);
      if (!clickedApt && locData.zone.id === 'nc-ind') {
        targetUsage = 'صناعي';
        setUnitUsage('صناعي');
        setUnitType('وحدة صناعية');
      }
      // Strictly match comparables by SAME usage (FRA 191 rule: never mix commercial shops with residential apartments!)
      const cleanNear = nearData.apartments.filter((a) => !a.is_anomaly && a.id !== clickedApt?.id);
      const sameUsage = cleanNear.filter((a) => a.usage === targetUsage);
      setNearbyApts((sameUsage.length > 0 ? sameUsage : cleanNear).slice(0, 4));
      placeGoldenPin(lat, lng);
    } finally {
      setResolving(false);
    }
  };

  // Load initial map bundle, individual apartments, and Homogeneous Zones K-Means++ report
  useEffect(() => {
    Promise.all([
      apiFetch<RealMapBundle>('/api/v1/real-map'),
      apiFetch<{ apartments: MapApartmentPin[] }>('/api/v1/map-apartments'),
      apiFetch<HomogeneousReport>('/api/v1/homogeneous-zones'),
    ]).then(([mapData, aptData, homData]) => {
      setBundle(mapData);
      setApartments(aptData.apartments);
      setHomReport(homData);
      resolveCoords(30.0145, 31.4682);
    });
  }, []);

  // Initialize MapLibre map once
  useEffect(() => {
    if (!containerRef.current || !bundle || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildRealMapStyle(bundle, basemap, mapMode, buildComparableLinksFc(resolved, nearbyApts), isDark),
      center: bundle.center,
      zoom: 11.75,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-left');

    map.on('error', () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setBasemap('offline');
        setAutoOfflineNotice(true);
        return;
      }
      tileErrCountRef.current += 1;
      if (tileErrCountRef.current >= 8) {
        tileErrCountRef.current = 0;
        setBasemap('offline');
        setAutoOfflineNotice(true);
      }
    });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);

    map.on('click', (e) => {
      resolveCoords(Number(e.lngLat.lat.toFixed(6)), Number(e.lngLat.lng.toFixed(6)));
    });
    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
    });

    map.getCanvas().style.cursor = 'crosshair';
    mapRef.current = map;

    return () => {
      ro.disconnect();
      zoneMarkersRef.current.forEach((m) => m.remove());
      zoneMarkersRef.current = [];
      aptMarkersRef.current.forEach((m) => m.remove());
      aptMarkersRef.current = [];
      compMarkersRef.current.forEach((m) => m.remove());
      compMarkersRef.current = [];
      pinRef.current?.remove();
      pinRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [bundle]);

  // Update map style on basemap, mapMode, or theme toggle
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !bundle) return;
    tileErrCountRef.current = 0;
    map.setStyle(buildRealMapStyle(bundle, basemap, mapMode, buildComparableLinksFc(resolved, nearbyApts), isDark));
  }, [basemap, mapMode, bundle, isDark]);

  // Live sync comparable-matching dashed geodesic lines whenever user clicks any building on the map!
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const fc = buildComparableLinksFc(mapMode === 'apartments' ? resolved : null, nearbyApts);
    const apply = () => {
      const src = map.getSource('compLinks') as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(fc as never);
    };
    if (map.isStyleLoaded()) apply();
    else map.once('styledata', apply);
  }, [resolved, nearbyApts, mapMode]);

  // Render Smart Clusters (zoomed out) OR Real Building/Compound Anchored Pins (zoomed in) + Highlighted Matched Comparables!
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !bundle) return;

    zoneMarkersRef.current.forEach((m) => m.remove());
    zoneMarkersRef.current = [];
    aptMarkersRef.current.forEach((m) => m.remove());
    aptMarkersRef.current = [];
    compMarkersRef.current.forEach((m) => m.remove());
    compMarkersRef.current = [];

    if (mapMode === 'homogeneous') {
      for (const f of bundle.zones.features) {
        const p = f.properties as Record<string, unknown>;
        const avg = p.residential_avg as number | null;
        const homZone = homReport?.zones.find((z) => z.id === String(p.id));
        if (tierFilter !== 'الكل' && homZone && homZone.tier_group !== tierFilter) continue;
        const isSel = selectedHomZoneId === String(p.id);
        const el = document.createElement('div');
        el.innerHTML = `
          <div style="direction:rtl;font-family:Cairo,sans-serif;background:rgba(9,19,34,${isSel ? '0.97' : '0.88'});border:${isSel ? '2.5px' : '1.5px'} solid ${isSel ? '#facc15' : homZone?.color || '#14b8a6'};color:#f8fafc;padding:3px 8px;border-radius:9px;font-size:10.5px;text-align:center;box-shadow:0 6px 16px rgba(0,0,0,0.45);white-space:nowrap;cursor:pointer;">
            <div style="font-weight:800;">${p.code} · ${p.name}</div>
            <div style="font-size:9.5px;color:${avg ? '#2dd4bf' : '#fbbf24'};font-weight:700;">
              تجانس ${homZone?.composite_homogeneity_score ?? 80}% · COD ${homZone?.iaao_cod_pct ?? 6}%
            </div>
          </div>
        `;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const lat = Number(p.center_lat);
          const lng = Number(p.center_lng);
          setSelectedHomZoneId(String(p.id));
          map.flyTo({ center: [lng, lat], zoom: 13.5, duration: 750 });
          resolveCoords(lat, lng);
        });
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([Number(p.center_lng), Number(p.center_lat)])
          .addTo(map);
        zoneMarkersRef.current.push(marker);
      }
    } else {
      const filteredApts =
        usageFilter === 'الكل' ? apartments : apartments.filter((a) => a.usage === usageFilter);
      const shouldShowClusters = mapZoom < 13.5 && !showAllPins;

      if (shouldShowClusters) {
        // CLEAN SMART CLUSTER VIEW: 16 Zone Evidence Cluster Counters (ZERO scattered random confetti!)
        const countByZone = new Map<string, { total: number; verified: number }>();
        for (const a of filteredApts) {
          const prev = countByZone.get(a.zone_id) || { total: 0, verified: 0 };
          prev.total++;
          if (a.source_type !== 'إعلان مؤشر' && !a.is_anomaly) prev.verified++;
          countByZone.set(a.zone_id, prev);
        }

        for (const f of bundle.zones.features) {
          const p = f.properties as Record<string, unknown>;
          const zId = String(p.id);
          const stats = countByZone.get(zId) || { total: 0, verified: 0 };
          const isSparse = stats.total < 5;
          const isCurrent = resolved?.zone.id === zId;
          const borderCol = isCurrent ? '#facc15' : isSparse ? '#f59e0b' : '#10b981';
          const badgeBg = isSparse ? 'rgba(180,83,9,0.92)' : 'rgba(15,118,110,0.92)';

          const el = document.createElement('div');
          el.title = `اضغط للتكبير وعرض الحالات الموطّنة على عمارات ${p.name}`;
          el.innerHTML = `
            <div style="direction:rtl;font-family:Cairo,sans-serif;display:flex;align-items:center;gap:5px;background:rgba(9,19,34,0.92);border:${isCurrent ? '2px' : '1.5px'} solid ${borderCol};color:#f8fafc;padding:3px 8px 3px 4px;border-radius:999px;font-size:10.5px;box-shadow:0 6px 18px rgba(0,0,0,0.55);white-space:nowrap;cursor:pointer;">
              <span style="min-width:22px;height:22px;padding:0 5px;border-radius:999px;background:${badgeBg};color:#fff;font-weight:900;font-size:10.5px;display:inline-flex;align-items:center;justify-content:center;">${stats.total}</span>
              <span style="font-weight:800;">${p.name}</span>
              ${isSparse ? '<span style="color:#fbbf24;font-size:9px;font-weight:800;">مؤشر بديل</span>' : ''}
            </div>
          `;
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const lat = Number(p.center_lat);
            const lng = Number(p.center_lng);
            map.flyTo({ center: [lng, lat], zoom: 14.2, duration: 750 });
            resolveCoords(lat, lng);
          });
          const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
            .setLngLat([Number(p.center_lng), Number(p.center_lat)])
            .addTo(map);
          zoneMarkersRef.current.push(marker);
        }
      } else {
        // ZOOMED-IN VIEW: show real building/compound anchored reference comparables clearly!
        for (const apt of filteredApts) {
          const isSel = selectedApt?.id === apt.id;
          const isMatchedComp = nearbyApts.some((n) => n.id === apt.id);
          if (isMatchedComp && !isSel) continue; // rendered prominently in compMarkersRef below!
          const color = usagePinColor(apt.usage, apt.is_anomaly);
          const isAd = apt.source_type === 'إعلان مؤشر';
          const el = document.createElement('div');
          el.title = `${apt.title} — ${apt.price_per_m2.toLocaleString('ar-EG')} ج/م² (${apt.source_type})`;
          el.innerHTML = `
            <div style="display:flex;align-items:center;gap:4px;cursor:pointer;transform:${isSel ? 'scale(1.22)' : 'scale(1)'};">
              <div style="width:${isSel ? 18 : 12}px;height:${isSel ? 18 : 12}px;border-radius:999px;background:${isAd ? 'rgba(9,19,34,0.85)' : color};border:${isAd ? '2.5px dashed ' + color : '2px solid #ffffff'};box-shadow:0 2px 8px rgba(0,0,0,0.65);"></div>
              ${
                isSel
                  ? `<div style="direction:rtl;font-family:Cairo,sans-serif;background:rgba(9,19,34,0.96);border:1.5px solid ${color};color:#fff;padding:2px 7px;border-radius:8px;font-size:10px;font-weight:800;white-space:nowrap;">${apt.property_type} ${apt.area_m2}م² · ${apt.price_per_m2.toLocaleString('ar-EG')} ج/م²</div>`
                  : ''
              }
            </div>
          `;
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            map.flyTo({ center: [apt.lng, apt.lat], zoom: Math.max(map.getZoom(), 14.6), duration: 650 });
            resolveCoords(apt.lat, apt.lng, apt);
          });
          const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
            .setLngLat([apt.lng, apt.lat])
            .addTo(map);
          aptMarkersRef.current.push(marker);
        }
      }

      // ALWAYS highlight the Top 4 Nearest Matched Real Comparables connected by cyan geodesic lines!
      const showCompPillText = mapZoom >= 13.4;
      nearbyApts.forEach((comp, idx) => {
        const el = document.createElement('div');
        el.title = `مقارنة #${idx + 1}: ${comp.title} · ${comp.price_per_m2.toLocaleString('ar-EG')} ج/م² (${fmtDist(comp.distance_m ?? 0)})`;
        el.innerHTML = `
          <div style="direction:rtl;font-family:Cairo,sans-serif;display:flex;align-items:center;gap:4px;cursor:pointer;">
            <div style="width:20px;height:20px;border-radius:999px;background:#0891b2;border:2px solid #cffafe;color:#fff;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px rgba(34,211,238,0.85);">${idx + 1}</div>
            ${
              showCompPillText
                ? `<div style="background:rgba(8,51,68,0.95);border:1px solid #22d3ee;color:#ecfeff;padding:1.5px 6px;border-radius:7px;font-size:9.5px;font-weight:800;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.55);">${comp.price_per_m2.toLocaleString('ar-EG')} ج · ${fmtDist(comp.distance_m ?? 0)}</div>`
                : ''
            }
          </div>
        `;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          map.flyTo({ center: [comp.lng, comp.lat], zoom: Math.max(map.getZoom(), 14.8), duration: 650 });
          resolveCoords(comp.lat, comp.lng, comp);
        });
        const m = new maplibregl.Marker({ element: el, anchor: showCompPillText ? 'left' : 'center' })
          .setLngLat([comp.lng, comp.lat])
          .addTo(map);
        compMarkersRef.current.push(m);
      });
    }

    if (resolved && !pinRef.current) {
      placeGoldenPin(resolved.lat, resolved.lng);
    }
  }, [bundle, mapMode, apartments, usageFilter, selectedApt, nearbyApts, resolved, homReport, tierFilter, selectedHomZoneId, mapZoom, showAllPins]);

  const runInstantApartmentValuation = async () => {
    if (!resolved) return;
    setQuickValLoading(true);
    try {
      const res = await apiFetch<QuickApartmentValResult>('/api/v1/valuate', {
        method: 'POST',
        body: JSON.stringify({
          scope: {
            purpose: 'تقييم حكومي استرشادي موحّد على مستوى الوحدة (G2G)',
            intended_users: 'جهة حكومية مستعلمة / مقيّم وزارة المالية',
            basis_of_value: 'القيمة السوقية',
            valuation_date: '2026-12-11',
            currency: 'الجنيه المصري (EGP)',
          },
          property: {
            zone_id: resolved.zone.id,
            city: resolved.zone.city,
            usage: unitUsage,
            property_type: unitType,
            area_m2: Number(unitArea),
            floor: Number(unitFloor),
            rooms: Number(unitRooms),
            finishing: unitFinishing,
            view_type: unitView,
            year_built: Number(unitYear),
            utilities: unitUsage === 'أراضي' ? 'تحت الترفيق' : 'مرافق كاملة ومصعد',
            structural_state: 'جيدة',
            lat: resolved.lat,
            lng: resolved.lng,
          },
        }),
      });
      setQuickVal(res);
    } finally {
      setQuickValLoading(false);
    }
  };

  const openFullWizardWithApartment = () => {
    if (!resolved) return;
    onProceedToValuation({
      ...resolved,
      apartment_prefill: {
        title: selectedApt?.title || `${unitType} ${unitArea} م² — ${resolved.zone.shortName}`,
        usage: unitUsage,
        property_type: unitType,
        area_m2: Number(unitArea),
        floor: Number(unitFloor),
        rooms: Number(unitRooms),
        finishing: unitFinishing,
        view_type: unitView,
        year_built: Number(unitYear),
        utilities: unitUsage === 'أراضي' ? 'تحت الترفيق' : 'مرافق كاملة ومصعد',
        structural_state: 'جيدة',
      },
    });
  };

  const jumpToDistrict = (zoneId: string, lng: number, lat: number) => {
    setSelectedHomZoneId(zoneId);
    mapRef.current?.flyTo({ center: [lng, lat], zoom: 14.1, duration: 800 });
    resolveCoords(lat, lng);
  };

  const jumpToCity = (c: (typeof CITY_JUMPS)[number]) => {
    setActiveCityJump(c.id);
    mapRef.current?.flyTo({ center: [c.lng, c.lat], zoom: c.zoom, duration: 950 });
    resolveCoords(c.lat, c.lng);
  };

  const filteredHomZones = (homReport?.zones || []).filter(
    (z) => tierFilter === 'الكل' || z.tier_group === tierFilter
  );
  const activeHomZone =
    filteredHomZones.find((z) => z.id === selectedHomZoneId) ||
    homReport?.zones.find((z) => z.id === selectedHomZoneId) ||
    homReport?.zones[0];

  return (
    <div className="space-y-4">
      {/* Clean Single-Row Map Control Bar (Zero Clipped Pills, Zero Banner Stacking) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Clean City Dropdown — replaces overflowing 16-button ribbon */}
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
            <select
              aria-label={t('اختر المدينة', 'Select city')}
              value={activeCityJump}
              onChange={(e) => {
                const chosen = CITY_JUMPS.find((c) => c.id === e.target.value);
                if (chosen) jumpToCity(chosen);
              }}
              className="h-9 px-3 rounded-xl text-xs font-bold min-w-[175px] cursor-pointer"
            >
              {CITY_JUMPS.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'en' ? c.labelEn : c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Calm Segmented Mode Switch */}
          <div className="seg-track p-0.5 rounded-xl flex items-center gap-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMapMode('apartments')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                mapMode === 'apartments' ? 'btn-sovereign' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>{t('بالوحدة', 'By Unit')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMapMode('homogeneous');
                if (bundle) mapRef.current?.flyTo({ center: bundle.center, zoom: 11.4, duration: 750 });
              }}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                mapMode === 'homogeneous'
                  ? 'btn-gold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {t('النطاقات', 'Zones')} ({homReport?.total_zones ?? bundle?.dataset_meta?.zones_count ?? 32})
              </span>
            </button>
          </div>
        </div>

        {/* Quiet Single-Line Dataset Summary */}
        {bundle?.dataset_meta && (
          <div className="text-xs text-[var(--text-muted)] font-semibold flex items-center gap-2 tabular-nums">
            <span>
              <strong className="text-[var(--text-main)]">{fmtNum(bundle.dataset_meta.total_records)}</strong>{' '}
              {t('سجل حقيقي', 'records')}
            </span>
            <span>·</span>
            <span>
              <strong className="text-[var(--text-main)]">{bundle.dataset_meta.zones_count}</strong>{' '}
              {t('نطاق', 'zones')}
            </span>
            <span>·</span>
            <span>
              <strong className="text-[var(--text-main)]">{bundle.dataset_meta.cities_count}</strong>{' '}
              {t('مدينة', 'cities')}
            </span>
          </div>
        )}
      </div>

      {/* HERO MAP-FIRST STAGE (8 Cols Map + 4 Cols Serene Inspector) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8">
          <div
            data-dark-frame="true"
            className="relative h-[540px] sm:h-[620px] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#0a0f18]"
          >
            <div ref={containerRef} className="w-full h-full" />

            {/* Clean Minimal Basemap Switcher */}
            <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 max-w-[calc(100%-64px)]">
              <div className="glass-floating p-1 rounded-xl flex items-center gap-0.5 text-[11px]">
                {[
                  { id: 'satellite' as const, label: t('قمر صناعي', 'Satellite'), icon: <Satellite className="w-3 h-3" /> },
                  { id: 'streets' as const, label: t('شوارع', 'Streets'), icon: <Compass className="w-3 h-3" /> },
                  { id: 'dark' as const, label: t('داكن', 'Dark'), icon: <Globe2 className="w-3 h-3" /> },
                  { id: 'offline' as const, label: t('أوفلاين', 'Offline'), icon: <WifiOff className="w-3 h-3" /> },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setAutoOfflineNotice(false);
                      setBasemap(m.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                      basemap === m.id
                        ? 'btn-sovereign'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>

              {autoOfflineNotice && (
                <span className="glass-floating px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-amber-400">
                  {t('أوفلاين تلقائي', 'Offline')}
                </span>
              )}
            </div>

            {/* Clean Minimal Bottom Usage Filter */}
            <div className="absolute bottom-3 right-3 left-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="glass-floating p-1 rounded-xl flex items-center gap-0.5 text-[11px] pointer-events-auto overflow-x-auto no-scrollbar max-w-full">
                {mapMode === 'apartments'
                  ? ['الكل', 'سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي'].map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setUsageFilter(u)}
                        className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition whitespace-nowrap ${
                          usageFilter === u
                            ? 'btn-sovereign'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        {tr(u)}
                      </button>
                    ))
                  : ['الكل', 'فاخر وقمة', 'متميز ومكتمل', 'متوازن وناشئ', 'اقتصادي وصناعي'].map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setTierFilter(tier)}
                        className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition whitespace-nowrap ${
                          tierFilter === tier
                            ? 'btn-gold'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        {tier === 'الكل'
                          ? t('الكل', 'All')
                          : tier === 'فاخر وقمة'
                            ? t('فاخر', 'Prime')
                            : tier === 'متميز ومكتمل'
                              ? t('مكتمل', 'Established')
                              : tier === 'متوازن وناشئ'
                                ? t('ناشئ', 'Emerging')
                                : t('اقتصادي', 'Economic')}
                      </button>
                    ))}
              </div>

              {mapMode === 'apartments' && (
                <button
                  type="button"
                  onClick={() => setShowAllPins((v) => !v)}
                  className="glass-floating px-3 py-1.5 rounded-xl text-[11px] text-[var(--text-main)] hover:text-emerald-400 font-bold pointer-events-auto cursor-pointer whitespace-nowrap transition-colors"
                >
                  {showAllPins ? t('عرض التجمعات', 'Clusters') : t('عرض النقاط', 'Pins')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ================= SERENE DOCKED INSPECTOR (4 COLS) ================= */}
        <div className="xl:col-span-4 space-y-3 text-xs">
          {mapMode === 'apartments' ? (
            resolved ? (
              <div className="surface-card rounded-2xl p-5 space-y-4 anim-stage-enter">
                {/* Clean Location Header + Confidence Ring */}
                <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-emerald-400 truncate">
                      {selectedApt
                        ? `${tr(selectedApt.source_type)} · ${selectedApt.id}`
                        : `${tr(resolved.zone.city)} · ${tr(resolved.zone.shortName)}`}
                    </div>
                    <h2 className="text-[15px] font-extrabold mt-0.5 leading-snug text-[var(--text-main)] m-0">
                      {selectedApt
                        ? tr(selectedApt.title)
                        : t(`وحدة في ${resolved.zone.shortName}`, `Unit in ${tr(resolved.zone.shortName)}`)}
                    </h2>
                    <div className="text-[11px] text-[var(--text-muted)] font-mono mt-1 bidi-ltr">
                      {resolving ? '...' : `${resolved.lat.toFixed(4)}° N, ${resolved.lng.toFixed(4)}° E`}
                    </div>
                  </div>
                  <ConfidenceRing score={resolved.zone.confidence} size={56} strokeWidth={4.5} label={t('ثقة', 'Conf')} />
                </div>

                {/* Clean 2-Tab Switcher */}
                <div className="seg-track p-0.5 rounded-xl grid grid-cols-2 gap-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setInspectorTab('eval')}
                    className={`py-1.5 rounded-lg font-bold cursor-pointer transition ${
                      inspectorTab === 'eval'
                        ? 'btn-sovereign'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {t('تقييم فوري', 'Quick Valuation')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('comps')}
                    className={`py-1.5 rounded-lg font-bold cursor-pointer transition ${
                      inspectorTab === 'comps'
                        ? 'btn-sovereign'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {t('أقرب المقارنات', 'Comps')} ({nearbyApts.length})
                  </button>
                </div>

                {inspectorTab === 'eval' ? (
                  <div className="space-y-4 anim-stage-enter">
                    {(() => {
                      const zoneCasesCount = apartments.filter(
                        (a) => a.zone_id === resolved.zone.id && !a.is_anomaly
                      ).length;
                      if (zoneCasesCount >= 5) return null;
                      return (
                        <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 text-[11px] leading-relaxed flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            {t(
                              `بيانات محدودة (${zoneCasesCount} حالات) — يُفعّل التوسّع للمناطق المتجانسة مع خفض الثقة.`,
                              `Sparse data (${zoneCasesCount} cases) — homogeneous expansion applied with lower confidence.`
                            )}
                          </span>
                        </div>
                      );
                    })()}

                    {selectedApt && (
                      <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                        <span className="text-xs text-[var(--text-muted)] font-semibold">
                          {t('سعر الوحدة المرجعي', 'Reference Price/m²')}
                        </span>
                        <span className="text-sm font-extrabold text-emerald-400 tabular-nums">
                          {fmtNum(selectedApt.price_per_m2)} {t('ج/م²', 'EGP/m²')}
                        </span>
                      </div>
                    )}

                    {/* Clean 2x3 Specs Grid */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] font-semibold mb-1">
                          {t('الاستخدام', 'Asset Type')}
                        </label>
                        <select
                          value={unitUsage}
                          onChange={(e) => {
                            const u = e.target.value as typeof unitUsage;
                            setUnitUsage(u);
                            setUnitType(
                              u === 'تجاري'
                                ? 'محل تجاري'
                                : u === 'إداري'
                                  ? 'مكتب إداري'
                                  : u === 'أراضي'
                                    ? 'أرض فضاء'
                                    : u === 'صناعي'
                                      ? 'مصنع مجهز'
                                      : u === 'فندقي'
                                        ? 'وحدة فندقية مخدومة'
                                        : 'شقة'
                            );
                            if (resolved) resolveCoords(resolved.lat, resolved.lng, undefined, u);
                          }}
                          className="w-full h-9 px-2.5 rounded-xl text-xs font-semibold"
                        >
                          <option value="سكني">{tr('سكني')}</option>
                          <option value="تجاري">{tr('تجاري')}</option>
                          <option value="إداري">{tr('إداري')}</option>
                          <option value="صناعي">{tr('صناعي')}</option>
                          <option value="فندقي">{tr('فندقي')}</option>
                          <option value="أراضي">{tr('أراضي')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] font-semibold mb-1">
                          {t('المساحة (م²)', 'Area (m²)')}
                        </label>
                        <input
                          type="number"
                          min={30}
                          max={2000}
                          value={unitArea}
                          onChange={(e) => setUnitArea(Number(e.target.value))}
                          className="w-full h-9 px-2.5 rounded-xl text-xs font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] font-semibold mb-1">
                          {t('التشطيب', 'Finishing')}
                        </label>
                        <select
                          value={unitFinishing}
                          onChange={(e) => setUnitFinishing(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-xl text-xs font-semibold"
                        >
                          <option value="سوبر لوكس">{tr('سوبر لوكس')}</option>
                          <option value="تشطيب كامل">{tr('تشطيب كامل')}</option>
                          <option value="نصف تشطيب">{tr('نصف تشطيب')}</option>
                          <option value="طوب أحمر / محارة">{tr('طوب أحمر / محارة')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] font-semibold mb-1">
                          {t('الإطلالة', 'View')}
                        </label>
                        <select
                          value={unitView}
                          onChange={(e) => setUnitView(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-xl text-xs font-semibold"
                        >
                          <option value="إطلالة كاملة على حديقة/محور">{t('إطلالة كاملة', 'Full Park View')}</option>
                          <option value="إطلالة جزئية">{tr('إطلالة جزئية')}</option>
                          <option value="شارع رئيسي">{tr('شارع رئيسي')}</option>
                          <option value="خلفي / منور">{tr('خلفي / منور')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] font-semibold mb-1">
                          {t('الدور', 'Floor')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={25}
                          value={unitFloor}
                          onChange={(e) => setUnitFloor(Number(e.target.value))}
                          className="w-full h-9 px-2.5 rounded-xl text-xs font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] font-semibold mb-1">
                          {t('سنة البناء', 'Year Built')}
                        </label>
                        <input
                          type="number"
                          min={1990}
                          max={2026}
                          value={unitYear}
                          onChange={(e) => setUnitYear(Number(e.target.value))}
                          className="w-full h-9 px-2.5 rounded-xl text-xs font-semibold"
                        />
                      </div>
                    </div>

                    {/* Focused Action Buttons */}
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        disabled={quickValLoading}
                        onClick={runInstantApartmentValuation}
                        className="w-full h-10 px-4 rounded-xl btn-sovereign font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <BrainCircuit className="w-4 h-4" />
                        <span>
                          {quickValLoading
                            ? t('جاري التقدير...', 'Evaluating...')
                            : t('تقييم فوري للوحدة', 'Evaluate Unit')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={openFullWizardWithApartment}
                        className="w-full h-9 px-4 rounded-xl elevated-box hover:border-emerald-500/40 font-bold text-[var(--text-secondary)] hover:text-[var(--text-main)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>{t('فتح التقرير الرسمي الكامل (18 بندًا)', 'Open Full 18-Item Report')}</span>
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Clean Uncluttered Instant Valuation Output */}
                    {quickVal && (
                      <div className="anim-stage-enter pt-3.5 border-t border-[var(--border-subtle)] space-y-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-[var(--text-muted)]">
                            {t('النتيجة الاسترشادية (P10–P90)', 'Indicative Range (P10–P90)')}
                          </span>
                          <span className="text-emerald-400 font-bold">
                            {t('توافق', 'Agreement')} {quickVal.result.avm?.model_agreement_pct ?? 95}%
                          </span>
                        </div>

                        {quickVal.result.indicative_summary.price_range ? (
                          <div className="space-y-2.5">
                            <div>
                              <div className="text-[11px] text-[var(--text-muted)]">{t('القيمة السوقية', 'Market Value')}</div>
                              <div className="text-lg font-extrabold text-emerald-400 tabular-nums mt-0.5">
                                {fmtBiMoney(quickVal.result.indicative_summary.price_range.min)} –{' '}
                                {fmtBiMoney(quickVal.result.indicative_summary.price_range.max)}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                {fmtNum(quickVal.result.indicative_summary.ppm_range?.min)} –{' '}
                                {fmtNum(quickVal.result.indicative_summary.ppm_range?.max)} {t('ج/م²', 'EGP/m²')}
                              </div>
                            </div>
                            {quickVal.result.indicative_summary.rent_range_monthly && (
                              <div className="pt-2.5 border-t border-[var(--border-subtle)]">
                                <div className="text-[11px] text-[var(--text-muted)]">
                                  {t('القيمة الإيجارية السنوية', 'Annual Rental Value')}
                                </div>
                                <div className="text-base font-extrabold text-amber-400 tabular-nums mt-0.5">
                                  {fmtBiMoney(quickVal.result.indicative_summary.rent_range_monthly.min * 12)} –{' '}
                                  {fmtBiMoney(quickVal.result.indicative_summary.rent_range_monthly.max * 12)} / {t('سنة', 'yr')}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                  ({fmtNum(quickVal.result.indicative_summary.rent_range_monthly.min)} –{' '}
                                  {fmtNum(quickVal.result.indicative_summary.rent_range_monthly.max)} {t('ج/شهر', 'EGP/mo')})
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-amber-400 font-bold">
                            {t('بيانات غير كافية — يوصى بمعاينة ميدانية', 'Insufficient data — field inspection recommended')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Tab 2: Clean Documented Comparables List */
                  <div className="divide-y divide-[var(--border-subtle)] anim-stage-enter max-h-[420px] overflow-y-auto">
                    {nearbyApts.map((a, idx) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          mapRef.current?.flyTo({ center: [a.lng, a.lat], zoom: 14.8, duration: 600 });
                          resolveCoords(a.lat, a.lng, a);
                          setInspectorTab('eval');
                        }}
                        className="w-full text-right py-3 px-1 hover:bg-[var(--bg-elevated)] rounded-lg flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-[var(--accent-primary-soft)] text-emerald-400 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold leading-snug text-xs truncate">{tr(a.title)}</div>
                            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                              {a.floor === 0 ? t('أرضي', 'GF') : t(`دور ${a.floor}`, `Fl ${a.floor}`)} · {tr(a.finishing)}
                            </div>
                          </div>
                        </div>
                        <div className="text-left shrink-0">
                          <div className="font-extrabold text-emerald-400 tabular-nums">
                            {fmtNum(a.price_per_m2)} {t('ج/م²', 'EGP/m²')}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {fmtDist(a.distance_m ?? 0)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="surface-card rounded-2xl p-8 text-center text-[var(--text-muted)]">
                {t('جاري تحميل الخريطة الوطنية...', 'Loading Egypt National Price Map...')}
              </div>
            )
          ) : (
            /* ================= MODE 2: 16 HOMOGENEOUS ZONES + 8 SCIENTIFIC FACTORS ================= */
            <div className="space-y-3.5">
              {/* Executive 8-Factor Homogeneity Summary */}
              {homReport && (
                <div className="surface-card rounded-2xl p-4 border-amber-500/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-extrabold text-sm text-amber-400 flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      <span>
                        قياس التجانس العلمي بـ 8 عوامل (<span className="bidi-ltr">IAAO + K-Means++</span>)
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-bold text-[10px]">
                      {homReport.total_zones} منطقة متجانسة
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="elevated-box rounded-xl p-2">
                      <div className="text-[9.5px] text-[var(--text-muted)]">متوسط التجانس</div>
                      <div className="text-sm font-extrabold text-emerald-400">{homReport.avg_composite_homogeneity_pct}%</div>
                    </div>
                    <div className="elevated-box rounded-xl p-2">
                      <div className="text-[9.5px] text-[var(--text-muted)]">معامل IAAO COD</div>
                      <div className="text-sm font-extrabold text-teal-400">{homReport.avg_iaao_cod_pct}%</div>
                    </div>
                    <div className="elevated-box rounded-xl p-2">
                      <div className="text-[9.5px] text-[var(--text-muted)]">Silhouette</div>
                      <div className="text-sm font-extrabold text-sky-400 font-mono">
                        {homReport.kmeans_summary.silhouette_score}
                      </div>
                    </div>
                    <div className="elevated-box rounded-xl p-2">
                      <div className="text-[9.5px] text-[var(--text-muted)]">شاذ (IF)</div>
                      <div className="text-sm font-extrabold text-amber-400">
                        <span className="bidi-num">
                          {homReport.anomaly_summary.anomalies_detected} / {homReport.anomaly_summary.total_scanned}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Selected Zone 8-Factor Scientific Breakdown Card */}
              {activeHomZone && (
                <div className="surface-card rounded-2xl p-4 border-teal-500/40 space-y-3">
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                    <div>
                      <span className="text-[10px] font-bold text-amber-400">
                        {activeHomZone.code} · {activeHomZone.tier}
                      </span>
                      <h2 className="text-base font-extrabold mt-0.5">{activeHomZone.shortName}</h2>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-extrabold text-xs">
                        تجانس {activeHomZone.composite_homogeneity_score}%
                      </div>
                      <div className="text-[9.5px] text-[var(--text-muted)] mt-0.5 text-center">{activeHomZone.homogeneity_grade}</div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl elevated-box text-[11px] leading-relaxed">
                    <strong className="text-teal-400">مبرر التجانس الجغرافي والاقتصادي: </strong>
                    {activeHomZone.rationale}
                  </div>

                  {/* Quick Key Metrics */}
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="elevated-box rounded-xl p-2">
                      <div className="text-[9.5px] text-[var(--text-muted)]">IAAO COD</div>
                      <div
                        className={`text-xs font-extrabold bidi-num ${
                          activeHomZone.iaao_cod_pct > 15 ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        {activeHomZone.iaao_cod_pct}%
                      </div>
                    </div>
                    <div className="elevated-box rounded-xl p-2">
                      <div className="text-[9.5px] text-[var(--text-muted)]">تشتت CoV</div>
                      <div className="text-xs font-extrabold text-teal-400">{activeHomZone.dispersion_cov_pct}%</div>
                    </div>
                    <div className="elevated-box rounded-xl p-2">
                      <div className="text-[9.5px] text-[var(--text-muted)]">عائد الإيجار</div>
                      <div className="text-xs font-extrabold text-sky-400">
                        {activeHomZone.avg_rental_yield_pct ? `${activeHomZone.avg_rental_yield_pct}%` : '—'}
                      </div>
                    </div>
                    <div className="elevated-box rounded-xl p-2">
                      <div className="text-[9.5px] text-[var(--text-muted)]">الثقة</div>
                      <div className={`text-xs font-extrabold ${activeHomZone.confidence >= 75 ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {activeHomZone.confidence}%
                      </div>
                    </div>
                  </div>

                  {/* ALL 8 SCIENTIFIC HOMOGENEITY FACTORS BARS */}
                  <div className="space-y-2 pt-1 max-h-[305px] overflow-y-auto pl-1">
                    <div className="font-extrabold text-[11px] text-teal-400">
                      تفكيك عوامل قياس التجانس الثمانية (الوزن الإجمالي 100%):
                    </div>
                    {(activeHomZone.factors || []).map((f) => {
                      const barColor =
                        f.score_pct >= 82
                          ? 'bg-emerald-500'
                          : f.score_pct >= 68
                            ? 'bg-teal-500'
                            : f.score_pct >= 52
                              ? 'bg-amber-500'
                              : 'bg-red-500';
                      const badgeCls =
                        f.score_pct >= 82
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : f.score_pct >= 68
                            ? 'bg-teal-500/15 text-teal-400'
                            : f.score_pct >= 52
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-red-500/15 text-red-400';
                      return (
                        <div key={f.key} className="p-2.5 rounded-xl elevated-box space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[11px]">{f.label}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[9.5px] text-[var(--text-muted)]">وزن {f.weight_pct}%</span>
                              <span className={`px-1.5 py-0.5 rounded font-extrabold text-[10px] ${badgeCls}`}>
                                {f.score_pct}% · {f.status}
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-500/20 overflow-hidden">
                            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${f.score_pct}%` }} />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--text-muted)]">
                            <span className="font-mono text-amber-300 font-bold">{f.raw_metric}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMapMode('apartments');
                      mapRef.current?.flyTo({ center: activeHomZone.center, zoom: 14.3, duration: 700 });
                    }}
                    className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Home className="w-4 h-4" />
                    <span>عرض وتقييم الشقق داخل «{activeHomZone.shortName}»</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Clean Unified Hairline KPI Strip Below the Map */}
      <div className="surface-card rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-[var(--border-subtle)] text-xs">
        <div className="p-4 space-y-1">
          <div className="text-[11px] text-[var(--text-muted)] font-semibold">
            {t('متوسط النطاق المحدد', 'Selected Zone Avg')}
          </div>
          <div className="text-lg font-extrabold text-[var(--text-main)]">
            {resolved?.live_zone?.residential_avg || resolved?.zone.residential_avg ? (
              <>
                <AnimatedNumber
                  value={Math.round(resolved?.live_zone?.residential_avg ?? resolved?.zone.residential_avg ?? 0)}
                />{' '}
                <span className="text-xs font-semibold text-[var(--text-muted)]">{t('ج/م²', 'EGP/m²')}</span>
              </>
            ) : (
              t('صناعي', 'Industrial')
            )}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] truncate">
            {tr(resolved?.zone.shortName || 'حي النرجس')} · {tr(resolved?.zone.city || 'القاهرة الجديدة')}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] text-[var(--text-muted)] font-semibold">
            {t('السجلات النشطة', 'Active Clean Records')}
          </div>
          <div className="text-lg font-extrabold text-emerald-400">
            <AnimatedNumber value={bundle?.dataset_meta?.active_records ?? apartments.length} />
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {t('من واقع 28,884 سجل سوقي حقيقي', 'Out of 28,884 real market records')}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] text-[var(--text-muted)] font-semibold">
            {t('النطاقات المتجانسة', 'Homogeneous Zones')}
          </div>
          <div className="text-lg font-extrabold text-[var(--text-main)]">
            <AnimatedNumber value={homReport?.total_zones ?? bundle?.dataset_meta?.zones_count ?? 32} />
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {t('تجانس علمي', 'Homogeneity')}{' '}
            <span className="bidi-num font-bold">{homReport?.avg_composite_homogeneity_pct ?? 84}%</span>
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] text-[var(--text-muted)] font-semibold">
            {t('معامل التشتت IAAO COD', 'IAAO Dispersion COD')}
          </div>
          <div className="text-lg font-extrabold text-emerald-400 bidi-ltr">
            {homReport?.avg_iaao_cod_pct ?? 11.4}%
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {t('المعيار الدولي ≤ 15%', 'IAAO Standard ≤ 15%')}
          </div>
        </div>
      </div>

      {/* FULL 32-ZONE HOMOGENEITY COMPARISON MATRIX (Visible in Homogeneous Mode!) */}
      {mapMode === 'homogeneous' && homReport && (
        <div className="surface-card rounded-2xl p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-extrabold text-sm text-teal-400 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {t(
                    `مصفوفة مقارنة المناطق المتجانسة الـ ${filteredHomZones.length} (اضغط على أي حي للانتقال وفحص العوامل الـ 8)`,
                    `${filteredHomZones.length} Homogeneous Zones Scientific Matrix (Click any zone to inspect 8 factors)`
                  )}
                </span>
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">{homReport.methodology}</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-2 px-2">{t('المنطقة المتجانسة', 'Homogeneous Zone')}</th>
                  <th className="py-2 px-2">{t('الشريحة', 'Tier')}</th>
                  <th className="py-2 px-2">{t('متوسط السكني', 'Res. Avg')}</th>
                  <th className="py-2 px-2">IAAO COD</th>
                  <th className="py-2 px-2">{t('تشتت CoV', 'CoV')}</th>
                  <th className="py-2 px-2">IQR</th>
                  <th className="py-2 px-2">Silhouette</th>
                  <th className="py-2 px-2">{t('عائد الإيجار', 'Rent Yield')}</th>
                  <th className="py-2 px-2">{t('الصفقات', 'Cases')}</th>
                  <th className="py-2 px-2">{t('التجانس الكلي (8 عوامل)', 'Composite Score')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredHomZones.map((z) => {
                  const active = z.id === selectedHomZoneId;
                  return (
                    <tr
                      key={z.id}
                      onClick={() => jumpToDistrict(z.id, z.center[0], z.center[1])}
                      className={`cursor-pointer transition ${
                        active ? 'bg-teal-500/15' : 'hover:bg-slate-500/10'
                      }`}
                    >
                      <td className="py-2 px-2 font-extrabold whitespace-nowrap">
                        <span className="inline-block w-2.5 h-2.5 rounded-full ml-1.5" style={{ background: z.color }} />
                        {z.code} · {z.shortName}
                      </td>
                      <td className="py-2 px-2 text-[var(--text-muted)]">{z.tier_group}</td>
                      <td className="py-2 px-2 font-extrabold text-teal-400 tabular-nums">
                        {z.residential_avg ? `${z.residential_avg.toLocaleString('ar-EG')} ج` : 'صناعي فقط'}
                      </td>
                      <td className="py-2 px-2 font-bold text-emerald-400 tabular-nums">{z.iaao_cod_pct}%</td>
                      <td className="py-2 px-2 tabular-nums">{z.dispersion_cov_pct}%</td>
                      <td className="py-2 px-2 tabular-nums">{z.iqr_ratio_pct}%</td>
                      <td className="py-2 px-2 font-mono text-sky-400">{z.zone_silhouette}</td>
                      <td className="py-2 px-2 tabular-nums">{z.avg_rental_yield_pct ? `${z.avg_rental_yield_pct}%` : '—'}</td>
                      <td className="py-2 px-2 tabular-nums">{z.verified_deals} / {z.total_cases}</td>
                      <td className="py-2 px-2">
                        <span
                          className={`px-2 py-0.5 rounded-lg font-extrabold ${
                            z.composite_homogeneity_score >= 82
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : z.composite_homogeneity_score >= 70
                                ? 'bg-teal-500/15 text-teal-400'
                                : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {z.composite_homogeneity_score}% · {z.homogeneity_grade}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
