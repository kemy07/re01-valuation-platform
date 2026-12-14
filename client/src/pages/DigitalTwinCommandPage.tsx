import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  Calculator,
  Clock,
  Compass,
  FileText,
  Layers,
  MapPin,
  Move,
  Plus,
  RotateCcw,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wand2,
  X,
} from 'lucide-react';
import {
  ArchApartmentSvg,
  ArchCommercialSvg,
  ArchVillaSvg,
  IsoMallSvg,
  IsoMonorailSvg,
  IsoParkSvg,
  IsoSchoolSvg,
  IsoSkyscraperSvg,
  IsoUniversitySvg,
  NavDigitalTwin3DSvg,
} from '../components/ArchIcons.tsx';
import {
  type BuildingImpactInfo,
  type InterventionType,
  type RealDistrictBuilding,
  type RealPlacedIntervention,
  type SightlineRayGeo,
} from '../components/RealDistrict3DMap.tsx';
import { SatelliteImpactGISMap } from '../components/SatelliteImpactGISMap.tsx';
import { ArchitecturalCutaway3D } from '../components/ArchitecturalCutaway3D.tsx';
import { computeStreetAlignmentRotY, localPolyToGeoRing } from '../lib/urbanFootprints.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  checkBuildingLaw119Height,
  findNearestBuildablePlot,
  recommendOptimalSite,
  scanBuildableVoidPlots,
  validateInterventionPlacement,
} from '../lib/urbanPlacementValidator.ts';
import { ScenarioDecisionModal, type ScenarioSnapshot } from '../components/ScenarioDecisionModal.tsx';
import { apiFetch } from '../lib/api.ts';
import type { BuildingProps, ZoneRow } from '../types/index.ts';

interface DigitalTwinCommandPageProps {
  zones: ZoneRow[];
  settingsVersion: number;
  onStartValuationForBuilding: (b: BuildingProps) => void;
}

interface FloorRayResult {
  floor: number;
  usage: string;
  vertical_factor: number;
  view_status: 'مفتوحة' | 'محجوبة';
  view_delta_pct: number;
  occlusion_pct?: number;
  sunlight_hours?: number;
  facade_orientation?: 'بحري' | 'شرقي' | 'قبلي' | 'غربي';
  adjusted_ppm: number;
  unit_price: number;
  monthly_rent: number;
}

interface AffectedBuildingImpact extends BuildingImpactInfo {
  usage: string;
  floors: number;
  base_ppm: number;
  rent_delta_pct: number;
  nearest_intervention_m?: number | null;
  reasons: string[];
  floor_breakdown: FloorRayResult[];
}

interface SightlineRayLink {
  obstacle_id: string;
  obstacle_x: number;
  obstacle_z: number;
  building_id: string;
  building_x: number;
  building_z: number;
  distance_m: number;
  max_angle_deg: number;
  blocked_floors: number;
  total_floors: number;
}

interface FiscalImpactSummary {
  total_wealth_change_egp: number;
  annual_rental_uplift_egp: number;
  benefited_units_count: number;
  harmed_units_count: number;
  harm_compensation_est_egp: number;
  noise_affected_buildings: number;
  scope_ref?: string;
}

interface SimulationApiResponse {
  scenario_tag: string;
  settings_version: number;
  timeline_year: 0 | 1 | 3 | 5;
  timeline_stage: string;
  summary: {
    affected_count: number;
    avg_residential_delta_pct: number;
    avg_commercial_delta_pct: number;
    total_blocked_floors: number;
    max_positive_pct: number;
    max_negative_pct: number;
  };
  fiscal_impact?: FiscalImpactSummary;
  impacts: AffectedBuildingImpact[];
  sightline_rays?: SightlineRayLink[];
  compliance_note: string;
}

