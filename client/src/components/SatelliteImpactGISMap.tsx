import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Compass, Flame, Globe2, LandPlot, Layers, Satellite, WifiOff } from 'lucide-react';
import type {
  BuildingImpactInfo,
  InterventionType,
  RealDistrictBuilding,
  RealPlacedIntervention,
  SightlineRayGeo,
} from './RealDistrict3DMap.tsx';
import { buildInterventionsFootprintsGeoJSON } from '../lib/urbanFootprints.ts';
import {
  type BuildableVoidPlot,
  type PlacementValidationResult,
  validateInterventionPlacement,
} from '../lib/urbanPlacementValidator.ts';

interface RealRoadItem {
  name: string | null;
  highway: string;
  coords: Array<[number, number]>;
}

interface SatelliteImpactGISMapProps {
  center: [number, number];
  buildings: RealDistrictBuilding[];
  roads: RealRoadItem[];
  zonePolygons?: unknown;
  sightlineRays?: SightlineRayGeo[];
  interventions: RealPlacedIntervention[];
  impactsById: Record<string, BuildingImpactInfo>;
  selectedBuildingId: string | null;
  selectedInterventionId?: string | null;
  armedAsset: InterventionType | null;
  movingInterventionId?: string | null;
  buildableVoids?: BuildableVoidPlot[];
  showBuildableVoids?: boolean;
  onToggleBuildableVoids?: () => void;
  rejectedPreview?: { ring: Array<[number, number]>; reason: string } | null;
  onSelectBuilding: (id: string) => void;
  onCaptureSatelliteBuilding?: (lng: number, lat: number) => void;
  onPlaceIntervention: (type: InterventionType, lng: number, lat: number) => void;
  onMoveIntervention: (id: string, lng: number, lat: number) => void;
  onSelectIntervention: (id: string | null) => void;
}

type GisBasemap = 'satellite' | 'streets' | 'dark' | 'offline';

const INTERVENTION_STYLE: Record<
  InterventionType,
  { color: string; ringColor: string; emoji: string }
> = {
  school: { color: '#38bdf8', ringColor: '#38bdf8', emoji: '🏫' },
  university: { color: '#f59e0b', ringColor: '#f59e0b', emoji: '🎓' },
  tower: { color: '#14b8a6', ringColor: '#ef4444', emoji: '🏢' },
  transit: { color: '#06b6d4', ringColor: '#06b6d4', emoji: '🚝' },
  mall: { color: '#a855f7', ringColor: '#a855f7', emoji: '🛍️' },
  park: { color: '#22c55e', ringColor: '#22c55e', emoji: '🌳' },
};

function makeGeoCircle(lng: number, lat: number, radiusM: number, steps = 44): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    coords.push([lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat]);
  }
  return coords;
}

function getFootprintColor(
  b: RealDistrictBuilding,
  impact: BuildingImpactInfo | undefined,
  isSelected: boolean
): string {
  if (isSelected) return '#fbbf24';
  if (b.is_civic || b.usage === 'خدمي') return '#a78bfa';
  if (impact) {
    if (impact.blocked_floors > 0 && impact.delta_pct < 0) return '#ef4444';
    if (impact.delta_pct <= -1.0) return '#f97316';
    if (impact.delta_pct >= 6.0) return '#10b981';
    if (impact.delta_pct >= 1.5) return '#14b8a6';
  }
  if (b.floors > b.base_floors) return '#0ea5e9';
  // High-contrast crisp sky-cyan perimeter (zero dull grey boxes on concrete roofs!)
  return '#38bdf8';
}

function buildFootprintsFc(
  buildings: RealDistrictBuilding[],
  impactsById: Record<string, BuildingImpactInfo>,
  selectedBuildingId: string | null
) {
  return {
    type: 'FeatureCollection' as const,
    features: buildings.map((b) => {
      const imp = impactsById[b.id];
      const isSelected = b.id === selectedBuildingId;
      const hasEffect = Boolean(imp && (Math.abs(imp.delta_pct) >= 0.4 || imp.blocked_floors > 0));
      return {
        type: 'Feature' as const,
        id: b.osm_id,
        properties: {
          id: b.id,
          name: b.name,
          color: getFootprintColor(b, imp, isSelected),
          // Transparent 0.01 fill on normal buildings keeps real Satellite roofs 100% uncovered while remaining clickable!
          fillOpacity: isSelected ? 0.24 : hasEffect ? 0.22 : b.is_civic ? 0.14 : 0.01,
          strokeWidth: isSelected ? 3.5 : hasEffect ? 2.2 : 1.45,
          casingWidth: isSelected ? 5.6 : hasEffect ? 3.8 : 2.8,
          strokeOpacity: isSelected ? 1.0 : hasEffect ? 0.95 : 0.78,
        },
        geometry: { type: 'Polygon' as const, coordinates: [b.ring] },
      };
    }),
  };
}

