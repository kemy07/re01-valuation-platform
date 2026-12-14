import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Compass, Eye, Globe2, RotateCw, Satellite, WifiOff } from 'lucide-react';

export type InterventionType = 'school' | 'university' | 'transit' | 'park' | 'mall' | 'tower';

export interface RealDistrictBuilding {
  id: string;
  osm_id: number;
  sector: string;
  zone_id: string;
  zone_code?: string;
  zone_name?: string;
  nearest_landmark?: string;
  nearest_landmark_m?: number;
  name: string;
  usage: 'سكني' | 'تجاري' | 'إداري' | 'فندقي' | 'فيلا' | 'خدمي';
  is_civic?: boolean;
  floors: number;
  base_floors: number;
  footprint_m2: number;
  unit_area_m2: number;
  base_ppm: number;
  center: [number, number]; // [lng, lat]
  ring: Array<[number, number]>;
}

export interface SightlineRayGeo {
  from: [number, number];
  to: [number, number];
  angleDeg: number;
  blockedFloors: number;
}

export interface RealPlacedIntervention {
  id: string;
  type: InterventionType;
  label: string;
  lng: number;
  lat: number;
  floors?: number;
}

export interface BuildingImpactInfo {
  building_id: string;
  name: string;
  delta_pct: number;
  new_ppm: number;
  delta_unit_egp: number;
  blocked_floors: number;
  total_floors: number;
}

interface RealRoadItem {
  name: string | null;
  highway: string;
  coords: Array<[number, number]>;
}

interface RealDistrict3DMapProps {
  center: [number, number];
  buildings: RealDistrictBuilding[];
  roads: RealRoadItem[];
  zonePolygons?: unknown;
  sightlineRays?: SightlineRayGeo[];
  interventions: RealPlacedIntervention[];
  impactsById: Record<string, BuildingImpactInfo>;
  selectedBuildingId: string | null;
  armedAsset: InterventionType | null;
  movingInterventionId?: string | null;
  onSelectBuilding: (id: string) => void;
  onPlaceIntervention: (type: InterventionType, lng: number, lat: number) => void;
  onMoveIntervention: (id: string, lng: number, lat: number) => void;
  onSelectIntervention: (id: string | null) => void;
}

type Map3DBasemap = 'satellite' | 'streets' | 'dark' | 'offline';

const INTERVENTION_STYLE: Record<
  InterventionType,
  { color: string; ringColor: string; heightM: number; halfWidthM: number; halfDepthM: number; emoji: string }
> = {
  school: { color: '#38bdf8', ringColor: '#38bdf8', heightM: 16, halfWidthM: 32, halfDepthM: 22, emoji: '🏫' },
  university: { color: '#f59e0b', ringColor: '#f59e0b', heightM: 24, halfWidthM: 46, halfDepthM: 32, emoji: '🎓' },
  tower: { color: '#14b8a6', ringColor: '#ef4444', heightM: 58, halfWidthM: 22, halfDepthM: 22, emoji: '🏢' },
  transit: { color: '#06b6d4', ringColor: '#06b6d4', heightM: 14, halfWidthM: 40, halfDepthM: 14, emoji: '🚝' },
  mall: { color: '#a855f7', ringColor: '#a855f7', heightM: 22, halfWidthM: 44, halfDepthM: 28, emoji: '🛍️' },
  park: { color: '#22c55e', ringColor: '#22c55e', heightM: 3.5, halfWidthM: 48, halfDepthM: 38, emoji: '🌳' },
};

function makeGeoRect(lng: number, lat: number, halfWM: number, halfDM: number): Array<[number, number]> {
  const dLat = halfDM / 111320;
  const dLng = halfWM / (111320 * Math.cos((lat * Math.PI) / 180));
  return [
    [lng - dLng, lat - dLat],
    [lng + dLng, lat - dLat],
    [lng + dLng, lat + dLat],
    [lng - dLng, lat + dLat],
    [lng - dLng, lat - dLat],
  ];
}

function makeGeoCircle(lng: number, lat: number, radiusM: number, steps = 40): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    coords.push([lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat]);
  }
  return coords;
}

