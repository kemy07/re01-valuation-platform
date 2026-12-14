/**
 * 3D Master-Planned Architectural Districts for New Cairo (5th Settlement) & Sheikh Zayed.
 * Coordinates are in Three.js world units (1 unit = 4 real meters, total block = ~600m x 520m).
 * Includes named buildings, central landscaped park, arterial boulevards, and highlighted empty plots
 * ready for drag-and-drop Urban Interventions (School, University, Tower, Monorail, Mall, Park).
 */

export interface CityBuildingBlueprint {
  id: string;
  name: string;
  zone_id: string;
  zone_name: string;
  usage: 'سكني' | 'تجاري' | 'إداري' | 'فندقي' | 'فيلا';
  x: number;
  z: number;
  width: number;
  depth: number;
  floors: number;
  base_floors: number;
  base_ppm: number;
  unit_area_m2: number;
  style: 'tower_emerald' | 'tower_sapphire' | 'tower_gold' | 'res_sandstone' | 'res_ivory' | 'res_warmgray' | 'villa';
  has_park_view: boolean;
}

export interface EmptyPlotBlueprint {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface CitySceneBlueprint {
  city: 'القاهرة الجديدة' | 'الشيخ زايد';
  subtitle: string;
  parkName: string;
  boulevardName: string;
  buildings: CityBuildingBlueprint[];
  emptyPlots: EmptyPlotBlueprint[];
}

export const CITY_BLUEPRINTS: Record<'القاهرة الجديدة' | 'الشيخ زايد', CitySceneBlueprint> = {
  'القاهرة الجديدة': {
    city: 'القاهرة الجديدة',
    subtitle: 'التجمع الخامس · محور التسعين الجنوبي وحي النرجس واللوتس',
    parkName: 'الحديقة المركزية للتجمع',
    boulevardName: 'محور التسعين الجنوبي',
    buildings: [
      // South 90 Commercial / Admin / Hotel Skyline (Front North Strip)
      { id: 'NC-T1', name: 'برج التسعين الإداري (A1)', zone_id: 'nc-90s', zone_name: 'محور التسعين الجنوبي', usage: 'إداري', x: -46, z: -28, width: 14, depth: 11, floors: 11, base_floors: 11, base_ppm: 96000, unit_area_m2: 140, style: 'tower_sapphire', has_park_view: true },
      { id: 'NC-T2', name: 'بلازا التسعين التجاري', zone_id: 'nc-90s', zone_name: 'محور التسعين الجنوبي', usage: 'تجاري', x: -24, z: -28, width: 16, depth: 12, floors: 8, base_floors: 8, base_ppm: 138000, unit_area_m2: 110, style: 'tower_gold', has_park_view: true },
      { id: 'NC-T3', name: 'برج كايرو فندقي', zone_id: 'nc-90s', zone_name: 'محور التسعين الجنوبي', usage: 'فندقي', x: 26, z: -28, width: 14, depth: 12, floors: 13, base_floors: 13, base_ppm: 112000, unit_area_m2: 95, style: 'tower_emerald', has_park_view: true },
      { id: 'NC-T4', name: 'مركز المال والأعمال', zone_id: 'nc-90s', zone_name: 'محور التسعين الجنوبي', usage: 'إداري', x: 48, z: -28, width: 15, depth: 11, floors: 10, base_floors: 10, base_ppm: 98000, unit_area_m2: 150, style: 'tower_sapphire', has_park_view: true },

      // Narges Residential Cluster (South-West overlooking Central Park)
      { id: 'NC-R1', name: 'عمارة النرجس 1 (واجهة حديقة)', zone_id: 'nc-narges', zone_name: 'حي النرجس', usage: 'سكني', x: -44, z: 22, width: 13, depth: 10, floors: 5, base_floors: 5, base_ppm: 47800, unit_area_m2: 165, style: 'res_sandstone', has_park_view: true },
      { id: 'NC-R2', name: 'عمارة النرجس 2 (مجاورة)', zone_id: 'nc-narges', zone_name: 'حي النرجس', usage: 'سكني', x: -24, z: 24, width: 12, depth: 10, floors: 5, base_floors: 5, base_ppm: 46200, unit_area_m2: 155, style: 'res_ivory', has_park_view: true },
      { id: 'NC-R3', name: 'عمارة النرجس 3 (خلفية)', zone_id: 'nc-narges', zone_name: 'حي النرجس', usage: 'سكني', x: -34, z: 42, width: 13, depth: 10, floors: 6, base_floors: 6, base_ppm: 44500, unit_area_m2: 150, style: 'res_warmgray', has_park_view: true },
      { id: 'NC-R4', name: 'عمارة النرجس 4 (توسع)', zone_id: 'nc-narges', zone_name: 'حي النرجس', usage: 'سكني', x: -54, z: 40, width: 11, depth: 10, floors: 4, base_floors: 4, base_ppm: 45100, unit_area_m2: 170, style: 'res_sandstone', has_park_view: false },

      // Lotus Modern Residential Cluster (East & South-East)
      { id: 'NC-L1', name: 'كمبوند اللوتس — مبنى A', zone_id: 'nc-lotus', zone_name: 'حي اللوتس', usage: 'سكني', x: 26, z: 24, width: 13, depth: 10, floors: 6, base_floors: 6, base_ppm: 44800, unit_area_m2: 145, style: 'res_ivory', has_park_view: true },
      { id: 'NC-L2', name: 'كمبوند اللوتس — مبنى B', zone_id: 'nc-lotus', zone_name: 'حي اللوتس', usage: 'سكني', x: 46, z: 24, width: 13, depth: 10, floors: 7, base_floors: 7, base_ppm: 43800, unit_area_m2: 140, style: 'res_warmgray', has_park_view: true },
      { id: 'NC-L3', name: 'برج اللوتس السكني العالي', zone_id: 'nc-lotus', zone_name: 'حي اللوتس', usage: 'سكني', x: 36, z: 42, width: 14, depth: 11, floors: 11, base_floors: 11, base_ppm: 45900, unit_area_m2: 160, style: 'res_sandstone', has_park_view: true },
      { id: 'NC-L4', name: 'اللوتس التجاري (ممر خدمات)', zone_id: 'nc-lotus', zone_name: 'حي اللوتس', usage: 'تجاري', x: 56, z: 40, width: 12, depth: 10, floors: 4, base_floors: 4, base_ppm: 91000, unit_area_m2: 90, style: 'tower_gold', has_park_view: false },

      // Yasmin Villas Strip (Far North & West)
      { id: 'NC-V1', name: 'فيلا الياسمين 1', zone_id: 'nc-yasmin', zone_name: 'حي الياسمين', usage: 'فيلا', x: -48, z: -50, width: 10, depth: 9, floors: 3, base_floors: 3, base_ppm: 50500, unit_area_m2: 280, style: 'villa', has_park_view: true },
      { id: 'NC-V2', name: 'فيلا الياسمين 2', zone_id: 'nc-yasmin', zone_name: 'حي الياسمين', usage: 'فيلا', x: -28, z: -50, width: 10, depth: 9, floors: 3, base_floors: 3, base_ppm: 49500, unit_area_m2: 265, style: 'villa', has_park_view: true },
      { id: 'NC-V3', name: 'فيلا الياسمين 3', zone_id: 'nc-yasmin', zone_name: 'حي الياسمين', usage: 'فيلا', x: 28, z: -50, width: 10, depth: 9, floors: 3, base_floors: 3, base_ppm: 51000, unit_area_m2: 290, style: 'villa', has_park_view: true },
      { id: 'NC-V4', name: 'فيلا الياسمين 4', zone_id: 'nc-yasmin', zone_name: 'حي الياسمين', usage: 'فيلا', x: 48, z: -50, width: 10, depth: 9, floors: 3, base_floors: 3, base_ppm: 48800, unit_area_m2: 260, style: 'villa', has_park_view: true },

      // South Parkfront Residences (Prime targets for tower Ray-casting!)
      { id: 'NC-S1', name: 'إطلالة الحديقة 1 (5 أدوار)', zone_id: 'nc-narges', zone_name: 'حي النرجس', usage: 'سكني', x: -6, z: 36, width: 13, depth: 10, floors: 5, base_floors: 5, base_ppm: 49200, unit_area_m2: 170, style: 'res_ivory', has_park_view: true },
      { id: 'NC-S2', name: 'إطلالة الحديقة 2 (12 دور)', zone_id: 'nc-lotus', zone_name: 'حي اللوتس', usage: 'سكني', x: 10, z: 46, width: 13, depth: 10, floors: 12, base_floors: 12, base_ppm: 50400, unit_area_m2: 165, style: 'res_sandstone', has_park_view: true },
    ],
    emptyPlots: [
      { id: 'PLOT-NC-1', label: 'أرض فضاء أمام عمارات الحديقة (اختبار برج/حجب رؤية)', x: 2, z: 20, width: 16, depth: 13 },
      { id: 'PLOT-NC-2', label: 'أرض خدمات النرجس (مثالية لمدرسة أو جامعة)', x: -56, z: 4, width: 18, depth: 16 },
      { id: 'PLOT-NC-3', label: 'أرض محور التسعين المركزية (مثالية لمحطة مونوريل/مول)', x: 2, z: -28, width: 18, depth: 14 },
      { id: 'PLOT-NC-4', label: 'أرض توسعات اللوتس الشرقية', x: 58, z: 4, width: 18, depth: 16 },
    ],
  },

  'الشيخ زايد': {
    city: 'الشيخ زايد',
    subtitle: 'المحور المركزي · حديقة زايد (ZED) والحي الأول وبيفرلي هيلز',
    parkName: 'حديقة زايد المركزية',
    boulevardName: 'المحور المركزي للشيخ زايد',
    buildings: [
      { id: 'SZ-T1', name: 'زايد تاور الإداري', zone_id: 'sz-central', zone_name: 'المحور المركزي وزايد سيتي', usage: 'إداري', x: -42, z: -28, width: 14, depth: 11, floors: 10, base_floors: 10, base_ppm: 89500, unit_area_m2: 135, style: 'tower_sapphire', has_park_view: true },
      { id: 'SZ-T2', name: 'أركان زايد بلازا', zone_id: 'sz-central', zone_name: 'المحور المركزي وزايد سيتي', usage: 'تجاري', x: -20, z: -28, width: 16, depth: 12, floors: 7, base_floors: 7, base_ppm: 129000, unit_area_m2: 105, style: 'tower_gold', has_park_view: true },
      { id: 'SZ-T3', name: 'برج زايد الفندقي', zone_id: 'sz-central', zone_name: 'المحور المركزي وزايد سيتي', usage: 'فندقي', x: 24, z: -28, width: 14, depth: 11, floors: 12, base_floors: 12, base_ppm: 105000, unit_area_m2: 95, style: 'tower_emerald', has_park_view: true },
      { id: 'SZ-T4', name: 'مجمع المكاتب الذكية', zone_id: 'sz-central', zone_name: 'المحور المركزي وزايد سيتي', usage: 'إداري', x: 46, z: -28, width: 14, depth: 11, floors: 9, base_floors: 9, base_ppm: 87000, unit_area_m2: 145, style: 'tower_sapphire', has_park_view: true },

      { id: 'SZ-R1', name: 'عمارة الحي الأول — قطاع A', zone_id: 'sz-d1', zone_name: 'الحي الأول', usage: 'سكني', x: -42, z: 22, width: 13, depth: 10, floors: 5, base_floors: 5, base_ppm: 45400, unit_area_m2: 160, style: 'res_sandstone', has_park_view: true },
      { id: 'SZ-R2', name: 'عمارة الحي الأول — قطاع B', zone_id: 'sz-d1', zone_name: 'الحي الأول', usage: 'سكني', x: -22, z: 24, width: 12, depth: 10, floors: 6, base_floors: 6, base_ppm: 44600, unit_area_m2: 155, style: 'res_ivory', has_park_view: true },
      { id: 'SZ-R3', name: 'عمارة الحي الأول — قطاع C', zone_id: 'sz-d1', zone_name: 'الحي الأول', usage: 'سكني', x: -34, z: 42, width: 13, depth: 10, floors: 5, base_floors: 5, base_ppm: 43200, unit_area_m2: 145, style: 'res_warmgray', has_park_view: true },

      { id: 'SZ-D1', name: 'عمارة الحي الرابع — 1', zone_id: 'sz-d4', zone_name: 'الحي الرابع', usage: 'سكني', x: 24, z: 24, width: 13, depth: 10, floors: 5, base_floors: 5, base_ppm: 42500, unit_area_m2: 150, style: 'res_ivory', has_park_view: true },
      { id: 'SZ-D2', name: 'عمارة الحي الرابع — 2', zone_id: 'sz-d4', zone_name: 'الحي الرابع', usage: 'سكني', x: 44, z: 24, width: 13, depth: 10, floors: 6, base_floors: 6, base_ppm: 41900, unit_area_m2: 140, style: 'res_sandstone', has_park_view: true },
      { id: 'SZ-D3', name: 'برج الحي الرابع السكني', zone_id: 'sz-d4', zone_name: 'الحي الرابع', usage: 'سكني', x: 34, z: 42, width: 13, depth: 10, floors: 11, base_floors: 11, base_ppm: 43800, unit_area_m2: 160, style: 'res_warmgray', has_park_view: true },

      { id: 'SZ-V1', name: 'فيلا بيفرلي هيلز 1', zone_id: 'sz-beverly', zone_name: 'بيفرلي هيلز والتوسعات', usage: 'فيلا', x: -44, z: -50, width: 10, depth: 9, floors: 3, base_floors: 3, base_ppm: 51800, unit_area_m2: 275, style: 'villa', has_park_view: true },
      { id: 'SZ-V2', name: 'فيلا بيفرلي هيلز 2', zone_id: 'sz-beverly', zone_name: 'بيفرلي هيلز والتوسعات', usage: 'فيلا', x: -22, z: -50, width: 10, depth: 9, floors: 3, base_floors: 3, base_ppm: 51200, unit_area_m2: 260, style: 'villa', has_park_view: true },
      { id: 'SZ-V3', name: 'فيلا بيفرلي هيلز 3', zone_id: 'sz-beverly', zone_name: 'بيفرلي هيلز والتوسعات', usage: 'فيلا', x: 24, z: -50, width: 10, depth: 9, floors: 3, base_floors: 3, base_ppm: 52400, unit_area_m2: 285, style: 'villa', has_park_view: true },
      { id: 'SZ-V4', name: 'فيلا بيفرلي هيلز 4', zone_id: 'sz-beverly', zone_name: 'بيفرلي هيلز والتوسعات', usage: 'فيلا', x: 46, z: -50, width: 10, depth: 9, floors: 3, base_floors: 3, base_ppm: 50600, unit_area_m2: 255, style: 'villa', has_park_view: true },

      { id: 'SZ-S1', name: 'واجهات حديقة زايد (5 أدوار)', zone_id: 'sz-d1', zone_name: 'الحي الأول', usage: 'سكني', x: -4, z: 36, width: 13, depth: 10, floors: 5, base_floors: 5, base_ppm: 46800, unit_area_m2: 165, style: 'res_ivory', has_park_view: true },
      { id: 'SZ-S2', name: 'برج زايد المطل (12 دور)', zone_id: 'sz-d4', zone_name: 'الحي الرابع', usage: 'سكني', x: 12, z: 46, width: 13, depth: 10, floors: 12, base_floors: 12, base_ppm: 48200, unit_area_m2: 170, style: 'res_sandstone', has_park_view: true },
    ],
    emptyPlots: [
      { id: 'PLOT-SZ-1', label: 'أرض فضاء أمام عمارات حديقة زايد', x: 2, z: 20, width: 16, depth: 13 },
      { id: 'PLOT-SZ-2', label: 'أرض خدمات الحي الأول (مدرسة / جامعة)', x: -56, z: 4, width: 18, depth: 16 },
      { id: 'PLOT-SZ-3', label: 'أرض المحور المركزي (محطة مونوريل / مول)', x: 2, z: -28, width: 18, depth: 14 },
      { id: 'PLOT-SZ-4', label: 'أرض توسعات الحي الرابع', x: 56, z: 4, width: 18, depth: 16 },
    ],
  },
};