function buildHeatmapFc(
  buildings: RealDistrictBuilding[],
  impactsById: Record<string, BuildingImpactInfo>
) {
  const positivePoints: Array<{
    type: 'Feature';
    properties: { weight: number };
    geometry: { type: 'Point'; coordinates: [number, number] };
  }> = [];
  const negativePoints: Array<{
    type: 'Feature';
    properties: { weight: number };
    geometry: { type: 'Point'; coordinates: [number, number] };
  }> = [];

  for (const b of buildings) {
    const imp = impactsById[b.id];
    if (!imp) continue;
    if (imp.delta_pct >= 0.5) {
      positivePoints.push({
        type: 'Feature',
        properties: { weight: Math.min(1, imp.delta_pct / 12) },
        geometry: { type: 'Point', coordinates: b.center },
      });
    } else if (imp.delta_pct <= -0.5 || imp.blocked_floors > 0) {
      negativePoints.push({
        type: 'Feature',
        properties: { weight: Math.min(1, (Math.abs(imp.delta_pct) + imp.blocked_floors) / 10) },
        geometry: { type: 'Point', coordinates: b.center },
      });
    }
  }

  return {
    pos: { type: 'FeatureCollection' as const, features: positivePoints },
    neg: { type: 'FeatureCollection' as const, features: negativePoints },
  };
}

function buildRingsFc(interventions: RealPlacedIntervention[]) {
  const rings: Array<{
    type: 'Feature';
    properties: { color: string; opacity: number };
    geometry: { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
  }> = [];
  for (const inv of interventions) {
    const st = INTERVENTION_STYLE[inv.type];
    rings.push(
      {
        type: 'Feature',
        properties: { color: st.ringColor, opacity: 0.16 },
        geometry: { type: 'Polygon', coordinates: [makeGeoCircle(inv.lng, inv.lat, 200)] },
      },
      {
        type: 'Feature',
        properties: { color: st.ringColor, opacity: 0.08 },
        geometry: { type: 'Polygon', coordinates: [makeGeoCircle(inv.lng, inv.lat, 500)] },
      },
      {
        type: 'Feature',
        properties: { color: st.ringColor, opacity: 0.03 },
        geometry: { type: 'Polygon', coordinates: [makeGeoCircle(inv.lng, inv.lat, 1000)] },
      }
    );
  }
  return { type: 'FeatureCollection' as const, features: rings };
}

function buildRaysFc(rays: SightlineRayGeo[]) {
  return {
    type: 'FeatureCollection' as const,
    features: rays.map((r) => ({
      type: 'Feature' as const,
      properties: { angle: r.angleDeg },
      geometry: { type: 'LineString' as const, coordinates: [r.from, r.to] },
    })),
  };
}

function buildRoadsFc(roads: RealRoadItem[]) {
  return {
    type: 'FeatureCollection' as const,
    features: roads.map((r) => ({
      type: 'Feature' as const,
      properties: { name: r.name || '' },
      geometry: { type: 'LineString' as const, coordinates: r.coords },
    })),
  };
}

function buildVoidsFc(voids: BuildableVoidPlot[], visible: boolean) {
  if (!visible || voids.length === 0) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: voids.map((v) => ({
      type: 'Feature' as const,
      properties: { id: v.id, maxFloors: v.legalMaxFloors },
      geometry: { type: 'Polygon' as const, coordinates: [v.ring] },
    })),
  };
}

function buildGhostFc(preview: { ring: Array<[number, number]>; valid: boolean } | null) {
  if (!preview || preview.ring.length < 3) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: {
          color: preview.valid ? '#10b981' : '#ef4444',
        },
        geometry: { type: 'Polygon' as const, coordinates: [preview.ring] },
      },
    ],
  };
}