const VILLA_PALETTE = ['#e8dcc6', '#dfd0b5', '#e4d4be', '#d8c7ab'];
const APT_PALETTE = ['#d9d4cb', '#cfd5dc', '#dfd8cc', '#c8d2dc', '#d5cdc0'];

function getBuildingColor(
  b: RealDistrictBuilding,
  impact: BuildingImpactInfo | undefined,
  isSelected: boolean
): string {
  if (isSelected) return '#f59e0b';
  if (b.is_civic || b.usage === 'خدمي') return '#6366f1';
  if (impact) {
    if (impact.blocked_floors > 0 && impact.delta_pct < 0) return '#ef4444';
    if (impact.delta_pct <= -1.0) return '#f97316';
    if (impact.delta_pct >= 6.0) return '#10b981';
    if (impact.delta_pct >= 1.5) return '#14b8a6';
  }
  if (b.floors > b.base_floors) return '#38bdf8';
  if (b.usage === 'تجاري') return '#d97706';
  if (b.usage === 'إداري') return '#0284c7';
  if (b.usage === 'فندقي') return '#8b5cf6';
  if (b.usage === 'فيلا') return VILLA_PALETTE[b.osm_id % VILLA_PALETTE.length];
  return APT_PALETTE[b.osm_id % APT_PALETTE.length];
}

function buildBuildingsGeoJson(
  buildings: RealDistrictBuilding[],
  impactsById: Record<string, BuildingImpactInfo>,
  selectedBuildingId: string | null
) {
  return {
    type: 'FeatureCollection' as const,
    features: buildings.map((b) => {
      const imp = impactsById[b.id];
      const isSelected = b.id === selectedBuildingId;
      return {
        type: 'Feature' as const,
        id: b.osm_id,
        properties: {
          id: b.id,
          name: b.name,
          usage: b.usage,
          floors: b.floors,
          height: Math.max(7, b.floors * 3.5),
          color: getBuildingColor(b, imp, isSelected),
          delta_pct: imp?.delta_pct ?? 0,
        },
        geometry: {
          type: 'Polygon' as const,
          coordinates: [b.ring],
        },
      };
    }),
  };
}

