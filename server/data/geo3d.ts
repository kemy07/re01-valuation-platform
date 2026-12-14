/**
 * Offline 3D Urban Footprints, Homogeneous Valuation Zones, Parks & Major Corridors
 * for New Cairo (التجمع الخامس) and Sheikh Zayed (الشيخ زايد).
 * 100% self-contained GeoJSON for zero-internet MapLibre GL JS 3D Extrusion rendering.
 */

export interface ZoneGeoMeta {
  id: string;
  city: 'القاهرة الجديدة' | 'الشيخ زايد';
  name: string;
  code: string;
  center: [number, number]; // [lng, lat]
  bounds: [number, number, number, number]; // [minLng, minLat, maxLng, maxLat]
  defaultUsageMix: Array<'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي'>;
  minFloors: number;
  maxFloors: number;
  density: number; // grid rows/cols
}

export const CITY_VIEWS: Record<string, { center: [number, number]; zoom: number; pitch: number; bearing: number }> = {
  'القاهرة الجديدة': { center: [31.482, 30.022], zoom: 13.7, pitch: 54, bearing: -22 },
  'الشيخ زايد': { center: [30.985, 30.044], zoom: 13.8, pitch: 54, bearing: 18 },
};

export const ZONE_GEOS: ZoneGeoMeta[] = [
  // ================= القاهرة الجديدة (التجمع الخامس) =================
  {
    id: 'nc-90s',
    city: 'القاهرة الجديدة',
    name: 'محور التسعين الجنوبي',
    code: 'NC-01',
    center: [31.482, 30.024],
    bounds: [31.471, 30.0195, 31.493, 30.0285],
    defaultUsageMix: ['تجاري', 'إداري', 'فندقي', 'سكني'],
    minFloors: 6,
    maxFloors: 13,
    density: 5,
  },
  {
    id: 'nc-narges',
    city: 'القاهرة الجديدة',
    name: 'حي النرجس',
    code: 'NC-02',
    center: [31.466, 30.014],
    bounds: [31.458, 30.009, 31.474, 30.0185],
    defaultUsageMix: ['سكني', 'سكني', 'سكني', 'تجاري'],
    minFloors: 3,
    maxFloors: 5,
    density: 4,
  },
  {
    id: 'nc-lotus',
    city: 'القاهرة الجديدة',
    name: 'حي اللوتس',
    code: 'NC-03',
    center: [31.500, 30.022],
    bounds: [31.494, 30.016, 31.507, 30.028],
    defaultUsageMix: ['سكني', 'سكني', 'تجاري', 'إداري'],
    minFloors: 4,
    maxFloors: 7,
    density: 4,
  },
  {
    id: 'nc-yasmin',
    city: 'القاهرة الجديدة',
    name: 'حي الياسمين',
    code: 'NC-04',
    center: [31.476, 30.034],
    bounds: [31.468, 30.0295, 31.485, 30.0385],
    defaultUsageMix: ['سكني', 'سكني', 'أراضي', 'سكني'],
    minFloors: 3,
    maxFloors: 4,
    density: 4,
  },
  {
    id: 'nc-ind',
    city: 'القاهرة الجديدة',
    name: 'المنطقة الصناعية الجديدة',
    code: 'NC-05',
    center: [31.497, 30.010],
    bounds: [31.489, 30.0055, 31.505, 30.0145],
    defaultUsageMix: ['صناعي', 'صناعي', 'أراضي'],
    minFloors: 2,
    maxFloors: 4,
    density: 3,
  },

  // ================= الشيخ زايد =================
  {
    id: 'sz-central',
    city: 'الشيخ زايد',
    name: 'المحور المركزي وزايد سيتي',
    code: 'SZ-01',
    center: [30.985, 30.044],
    bounds: [30.975, 30.040, 30.995, 30.048],
    defaultUsageMix: ['تجاري', 'إداري', 'فندقي', 'سكني'],
    minFloors: 5,
    maxFloors: 11,
    density: 5,
  },
  {
    id: 'sz-d1',
    city: 'الشيخ زايد',
    name: 'الحي الأول',
    code: 'SZ-02',
    center: [30.974, 30.035],
    bounds: [30.966, 30.0305, 30.982, 30.039],
    defaultUsageMix: ['سكني', 'سكني', 'تجاري', 'سكني'],
    minFloors: 4,
    maxFloors: 6,
    density: 4,
  },
  {
    id: 'sz-d4',
    city: 'الشيخ زايد',
    name: 'الحي الرابع',
    code: 'SZ-03',
    center: [30.996, 30.036],
    bounds: [30.986, 30.031, 31.004, 30.0395],
    defaultUsageMix: ['سكني', 'سكني', 'إداري', 'تجاري'],
    minFloors: 4,
    maxFloors: 6,
    density: 4,
  },
  {
    id: 'sz-beverly',
    city: 'الشيخ زايد',
    name: 'بيفرلي هيلز والتوسعات',
    code: 'SZ-04',
    center: [30.985, 30.054],
    bounds: [30.974, 30.049, 30.996, 30.0585],
    defaultUsageMix: ['سكني', 'سكني', 'أراضي', 'سكني'],
    minFloors: 2,
    maxFloors: 4,
    density: 4,
  },
];