function buildGisStyle(
  basemap: GisBasemap,
  showHeatmap: boolean,
  showOutlines: boolean,
  footprintsFc: ReturnType<typeof buildFootprintsFc>,
  assetFootprintsFc: ReturnType<typeof buildInterventionsFootprintsGeoJSON>,
  heatFc: ReturnType<typeof buildHeatmapFc>,
  ringsFc: ReturnType<typeof buildRingsFc>,
  raysFc: ReturnType<typeof buildRaysFc>,
  roadsFc: ReturnType<typeof buildRoadsFc>,
  voidsFc: ReturnType<typeof buildVoidsFc>,
  ghostFc: ReturnType<typeof buildGhostFc>,
  zonePolygons?: unknown
): maplibregl.StyleSpecification {
  const emptyFc = { type: 'FeatureCollection', features: [] };
  const sources: Record<string, maplibregl.SourceSpecification> = {
    footprints: { type: 'geojson', data: footprintsFc as never },
    assetFootprints: { type: 'geojson', data: assetFootprintsFc as never },
    heatPos: { type: 'geojson', data: heatFc.pos as never },
    heatNeg: { type: 'geojson', data: heatFc.neg as never },
    rings: { type: 'geojson', data: ringsFc as never },
    rays: { type: 'geojson', data: raysFc as never },
    roads: { type: 'geojson', data: roadsFc as never },
    buildableVoids: { type: 'geojson', data: voidsFc as never },
    placementGhost: { type: 'geojson', data: ghostFc as never },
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
      maxzoom: 19,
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
      { id: 'sat-base', type: 'raster', source: 'sat', paint: { 'raster-opacity': 0.99 } },
      { id: 'sat-roads', type: 'raster', source: 'satRoads', paint: { 'raster-opacity': 0.55 } },
      { id: 'sat-labels', type: 'raster', source: 'satLabels', paint: { 'raster-opacity': 0.85 } }
    );
  } else if (basemap === 'streets') {
    sources.streets = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19,
    };
    layers.push({ id: 'streets-base', type: 'raster', source: 'streets', paint: { 'raster-opacity': 0.98 } });
  } else if (basemap === 'dark') {
    sources.dark = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 16,
    };
    sources.darkRef = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 16,
    };
    layers.push(
      { id: 'dark-base', type: 'raster', source: 'dark', paint: { 'raster-opacity': 0.98 } },
      { id: 'dark-ref', type: 'raster', source: 'darkRef', paint: { 'raster-opacity': 0.9 } }
    );
  }

  // Offline roads & Homogeneous Zone borders
  layers.push(
    {
      id: 'offline-roads',
      type: 'line',
      source: 'roads',
      paint: {
        'line-color': '#38bdf8',
        'line-width': basemap === 'offline' ? 2.4 : 0.8,
        'line-opacity': basemap === 'offline' ? 0.65 : 0.12,
      },
    },
    {
      id: 'zone-borders',
      type: 'line',
      source: 'zoneBorders',
      paint: {
        'line-color': '#fbbf24',
        'line-width': 2.2,
        'line-dasharray': [4, 3],
        'line-opacity': 0.78,
      },
    }
  );

  // Live Ministry GIS Impact Heatmaps (Emerald Surge + Crimson View-Block Warning)
  if (showHeatmap) {
    layers.push(
      {
        id: 'heat-pos-layer',
        type: 'heatmap',
        source: 'heatPos',
        paint: {
          'heatmap-weight': ['get', 'weight'],
          'heatmap-intensity': 1.15,
          'heatmap-radius': 34,
          'heatmap-opacity': 0.62,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(16, 185, 129, 0)',
            0.25, 'rgba(20, 184, 166, 0.35)',
            0.6, 'rgba(16, 185, 129, 0.62)',
            1, 'rgba(250, 204, 21, 0.82)',
          ],
        },
      },
      {
        id: 'heat-neg-layer',
        type: 'heatmap',
        source: 'heatNeg',
        paint: {
          'heatmap-weight': ['get', 'weight'],
          'heatmap-intensity': 1.3,
          'heatmap-radius': 30,
          'heatmap-opacity': 0.7,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(239, 68, 68, 0)',
            0.3, 'rgba(249, 115, 22, 0.45)',
            0.7, 'rgba(239, 68, 68, 0.72)',
            1, 'rgba(220, 38, 38, 0.88)',
          ],
        },
      }
    );
  }

  // Geodesic distance-decay rings (200m / 500m / 1000m)
  layers.push(
    {
      id: 'rings-fill',
      type: 'fill',
      source: 'rings',
      paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'opacity'] },
    },
    {
      id: 'rings-line',
      type: 'line',
      source: 'rings',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 1.8,
        'line-dasharray': [3, 2],
        'line-opacity': 0.88,
      },
    }
  );

  // Translucent clickable building footprints (ZERO opaque grey fill covering satellite roofs!)
  layers.push({
    id: 'roof-footprints-fill',
    type: 'fill',
    source: 'footprints',
    paint: {
      'fill-color': ['get', 'color'],
      'fill-opacity': ['get', 'fillOpacity'],
    },
  });

  if (showOutlines) {
    layers.push(
      {
        id: 'roof-footprints-casing',
        type: 'line',
        source: 'footprints',
        paint: {
          'line-color': '#020617',
          'line-width': ['get', 'casingWidth'],
          'line-opacity': 0.55,
        },
      },
      {
        id: 'roof-footprints-line',
        type: 'line',
        source: 'footprints',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'strokeWidth'],
          'line-opacity': ['get', 'strokeOpacity'],
        },
      }
    );
  }

  // Exact 1:1 Placed Urban Intervention Architectural Footprints (U-School, H-University+Dome, Tower, Mall, Monorail, Park!)
  layers.push(
    {
      id: 'asset-footprints-fill',
      type: 'fill',
      source: 'assetFootprints',
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': ['get', 'fillOpacity'],
      },
    },
    {
      id: 'asset-footprints-casing',
      type: 'line',
      source: 'assetFootprints',
      paint: {
        'line-color': '#020617',
        'line-width': 4.4,
        'line-opacity': 0.72,
      },
    },
    {
      id: 'asset-footprints-line',
      type: 'line',
      source: 'assetFootprints',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['get', 'lineWidth'],
        'line-opacity': 0.98,
      },
    }
  );

  // Glowing 360° Ray-Casting sightline obstruction beams
  layers.push({
    id: 'rays-line',
    type: 'line',
    source: 'rays',
    paint: {
      'line-color': '#ef4444',
      'line-width': 2.4,
      'line-dasharray': [2, 1.5],
      'line-opacity': 0.94,
    },
  });

  // Legal Buildable Vacant Plots Overlay (Emerald dashed parcels free of roads, sidewalks & buildings)
  layers.push(
    {
      id: 'buildable-voids-fill',
      type: 'fill',
      source: 'buildableVoids',
      paint: {
        'fill-color': '#10b981',
        'fill-opacity': 0.24,
      },
    },
    {
      id: 'buildable-voids-line',
      type: 'line',
      source: 'buildableVoids',
      paint: {
        'line-color': '#34d399',
        'line-width': 2.0,
        'line-dasharray': [3, 2],
        'line-opacity': 0.92,
      },
    }
  );

  // Live Placement Ghost Preview (Green = Legal Plot, Crimson = Blocked by Road / Sidewalk / Building)
  layers.push(
    {
      id: 'placement-ghost-fill',
      type: 'fill',
      source: 'placementGhost',
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': 0.34,
      },
    },
    {
      id: 'placement-ghost-line',
      type: 'line',
      source: 'placementGhost',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 3.2,
        'line-opacity': 0.98,
      },
    }
  );

  return { version: 8, sources, layers };
}

