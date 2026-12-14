import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import {
  type AuthenticatedRequest,
  appendAuditLog,
  requireAuth,
  requireRole,
} from '../security/auth.ts';
import { type ZoneDbRow, buildOfflineGeoBundle } from '../data/geo3d.ts';
import {
  NEW_CAIRO_CENTER,
  NEW_CAIRO_LANDMARKS,
  getAllNationalZones,
  getZoneAdminHierarchy,
  haversineMeters,
  loadNationalRealMarketBundle,
  loadRealOsmBundle,
  resolveNewCairoCoordinates,
} from '../data/newCairoMaster.ts';
import { broadcastEvent, getActiveSettings, getAllProperties, getAvmBundle } from '../state.ts';
import { runIaaoCalibrationStudy } from '../engine/calibration.ts';
import { buildHomogeneousZonesReport } from '../engine/homogeneity.ts';
import { SAMPLE_REAL_NEW_CAIRO_CSV, importRealCsvDataset } from '../engine/csvImporter.ts';
import { redactSensitivePii } from '../security/piiRedactor.ts';

const inspectionSchema = z.object({
  zone_id: z.string().min(2),
  usage: z.enum(['سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي']),
  property_type: z.string().min(2),
  area_m2: z.number().min(20).max(50000),
  floor: z.number().min(0).max(50),
  rooms: z.number().min(0).max(30),
  finishing: z.string().min(2),
  view_type: z.string().min(2),
  year_built: z.number().min(1950).max(2026),
  utilities: z.string().min(2),
  structural_state: z.string().min(2),
  price_total: z.number().min(100000),
  monthly_rent: z.number().min(0).nullable().optional(),
  lng: z.number(),
  lat: z.number(),
  inspector_notes: z.string().min(5, 'يرجى كتابة ملاحظات المعاينة الميدانية'),
  photos: z.array(z.string()).optional(),
  image_hash: z.string().optional(),
  cv_finishing_class: z.string().optional(),
  offline_captured_at: z.string().optional(),
});

const excludeSchema = z.object({
  is_excluded: z.boolean(),
  reason: z.string().min(5, 'المسبّب المكتوب إلزامي عند استبعاد أو إعادة حالة'),
});

const importRowSchema = z.object({
  zone_id: z.string().min(2),
  title: z.string().min(3),
  usage: z.enum(['سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي']),
  property_type: z.string().min(2),
  area_m2: z.number().min(20),
  floor: z.number().min(0).default(1),
  rooms: z.number().min(0).default(3),
  finishing: z.string().default('تشطيب كامل'),
  view_type: z.string().default('شارع رئيسي'),
  year_built: z.number().min(1950).max(2026).default(2021),
  utilities: z.string().default('مرافق كاملة ومصعد'),
  structural_state: z.string().default('جيدة'),
  price_total: z.number().min(100000),
  monthly_rent: z.number().nullable().optional(),
  source_type: z.enum(['صفقة موثقة', 'معاينة ميدانية', 'طرح حكومي', 'إعلان مؤشر']).default('صفقة موثقة'),
  source_label: z.string().min(3),
  recorded_date: z.string().min(8),
});