function buildInterventionsGeoJson(interventions: RealPlacedIntervention[]) {
  const structures = interventions.map((inv) => {
    const st = INTERVENTION_STYLE[inv.type];
    const h = inv.type === 'tower' ? (inv.floors || 16) * 3.6 : st.heightM;
    return {
      type: 'Feature' as const,
      properties: {
        id: inv.id,
        label: inv.label,
        color: st.color,
        height: h,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [makeGeoRect(inv.lng, inv.lat, st.halfWidthM, st.halfDepthM)],
      },
    };
  });

  const rings: Array<{
    type: 'Feature';
    properties: { color: string; opacity: number; radius_label: string };
    geometry: { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
  }> = [];

  for (const inv of interventions) {
    const st = INTERVENTION_STYLE[inv.type];
    rings.push(
      {
        type: 'Feature',
        properties: { color: st.ringColor, opacity: 0.22, radius_label: '200م' },
        geometry: { type: 'Polygon', coordinates: [makeGeoCircle(inv.lng, inv.lat, 200)] },
      },
      {
        type: 'Feature',
        properties: { color: st.ringColor, opacity: 0.11, radius_label: '500م' },
        geometry: { type: 'Polygon', coordinates: [makeGeoCircle(inv.lng, inv.lat, 500)] },
      },
      {
        type: 'Feature',
        properties: { color: st.ringColor, opacity: 0.05, radius_label: '1000م' },
        geometry: { type: 'Polygon', coordinates: [makeGeoCircle(inv.lng, inv.lat, 1000)] },
      }
    );
  }

  return {
    structures: { type: 'FeatureCollection' as const, features: structures },
    rings: { type: 'FeatureCollection' as const, features: rings },
  };
}

function buildRoadsGeoJson(roads: RealRoadItem[]) {
  return {
    type: 'FeatureCollection' as const,
    features: roads.map((r) => ({
      type: 'Feature' as const,
      properties: { name: r.name || '', highway: r.highway },
      geometry: { type: 'LineString' as const, coordinates: r.coords },
    })),
  };
}

function buildRaysGeoJson(rays: SightlineRayGeo[]) {
  return {
    type: 'FeatureCollection' as const,
    features: rays.map((r) => ({
      type: 'Feature' as const,
      properties: { angle: r.angleDeg, blocked: r.blockedFloors },
      geometry: { type: 'LineString' as const, coordinates: [r.from, r.to] },
    })),
  };
}

function build3DStyle(
  basemap: Map3DBasemap,
  buildingsFc: ReturnType<typeof buildBuildingsGeoJson>,
  interventionsFc: ReturnType<typeof buildInterventionsGeoJson>,
  roadsFc: ReturnType<typeof buildRoadsGeoJson>,
  raysFc: ReturnType<typeof buildRaysGeoJson>,
  zonePolygons?: unknown
): maplibregl.StyleSpecification {
  const emptyFc = { type: 'FeatureCollection', features: [] };
  const sources: Record<string, maplibregl.SourceSpecification> = {
    realBuildings: { type: 'geojson', data: buildingsFc as never },
    invStructures: { type: 'geojson', data: interventionsFc.structures as never },
    invRings: { type: 'geojson', data: interventionsFc.rings as never },
    realRoads: { type: 'geojson', data: roadsFc as never },
    sightRays: { type: 'geojson', data: raysFc as never },
    zoneBorders: { type: 'geojson', data: (zonePolygons || emptyFc) as never },
  };

  const layers: maplibregl.LayerSpecification[] = [
    { id: 'bg', type: 'background', paint: { 'background-color': basemap === 'streets' ? '#dce6f2' : '#091220' } },
  ];

  if (basemap === 'satellite') {
    sources.sat = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 18,
    };
    sources.satRef = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 18,
    };
    layers.push(
      { id: 'sat-base', type: 'raster', source: 'sat', paint: { 'raster-opacity': 0.98 } },
      { id: 'sat-ref', type: 'raster', source: 'satRef', paint: { 'raster-opacity': 0.85 } }
    );
  } else if (basemap === 'streets') {
    sources.streets = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19,
    };
    layers.push({ id: 'streets-base', type: 'raster', source: 'streets', paint: { 'raster-opacity': 0.97 } });
  } else if (basemap === 'dark') {
    sources.dark = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 16,
    };
    layers.push({ id: 'dark-base', type: 'raster', source: 'dark', paint: { 'raster-opacity': 0.97 } });
  }

  // Subtle Homogeneous Zone Boundary Overlay on the real 3D Satellite terrain
  layers.push({
    id: 'hom-zone-border-3d',
    type: 'line',
    source: 'zoneBorders',
    paint: {
      'line-color': '#fbbf24',
      'line-width': 2.2,
      'line-dasharray': [4, 3],
      'line-opacity': 0.72,
    },
  });

  // Real local streets (prominent in Offline mode, subtle guideline on Satellite)
  layers.push({
    id: 'real-roads-line',
    type: 'line',
    source: 'realRoads',
    paint: {
      'line-color': basemap === 'offline' ? '#38bdf8' : '#f59e0b',
      'line-width': basemap === 'offline' ? 2.4 : 1.0,
      'line-opacity': basemap === 'offline' ? 0.6 : 0.22,
    },
  });

  // Geodesic distance-decay rings (200m / 500m / 1000m)
  layers.push(
    {
      id: 'inv-rings-fill',
      type: 'fill',
      source: 'invRings',
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': ['get', 'opacity'],
      },
    },
    {
      id: 'inv-rings-outline',
      type: 'line',
      source: 'invRings',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 1.8,
        'line-dasharray': [3, 2],
        'line-opacity': 0.85,
      },
    }
  );

  // Crisp building footprint outlines + REAL 3D Extruded Architecture with Ambient Occlusion!
  layers.push(
    {
      id: 'real-buildings-footprint',
      type: 'line',
      source: 'realBuildings',
      paint: {
        'line-color': 'rgba(15, 23, 42, 0.55)',
        'line-width': 1,
      },
    },
    {
      id: 'real-buildings-3d',
      type: 'fill-extrusion',
      source: 'realBuildings',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.96,
        'fill-extrusion-vertical-gradient': true,
      },
    }
  );

  // Placed Urban Interventions rendered as real 3D architectural extrusions!
  layers.push(
    {
      id: 'inv-structures-3d',
      type: 'fill-extrusion',
      source: 'invStructures',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.96,
        'fill-extrusion-vertical-gradient': true,
      },
    },
    // Glowing 360° Ray-Casting Sightline Obstruction Beams!
    {
      id: 'sight-rays-line',
      type: 'line',
      source: 'sightRays',
      paint: {
        'line-color': '#ef4444',
        'line-width': 2.5,
        'line-dasharray': [2, 1.5],
        'line-opacity': 0.92,
      },
    }
  );

  return {
    version: 8,
    light: {
      anchor: 'viewport',
      color: '#fff9ed',
      intensity: 0.45,
      position: [1.4, 195, 36],
    },
    sources,
    layers,
  };
}