function fmtMillionEgp(egp: number): string {
  const sign = egp > 0 ? '+' : egp < 0 ? '-' : '';
  const abs = Math.abs(egp);
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)} مليار ج`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)} مليون ج`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000).toLocaleString('ar-EG')} ألف ج`;
  return `${sign}${Math.round(abs).toLocaleString('ar-EG')} ج`;
}

interface Real3DDistrictResponse {
  sector: string;
  sector_meta: { name: string; center: [number, number]; focal?: [number, number]; zone_id: string; count: number };
  sectors: Record<string, { name: string; center: [number, number]; focal?: [number, number]; zone_id: string; count: number }>;
  source: string;
  zone_polygons?: unknown;
  buildings: RealDistrictBuilding[];
  roads: Array<{ name: string | null; highway: string; coords: Array<[number, number]> }>;
}

const ASSETS: Array<{
  type: InterventionType;
  label: string;
  labelEn: string;
  impactTag: string;
  impactTagEn: string;
  icon: React.ReactNode;
}> = [
  { type: 'school', label: 'مدرسة دولية', labelEn: 'Intl School', impactTag: '+5% سكني', impactTagEn: '+5% Res', icon: <IsoSchoolSvg className="w-8 h-8" /> },
  { type: 'university', label: 'جامعة / كلية', labelEn: 'University', impactTag: '+10% · إيجار', impactTagEn: '+10% · Rent', icon: <IsoUniversitySvg className="w-8 h-8" /> },
  { type: 'tower', label: 'برج شاهق', labelEn: 'Tall Tower', impactTag: 'حجب رؤية', impactTagEn: 'Sightline', icon: <IsoSkyscraperSvg className="w-8 h-8" /> },
  { type: 'transit', label: 'محطة مونوريل', labelEn: 'Monorail', impactTag: '+12% نقل', impactTagEn: '+12% Transit', icon: <IsoMonorailSvg className="w-8 h-8" /> },
  { type: 'mall', label: 'مول تجاري', labelEn: 'Retail Mall', impactTag: '+8% تجاري', impactTagEn: '+8% Retail', icon: <IsoMallSvg className="w-8 h-8" /> },
  { type: 'park', label: 'حديقة مركزية', labelEn: 'Central Park', impactTag: '+4% حياة', impactTagEn: '+4% Liveability', icon: <IsoParkSvg className="w-8 h-8" /> },
];

function projectToLocalMeters(lng: number, lat: number, origin: [number, number]): { x: number; z: number } {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((origin[1] * Math.PI) / 180);
  return {
    x: Number(((lng - origin[0]) * mPerDegLng).toFixed(1)),
    z: Number(((lat - origin[1]) * mPerDegLat).toFixed(1)),
  };
}

function unprojectMetersToLngLat(x: number, z: number, origin: [number, number]): [number, number] {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((origin[1] * Math.PI) / 180);
  return [origin[0] + x / mPerDegLng, origin[1] + z / mPerDegLat];
}

export function DigitalTwinCommandPage({
  zones,
  settingsVersion,
  onStartValuationForBuilding,
}: DigitalTwinCommandPageProps) {
  const { lang, t, fmtMoney, fmtNum } = useLanguage();
  const [sector, setSector] = useState<'tag5-core' | 'yasmin-tag1' | 'madinaty-core' | 'rehab-core'>('tag5-core');
  const [districtMeta, setDistrictMeta] = useState<Real3DDistrictResponse | null>(null);
  const [initialBuildings, setInitialBuildings] = useState<RealDistrictBuilding[]>([]);
  const [buildings, setBuildings] = useState<RealDistrictBuilding[]>([]);
  const [interventions, setInterventions] = useState<RealPlacedIntervention[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [selectedInterventionId, setSelectedInterventionId] = useState<string | null>(null);
  const [movingInterventionId, setMovingInterventionId] = useState<string | null>(null);
  const [armedAsset, setArmedAsset] = useState<InterventionType | null>(null);
  const [newTowerFloors, setNewTowerFloors] = useState<number>(18);
  const [timelineYear, setTimelineYear] = useState<0 | 1 | 3 | 5>(5);
  const [simData, setSimData] = useState<SimulationApiResponse | null>(null);
    const [inspectTab, setInspectTab] = useState<'building' | 'neighbors' | 'floors'>('building');
  const [viewMode, setViewMode] = useState<'hybrid' | 'gis' | 'arch3d'>('hybrid');
  const [loadingSector, setLoadingSector] = useState(true);
  const [showBuildableVoids, setShowBuildableVoids] = useState(false);
  const [rejectedPreview, setRejectedPreview] = useState<{ ring: Array<[number, number]>; reason: string } | null>(null);
  const [placementFeedback, setPlacementFeedback] = useState<{
    tone: 'error' | 'warning' | 'ai' | 'info';
    title: string;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [savedScenarioA, setSavedScenarioA] = useState<ScenarioSnapshot | null>(null);
  const [memoOpen, setMemoOpen] = useState(false);

  // Load REAL Dense 100%-Mapped New Cairo OpenStreetMap buildings & streets
  useEffect(() => {
    setLoadingSector(true);
    apiFetch<Real3DDistrictResponse>(`/api/v1/real-3d-district?sector=${sector}`)
      .then((data) => {
        setDistrictMeta(data);
        setInitialBuildings(structuredClone(data.buildings));
        setBuildings(structuredClone(data.buildings));
        setInterventions([]);
        setSelectedInterventionId(null);
        setMovingInterventionId(null);
        setArmedAsset(null);
        setRejectedPreview(null);
        setPlacementFeedback(null);
        const firstValuable = data.buildings.find((b) => !b.is_civic && b.usage !== 'خدمي') || data.buildings[0];
        setSelectedBuildingId(firstValuable?.id || null);
      })
      .finally(() => setLoadingSector(false));
  }, [sector]);

  const originCenter: [number, number] = districtMeta?.sector_meta.center || [31.4322, 30.0094];

  // Run backend real-world meter simulation automatically whenever buildings, interventions, or timeline change
  const runSimulation = useCallback(async () => {
    if (buildings.length === 0) return;
    try {
      const focalCoords: [number, number] = districtMeta?.sector_meta.focal || originCenter;
      const focalM = projectToLocalMeters(focalCoords[0], focalCoords[1], originCenter);

      const res = await apiFetch<SimulationApiResponse>('/api/v1/simulate', {
        method: 'POST',
        body: JSON.stringify({
          timeline_year: timelineYear,
          use_real_meters: true,
          focal_x: focalM.x,
          focal_z: focalM.z,
          selected_building_id: selectedBuildingId,
          buildings: buildings.map((b) => {
            const m = projectToLocalMeters(b.center[0], b.center[1], originCenter);
            const side = Math.max(10, Math.round(Math.sqrt(b.footprint_m2)));
            return {
              id: b.id,
              name: b.name,
              usage: b.usage,
              is_civic: Boolean(b.is_civic || b.usage === 'خدمي'),
              x: m.x,
              z: m.z,
              width: side,
              depth: side,
              floors: b.floors,
              base_floors: b.base_floors,
              base_ppm: b.base_ppm,
              unit_area_m2: b.unit_area_m2,
              has_park_view: true,
            };
          }),
          interventions: interventions.map((inv) => {
            const m = projectToLocalMeters(inv.lng, inv.lat, originCenter);
            return {
              id: inv.id,
              type: inv.type,
              label: inv.label,
              x: m.x,
              z: m.z,
              floors: inv.floors,
            };
          }),
        }),
      });
      setSimData(res);
    } catch {
      // keep previous snapshot
    }
  }, [buildings, interventions, timelineYear, selectedBuildingId, districtMeta, originCenter[0], originCenter[1]]);

  useEffect(() => {
    const t = window.setTimeout(runSimulation, 110);
    return () => window.clearTimeout(t);
  }, [runSimulation]);

  const impactsMap = useMemo(() => {
    const m: Record<string, AffectedBuildingImpact> = {};
    for (const imp of simData?.impacts || []) m[imp.building_id] = imp;
    return m;
  }, [simData]);

  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.id === selectedBuildingId) || buildings[0] || null,
    [buildings, selectedBuildingId]
  );

  const selectedImpact = selectedBuilding ? impactsMap[selectedBuilding.id] : undefined;

  const topImpactedResidences = useMemo(() => {
    return (simData?.impacts || [])
      .filter((i) => Math.abs(i.delta_pct) >= 0.2 || i.blocked_floors > 0)
      .sort((a, b) => Math.abs(b.delta_pct) - Math.abs(a.delta_pct));
  }, [simData]);

  const sightlineRaysGeo: SightlineRayGeo[] = useMemo(() => {
    return (simData?.sightline_rays || []).map((ray) => ({
      from: unprojectMetersToLngLat(ray.obstacle_x, ray.obstacle_z, originCenter),
      to: unprojectMetersToLngLat(ray.building_x, ray.building_z, originCenter),
      angleDeg: ray.max_angle_deg,
      blockedFloors: ray.blocked_floors,
    }));
  }, [simData?.sightline_rays, originCenter[0], originCenter[1]]);

  const roads = districtMeta?.roads || [];

  // Legal Vacant Buildable Plots (free of OSM roads, sidewalks & existing buildings)
  const buildableVoids = useMemo(() => {
    if (buildings.length === 0) return [];
    return scanBuildableVoidPlots({
      center: originCenter,
      roads,
      buildings,
      existingInterventions: interventions,
      testType: armedAsset || 'school',
    });
  }, [originCenter[0], originCenter[1], roads, buildings, interventions, armedAsset]);

  // Egyptian Building Law 119/2008 height check for the selected real building
  const selectedBuildingLaw119 = useMemo(() => {
    if (!selectedBuilding) return null;
    return checkBuildingLaw119Height(
      selectedBuilding.center[0],
      selectedBuilding.center[1],
      selectedBuilding.floors,
      roads
    );
  }, [selectedBuilding, roads]);

  // Collect all active Building Law 119/2008 height warnings across placed towers & raised buildings
  const activeLaw119Warnings = useMemo(() => {
    const warnings: string[] = [];
    for (const inv of interventions) {
      if (inv.type === 'tower' && inv.floors) {
        const chk = checkBuildingLaw119Height(inv.lng, inv.lat, inv.floors, roads);
        if (!chk.compliant) warnings.push(`${inv.label}: ${chk.message}`);
      }
    }
    for (const b of buildings) {
      if (b.floors > b.base_floors) {
        const chk = checkBuildingLaw119Height(b.center[0], b.center[1], b.floors, roads);
        if (!chk.compliant) warnings.push(`${b.name}: ${chk.message}`);
      }
    }
    return warnings;
  }, [interventions, buildings, roads]);

  const buildCurrentSnapshot = (customLabel: string): ScenarioSnapshot => ({
    label: customLabel,
    sectorName: districtMeta?.sector_meta.name || 'القاهرة الجديدة',
    timelineYear,
    settingsVersion,
    interventionsSummary:
      interventions.length > 0
        ? interventions.map((i) => `${i.label}${i.floors ? ` (${i.floors} دور)` : ''}`)
        : ['الوضع القائم بدون تدخلات'],
    law119Warnings: activeLaw119Warnings,
    affectedCount: simData?.summary.affected_count ?? 0,
    avgResidentialDeltaPct: simData?.summary.avg_residential_delta_pct ?? 0,
    avgCommercialDeltaPct: simData?.summary.avg_commercial_delta_pct ?? 0,
    totalBlockedFloors: simData?.summary.total_blocked_floors ?? 0,
    totalWealthChangeEgp: simData?.fiscal_impact?.total_wealth_change_egp ?? 0,
    annualRentalUpliftEgp: simData?.fiscal_impact?.annual_rental_uplift_egp ?? 0,
    benefitedUnits: simData?.fiscal_impact?.benefited_units_count ?? 0,
    harmedUnits: simData?.fiscal_impact?.harmed_units_count ?? 0,
    harmCompensationEgp: simData?.fiscal_impact?.harm_compensation_est_egp ?? 0,
    noiseAffectedBuildings: simData?.fiscal_impact?.noise_affected_buildings ?? 0,
  });

  const commitValidIntervention = (
    type: InterventionType,
    lng: number,
    lat: number,
    floorsOverride?: number,
    customFeedback?: { tone: 'ai' | 'info' | 'warning'; title: string; message: string; actionLabel?: string; onAction?: () => void }
  ) => {
    const meta = ASSETS.find((a) => a.type === type);
    const id = `INV-${Date.now().toString().slice(-5)}`;
    const usedFloors = type === 'tower' ? (floorsOverride ?? newTowerFloors) : undefined;
    setInterventions((prev) => [
      ...prev,
      {
        id,
        type,
        label: meta?.label || type,
        lng: Number(lng.toFixed(6)),
        lat: Number(lat.toFixed(6)),
        floors: usedFloors,
      },
    ]);
    setArmedAsset(null);
    setRejectedPreview(null);
    setSelectedInterventionId(id);

    if (customFeedback) {
      setPlacementFeedback(customFeedback);
    } else if (type === 'tower' && usedFloors) {
      const law = checkBuildingLaw119Height(lng, lat, usedFloors, roads);
      if (!law.compliant) {
        setPlacementFeedback({
          tone: 'warning',
          title: 'تنبيه قانون البناء الموحد 119 لسنة 2008',
          message: law.message,
          actionLabel: `ضبط الارتفاع للحد القانوني (${law.legalMaxFloors} دور)`,
          onAction: () => {
            setInterventions((prev) => prev.map((it) => (it.id === id ? { ...it, floors: law.legalMaxFloors } : it)));
            setPlacementFeedback({
              tone: 'info',
              title: 'تمت مواءمة الارتفاع مع قانون 119/2008',
              message: `تم ضبط ارتفاع البرج إلى ${law.legalMaxFloors} دور بما يتوافق مع عرض الشارع (${law.streetWidthM}م).`,
            });
          },
        });
      } else {
        setPlacementFeedback(null);
      }
    } else {
      setPlacementFeedback(null);
    }
  };

  const placeIntervention = (type: InterventionType, lng: number, lat: number) => {
    const check = validateInterventionPlacement({
      type,
      lng,
      lat,
      floors: type === 'tower' ? newTowerFloors : undefined,
      roads,
      buildings,
      existingInterventions: interventions,
    });

    if (!check.valid) {
      setRejectedPreview({ ring: check.footprintRing, reason: check.reason });
      const snap = findNearestBuildablePlot({
        type,
        lng,
        lat,
        floors: type === 'tower' ? newTowerFloors : undefined,
        roads,
        buildings,
        existingInterventions: interventions,
      });
      setPlacementFeedback({
        tone: 'error',
        title:
          check.conflictType === 'road'
            ? 'ممنوع البناء على حرم الطريق'
            : check.conflictType === 'sidewalk'
              ? 'ممنوع البناء على الرصيف أو ممر المشاة'
              : check.conflictType === 'building'
                ? 'ممنوع التداخل مع مبنى قائم'
                : 'ممنوع التداخل مع تدخل سابق',
        message: check.reason,
        actionLabel: snap ? `توجيه تلقائي لأقرب أرض فضاء صالحة (${snap.shiftDistM}م)` : undefined,
        onAction: snap
          ? () =>
              commitValidIntervention(type, snap.lng, snap.lat, undefined, {
                tone: 'info',
                title: 'تم التوجيه التلقائي (Auto-Snap)',
                message: `تم وضع المبنى على أقرب قطعة أرض فضاء قانونية تبعد ${snap.shiftDistM}م خالية تمامًا من الطرق والأرصفة.`,
              })
          : undefined,
      });
      return;
    }

    commitValidIntervention(
      type,
      check.snappedLng,
      check.snappedLat,
      undefined,
      check.snappedToCorridor
        ? {
            tone: 'info',
            title: 'التصاق هندسي ذكي لمسار المونوريل',
            message: check.reason,
          }
        : undefined
    );
  };

  const removeIntervention = (id: string) => {
    setInterventions((prev) => prev.filter((i) => i.id !== id));
    if (selectedInterventionId === id) setSelectedInterventionId(null);
    if (movingInterventionId === id) setMovingInterventionId(null);
    setRejectedPreview(null);
  };

  const moveIntervention = (id: string, lng: number, lat: number) => {
    const target = interventions.find((i) => i.id === id);
    if (!target) return;

    const check = validateInterventionPlacement({
      type: target.type,
      lng,
      lat,
      floors: target.floors,
      roads,
      buildings,
      existingInterventions: interventions,
      ignoreInterventionId: id,
    });

    if (!check.valid) {
      setRejectedPreview({ ring: check.footprintRing, reason: check.reason });
      const snap = findNearestBuildablePlot({
        type: target.type,
        lng,
        lat,
        floors: target.floors,
        roads,
        buildings,
        existingInterventions: interventions,
        ignoreInterventionId: id,
      });
      setPlacementFeedback({
        tone: 'error',
        title: 'تم منع النقل — الموقع الجديد غير صالح للبناء',
        message: check.reason,
        actionLabel: snap ? `نقل لأقرب قطعة فضاء صالحة (${snap.shiftDistM}م)` : undefined,
        onAction: snap
          ? () => {
              setInterventions((prev) =>
                prev.map((i) => (i.id === id ? { ...i, lng: snap.lng, lat: snap.lat } : i))
              );
              setMovingInterventionId(null);
              setRejectedPreview(null);
              setPlacementFeedback({
                tone: 'info',
                title: 'تم نقل التدخل لأقرب قطعة فضاء قانونية',
                message: `نُقل «${target.label}» بنجاح إلى قطعة فضاء خالية من الطرق والأرصفة (${snap.shiftDistM}م).`,
              });
            }
          : undefined,
      });
      setMovingInterventionId(null);
      return;
    }

    setInterventions((prev) =>
      prev.map((i) => (i.id === id ? { ...i, lng: check.snappedLng, lat: check.snappedLat } : i))
    );
    setMovingInterventionId(null);
    setSelectedInterventionId(id);
    setRejectedPreview(null);
    setPlacementFeedback(null);
  };

  const handleAiOptimalSite = () => {
    const targetType: InterventionType = armedAsset || 'school';
    const rec = recommendOptimalSite({
      type: targetType,
      floors: targetType === 'tower' ? newTowerFloors : undefined,
      center: originCenter,
      roads,
      buildings,
      existingInterventions: interventions,
    });
    if (!rec) {
      setPlacementFeedback({
        tone: 'error',
        title: 'لم يتم العثور على قطعة فضاء شاغرة',
        message: 'القطاع مكتظ حاليًا أو جميع القطع الفضاء مشغولة؛ جرّب تصفير السيناريو أو التبديل لقطاع آخر.',
      });
      return;
    }
    setShowBuildableVoids(true);
    commitValidIntervention(targetType, rec.lng, rec.lat, undefined, {
      tone: 'ai',
      title: `اقتراح الذكاء الاصطناعي لأفضل موقع (${rec.score}/100)`,
      message: rec.reason,
    });
  };

  const updateSelectedBuildingFloors = (nextFloors: number) => {
    if (!selectedBuilding) return;
    setBuildings((prev) => prev.map((b) => (b.id === selectedBuilding.id ? { ...b, floors: nextFloors } : b)));
  };

  // Smart Satellite Capture: clicking ANY house on the Satellite map that isn't in OSM creates/moves a live analyzable 3D+GIS parcel!
  const captureSatelliteBuilding = useCallback(
    async (lng: number, lat: number) => {
      const mPerDegLat = 111320;
      const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);

      // Snap rotation angle & fallback zone baseline to nearest real building in the same block!
      let nearestRef = buildings.find((b) => b.id !== 'SAT-CAPTURED-1' && !b.is_civic) || buildings[0];
      let minDist = Infinity;
      for (const b of buildings) {
        if (b.id === 'SAT-CAPTURED-1') continue;
        const d = Math.hypot((b.center[0] - lng) * mPerDegLng, (b.center[1] - lat) * mPerDegLat);
        if (d < minDist) {
          minDist = d;
          nearestRef = b;
        }
      }

      // Use exact shared street alignment & articulated Egyptian L-setback architectural footprint (not a boring rectangle!)
      const rotY = computeStreetAlignmentRotY(lng, lat, districtMeta?.roads || [], buildings);
      const articulatedLocal: Array<[number, number]> = [
        [-8.5, -7.2],
        [8.5, -7.2],
        [8.5, 6.8],
        [1.8, 6.8],
        [1.8, 4.2],
        [-2.8, 4.2],
        [-2.8, 6.8],
        [-8.5, 6.8],
      ];
      const ring = localPolyToGeoRing(articulatedLocal, lng, lat, rotY);

      const capturedId = 'SAT-CAPTURED-1';
      const initialCaptured: RealDistrictBuilding = {
        id: capturedId,
        osm_id: 9990001,
        sector,
        zone_id: nearestRef?.zone_id || districtMeta?.sector_meta.zone_id || 'nc-choueifat',
        zone_code: nearestRef?.zone_code || 'NC',
        zone_name: nearestRef?.zone_name || 'القاهرة الجديدة',
        nearest_landmark: nearestRef?.nearest_landmark,
        nearest_landmark_m: nearestRef?.nearest_landmark_m,
        name: 'مبنى ملتقط من القمر الصناعي',
        usage: 'سكني',
        is_civic: false,
        floors: 4,
        base_floors: 4,
        footprint_m2: 226,
        unit_area_m2: 185,
        base_ppm: nearestRef?.base_ppm || 48000,
        center: [lng, lat],
        ring,
      };

      setBuildings((prev) => [...prev.filter((b) => b.id !== capturedId), initialCaptured]);
      setSelectedInterventionId(null);
      setSelectedBuildingId(capturedId);
      setInspectTab('building');

      // Enrich asynchronously with exact backend Homogeneous Zone & nearest landmark
      try {
        const resolved = await apiFetch<{
          zone?: { id: string; code: string; shortName: string; residential_avg: number };
          live_zone?: { residential_avg: number };
          nearest_landmarks?: Array<{ name: string; distance_m: number }>;
        }>(`/api/v1/resolve-location?lat=${lat}&lng=${lng}`);
        const z = resolved.zone;
        const lm = resolved.nearest_landmarks?.[0];
        if (z) {
          setBuildings((prev) =>
            prev.map((b) =>
              b.id === capturedId
                ? {
                    ...b,
                    zone_id: z.id,
                    zone_code: z.code,
                    zone_name: z.shortName,
                    base_ppm: Math.round(resolved.live_zone?.residential_avg || z.residential_avg || b.base_ppm),
                    nearest_landmark: lm?.name || b.nearest_landmark,
                    nearest_landmark_m: lm?.distance_m ?? b.nearest_landmark_m,
                  }
                : b
            )
          );
        }
      } catch {
        // Keep nearest-neighbor fallback offline cleanly
      }
    },
    [buildings, sector, districtMeta]
  );

  const handleSelectExistingBuilding = useCallback((id: string) => {
    setSelectedInterventionId(null);
    setSelectedBuildingId(id);
    setInspectTab('building');
    if (id !== 'SAT-CAPTURED-1') {
      // Remove unedited temporary satellite capture so sector remains crisp
      setBuildings((prev) =>
        prev.filter((b) => b.id !== 'SAT-CAPTURED-1' || b.floors !== b.base_floors)
      );
    }
  }, []);

  const resetScenario = () => {
    setBuildings(structuredClone(initialBuildings));
    setInterventions([]);
    setSelectedInterventionId(null);
    setArmedAsset(null);
    setRejectedPreview(null);
    setPlacementFeedback(null);
    setTimelineYear(5);
  };

  // Real-World Fifth Settlement 1-Click Demo Scenarios (auto-snapped strictly to legal buildable plots!)
  const applyPresetScenario = (preset: 'tower_block' | 'university' | 'combo') => {
    setBuildings(structuredClone(initialBuildings));
    setTimelineYear(5);
    setArmedAsset(null);
    setRejectedPreview(null);
    const [cLng, cLat] = originCenter;

    const placeLegal = (
      existing: RealPlacedIntervention[],
      item: RealPlacedIntervention
    ): RealPlacedIntervention => {
      const check = validateInterventionPlacement({
        type: item.type,
        lng: item.lng,
        lat: item.lat,
        floors: item.floors,
        roads,
        buildings: initialBuildings,
        existingInterventions: existing,
      });
      if (check.valid) {
        return { ...item, lng: check.snappedLng, lat: check.snappedLat };
      }
      const snap = findNearestBuildablePlot({
        type: item.type,
        lng: item.lng,
        lat: item.lat,
        floors: item.floors,
        roads,
        buildings: initialBuildings,
        existingInterventions: existing,
      });
      return snap ? { ...item, lng: snap.lng, lat: snap.lat } : item;
    };

    if (preset === 'tower_block') {
      const t = placeLegal([], {
        id: 'INV-REAL-TOWER',
        type: 'tower',
        label: 'برج متعدد الأدوار',
        lng: Number((cLng + 0.0006).toFixed(6)),
        lat: Number((cLat + 0.0012).toFixed(6)),
        floors: 20,
      });
      setInterventions([t]);
      setSelectedInterventionId(t.id);
      setInspectTab('floors');
      const law = checkBuildingLaw119Height(t.lng, t.lat, 20, roads);
      setPlacementFeedback(
        !law.compliant
          ? {
              tone: 'warning',
              title: 'ملاحظة قانون البناء 119/2008 على السيناريو',
              message: law.message,
              actionLabel: `ضبط للحد القانوني (${law.legalMaxFloors} دور)`,
              onAction: () => {
                setInterventions((prev) => prev.map((it) => (it.id === t.id ? { ...it, floors: law.legalMaxFloors } : it)));
                setPlacementFeedback(null);
              },
            }
          : null
      );
    } else if (preset === 'university') {
      const u = placeLegal([], {
        id: 'INV-REAL-UNIV',
        type: 'university',
        label: 'جامعة / فرع جامعة',
        lng: Number((cLng - 0.0011).toFixed(6)),
        lat: Number((cLat - 0.0004).toFixed(6)),
      });
      setInterventions([u]);
      setSelectedInterventionId(u.id);
      setInspectTab('neighbors');
      setPlacementFeedback(null);
    } else {
      const list: RealPlacedIntervention[] = [];
      const mono = placeLegal(list, {
        id: 'INV-REAL-MONO',
        type: 'transit',
        label: 'محطة مونوريل ذكية',
        lng: Number((cLng + 0.0014).toFixed(6)),
        lat: Number((cLat + 0.0014).toFixed(6)),
      });
      list.push(mono);
      const sch = placeLegal(list, {
        id: 'INV-REAL-SCH',
        type: 'school',
        label: 'مدرسة دولية',
        lng: Number((cLng - 0.0014).toFixed(6)),
        lat: Number((cLat - 0.0006).toFixed(6)),
      });
      list.push(sch);
      const twr = placeLegal(list, {
        id: 'INV-REAL-TWR',
        type: 'tower',
        label: 'برج متعدد الأدوار',
        lng: Number((cLng + 0.0005).toFixed(6)),
        lat: Number((cLat + 0.0009).toFixed(6)),
        floors: 18,
      });
      list.push(twr);
      setInterventions(list);
      setSelectedInterventionId(sch.id);
      setInspectTab('neighbors');
      setPlacementFeedback(null);
    }
  };

  const handleEvaluateSelected = () => {
    if (!selectedBuilding) return;
    const z = zones.find((x) => x.id === selectedBuilding.zone_id);
    onStartValuationForBuilding({
      id: selectedBuilding.id,
      zone_id: selectedBuilding.zone_id,
      zone_name: z?.name || selectedBuilding.name,
      city: 'القاهرة الجديدة',
      title: selectedBuilding.name,
      usage: selectedBuilding.usage === 'فيلا' ? 'سكني' : selectedBuilding.usage,
      floors: selectedBuilding.floors,
      height: selectedBuilding.floors * 3.5,
      price_per_m2: selectedImpact?.new_ppm || selectedBuilding.base_ppm,
      confidence: z?.confidence || 85,
      year_built: 2021,
      typical_area_m2: selectedBuilding.unit_area_m2,
      lng: selectedBuilding.center[0],
      lat: selectedBuilding.center[1],
    });
  };

  return (
    <div className="space-y-4">
      {/* Clean Single-Row 3D Twin Studio Toolbar (Zero Bloated Stacked Banners) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t('اختر القطاع', 'Select district sector')}
            value={sector}
            onChange={(e) => setSector(e.target.value as typeof sector)}
            className="h-9 px-3 rounded-xl font-bold min-w-[180px] cursor-pointer"
          >
            {[
              { id: 'tag5-core' as const, label: t('الحي الأول والثاني', 'District 1 & 2'), fallbackCnt: 829 },
              { id: 'yasmin-tag1' as const, label: t('الياسمين والتجمع 1', 'Yasmin & 1st Sett.'), fallbackCnt: 456 },
              { id: 'madinaty-core' as const, label: t('مدينتي', 'Madinaty'), fallbackCnt: 324 },
              { id: 'rehab-core' as const, label: t('الرحاب', 'Al-Rehab'), fallbackCnt: 141 },
            ].map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({districtMeta?.sectors?.[s.id]?.count ?? s.fallbackCnt})
              </option>
            ))}
          </select>

          <div className="seg-track flex rounded-xl p-0.5 gap-0.5">
            {[
              { id: 'hybrid' as const, label: t('مزدوج', 'Split') },
              { id: 'gis' as const, label: t('خريطة', 'GIS') },
              { id: 'arch3d' as const, label: t('3D', '3D') },
            ].map((vm) => (
              <button
                key={vm.id}
                type="button"
                onClick={() => setViewMode(vm.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition whitespace-nowrap ${
                  viewMode === vm.id ? 'btn-sovereign' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {vm.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label={t('سيناريو جاهز', 'Quick scenario preset')}
            defaultValue=""
            onChange={(e) => {
              const v = e.target.value as '' | 'university' | 'tower_block' | 'combo';
              if (v) {
                applyPresetScenario(v);
                e.target.value = '';
              }
            }}
            className="h-9 px-3 rounded-xl font-semibold cursor-pointer"
          >
            <option value="">{t('سيناريو فوري ▾', 'Quick Scenario ▾')}</option>
            <option value="university">{t('إضافة جامعة (+10%)', 'Add University (+10%)')}</option>
            <option value="tower_block">{t('برج 20 دور (حجب رؤية)', '20-Floor Tower (Occlusion)')}</option>
            <option value="combo">{t('سيناريو مركّب (+18%)', 'Transit + School Combo')}</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setSavedScenarioA(buildCurrentSnapshot(t('السيناريو A', 'Scenario A')));
              setPlacementFeedback({
                tone: 'info',
                title: t('تم حفظ سيناريو A', 'Saved Scenario A'),
                message: t('عدّل التدخلات ثم اضغط «مذكرة PDF» للمقارنة.', 'Modify scenario then click PDF Brief to compare.'),
              });
            }}
            className={`h-9 px-3 rounded-xl border font-bold flex items-center gap-1 cursor-pointer transition ${
              savedScenarioA
                ? 'bg-[var(--accent-primary-soft)] border-emerald-500/40 text-emerald-400'
                : 'elevated-box text-[var(--text-secondary)] hover:text-[var(--text-main)]'
            }`}
          >
            {savedScenarioA ? <BookmarkCheck className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
            <span>{savedScenarioA ? t('A ✓', 'A ✓') : t('حفظ A', 'Save A')}</span>
          </button>

          <button
            type="button"
            onClick={() => setMemoOpen(true)}
            className="h-9 px-3.5 rounded-xl btn-sovereign font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{savedScenarioA ? t('مقارنة PDF', 'Compare PDF') : t('تقرير PDF', 'PDF Brief')}</span>
          </button>

          <button
            type="button"
            onClick={resetScenario}
            className="h-9 px-2.5 rounded-xl elevated-box hover:border-rose-500/40 text-[var(--text-muted)] hover:text-rose-400 font-bold flex items-center gap-1 cursor-pointer"
            title={t('تصفير السيناريو', 'Reset scenario')}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('تصفير', 'Reset')}</span>
          </button>
        </div>
      </div>

      {/* Live Site Clearance Guard / Law 119 / AI Optimal Site Action Banner */}
      {placementFeedback && (
        <div
          className={`anim-stage-enter p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-sm ${
            placementFeedback.tone === 'error'
              ? 'bg-rose-500/12 border-rose-500/40 text-rose-400'
              : placementFeedback.tone === 'warning'
                ? 'bg-amber-500/12 border-amber-500/40 text-amber-400'
                : placementFeedback.tone === 'ai'
                  ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-400'
                  : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-400'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            {placementFeedback.tone === 'error' || placementFeedback.tone === 'warning' ? (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            ) : placementFeedback.tone === 'ai' ? (
              <Wand2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <Compass className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-extrabold">{placementFeedback.title}</div>
              <div className="text-[11px] opacity-90 leading-snug mt-0.5">{placementFeedback.message}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {placementFeedback.actionLabel && placementFeedback.onAction && (
              <button
                type="button"
                onClick={placementFeedback.onAction}
                className="px-3 py-1.5 rounded-xl btn-sovereign text-[11px] font-extrabold cursor-pointer"
              >
                {placementFeedback.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPlacementFeedback(null);
                setRejectedPreview(null);
              }}
              className="p-1.5 rounded-lg elevated-box hover:border-red-400 cursor-pointer"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ================= HERO DUAL STAGE (UNOBSTRUCTED SATELLITE GIS + 3D) ================= */}
      <div className="space-y-2">
        {loadingSector && buildings.length === 0 ? (
          <div className="w-full h-[500px] surface-card rounded-2xl flex items-center justify-center text-xs text-[var(--text-muted)]">
            جاري تحميل خريطة المنطقة والمجسّم ثلاثي الأبعاد...
          </div>
        ) : viewMode === 'hybrid' ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
            <div className="h-[500px]">
              <SatelliteImpactGISMap
                key={`gis-${sector}`}
                center={originCenter}
                buildings={buildings}
                roads={districtMeta?.roads || []}
                zonePolygons={districtMeta?.zone_polygons}
                sightlineRays={sightlineRaysGeo}
                interventions={interventions}
                impactsById={impactsMap}
                selectedBuildingId={selectedBuildingId}
                selectedInterventionId={selectedInterventionId}
                armedAsset={armedAsset}
                movingInterventionId={movingInterventionId}
                buildableVoids={buildableVoids}
                showBuildableVoids={showBuildableVoids}
                onToggleBuildableVoids={() => setShowBuildableVoids((v) => !v)}
                rejectedPreview={rejectedPreview}
                onSelectBuilding={handleSelectExistingBuilding}
                onCaptureSatelliteBuilding={captureSatelliteBuilding}
                onPlaceIntervention={placeIntervention}
                onMoveIntervention={moveIntervention}
                onSelectIntervention={setSelectedInterventionId}
              />
            </div>
            <div className="h-[500px]">
              <ArchitecturalCutaway3D
                building={selectedBuilding}
                allBuildings={buildings}
                roads={districtMeta?.roads || []}
                impactsById={impactsMap}
                floorBreakdown={selectedImpact?.floor_breakdown || []}
                blockedFloors={selectedImpact?.blocked_floors || 0}
                deltaPct={selectedImpact?.delta_pct || 0}
                interventions={interventions}
                selectedInterventionId={selectedInterventionId}
                nearestTowerDistM={selectedImpact?.nearest_intervention_m ?? undefined}
                onSelectBuilding={handleSelectExistingBuilding}
                onSelectIntervention={setSelectedInterventionId}
              />
            </div>
          </div>
        ) : viewMode === 'gis' ? (
          <div className="h-[540px]">
            <SatelliteImpactGISMap
              key={`gis-full-${sector}`}
              center={originCenter}
              buildings={buildings}
              roads={districtMeta?.roads || []}
              zonePolygons={districtMeta?.zone_polygons}
              sightlineRays={sightlineRaysGeo}
              interventions={interventions}
              impactsById={impactsMap}
              selectedBuildingId={selectedBuildingId}
              selectedInterventionId={selectedInterventionId}
              armedAsset={armedAsset}
              movingInterventionId={movingInterventionId}
              buildableVoids={buildableVoids}
              showBuildableVoids={showBuildableVoids}
              onToggleBuildableVoids={() => setShowBuildableVoids((v) => !v)}
              rejectedPreview={rejectedPreview}
              onSelectBuilding={handleSelectExistingBuilding}
              onCaptureSatelliteBuilding={captureSatelliteBuilding}
              onPlaceIntervention={placeIntervention}
              onMoveIntervention={moveIntervention}
              onSelectIntervention={setSelectedInterventionId}
            />
          </div>
        ) : (
          <div className="h-[540px]">
            <ArchitecturalCutaway3D
              building={selectedBuilding}
              allBuildings={buildings}
              roads={districtMeta?.roads || []}
              impactsById={impactsMap}
              floorBreakdown={selectedImpact?.floor_breakdown || []}
              blockedFloors={selectedImpact?.blocked_floors || 0}
              deltaPct={selectedImpact?.delta_pct || 0}
              interventions={interventions}
              selectedInterventionId={selectedInterventionId}
              nearestTowerDistM={selectedImpact?.nearest_intervention_m ?? undefined}
              onSelectBuilding={handleSelectExistingBuilding}
              onSelectIntervention={setSelectedInterventionId}
            />
          </div>
        )}

        {/* Unified Clean Hairline Impact & Legend Bar */}
        <div className="surface-card rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-[var(--border-subtle)] text-xs">
          <div className="p-3.5 space-y-0.5">
            <div className="text-[11px] text-[var(--text-muted)]">{t('أثر القيمة السوقية للحي', 'District Value Uplift')}</div>
            <div
              className={`text-sm font-extrabold tabular-nums ${
                (simData?.fiscal_impact?.total_wealth_change_egp ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {simData?.fiscal_impact ? fmtMoney(simData.fiscal_impact.total_wealth_change_egp) : '—'}
            </div>
          </div>
          <div className="p-3.5 space-y-0.5">
            <div className="text-[11px] text-[var(--text-muted)]">{t('أثر الإيجار السنوي الاسترشادي', 'Annual Rental Uplift')}</div>
            <div className="text-sm font-extrabold text-amber-400 tabular-nums">
              {simData?.fiscal_impact ? `${fmtMoney(simData.fiscal_impact.annual_rental_uplift_egp)} / ${t('سنة', 'yr')}` : '—'}
            </div>
          </div>
          <div className="p-3.5 space-y-0.5">
            <div className="text-[11px] text-[var(--text-muted)]">{t('المباني المتأثرة / متوسط السكني', 'Affected / Avg Res.')}</div>
            <div className="text-sm font-extrabold tabular-nums flex items-center gap-2">
              <span className="bidi-num">{simData?.summary.affected_count ?? 0} / {buildings.length}</span>
              <span className={(simData?.summary.avg_residential_delta_pct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                ({(simData?.summary.avg_residential_delta_pct ?? 0) > 0 ? '+' : ''}
                {simData?.summary.avg_residential_delta_pct ?? 0}%)
              </span>
            </div>
          </div>
          <div className="p-3.5 space-y-0.5">
            <div className="text-[11px] text-[var(--text-muted)]">{t('أدوار محجوبة / ضوضاء (<55م)', 'Blocked Floors / Noise')}</div>
            <div className="text-sm font-extrabold tabular-nums">
              <span className="text-amber-400">{simData?.summary.total_blocked_floors ?? 0} {t('دور', 'fl')}</span>
              <span className="text-[var(--text-muted)] font-normal"> · {simData?.fiscal_impact?.noise_affected_buildings ?? 0} {t('مبنى', 'bldg')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ================= CLEAN 2-PANEL STUDIO DECK (5 Cols Tools + 7 Cols Tabbed Inspector) ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start text-xs">
        {/* PANEL 1: Urban Interventions + Timeline */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-sm text-[var(--text-main)]">
              {t('إضافة تدخل عمراني', 'Add Urban Intervention')}
            </span>
            <button
              type="button"
              onClick={handleAiOptimalSite}
              className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary-soft)] text-emerald-400 hover:bg-emerald-500/20 font-bold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>{t('اقتراح موقع بالذكاء الاصطناعي', 'AI Optimal Site')}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {ASSETS.map((a) => {
              const isArmed = armedAsset === a.type;
              return (
                <button
                  key={a.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/re01-asset', a.type);
                  }}
                  onClick={() => {
                    const next = isArmed ? null : a.type;
                    setArmedAsset(next);
                    if (next && viewMode === 'arch3d') setViewMode('hybrid');
                  }}
                  className={`p-2.5 rounded-xl border text-center flex flex-col items-center gap-1.5 cursor-grab active:cursor-grabbing transition-colors ${
                    isArmed
                      ? 'bg-[var(--accent-primary-soft)] border-emerald-500 text-emerald-400'
                      : 'elevated-box hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="w-8 h-8 flex items-center justify-center">{a.icon}</span>
                  <div className="font-bold text-[11px] leading-tight">{lang === 'en' ? a.labelEn : a.label}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{lang === 'en' ? a.impactTagEn : a.impactTag}</div>
                </button>
              );
            })}
          </div>
          {armedAsset && (
            <div className="px-3 py-2 rounded-xl bg-[var(--accent-primary-soft)] text-emerald-400 text-[11px] font-bold">
              {t('اضغط على أي قطعة أرض فضاء في الخريطة (أعلى اليمين) لوضع العنصر.', 'Click any vacant plot on the GIS map above to place.')}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
            <div className="space-y-1.5">
              <div className="flex justify-between font-semibold text-[var(--text-secondary)]">
                <span>{t('ارتفاع البرج الجديد', 'New Tower Height')}</span>
                <span className="text-emerald-400 font-bold">{newTowerFloors} {t('دور', 'fl')}</span>
              </div>
              <input
                type="range"
                min={8}
                max={26}
                value={newTowerFloors}
                onChange={(e) => setNewTowerFloors(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between font-semibold text-[var(--text-secondary)]">
                <span>{t('الأفق الزمني', 'Timeline')}</span>
                <span className="text-amber-400 font-bold">{t(`سنة ${timelineYear}`, `Year ${timelineYear}`)}</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {([0, 1, 3, 5] as const).map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setTimelineYear(yr)}
                    className={`py-1 rounded-lg font-bold border cursor-pointer transition text-[11px] ${
                      timelineYear === yr
                        ? 'btn-sovereign'
                        : 'elevated-box text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {interventions.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <div className="text-[11px] font-bold text-[var(--text-muted)]">
                {t(`التدخلات النشطة (${interventions.length})`, `Placed Interventions (${interventions.length})`)}
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {interventions.map((inv) => (
                  <div
                    key={inv.id}
                    onClick={() => setSelectedInterventionId(inv.id)}
                    className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition ${
                      selectedInterventionId === inv.id ? 'bg-[var(--accent-primary-soft)] border-emerald-500/40' : 'elevated-box'
                    }`}
                  >
                    <span className="font-bold truncate">
                      {inv.label} {inv.floors ? `(${inv.floors})` : ''}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setArmedAsset(null);
                          setMovingInterventionId(movingInterventionId === inv.id ? null : inv.id);
                        }}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          movingInterventionId === inv.id ? 'bg-amber-500 text-slate-950' : 'text-[var(--text-muted)] hover:text-emerald-400'
                        }`}
                        title={t('تحريك', 'Move')}
                      >
                        <Move className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeIntervention(inv.id);
                        }}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                        title={t('حذف', 'Remove')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* PANEL 2: Clean Tabbed Building & Impact Inspector */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] -mt-1">
            {[
              { id: 'building' as const, label: t('المبنى المحدد', 'Selected Building') },
              { id: 'neighbors' as const, label: `${t('المساكن المتأثرة', 'Affected')} (${topImpactedResidences.length})` },
              { id: 'floors' as const, label: t('الأدوار وأشعة الرؤية', 'Floors & Sightlines') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectTab(tab.id)}
                className={`px-3.5 py-2.5 border-b-2 font-bold cursor-pointer transition-colors -mb-px whitespace-nowrap ${
                  inspectTab === tab.id
                    ? 'border-emerald-500 text-emerald-400'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {inspectTab === 'building' && selectedBuilding && (
            <div className="space-y-4 anim-stage-enter">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-emerald-400">
                    {selectedBuilding.zone_code ? `${selectedBuilding.zone_code} · ${selectedBuilding.zone_name}` : t('مبنى حقيقي', 'Real Building')} · {selectedBuilding.usage} · {selectedBuilding.footprint_m2}م²
                  </div>
                  <h2 className="text-base font-extrabold mt-0.5 text-[var(--text-main)] m-0 truncate">{selectedBuilding.name}</h2>
                </div>
                {selectedImpact && (
                  <span
                    className={`px-2.5 py-1 rounded-lg font-extrabold shrink-0 ${
                      selectedImpact.delta_pct > 0
                        ? 'bg-[var(--accent-primary-soft)] text-emerald-400'
                        : selectedImpact.delta_pct < 0
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'elevated-box text-[var(--text-muted)]'
                    }`}
                  >
                    {selectedImpact.delta_pct > 0 ? '+' : ''}
                    {selectedImpact.delta_pct}%
                  </span>
                )}
              </div>

              {/* Floor Extension Slider */}
              <div className="p-3.5 rounded-xl elevated-box space-y-2">
                <div className="flex items-center justify-between font-bold">
                  <span>{t('تعلية الأدوار (مباشر 3D)', 'Adjust Floors (Live 3D)')}</span>
                  <span className="text-emerald-400">
                    {selectedBuilding.floors} {t('دور', 'fl')} ({t('الأصل', 'base')} {selectedBuilding.base_floors})
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={24}
                  value={selectedBuilding.floors}
                  onChange={(e) => updateSelectedBuildingFloors(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
                {selectedBuildingLaw119 && (
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={selectedBuildingLaw119.compliant ? 'text-emerald-400' : 'text-amber-400 font-bold'}>
                      {t('قانون 119/2008:', 'Law 119/2008:')} {selectedBuildingLaw119.legalMaxFloors} {t('دور كحد أقصى', 'max floors')}
                      {selectedBuildingLaw119.compliant ? ' ✓' : ' ⚠'}
                    </span>
                    {!selectedBuildingLaw119.compliant && (
                      <button
                        type="button"
                        onClick={() => updateSelectedBuildingFloors(selectedBuildingLaw119.legalMaxFloors)}
                        className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-bold cursor-pointer"
                      >
                        {t('ضبط تلقائي', 'Auto-fit')}
                      </button>
                    )}
                  </div>
                )}
                {selectedBuilding.id === 'SAT-CAPTURED-1' && (
                  <div className="pt-2 flex items-center gap-1.5">
                    {(['فيلا', 'سكني', 'تجاري'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() =>
                          setBuildings((prev) =>
                            prev.map((b) =>
                              b.id === 'SAT-CAPTURED-1'
                                ? { ...b, usage: u, floors: u === 'فيلا' ? Math.min(b.floors, 3) : b.floors }
                                : b
                            )
                          )
                        }
                        className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer flex items-center justify-center gap-1.5 transition ${
                          selectedBuilding.usage === u
                            ? 'btn-sovereign'
                            : 'surface-card text-[var(--text-muted)] hover:border-emerald-500/40'
                        }`}
                      >
                        {u === 'فيلا' ? (
                          <>
                            <ArchVillaSvg className="w-3.5 h-3.5" />
                            <span>{t('فيلا', 'Villa')}</span>
                          </>
                        ) : u === 'سكني' ? (
                          <>
                            <ArchApartmentSvg className="w-3.5 h-3.5" />
                            <span>{t('عمارة', 'Apt')}</span>
                          </>
                        ) : (
                          <>
                            <ArchCommercialSvg className="w-3.5 h-3.5" />
                            <span>{t('تجاري', 'Retail')}</span>
                          </>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedBuilding.is_civic || selectedBuilding.usage === 'خدمي' ? (
                <div className="p-3.5 rounded-xl elevated-box text-[var(--text-secondary)]">
                  {t('منشأة خدمية عامة — مستثناة من تسعير الشقق السكنية.', 'Public civic facility — excluded from residential pricing.')}
                </div>
              ) : (
                <>
                  {selectedImpact && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl elevated-box">
                        <div className="text-[11px] text-[var(--text-muted)]">{t('سعر المتر بعد الأثر', 'Adjusted Price/m²')}</div>
                        <div className="text-base font-extrabold text-emerald-400 tabular-nums mt-0.5">
                          {selectedImpact.new_ppm.toLocaleString('ar-EG')} {t('ج/م²', 'EGP/m²')}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] line-through tabular-nums">
                          {selectedBuilding.base_ppm.toLocaleString('ar-EG')}
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl elevated-box">
                        <div className="text-[11px] text-[var(--text-muted)]">{t('فرق قيمة الوحدة', 'Unit Value Change')}</div>
                        <div
                          className={`text-base font-extrabold bidi-num mt-0.5 ${
                            selectedImpact.delta_unit_egp >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {selectedImpact.delta_unit_egp > 0 ? '+' : ''}
                          {selectedImpact.delta_unit_egp.toLocaleString('ar-EG')} {t('ج', 'EGP')}
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleEvaluateSelected}
                    className="w-full h-10 rounded-xl btn-sovereign font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Calculator className="w-4 h-4" />
                    <span>{t('فتح تقييم كامل لهذا المبنى', 'Run Full FRA 191 Valuation')}</span>
                  </button>
                </>
              )}
            </div>
          )}

          {inspectTab === 'neighbors' && (
            <div className="divide-y divide-[var(--border-subtle)] max-h-[320px] overflow-y-auto anim-stage-enter">
              {topImpactedResidences.length === 0 ? (
                <div className="py-10 text-center text-[var(--text-muted)]">
                  {t('أضف تدخلًا عمرانيًا أو اختر سيناريو فوريًا لمشاهدة المباني المتأثرة.', 'Add an intervention or pick a preset scenario to inspect impacted buildings.')}
                </div>
              ) : (
                topImpactedResidences.slice(0, 14).map((imp) => (
                  <button
                    key={imp.building_id}
                    type="button"
                    onClick={() => {
                      setSelectedBuildingId(imp.building_id);
                      setInspectTab('building');
                    }}
                    className="w-full text-right py-2.5 px-2 hover:bg-[var(--bg-elevated)] rounded-lg flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{imp.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">{imp.reasons[0]}</div>
                    </div>
                    <span
                      className={`font-extrabold flex items-center gap-1 shrink-0 ${
                        imp.delta_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {imp.delta_pct >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                      {imp.delta_pct > 0 ? '+' : ''}
                      {imp.delta_pct}%
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {inspectTab === 'floors' && (
            <div className="divide-y divide-[var(--border-subtle)] max-h-[320px] overflow-y-auto anim-stage-enter">
              {(selectedImpact?.floor_breakdown || []).map((fl) => {
                const isBlocked = fl.view_status === 'محجوبة';
                return (
                  <div key={fl.floor} className="py-2.5 px-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-6 h-6 rounded-full font-mono font-bold text-[11px] flex items-center justify-center ${
                          isBlocked ? 'bg-rose-500/15 text-rose-400' : 'bg-[var(--accent-primary-soft)] text-emerald-400'
                        }`}
                      >
                        {fl.floor}
                      </span>
                      <div>
                        <div className="font-bold">{t(`الدور ${fl.floor}`, `Floor ${fl.floor}`)}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {fl.facade_orientation || 'بحري'} · {fl.sunlight_hours ?? 8.0}h
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-[11px] font-bold ${isBlocked ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {fl.view_status}
                      </span>
                      <span className="font-extrabold tabular-nums">{fl.adjusted_ppm.toLocaleString('ar-EG')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ScenarioDecisionModal
        open={memoOpen}
        onClose={() => setMemoOpen(false)}
        scenarioA={savedScenarioA}
        scenarioB={buildCurrentSnapshot(savedScenarioA ? 'السيناريو البديل B' : 'السيناريو الحالي')}
      />
    </div>
  );
}