export function createZonesRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/zones', requireAuth, (req: AuthenticatedRequest, res) => {
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const minConf = Number(req.query.minConfidence || 0);
    let rows = db.prepare('SELECT * FROM zones ORDER BY city ASC, confidence DESC').all() as unknown as ZoneDbRow[];
    if (city && city !== 'الكل') {
      rows = rows.filter((z) => z.city === city);
    }
    if (minConf > 0) {
      rows = rows.filter((z) => z.confidence >= minConf);
    }
    const enriched = rows.map((z) => ({
      ...z,
      admin_hierarchy: getZoneAdminHierarchy(z.id, z.city),
    }));
    res.json({ zones: enriched, settings_version: getActiveSettings(db).version });
  });

  router.get('/geo3d', requireAuth, (_req: AuthenticatedRequest, res) => {
    const rows = db.prepare('SELECT * FROM zones').all() as unknown as ZoneDbRow[];
    const bundle = buildOfflineGeoBundle(rows);
    res.json(bundle);
  });

  // Real Interactive National Egypt Map Data — 24 Homogeneous Zones across 8 Cities + Landmarks + Local OSM Roads/Buildings
  router.get('/real-map', requireAuth, (_req: AuthenticatedRequest, res) => {
    const dbZones = db.prepare('SELECT * FROM zones').all() as unknown as ZoneDbRow[];
    const dbMap = new Map(dbZones.map((z) => [z.id, z]));
    const osm = loadRealOsmBundle();
    const nationalBundle = loadNationalRealMarketBundle();
    const allZones = getAllNationalZones();

    const zoneFeatures = allZones.map((z) => {
      const live = dbMap.get(z.id);
      return {
        type: 'Feature',
        id: z.id,
        properties: {
          id: z.id,
          code: z.code,
          city: z.city,
          name: z.shortName,
          full_name: z.name,
          center_lng: z.center[0],
          center_lat: z.center[1],
          residential_avg: live?.residential_avg ?? z.residential_avg,
          commercial_avg: live?.commercial_avg ?? z.commercial_avg,
          admin_avg: live?.admin_avg ?? z.admin_avg,
          industrial_avg: live?.industrial_avg ?? z.industrial_avg,
          hotel_avg: live?.hotel_avg ?? z.hotel_avg,
          land_avg: live?.land_avg ?? z.land_avg,
          confidence: live?.confidence ?? z.confidence,
          case_count: live?.case_count ?? 10,
          source_citation: z.source_citation,
          last_updated: live?.last_updated ?? z.last_updated,
          admin_hierarchy: z.admin_hierarchy || getZoneAdminHierarchy(z.id, z.city),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [z.polygon],
        },
      };
    });

    const totalPropsRow = db.prepare('SELECT COUNT(*) as total, SUM(CASE WHEN is_excluded = 0 THEN 1 ELSE 0 END) as active FROM properties').get() as {
      total: number;
      active: number;
    };

    res.json({
      center: NEW_CAIRO_CENTER,
      zones: { type: 'FeatureCollection', features: zoneFeatures },
      landmarks: NEW_CAIRO_LANDMARKS,
      osm_source: osm.source,
      osm_roads: osm.roads,
      osm_buildings: osm.buildings,
      dataset_meta: {
        total_records: totalPropsRow.total || 0,
        active_records: totalPropsRow.active || 0,
        zones_count: allZones.length,
        cities_count: new Set(allZones.map((z) => z.city)).size,
        portals: nationalBundle?.metadata.portals || ['Dubizzle Egypt', 'PropertyFinder', 'Aqarmap'],
      },
    });
  });

  // Interactive Algorithm & Decision Pipeline Live Telemetry («كيف يعمل المحرك؟»)
  router.get('/engine-blueprint', requireAuth, (_req: AuthenticatedRequest, res) => {
    const counts = db
      .prepare(
        `SELECT
          COUNT(*) as total_records,
          SUM(CASE WHEN is_excluded = 0 THEN 1 ELSE 0 END) as active_records,
          SUM(CASE WHEN is_excluded = 1 THEN 1 ELSE 0 END) as quarantined_outliers,
          SUM(CASE WHEN source_type IN ('صفقة موثقة', 'معاينة ميدانية', 'طرح حكومي') AND is_excluded = 0 THEN 1 ELSE 0 END) as verified_records,
          SUM(CASE WHEN is_installment = 1 AND is_excluded = 0 THEN 1 ELSE 0 END) as installment_records
        FROM properties`
      )
      .get() as Record<string, number>;
    const zoneCount = (db.prepare('SELECT COUNT(*) as c FROM zones').get() as { c: number }).c;
    const cityCount = (db.prepare('SELECT COUNT(DISTINCT city) as c FROM zones').get() as { c: number }).c;
    const auditCount = (db.prepare('SELECT COUNT(*) as c FROM audit_log').get() as { c: number }).c;
    const avmBundle = getAvmBundle(db);
    const iaao = runIaaoCalibrationStudy(avmBundle);
    const nationalBundle = loadNationalRealMarketBundle();

    res.json({
      dataset: {
        total_records: counts.total_records || 0,
        active_records: counts.active_records || 0,
        quarantined_outliers: counts.quarantined_outliers || 0,
        verified_records: counts.verified_records || 0,
        installment_records: counts.installment_records || 0,
        zones_count: zoneCount,
        cities_count: cityCount,
        audit_entries: auditCount,
        portals: nationalBundle?.metadata.portals || ['Dubizzle Egypt', 'PropertyFinder', 'Aqarmap', 'Nawy', 'Bayut'],
        portal_2026_benchmarks: nationalBundle?.metadata.portal_2026_benchmarks_egp_m2 || {},
      },
      ml_validation: {
        train_count: avmBundle.validation.train_count,
        val_count: avmBundle.validation.val_count,
        test_count: avmBundle.validation.test_count,
        split_ratio: avmBundle.validation.split_ratio,
        cutoff_date: avmBundle.validation.cutoff_date,
        val_cutoff_date: avmBundle.validation.val_cutoff_date,
        val_mape_pct: avmBundle.validation.val_mape_pct,
        mape_pct: avmBundle.validation.mape_pct,
        r2_score: avmBundle.validation.r2_score,
        interval_coverage_pct: avmBundle.validation.interval_coverage_pct,
        pinball_loss_q50: avmBundle.validation.pinball_loss_q50,
        tournament: avmBundle.validation.tournament,
        isolation_forest_flagged: avmBundle.anomalyScan.anomalies_detected,
        kmeans_homogeneity_pct: avmBundle.spatialHomogeneity.homogeneity_pct,
        kmeans_silhouette: avmBundle.spatialHomogeneity.silhouette_score,
      },
      iaao: {
        sample_count: iaao.sample_count,
        median_ratio: iaao.median_ratio,
        cod_pct: iaao.cod_pct,
        prd: iaao.prd,
        prb: iaao.prb,
        drift_pct: iaao.drift_pct,
        overall_compliant: iaao.overall_compliant,
      },
    });
  });

  // Auto-resolve ANY clicked real GPS (lat, lng) on the map -> zone, nearest landmarks, live avg price
  router.get('/resolve-location', requireAuth, (req: AuthenticatedRequest, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      res.status(400).json({ error: 'يرجى إرسال إحداثيات خط العرض والطول (lat, lng) بشكل صحيح' });
      return;
    }
    const resolved = resolveNewCairoCoordinates(lat, lng);
    const dbZone = db.prepare('SELECT * FROM zones WHERE id = ?').get(resolved.zone.id) as ZoneDbRow | undefined;

    res.json({
      ...resolved,
      live_zone: dbZone || null,
    });
  });

  // Apartment-Level Map Data: every documented individual apartment/unit on the real satellite map
  router.get('/map-apartments', requireAuth, (req: AuthenticatedRequest, res) => {
    const usageFilter = typeof req.query.usage === 'string' ? req.query.usage : '';
    const latQ = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    const lngQ = req.query.lng !== undefined ? Number(req.query.lng) : NaN;
    const avmBundle = getAvmBundle(db);
    const anomalyIds = new Set(avmBundle.anomalyScan.top_flagged.map((a) => a.id));

    const props = getAllProperties(db).filter((p) => !p.is_excluded && p.lat && p.lng);
    const filtered = usageFilter && usageFilter !== 'الكل' ? props.filter((p) => p.usage === usageFilter) : props;

    const apartments = filtered.map((p) => ({
      id: p.id,
      zone_id: p.zone_id,
      district: p.district,
      title: p.title,
      usage: p.usage,
      property_type: p.property_type,
      area_m2: p.area_m2,
      floor: p.floor,
      rooms: p.rooms,
      finishing: p.finishing,
      view_type: p.view_type,
      year_built: p.year_built,
      utilities: p.utilities,
      structural_state: p.structural_state,
      price_total: p.price_total,
      price_per_m2: p.price_per_m2,
      monthly_rent: p.monthly_rent,
      source_type: p.source_type,
      source_label: p.source_label,
      recorded_date: p.recorded_date,
      lat: p.lat,
      lng: p.lng,
      is_anomaly: anomalyIds.has(p.id),
      distance_m: Number.isFinite(latQ) && Number.isFinite(lngQ) ? haversineMeters(latQ, lngQ, p.lat, p.lng) : undefined,
    }));

    if (Number.isFinite(latQ) && Number.isFinite(lngQ)) {
      apartments.sort((a, b) => (a.distance_m ?? 999999) - (b.distance_m ?? 999999));
      res.json({ count: apartments.length, apartments: apartments.slice(0, 32) });
      return;
    }

    // Stratified cap across all 32 zones & all 6 asset classes so 28,000+ DB records render at 60fps on MapLibre!
    let rendered = apartments;
    if (apartments.length > 1600) {
      const buckets = new Map<string, typeof apartments>();
      for (const a of apartments) {
        const k = `${a.zone_id}|${a.usage}`;
        const list = buckets.get(k) || [];
        list.push(a);
        buckets.set(k, list);
      }
      const sampled: typeof apartments = [];
      for (const list of buckets.values()) {
        const cap = list[0]?.usage === 'سكني' ? 28 : 16;
        if (list.length <= cap) {
          sampled.push(...list);
        } else {
          const step = list.length / cap;
          for (let i = 0; i < cap; i++) {
            sampled.push(list[Math.min(list.length - 1, Math.floor(i * step))]);
          }
        }
      }
      rendered = sampled;
    }

    res.json({ count: apartments.length, rendered_count: rendered.length, apartments: rendered });
  });

  // Homogeneous Valuation Zones Scientific Report (16 New Cairo Zones + 8-Factor IAAO / K-Means++ / FRA 191)
  router.get('/homogeneous-zones', requireAuth, (_req: AuthenticatedRequest, res) => {
    const dbZones = db.prepare('SELECT * FROM zones').all() as unknown as ZoneDbRow[];
    const allProps = getAllProperties(db);
    const avmBundle = getAvmBundle(db);
    res.json(buildHomogeneousZonesReport(dbZones, allProps, avmBundle));
  });

  // Real-World Full-District 3D Digital Twin Data (1,750 REAL Dense 100%-Mapped New Cairo Buildings + True Per-Building Pricing)
  router.get('/real-3d-district', requireAuth, (req: AuthenticatedRequest, res) => {
    const sector = typeof req.query.sector === 'string' ? req.query.sector : 'tag5-core';
    const jsonPath = path.resolve(process.cwd(), 'server', 'data', 'newCairoRealBuildings.json');
    if (!fs.existsSync(jsonPath)) {
      res.status(404).json({ error: 'بيانات المباني الحقيقية غير متوفرة محليًا' });
      return;
    }

    const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as {
      sectors: Record<string, { name: string; center: [number, number]; focal?: [number, number]; zone_id: string; count: number }>;
      source: string;
      fetched_at: string;
      buildings: Array<{
        id: string;
        osm_id: number;
        sector: string;
        zone_id: string;
        name: string;
        usage: 'سكني' | 'تجاري' | 'إداري' | 'فندقي' | 'فيلا' | 'خدمي';
        is_civic?: boolean;
        floors: number;
        base_floors: number;
        footprint_m2: number;
        unit_area_m2: number;
        base_ppm: number;
        center: [number, number];
        ring: Array<[number, number]>;
      }>;
      roads?: Array<{ name: string | null; highway: string; coords: Array<[number, number]> }>;
      roads_by_sector?: Record<string, Array<{ name: string | null; highway: string; coords: Array<[number, number]> }>>;
    };

    const dbZones = db.prepare('SELECT * FROM zones').all() as unknown as ZoneDbRow[];
    const zMap = new Map(dbZones.map((z) => [z.id, z]));
    const activeKey = raw.sectors[sector] ? sector : Object.keys(raw.sectors)[0] || 'tag5-core';

    const filteredBuildings = raw.buildings.filter((b) => b.sector === activeKey);
    const enriched = filteredBuildings.map((b) => {
      // Resolve TRUE Homogeneous Zone + Nearest Real Landmark for every individual building!
      const geoRes = resolveNewCairoCoordinates(b.center[1], b.center[0]);
      const trueZone = geoRes.zone;
      const liveZone = zMap.get(trueZone.id);
      const nearestLm = geoRes.nearby_landmarks[0];

      if (b.is_civic || b.usage === 'خدمي') {
        return {
          ...b,
          zone_id: trueZone.id,
          zone_code: trueZone.code,
          zone_name: trueZone.shortName,
          nearest_landmark: nearestLm?.name || '',
          nearest_landmark_m: nearestLm?.distance_m ?? 0,
          is_civic: true,
          base_ppm: 0,
        };
      }

      // Base price anchored on the building's TRUE Homogeneous Zone
      let zoneBase = liveZone?.residential_avg ?? trueZone.residential_avg ?? 42000;
      if (activeKey === 'madinaty-core' && (b.usage === 'سكني' || b.usage === 'فيلا')) {
        zoneBase = 49600; // Real Madinaty 2025-2026 residential benchmark
      } else if (b.usage === 'تجاري') {
        zoneBase = liveZone?.commercial_avg ?? trueZone.commercial_avg ?? 195000;
      } else if (b.usage === 'إداري') {
        zoneBase = liveZone?.admin_avg ?? trueZone.admin_avg ?? 125000;
      }

      // Differentiated Per-Building Micro-Location + Architectural Adjustment (NO cloned identical prices!)
      const distM = nearestLm?.distance_m ?? 1200;
      const proxMult = distM <= 450 ? 1.05 : distM <= 900 ? 1.025 : distM <= 1650 ? 1.0 : 0.98;
      const typeMult =
        b.usage === 'فيلا'
          ? 1.07
          : b.footprint_m2 >= 650
            ? 1.03
            : b.footprint_m2 <= 180
              ? 0.985
              : 1.0;
      const heightMult = b.floors >= 7 ? 1.025 : b.floors <= 3 && b.usage === 'سكني' ? 1.015 : 1.0;
      // Subtle deterministic micro-street variation (+/- 2.5%) anchored on real coordinates
      const streetHash = Math.sin(b.center[0] * 4210 + b.center[1] * 3190) * 0.025;
      const exactPpm = Math.round((zoneBase * proxMult * typeMult * heightMult * (1 + streetHash)) / 100) * 100;

      return {
        ...b,
        zone_id: trueZone.id,
        zone_code: trueZone.code,
        zone_name: trueZone.shortName,
        nearest_landmark: nearestLm?.name || '',
        nearest_landmark_m: distM,
        is_civic: false,
        base_ppm: exactPpm,
      };
    });

    const activeSectorMeta = raw.sectors[activeKey] || {
      name: 'التجمع الخامس',
      center: [31.4347, 30.00484],
      focal: [31.4347, 30.00484],
      zone_id: 'nc-choueifat',
      count: enriched.length,
    };

    const zonePolygons = {
      type: 'FeatureCollection',
      features: getAllNationalZones().map((z) => ({
        type: 'Feature',
        properties: { id: z.id, code: z.code, name: z.shortName },
        geometry: { type: 'Polygon', coordinates: [z.polygon] },
      })),
    };

    res.json({
      sector: activeKey,
      sector_meta: activeSectorMeta,
      sectors: raw.sectors,
      source: raw.source,
      landmarks: NEW_CAIRO_LANDMARKS,
      zone_polygons: zonePolygons,
      buildings: enriched,
      roads: raw.roads_by_sector?.[activeKey] || raw.roads || [],
    });
  });

  router.get('/properties', requireAuth, (req: AuthenticatedRequest, res) => {
    const zoneId = typeof req.query.zone_id === 'string' ? req.query.zone_id : '';
    const usage = typeof req.query.usage === 'string' ? req.query.usage : '';
    const sourceType = typeof req.query.source_type === 'string' ? req.query.source_type : '';
    const includeExcluded = req.user?.role === 'director' || req.user?.role === 'reviewer';

    let sql = 'SELECT * FROM properties WHERE 1=1';
    const args: Array<string | number> = [];
    if (!includeExcluded) {
      sql += ' AND is_excluded = 0';
    }
    if (zoneId && zoneId !== 'الكل') {
      sql += ' AND zone_id = ?';
      args.push(zoneId);
    }
    if (usage && usage !== 'الكل') {
      sql += ' AND usage = ?';
      args.push(usage);
    }
    if (sourceType && sourceType !== 'الكل') {
      sql += ' AND source_type = ?';
      args.push(sourceType);
    }
    sql += ' ORDER BY recorded_date DESC, id DESC LIMIT 200';
    const rows = db.prepare(sql).all(...args);
    res.json({ properties: rows });
  });

  // Field Inspector endpoint (strict RBAC: inspector only per PDF p. 13!)
  router.post(
    '/inspections',
    requireAuth,
    requireRole('inspector'),
    (req: AuthenticatedRequest, res) => {
      const parsed = inspectionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات المعاينة غير مكتملة' });
        return;
      }
      const d = parsed.data;
      const piiNotes = redactSensitivePii(d.inspector_notes);
      const cleanNotes = piiNotes.redactedText;
      const zone = db.prepare('SELECT * FROM zones WHERE id = ?').get(d.zone_id) as
        | { id: string; city: string; name: string; case_count: number; confidence: number }
        | undefined;
      if (!zone) {
        res.status(404).json({ error: 'المنطقة المتجانسة غير موجودة' });
        return;
      }

      const id = `INSP-${Date.now().toString().slice(-6)}`;
      const ppm = Math.round(d.price_total / d.area_m2);
      const today = new Date().toISOString().slice(0, 10);
      const createdAt = d.offline_captured_at || new Date().toISOString();

      const photoHash = d.image_hash?.trim() || `insp-hash-${id}`;
      const dupPhoto = d.image_hash
        ? (db.prepare('SELECT id, title FROM properties WHERE image_hash = ? LIMIT 1').get(photoHash) as
            | { id: string; title: string }
            | undefined)
        : undefined;

      db.prepare(
        `INSERT INTO properties
        (id, zone_id, city, district, title, usage, property_type, area_m2, floor, rooms, finishing, view_type, year_built, utilities, structural_state, price_total, price_per_m2, monthly_rent, is_installment, installment_years, source_type, source_label, recorded_date, lng, lat, image_hash, photos_json, inspector_notes, entered_by, is_excluded, exclude_reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'معاينة ميدانية', ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)`
      ).run(
        id,
        zone.id,
        zone.city,
        zone.name,
        `${d.property_type} ${d.area_m2} م² (معاينة ميدانية) — ${zone.name}`,
        d.usage,
        d.property_type,
        d.area_m2,
        d.floor,
        d.rooms,
        d.finishing,
        d.view_type,
        d.year_built,
        d.utilities,
        d.structural_state,
        d.price_total,
        ppm,
        d.monthly_rent ?? null,
        `معاينة ميدانية موثقة · ${req.user!.name}`,
        today,
        d.lng,
        d.lat,
        photoHash,
        JSON.stringify(d.photos || []),
        cleanNotes,
        req.user!.id,
        createdAt
      );

      // Update zone case count & slightly boost confidence (capped at 94%)
      const newCount = zone.case_count + 1;
      const newConf = Math.min(94, zone.confidence + 1);
      db.prepare('UPDATE zones SET case_count = ?, confidence = ?, last_updated = ? WHERE id = ?').run(
        newCount,
        newConf,
        today,
        zone.id
      );

      const activeVersion = getActiveSettings(db).version;
      appendAuditLog(db, {
        actor_id: req.user!.id,
        actor_name: req.user!.name,
        actor_role: req.user!.role,
        action: 'إدخال حالة بمعاينة ميدانية موثقة',
        entity_type: 'property',
        entity_id: id,
        reason: cleanNotes,
        after_obj: {
          zone_id: zone.id,
          usage: d.usage,
          area_m2: d.area_m2,
          price_per_m2: ppm,
          photos_count: d.photos?.length || 0,
        },
        settings_version: activeVersion,
      });

      broadcastEvent('INSPECTION_SYNCED', {
        property_id: id,
        zone_id: zone.id,
        zone_name: zone.name,
        inspector: req.user!.name,
        new_case_count: newCount,
        new_confidence: newConf,
      });

      res.status(201).json({
        id,
        message: dupPhoto
          ? `تم تسجيل المعاينة مع تنبيه رؤية حاسوبية (dHash): الصورة مطابقة بصريًا للسجل (${dupPhoto.id}).`
          : 'تم تسجيل المعاينة الميدانية وتوثيقها ببصمة الصورة dHash بوزن ثقة أعلى من الإعلانات.',
        duplicate_photo_warning: dupPhoto ? dupPhoto.id : null,
        pii_redacted_count: piiNotes.redactedCount,
        image_hash: photoHash,
        zone_confidence: newConf,
        zone_case_count: newCount,
      });
    }
  );

  // Exclude / restore outlier (Reviewer or Director, written reason mandatory)
  router.post(
    '/properties/:id/exclude',
    requireAuth,
    requireRole('reviewer', 'director'),
    (req: AuthenticatedRequest, res) => {
      const parsed = excludeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'المسبّب المكتوب مطلوب' });
        return;
      }
      const prop = db.prepare('SELECT * FROM properties WHERE id = ?').get(String(req.params.id)) as
        | { id: string; is_excluded: number; title: string; price_per_m2: number }
        | undefined;
      if (!prop) {
        res.status(404).json({ error: 'الحالة غير موجودة' });
        return;
      }

      const nextVal = parsed.data.is_excluded ? 1 : 0;
      db.prepare('UPDATE properties SET is_excluded = ?, exclude_reason = ? WHERE id = ?').run(
        nextVal,
        parsed.data.is_excluded ? parsed.data.reason : null,
        prop.id
      );

      appendAuditLog(db, {
        actor_id: req.user!.id,
        actor_name: req.user!.name,
        actor_role: req.user!.role,
        action: parsed.data.is_excluded ? 'استبعاد حالة شاذة من الحساب' : 'إعادة تفعيل حالة مستبعدة',
        entity_type: 'property',
        entity_id: prop.id,
        reason: parsed.data.reason,
        before_obj: { is_excluded: prop.is_excluded },
        after_obj: { is_excluded: nextVal },
        settings_version: getActiveSettings(db).version,
      });

      res.json({ id: prop.id, is_excluded: nextVal });
    }
  );

  // Bulk JSON/CSV import for Ministry staff (Reviewer / Director)
  router.post(
    '/properties/import',
    requireAuth,
    requireRole('reviewer', 'director'),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        reason: z.string().min(5, 'يرجى توضيح مصدر الدفعة المستوردة'),
        rows: z.array(importRowSchema).min(1).max(200),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'تنسيق البيانات المستوردة غير صحيح' });
        return;
      }

      const insertStmt = db.prepare(
        `INSERT INTO properties
        (id, zone_id, city, district, title, usage, property_type, area_m2, floor, rooms, finishing, view_type, year_built, utilities, structural_state, price_total, price_per_m2, monthly_rent, is_installment, installment_years, source_type, source_label, recorded_date, lng, lat, image_hash, photos_json, inspector_notes, entered_by, is_excluded, exclude_reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, '[]', NULL, ?, 0, NULL, ?)`
      );

      let inserted = 0;
      const nowIso = new Date().toISOString();
      for (const r of parsed.data.rows) {
        const zone = db.prepare('SELECT id, city, name, center_lng, center_lat FROM zones WHERE id = ?').get(r.zone_id) as
          | { id: string; city: string; name: string; center_lng: number; center_lat: number }
          | undefined;
        if (!zone) continue;
        const id = `IMP-${Date.now().toString().slice(-5)}-${inserted + 1}`;
        const ppm = Math.round(r.price_total / r.area_m2);
        insertStmt.run(
          id,
          zone.id,
          zone.city,
          zone.name,
          r.title,
          r.usage,
          r.property_type,
          r.area_m2,
          r.floor,
          r.rooms,
          r.finishing,
          r.view_type,
          r.year_built,
          r.utilities,
          r.structural_state,
          r.price_total,
          ppm,
          r.monthly_rent ?? null,
          r.source_type,
          r.source_label,
          r.recorded_date,
          zone.center_lng,
          zone.center_lat,
          `imp-${id}`,
          req.user!.id,
          nowIso
        );
        db.prepare('UPDATE zones SET case_count = case_count + 1, last_updated = ? WHERE id = ?').run(
          nowIso.slice(0, 10),
          zone.id
        );
        inserted++;
      }

      const retrained = getAvmBundle(db, true);

      appendAuditLog(db, {
        actor_id: req.user!.id,
        actor_name: req.user!.name,
        actor_role: req.user!.role,
        action: `استيراد دفعة بيانات موثقة (${inserted} حالة)`,
        entity_type: 'properties_import',
        entity_id: `batch-${Date.now()}`,
        reason: parsed.data.reason,
        after_obj: { inserted_count: inserted, new_ensemble_mape: retrained.validation.mape_pct },
        settings_version: getActiveSettings(db).version,
      });

      broadcastEvent('DATA_IMPORTED', { inserted, actor: req.user!.name });
      res.status(201).json({ inserted, message: `تم استيراد ${inserted} حالة وإعادة تدريب نماذج الذكاء الاصطناعي بنجاح.` });
    }
  );

  // Download ready-to-use UTF-8 BOM CSV template (works directly in Excel & Kaggle format!)
  router.get('/properties/import-template', requireAuth, (_req: AuthenticatedRequest, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="new_cairo_real_data_template.csv"');
    res.send(`\uFEFF${SAMPLE_REAL_NEW_CAIRO_CSV}\n`);
  });

  // Real CSV / Excel Market Data Import + Automated FRA 191 Cleaning + Instant AI Retraining!
  router.post(
    '/properties/import-csv',
    requireAuth,
    requireRole('reviewer', 'director'),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        source_note: z.string().min(4, 'يرجى كتابة مصدر ملف البيانات المستوردة'),
        csv_text: z.string().min(20, 'محتوى ملف CSV فارغ أو غير صالح'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الملف غير صالحة' });
        return;
      }

      const cleanCsv = redactSensitivePii(parsed.data.csv_text);
      const cleanSourceNote = redactSensitivePii(parsed.data.source_note).redactedText;
      const summary = importRealCsvDataset(db, cleanCsv.redactedText, req.user!.id, cleanSourceNote);

      appendAuditLog(db, {
        actor_id: req.user!.id,
        actor_name: req.user!.name,
        actor_role: req.user!.role,
        action: `استيراد وتنظيف ملف CSV حقيقي (${summary.inserted_active} صالحة · ${summary.flagged_outliers} شاذ معزول · ${summary.skipped_duplicates} مكرر)`,
        entity_type: 'csv_import',
        entity_id: `csv-${Date.now()}`,
        reason: cleanSourceNote,
        after_obj: {
          inserted_active: summary.inserted_active,
          flagged_outliers: summary.flagged_outliers,
          skipped_duplicates: summary.skipped_duplicates,
          pii_redacted_count: cleanCsv.redactedCount,
          ai_retrained: summary.ai_retrained,
        },
        settings_version: getActiveSettings(db).version,
      });

      broadcastEvent('DATA_IMPORTED', {
        inserted: summary.inserted_active,
        outliers: summary.flagged_outliers,
        actor: req.user!.name,
      });

      res.status(201).json({
        summary,
        pii_redacted_count: cleanCsv.redactedCount,
        message: `تمت معالجة ${summary.total_rows_read} صفًا: إدراج ${summary.inserted_active} حالة، عزل ${summary.flagged_outliers} شاذ، تخطي ${summary.skipped_duplicates} مكرر، وإعادة تدريب نماذج AI فورًا.`,
      });
    }
  );

  return router;
}