// Deterministic pseudo-random generator so building footprints are always consistent
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rectPolygon(minLng: number, minLat: number, maxLng: number, maxLat: number): number[][][] {
  return [[
    [minLng, minLat],
    [maxLng, minLat],
    [maxLng, maxLat],
    [minLng, maxLat],
    [minLng, minLat],
  ]];
}

export interface ZoneDbRow {
  id: string;
  city: string;
  name: string;
  code: string;
  residential_avg: number | null;
  commercial_avg: number | null;
  admin_avg: number | null;
  industrial_avg: number | null;
  hotel_avg: number | null;
  land_avg: number | null;
  confidence: number;
  case_count: number;
  last_updated: string;
}

function priceForUsage(z: ZoneDbRow, usage: string): number {
  switch (usage) {
    case 'تجاري':
      return z.commercial_avg ?? z.residential_avg ?? 55000;
    case 'إداري':
      return z.admin_avg ?? z.residential_avg ?? 48000;
    case 'صناعي':
      return z.industrial_avg ?? 26000;
    case 'فندقي':
      return z.hotel_avg ?? 68000;
    case 'أراضي':
      return z.land_avg ?? 29000;
    default:
      return z.residential_avg ?? 42000;
  }
}

export function buildOfflineGeoBundle(zoneRows: ZoneDbRow[]) {
  const zoneMap = new Map(zoneRows.map((z) => [z.id, z]));

  // 1. Zone polygons
  const zoneFeatures = ZONE_GEOS.map((zg) => {
    const dbz = zoneMap.get(zg.id);
    return {
      type: 'Feature' as const,
      id: zg.id,
      properties: {
        id: zg.id,
        city: zg.city,
        name: zg.name,
        code: zg.code,
        center_lng: zg.center[0],
        center_lat: zg.center[1],
        residential_avg: dbz?.residential_avg ?? null,
        commercial_avg: dbz?.commercial_avg ?? null,
        admin_avg: dbz?.admin_avg ?? null,
        industrial_avg: dbz?.industrial_avg ?? null,
        hotel_avg: dbz?.hotel_avg ?? null,
        land_avg: dbz?.land_avg ?? null,
        confidence: dbz?.confidence ?? 75,
        case_count: dbz?.case_count ?? 10,
        last_updated: dbz?.last_updated ?? '2026-12-08',
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: rectPolygon(zg.bounds[0], zg.bounds[1], zg.bounds[2], zg.bounds[3]),
      },
    };
  });

  // 2. Green parks & open corridors
  const parks = [
    // New Cairo parks
    { id: 'park-nc-1', name: 'حديقة النرجس المركزية', city: 'القاهرة الجديدة', box: [31.464, 30.0128, 31.4685, 30.0155] },
    { id: 'park-nc-2', name: 'منتزه اللوتس الأخضر', city: 'القاهرة الجديدة', box: [31.4985, 30.0205, 31.5025, 30.0235] },
    { id: 'park-nc-3', name: 'الحديقة المركزية للتجمع', city: 'القاهرة الجديدة', box: [31.4795, 30.0225, 31.4848, 30.0252] },
    // Sheikh Zayed parks
    { id: 'park-sz-1', name: 'حديقة زايد المركزية (ZED Park)', city: 'الشيخ زايد', box: [30.9822, 30.0422, 30.9882, 30.0456] },
    { id: 'park-sz-2', name: 'حديقة الحي الأول', city: 'الشيخ زايد', box: [30.972, 30.0338, 30.976, 30.0362] },
    { id: 'park-sz-3', name: 'الحديقة الخضراء — بيفرلي', city: 'الشيخ زايد', box: [30.9825, 30.0522, 30.9875, 30.0550] },
  ];

  const parkFeatures = parks.map((p) => ({
    type: 'Feature' as const,
    properties: { id: p.id, name: p.name, city: p.city },
    geometry: {
      type: 'Polygon' as const,
      coordinates: rectPolygon(p.box[0], p.box[1], p.box[2], p.box[3]),
    },
  }));

  // 3. Major arterial roads & axes
  const roadFeatures = [
    // New Cairo axes
    {
      type: 'Feature' as const,
      properties: { name: 'محور التسعين الجنوبي', class: 'primary', city: 'القاهرة الجديدة' },
      geometry: { type: 'LineString' as const, coordinates: [[31.454, 30.024], [31.482, 30.024], [31.512, 30.024]] },
    },
    {
      type: 'Feature' as const,
      properties: { name: 'محور التسعين الشمالي', class: 'primary', city: 'القاهرة الجديدة' },
      geometry: { type: 'LineString' as const, coordinates: [[31.456, 30.0335], [31.486, 30.0335], [31.510, 30.032]] },
    },
    {
      type: 'Feature' as const,
      properties: { name: 'محور طلعت حرب / جمال عبد الناصر', class: 'secondary', city: 'القاهرة الجديدة' },
      geometry: { type: 'LineString' as const, coordinates: [[31.4745, 30.004], [31.4745, 30.041]] },
    },
    {
      type: 'Feature' as const,
      properties: { name: 'محور النوادي — اللوتس', class: 'secondary', city: 'القاهرة الجديدة' },
      geometry: { type: 'LineString' as const, coordinates: [[31.4935, 30.004], [31.4935, 30.035]] },
    },
    {
      type: 'Feature' as const,
      properties: { name: 'محور محمد نجيب', class: 'secondary', city: 'القاهرة الجديدة' },
      geometry: { type: 'LineString' as const, coordinates: [[31.455, 30.019], [31.510, 30.015]] },
    },
    // Sheikh Zayed axes
    {
      type: 'Feature' as const,
      properties: { name: 'المحور المركزي للشيخ زايد', class: 'primary', city: 'الشيخ زايد' },
      geometry: { type: 'LineString' as const, coordinates: [[30.962, 30.044], [30.985, 30.044], [31.008, 30.044]] },
    },
    {
      type: 'Feature' as const,
      properties: { name: 'محور وصلة دهشور / النزهة', class: 'primary', city: 'الشيخ زايد' },
      geometry: { type: 'LineString' as const, coordinates: [[30.985, 30.028], [30.985, 30.061]] },
    },
    {
      type: 'Feature' as const,
      properties: { name: 'شارع الشباب والحي الأول', class: 'secondary', city: 'الشيخ زايد' },
      geometry: { type: 'LineString' as const, coordinates: [[30.963, 30.0395], [31.006, 30.0395]] },
    },
    {
      type: 'Feature' as const,
      properties: { name: 'محور بيفرلي هيلز', class: 'secondary', city: 'الشيخ زايد' },
      geometry: { type: 'LineString' as const, coordinates: [[30.965, 30.0485], [31.005, 30.0485]] },
    },
  ];

  // 4. 3D Extruded Buildings across all zones (avoiding park interiors)
  const rand = mulberry32(20261209);
  const buildingFeatures: Array<{
    type: 'Feature';
    id: number;
    properties: Record<string, unknown>;
    geometry: { type: 'Polygon'; coordinates: number[][][] };
  }> = [];

  let bId = 1;
  for (const zg of ZONE_GEOS) {
    const dbz = zoneMap.get(zg.id);
    if (!dbz) continue;

    const [minLng, minLat, maxLng, maxLat] = zg.bounds;
    const cols = zg.density + 2;
    const rows = zg.density;
    const cellW = (maxLng - minLng) / cols;
    const cellH = (maxLat - minLat) / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Leave a few empty plots intentionally (great for Phase 2 simulator!)
        if (rand() < 0.14) continue;

        const cx = minLng + (c + 0.5) * cellW;
        const cy = minLat + (r + 0.5) * cellH;

        // Skip if inside a park
        const insidePark = parks.some(
          (p) => cx >= p.box[0] - 0.0003 && cx <= p.box[2] + 0.0003 && cy >= p.box[1] - 0.0003 && cy <= p.box[3] + 0.0003
        );
        if (insidePark) continue;

        // Skip if sitting directly on a main horizontal avenue
        const onMainAxis =
          Math.abs(cy - 30.024) < 0.00055 ||
          Math.abs(cy - 30.044) < 0.00055;
        if (onMainAxis) continue;

        const usage = zg.defaultUsageMix[Math.floor(rand() * zg.defaultUsageMix.length)];
        const isLand = usage === 'أراضي';
        const floors = isLand
          ? 0
          : Math.round(zg.minFloors + rand() * (zg.maxFloors - zg.minFloors));
        const height = isLand ? 1.5 : Math.round(floors * 3.4 + (usage === 'تجاري' || usage === 'إداري' ? 2.5 : 0));

        const basePrice = priceForUsage(dbz, usage);
        const variance = 0.91 + rand() * 0.19;
        const pricePerM2 = Math.round((basePrice * variance) / 100) * 100;

        const bw = cellW * (0.48 + rand() * 0.24);
        const bh = cellH * (0.46 + rand() * 0.24);
        const jx = (rand() - 0.5) * cellW * 0.12;
        const jy = (rand() - 0.5) * cellH * 0.12;

        const x0 = cx + jx - bw / 2;
        const x1 = cx + jx + bw / 2;
        const y0 = cy + jy - bh / 2;
        const y1 = cy + jy + bh / 2;

        const yearBuilt = Math.round(2015 + rand() * 10);
        const avgArea =
          usage === 'سكني' ? Math.round(115 + rand() * 145) :
          usage === 'تجاري' ? Math.round(75 + rand() * 140) :
          usage === 'إداري' ? Math.round(90 + rand() * 180) :
          usage === 'أراضي' ? Math.round(420 + rand() * 480) :
          Math.round(160 + rand() * 240);

        const buildingCode = `${zg.code}-B${String(bId).padStart(3, '0')}`;
        const labelPrefix =
          usage === 'تجاري' ? 'مول / مبنى تجاري' :
          usage === 'إداري' ? 'مبنى إداري' :
          usage === 'فندقي' ? 'برج فندقي' :
          usage === 'صناعي' ? 'منشأة صناعية' :
          usage === 'أراضي' ? 'قطعة أرض فضاء' :
          floors <= 3 ? 'فيلا سكنية' : 'عمارة سكنية';

        buildingFeatures.push({
          type: 'Feature',
          id: bId,
          properties: {
            id: buildingCode,
            zone_id: zg.id,
            zone_name: zg.name,
            city: zg.city,
            title: `${labelPrefix} · ${zg.name} (${buildingCode})`,
            usage,
            floors,
            height,
            base_height: 0,
            price_per_m2: pricePerM2,
            confidence: dbz.confidence,
            year_built: yearBuilt,
            typical_area_m2: avgArea,
            lng: Number((cx + jx).toFixed(6)),
            lat: Number((cy + jy).toFixed(6)),
          },
          geometry: {
            type: 'Polygon',
            coordinates: rectPolygon(x0, y0, x1, y1),
          },
        });
        bId++;
      }
    }
  }

  return {
    cities: CITY_VIEWS,
    zones: { type: 'FeatureCollection' as const, features: zoneFeatures },
    parks: { type: 'FeatureCollection' as const, features: parkFeatures },
    roads: { type: 'FeatureCollection' as const, features: roadFeatures },
    buildings: { type: 'FeatureCollection' as const, features: buildingFeatures },
  };
}