export function SatelliteImpactGISMap({
  center,
  buildings,
  roads,
  zonePolygons,
  sightlineRays = [],
  interventions,
  impactsById,
  selectedBuildingId,
  selectedInterventionId = null,
  armedAsset,
  movingInterventionId = null,
  buildableVoids = [],
  showBuildableVoids = false,
  onToggleBuildableVoids,
  rejectedPreview = null,
  onSelectBuilding,
  onCaptureSatelliteBuilding,
  onPlaceIntervention,
  onMoveIntervention,
  onSelectIntervention,
}: SatelliteImpactGISMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const invMarkersRef = useRef<maplibregl.Marker[]>([]);
  const selectedBldgMarkerRef = useRef<maplibregl.Marker | null>(null);
  const lastFocusKeyRef = useRef<string>('');
  const armedRef = useRef(armedAsset);
  const movingRef = useRef(movingInterventionId);
  const invRef = useRef(interventions);
  const roadsRef = useRef(roads);
  const buildingsRef = useRef(buildings);
  const onSelectRef = useRef(onSelectBuilding);
  const onSelectInvRef = useRef(onSelectIntervention);
  const onCaptureRef = useRef(onCaptureSatelliteBuilding);
  const onPlaceRef = useRef(onPlaceIntervention);
  const onMoveRef = useRef(onMoveIntervention);

  const [basemap, setBasemap] = useState<GisBasemap>(() => (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'satellite'));
  const tileErrorsRef = useRef(0);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showOutlines, setShowOutlines] = useState(true);
  const [hoverCheck, setHoverCheck] = useState<PlacementValidationResult | null>(null);
  const lastHoverTsRef = useRef(0);

  armedRef.current = armedAsset;
  movingRef.current = movingInterventionId;
  invRef.current = interventions;
  roadsRef.current = roads;
  buildingsRef.current = buildings;
  onSelectRef.current = onSelectBuilding;
  onSelectInvRef.current = onSelectIntervention;
  onCaptureRef.current = onCaptureSatelliteBuilding;
  onPlaceRef.current = onPlaceIntervention;
  onMoveRef.current = onMoveIntervention;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildGisStyle(
        basemap,
        showHeatmap,
        showOutlines,
        buildFootprintsFc(buildings, impactsById, selectedBuildingId),
        buildInterventionsFootprintsGeoJSON(interventions, roads, buildings, INTERVENTION_STYLE),
        buildHeatmapFc(buildings, impactsById),
        buildRingsFc(interventions),
        buildRaysFc(sightlineRays),
        buildRoadsFc(roads),
        buildVoidsFc(buildableVoids, showBuildableVoids),
        buildGhostFc(rejectedPreview ? { ring: rejectedPreview.ring, valid: false } : null),
        zonePolygons
      ),
      center,
      zoom: 16.1,
      pitch: 0,
      bearing: 0,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-left');

    // Permanently fixes blank canvas void when alert banners shift layout height!
    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerRef.current);

    // Auto-Offline Fallback for air-gapped judging halls
    map.on('error', () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setBasemap('offline');
        return;
      }
      tileErrorsRef.current += 1;
      if (tileErrorsRef.current >= 10) {
        tileErrorsRef.current = 0;
        setBasemap('offline');
      }
    });

    map.on('click', (e) => {
      if (movingRef.current) {
        onMoveRef.current(movingRef.current, Number(e.lngLat.lng.toFixed(6)), Number(e.lngLat.lat.toFixed(6)));
        return;
      }
      if (armedRef.current) {
        onPlaceRef.current(armedRef.current, Number(e.lngLat.lng.toFixed(6)), Number(e.lngLat.lat.toFixed(6)));
        return;
      }
      // 1. Click on any placed campus/tower footprint -> focuses both GIS Map and 3D Scene!
      const assetFeats = map.queryRenderedFeatures(e.point, { layers: ['asset-footprints-fill'] });
      if (assetFeats.length > 0) {
        const aId = String(assetFeats[0].properties?.id || '');
        if (aId) onSelectInvRef.current(aId);
        return;
      }
      // 2. Click on any real OSM building footprint -> focuses both GIS Map and 3D Scene!
      const feats = map.queryRenderedFeatures(e.point, { layers: ['roof-footprints-fill'] });
      if (feats.length > 0) {
        const bId = String(feats[0].properties?.id || '');
        if (bId) onSelectRef.current(bId);
        return;
      }
      // 3. Smart Satellite Capture: clicking ANY unmapped house on the Satellite imagery creates/moves a live analyzable parcel!
      if (onCaptureRef.current) {
        onCaptureRef.current(Number(e.lngLat.lng.toFixed(6)), Number(e.lngLat.lat.toFixed(6)));
      }
    });

    map.on('mousemove', (e) => {
      const activeType =
        armedRef.current ||
        (movingRef.current ? invRef.current.find((i) => i.id === movingRef.current)?.type || null : null);
      if (activeType) {
        const now = performance.now();
        if (now - lastHoverTsRef.current >= 45) {
          lastHoverTsRef.current = now;
          const res = validateInterventionPlacement({
            type: activeType,
            lng: e.lngLat.lng,
            lat: e.lngLat.lat,
            roads: roadsRef.current,
            buildings: buildingsRef.current,
            existingInterventions: invRef.current,
            ignoreInterventionId: movingRef.current,
          });
          setHoverCheck(res);
          const gSrc = map.getSource('placementGhost') as maplibregl.GeoJSONSource | undefined;
          if (gSrc) {
            gSrc.setData(buildGhostFc({ ring: res.footprintRing, valid: res.valid }) as never);
          }
          map.getCanvas().style.cursor = res.valid ? 'crosshair' : 'not-allowed';
        }
        return;
      }
      setHoverCheck(null);
      const feats = map.queryRenderedFeatures(e.point, {
        layers: ['asset-footprints-fill', 'roof-footprints-fill'],
      });
      map.getCanvas().style.cursor = feats.length > 0 ? 'pointer' : 'crosshair';
    });

    map.on('mouseout', () => {
      setHoverCheck(null);
    });

    mapRef.current = map;

    return () => {
      resizeObserver.disconnect();
      invMarkersRef.current.forEach((m) => m.remove());
      invMarkersRef.current = [];
      selectedBldgMarkerRef.current?.remove();
      selectedBldgMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(
      buildGisStyle(
        basemap,
        showHeatmap,
        showOutlines,
        buildFootprintsFc(buildings, impactsById, selectedBuildingId),
        buildInterventionsFootprintsGeoJSON(interventions, roads, buildings, INTERVENTION_STYLE),
        buildHeatmapFc(buildings, impactsById),
        buildRingsFc(interventions),
        buildRaysFc(sightlineRays),
        buildRoadsFc(roads),
        buildVoidsFc(buildableVoids, showBuildableVoids),
        buildGhostFc(rejectedPreview ? { ring: rejectedPreview.ring, valid: false } : null),
        zonePolygons
      )
    );
  }, [basemap, showHeatmap, showOutlines]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const syncSources = () => {
      const fpSrc = map.getSource('footprints') as maplibregl.GeoJSONSource | undefined;
      if (fpSrc) fpSrc.setData(buildFootprintsFc(buildings, impactsById, selectedBuildingId) as never);

      const afSrc = map.getSource('assetFootprints') as maplibregl.GeoJSONSource | undefined;
      if (afSrc) {
        afSrc.setData(
          buildInterventionsFootprintsGeoJSON(interventions, roads, buildings, INTERVENTION_STYLE) as never
        );
      }

      const hFc = buildHeatmapFc(buildings, impactsById);
      const hpSrc = map.getSource('heatPos') as maplibregl.GeoJSONSource | undefined;
      if (hpSrc) hpSrc.setData(hFc.pos as never);
      const hnSrc = map.getSource('heatNeg') as maplibregl.GeoJSONSource | undefined;
      if (hnSrc) hnSrc.setData(hFc.neg as never);

      const rSrc = map.getSource('rings') as maplibregl.GeoJSONSource | undefined;
      if (rSrc) rSrc.setData(buildRingsFc(interventions) as never);

      const raySrc = map.getSource('rays') as maplibregl.GeoJSONSource | undefined;
      if (raySrc) raySrc.setData(buildRaysFc(sightlineRays) as never);

      const vSrc = map.getSource('buildableVoids') as maplibregl.GeoJSONSource | undefined;
      if (vSrc) vSrc.setData(buildVoidsFc(buildableVoids, showBuildableVoids) as never);

      const gSrc = map.getSource('placementGhost') as maplibregl.GeoJSONSource | undefined;
      if (gSrc && !armedRef.current && !movingRef.current) {
        gSrc.setData(
          buildGhostFc(rejectedPreview ? { ring: rejectedPreview.ring, valid: false } : null) as never
        );
      }
    };

    if (map.isStyleLoaded()) syncSources();
    else map.once('styledata', syncSources);
  }, [buildings, impactsById, selectedBuildingId, interventions, sightlineRays, buildableVoids, showBuildableVoids, rejectedPreview]);

  useEffect(() => {
    if (!armedAsset && !movingInterventionId) {
      setHoverCheck(null);
    }
  }, [armedAsset, movingInterventionId]);

  // Bidirectional 3D -> Real Satellite Map Sync: smooth auto-fly + golden target callout badge!
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Update pulsing gold callout badge on the selected real building
    selectedBldgMarkerRef.current?.remove();
    selectedBldgMarkerRef.current = null;

    const selBldg = buildings.find((b) => b.id === selectedBuildingId) || null;
    if (selBldg) {
      const imp = impactsById[selBldg.id];
      const priceText = selBldg.is_civic
        ? 'منشأة خدمية'
        : `${(imp?.new_ppm || selBldg.base_ppm).toLocaleString('ar-EG')} ج/م²`;
      const el = document.createElement('div');
      el.style.pointerEvents = 'none';
      el.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;user-select:none;">
          <div style="direction:rtl;font-family:Cairo,sans-serif;background:rgba(8,15,29,0.92);border:1.5px solid #fbbf24;color:#fef3c7;padding:2px 8px;border-radius:8px;font-size:10px;font-weight:700;box-shadow:0 4px 12px rgba(0,0,0,0.5);white-space:nowrap;">
            ${selBldg.name} · <span style="color:#34d399;">${priceText}</span>
          </div>
          <div style="width:9px;height:9px;border-radius:999px;background:#fbbf24;border:2px solid #fff;margin-top:2px;"></div>
        </div>
      `;
      selectedBldgMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat(selBldg.center)
        .addTo(map);
    }

    // Smoothly fly/pan the Real Satellite Map ONLY when the focused selection changes!
    const focusKey = selectedInterventionId
      ? `inv:${selectedInterventionId}`
      : selectedBuildingId
        ? `bldg:${selectedBuildingId}`
        : '';

    if (focusKey && focusKey !== lastFocusKeyRef.current) {
      const isInitialLoad = lastFocusKeyRef.current === '';
      lastFocusKeyRef.current = focusKey;
      if (isInitialLoad) return;

      if (selectedInterventionId) {
        const inv = interventions.find((i) => i.id === selectedInterventionId);
        if (inv) {
          map.easeTo({
            center: [inv.lng, inv.lat],
            zoom: Math.max(map.getZoom(), 16.9),
            duration: 720,
          });
        }
      } else if (selBldg) {
        map.easeTo({
          center: selBldg.center,
          zoom: Math.max(map.getZoom(), 17.1),
          duration: 720,
        });
      }
    }
  }, [selectedBuildingId, selectedInterventionId, buildings, interventions, impactsById]);

  // Smooth 60 FPS draggable intervention pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    invMarkersRef.current.forEach((m) => m.remove());
    invMarkersRef.current = [];

    for (const inv of interventions) {
      const st = INTERVENTION_STYLE[inv.type];
      const isMoving = movingInterventionId === inv.id;
      const el = document.createElement('div');
      el.title = 'اسحب لتحريك الموقع بحرية';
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

      marker.on('drag', () => {
        const ll = marker.getLngLat();
        const check = validateInterventionPlacement({
          type: inv.type,
          lng: ll.lng,
          lat: ll.lat,
          floors: inv.floors,
          roads: roadsRef.current,
          buildings: buildingsRef.current,
          existingInterventions: invRef.current,
          ignoreInterventionId: inv.id,
        });
        const gSrc = map.getSource('placementGhost') as maplibregl.GeoJSONSource | undefined;
        if (gSrc) gSrc.setData(buildGhostFc({ ring: check.footprintRing, valid: check.valid }) as never);
        setHoverCheck(check);

        const live = invRef.current.map((item) =>
          item.id === inv.id ? { ...item, lng: ll.lng, lat: ll.lat } : item
        );
        const rSrc = map.getSource('rings') as maplibregl.GeoJSONSource | undefined;
        if (rSrc) rSrc.setData(buildRingsFc(live) as never);
        const afSrc = map.getSource('assetFootprints') as maplibregl.GeoJSONSource | undefined;
        if (afSrc) {
          afSrc.setData(
            buildInterventionsFootprintsGeoJSON(live, roadsRef.current, buildingsRef.current, INTERVENTION_STYLE) as never
          );
        }
      });

      marker.on('dragend', () => {
        const ll = marker.getLngLat();
        const check = validateInterventionPlacement({
          type: inv.type,
          lng: ll.lng,
          lat: ll.lat,
          floors: inv.floors,
          roads: roadsRef.current,
          buildings: buildingsRef.current,
          existingInterventions: invRef.current,
          ignoreInterventionId: inv.id,
        });
        setHoverCheck(null);
        if (!check.valid) {
          // Immediately snap pin & visual layers back to original valid coordinates!
          marker.setLngLat([inv.lng, inv.lat]);
          const rSrc = map.getSource('rings') as maplibregl.GeoJSONSource | undefined;
          if (rSrc) rSrc.setData(buildRingsFc(invRef.current) as never);
          const afSrc = map.getSource('assetFootprints') as maplibregl.GeoJSONSource | undefined;
          if (afSrc) {
            afSrc.setData(
              buildInterventionsFootprintsGeoJSON(invRef.current, roadsRef.current, buildingsRef.current, INTERVENTION_STYLE) as never
            );
          }
        }
        onMoveRef.current(inv.id, Number(ll.lng.toFixed(6)), Number(ll.lat.toFixed(6)));
      });

      invMarkersRef.current.push(marker);
    }
  }, [interventions, movingInterventionId, onSelectIntervention]);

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
      data-dark-frame="true"
      className="relative w-full h-full min-h-[480px] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#091220]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Minimal Top-Right Simulation Notice (Zero Overlap) */}
      <div className="absolute top-2.5 right-2.5 z-10 flex flex-col items-end gap-1.5 pointer-events-none">
        <div className="px-2.5 py-1 rounded-lg bg-amber-500/95 text-slate-950 text-[10px] font-extrabold shadow">
          سيناريو محاكاة — غير منشور
        </div>
        {armedAsset && (
          <div className="px-2.5 py-1 rounded-lg btn-sovereign text-[10.5px] font-bold">
            اضغط على الخريطة لوضع «{INTERVENTION_STYLE[armedAsset].emoji}»
          </div>
        )}
        {movingInterventionId && (
          <div className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[10.5px] font-bold shadow">
            اضغط في الموقع الجديد أو اسحب بالماوس
          </div>
        )}
        {hoverCheck && (
          <div
            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold shadow border max-w-xs text-right ${
              hoverCheck.valid
                ? 'bg-emerald-600/95 border-emerald-300 text-white'
                : 'bg-red-600/95 border-red-300 text-white'
            }`}
          >
            {hoverCheck.valid ? '✓ ' : '✕ '}
            {hoverCheck.valid
              ? hoverCheck.snappedToCorridor
                ? 'مسار مونوريل صالح بمحاذاة المحور'
                : 'أرض فضاء صالحة للبناء'
              : hoverCheck.conflictType === 'road'
                ? 'ممنوع: يتعدى على حرم الطريق'
                : hoverCheck.conflictType === 'sidewalk'
                  ? 'ممنوع: يتعدى على الرصيف / ممر مشاة'
                  : hoverCheck.conflictType === 'building'
                    ? `ممنوع: يتداخل مع ${hoverCheck.conflictObjectName}`
                    : 'ممنوع: قريب جدًا من تدخل سابق'}
          </div>
        )}
      </div>

      {/* Clean Single-Row Bottom Map Controls */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-1.5 flex-wrap">
        <div className="flex rounded-xl overflow-hidden glass-hud p-0.5 text-[10px] gap-0.5">
          {[
            { id: 'satellite' as const, label: 'قمر صناعي', icon: <Satellite className="w-3 h-3" /> },
            { id: 'streets' as const, label: 'شوارع', icon: <Compass className="w-3 h-3" /> },
            { id: 'dark' as const, label: 'داكن', icon: <Globe2 className="w-3 h-3" /> },
            { id: 'offline' as const, label: 'أوفلاين', icon: <WifiOff className="w-3 h-3" /> },
          ].map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBasemap(b.id)}
              className={`px-2 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                basemap === b.id ? 'bg-emerald-600 text-white' : 'text-slate-200 hover:text-white'
              }`}
            >
              {b.icon}
              <span>{b.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {onToggleBuildableVoids && (
            <button
              type="button"
              onClick={onToggleBuildableVoids}
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                showBuildableVoids
                  ? 'bg-emerald-600 border-emerald-400 text-white shadow'
                  : 'glass-hud text-slate-200 hover:text-white'
              }`}
              title="إظهار قطع الأراضي الفضاء القانونية الصالحة للبناء"
            >
              <LandPlot className="w-3 h-3" />
              <span>أراضٍ ({buildableVoids.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowOutlines((v) => !v)}
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
              showOutlines
                ? 'bg-sky-600 border-sky-400 text-white'
                : 'glass-hud text-slate-200 hover:text-white'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>الحدود</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
              showHeatmap
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'glass-hud text-slate-200 hover:text-white'
            }`}
          >
            <Flame className="w-3 h-3" />
            <span>الحرارية</span>
          </button>
        </div>
      </div>
    </div>
  );
}