export function RealDistrict3DMap({
  center,
  buildings,
  roads,
  zonePolygons,
  sightlineRays = [],
  interventions,
  impactsById,
  selectedBuildingId,
  armedAsset,
  movingInterventionId = null,
  onSelectBuilding,
  onPlaceIntervention,
  onMoveIntervention,
  onSelectIntervention,
}: RealDistrict3DMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const invMarkersRef = useRef<maplibregl.Marker[]>([]);
  const armedAssetRef = useRef<InterventionType | null>(armedAsset);
  const movingIdRef = useRef<string | null>(movingInterventionId);
  const interventionsRef = useRef<RealPlacedIntervention[]>(interventions);
  const onSelectBuildingRef = useRef(onSelectBuilding);
  const onPlaceInterventionRef = useRef(onPlaceIntervention);
  const onMoveInterventionRef = useRef(onMoveIntervention);

  const [basemap, setBasemap] = useState<Map3DBasemap>('satellite');

  armedAssetRef.current = armedAsset;
  movingIdRef.current = movingInterventionId;
  interventionsRef.current = interventions;
  onSelectBuildingRef.current = onSelectBuilding;
  onPlaceInterventionRef.current = onPlaceIntervention;
  onMoveInterventionRef.current = onMoveIntervention;

  // Initialize MapLibre 3D camera
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const bFc = buildBuildingsGeoJson(buildings, impactsById, selectedBuildingId);
    const iFc = buildInterventionsGeoJson(interventions);
    const rFc = buildRoadsGeoJson(roads);
    const raysFc = buildRaysGeoJson(sightlineRays);

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: build3DStyle(basemap, bFc, iFc, rFc, raysFc, zonePolygons),
      center,
      zoom: 16.05,
      pitch: 56,
      bearing: -20,
      maxPitch: 75,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');

    map.on('click', (e) => {
      if (movingIdRef.current) {
        onMoveInterventionRef.current(
          movingIdRef.current,
          Number(e.lngLat.lng.toFixed(6)),
          Number(e.lngLat.lat.toFixed(6))
        );
        return;
      }
      if (armedAssetRef.current) {
        onPlaceInterventionRef.current(
          armedAssetRef.current,
          Number(e.lngLat.lng.toFixed(6)),
          Number(e.lngLat.lat.toFixed(6))
        );
        return;
      }
      const feats = map.queryRenderedFeatures(e.point, { layers: ['real-buildings-3d'] });
      if (feats.length > 0) {
        const bId = String(feats[0].properties?.id || '');
        if (bId) onSelectBuildingRef.current(bId);
      }
    });

    map.on('mousemove', (e) => {
      if (armedAssetRef.current || movingIdRef.current) {
        map.getCanvas().style.cursor = 'crosshair';
        return;
      }
      const feats = map.queryRenderedFeatures(e.point, { layers: ['real-buildings-3d'] });
      map.getCanvas().style.cursor = feats.length > 0 ? 'pointer' : 'grab';
    });

    mapRef.current = map;

    return () => {
      invMarkersRef.current.forEach((m) => m.remove());
      invMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Fly smoothly whenever sector center changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({ center, zoom: 15.6, pitch: 58, bearing: -24, duration: 900 });
  }, [center[0], center[1]]);

  // Switch basemap cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const bFc = buildBuildingsGeoJson(buildings, impactsById, selectedBuildingId);
    const iFc = buildInterventionsGeoJson(interventions);
    const rFc = buildRoadsGeoJson(roads);
    const raysFc = buildRaysGeoJson(sightlineRays);
    map.setStyle(build3DStyle(basemap, bFc, iFc, rFc, raysFc, zonePolygons));
  }, [basemap]);

  // Live reactive GeoJSON updates (instant 3D building height raise, color impact heat, 360° Ray beams!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const updateSources = () => {
      const bSrc = map.getSource('realBuildings') as maplibregl.GeoJSONSource | undefined;
      if (bSrc) bSrc.setData(buildBuildingsGeoJson(buildings, impactsById, selectedBuildingId) as never);

      const iFc = buildInterventionsGeoJson(interventions);
      const sSrc = map.getSource('invStructures') as maplibregl.GeoJSONSource | undefined;
      if (sSrc) sSrc.setData(iFc.structures as never);
      const ringSrc = map.getSource('invRings') as maplibregl.GeoJSONSource | undefined;
      if (ringSrc) ringSrc.setData(iFc.rings as never);

      const rSrc = map.getSource('realRoads') as maplibregl.GeoJSONSource | undefined;
      if (rSrc) rSrc.setData(buildRoadsGeoJson(roads) as never);

      const raySrc = map.getSource('sightRays') as maplibregl.GeoJSONSource | undefined;
      if (raySrc) raySrc.setData(buildRaysGeoJson(sightlineRays) as never);
    };

    if (map.isStyleLoaded()) {
      updateSources();
    } else {
      map.once('styledata', updateSources);
    }
  }, [buildings, impactsById, selectedBuildingId, interventions, roads, sightlineRays]);

  // Draggable floating Arabic markers for placed Urban Interventions (drag freely at 60 FPS!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    invMarkersRef.current.forEach((m) => m.remove());
    invMarkersRef.current = [];

    for (const inv of interventions) {
      const st = INTERVENTION_STYLE[inv.type];
      const isMoving = movingInterventionId === inv.id;
      const el = document.createElement('div');
      el.title = 'اسحب لتحريك المبنى بحرية على الخريطة';
      el.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;cursor:grab;user-select:none;">
          <div style="direction:rtl;font-family:Cairo,sans-serif;background:rgba(9,19,34,0.95);border:2px solid ${isMoving ? '#facc15' : st.color};color:#fff;padding:4px 10px;border-radius:11px;font-size:11px;font-weight:800;box-shadow:0 8px 20px rgba(0,0,0,0.55);white-space:nowrap;display:flex;align-items:center;gap:5px;">
            <span style="color:#fbbf24;font-size:13px;">✥</span>
            <span>${st.emoji} ${inv.label}${inv.floors ? ` (${inv.floors} دور)` : ''}</span>
          </div>
          <div style="width:14px;height:14px;border-radius:999px;background:${st.color};border:2.5px solid #ffffff;margin-top:3px;box-shadow:0 2px 10px rgba(0,0,0,0.65);"></div>
        </div>
      `;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectIntervention(inv.id);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', draggable: true })
        .setLngLat([inv.lng, inv.lat])
        .addTo(map);

      // Live 60 FPS preview of the 3D building & geodesic rings while dragging!
      marker.on('drag', () => {
        const ll = marker.getLngLat();
        const liveList = interventionsRef.current.map((item) =>
          item.id === inv.id ? { ...item, lng: ll.lng, lat: ll.lat } : item
        );
        const iFc = buildInterventionsGeoJson(liveList);
        const sSrc = map.getSource('invStructures') as maplibregl.GeoJSONSource | undefined;
        if (sSrc) sSrc.setData(iFc.structures as never);
        const ringSrc = map.getSource('invRings') as maplibregl.GeoJSONSource | undefined;
        if (ringSrc) ringSrc.setData(iFc.rings as never);
      });

      // Commit new location and recalculate real-world impacts on all buildings!
      marker.on('dragend', () => {
        const ll = marker.getLngLat();
        onMoveInterventionRef.current(inv.id, Number(ll.lng.toFixed(6)), Number(ll.lat.toFixed(6)));
      });

      invMarkersRef.current.push(marker);
    }
  }, [interventions, movingInterventionId, onSelectIntervention]);

  // Allow Drag-and-Drop directly from the palette onto the real 3D Satellite map!
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('text/re01-asset') as InterventionType;
    if (!type || !mapRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const lngLat = mapRef.current.unproject([e.clientX - rect.left, e.clientY - rect.top]);
    onPlaceIntervention(type, Number(lngLat.lng.toFixed(6)), Number(lngLat.lat.toFixed(6)));
  };

  return (
    <div
      className="relative w-full h-full min-h-[540px] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#091220]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Right Legal Watermark & Armed Placement Banner */}
      <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-xl bg-amber-500/90 text-slate-950 text-[11px] font-extrabold shadow-lg">
          سيناريو محاكاة واقعي ثلاثي الأبعاد — مش سعر منشور
        </div>
        {movingInterventionId && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold shadow-lg animate-pulse">
            اضغط في الموقع الجديد على الخريطة لنقل المبنى فورًا (أو اسحبه مباشرة بالماوس)
          </div>
        )}
        {!armedAsset && !movingInterventionId && interventions.length > 0 && (
          <div className="px-3 py-1 rounded-xl bg-[#091322]/90 border border-teal-500/40 text-teal-300 text-[11px] font-bold shadow">
            ✥ يمكنك سحب أي مبنى أضفته بالماوس لتحريكه بحرية في أي وقت
          </div>
        )}
        {armedAsset && (
          <div className="px-3 py-1.5 rounded-xl bg-teal-600/95 text-white text-xs font-extrabold shadow-lg animate-pulse">
            اضغط في أي قطعة أرض أو شارع بالتجمع لوضع «{INTERVENTION_STYLE[armedAsset].emoji}» الآن
          </div>
        )}
      </div>

      {/* Bottom-Left Camera & Basemap Switcher */}
      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-1.5">
        <div className="flex rounded-xl overflow-hidden bg-[#091322]/90 backdrop-blur-md border border-slate-700 text-[11px]">
          {[
            { id: 'satellite' as const, label: 'قمر صناعي 3D', icon: <Satellite className="w-3 h-3" /> },
            { id: 'streets' as const, label: 'شوارع 3D', icon: <Compass className="w-3 h-3" /> },
            { id: 'dark' as const, label: 'داكن 3D', icon: <Globe2 className="w-3 h-3" /> },
            { id: 'offline' as const, label: 'أوفلاين', icon: <WifiOff className="w-3 h-3" /> },
          ].map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBasemap(b.id)}
              className={`px-2.5 py-1.5 font-bold flex items-center gap-1 cursor-pointer ${
                basemap === b.id ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {b.icon}
              <span>{b.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            const m = mapRef.current;
            if (!m) return;
            m.easeTo({ bearing: m.getBearing() + 45, pitch: 60, duration: 600 });
          }}
          className="px-2.5 py-1.5 rounded-xl bg-[#091322]/90 border border-slate-700 text-slate-200 hover:border-teal-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
        >
          <RotateCw className="w-3 h-3 text-teal-400" />
          <span>تدوير الكاميرا</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const m = mapRef.current;
            if (!m) return;
            const nextPitch = m.getPitch() > 20 ? 0 : 60;
            m.easeTo({ pitch: nextPitch, duration: 550 });
          }}
          className="px-2.5 py-1.5 rounded-xl bg-[#091322]/90 border border-slate-700 text-slate-200 hover:border-teal-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
        >
          <Eye className="w-3 h-3 text-amber-400" />
          <span>3D / علوي</span>
        </button>
      </div>

      {/* Bottom-Right Legend */}
      <div className="absolute bottom-3 right-3 z-10 px-3 py-1.5 rounded-xl bg-[#091322]/90 backdrop-blur-md border border-slate-700 text-[10px] text-slate-200 hidden sm:flex items-center gap-3 pointer-events-none">
        <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> ارتفاع سعري</span>
        <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-red-500 inline-block" /> حجب رؤية</span>
        <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" /> مدرسة/مسجد (خدمي)</span>
        <span className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> محدد</span>
      </div>
    </div>
  );
}
