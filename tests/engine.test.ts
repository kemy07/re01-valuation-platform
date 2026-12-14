import test from 'node:test';
import assert from 'node:assert/strict';
import { getDb } from '../server/db/database.ts';
import { seedDatabase } from '../server/db/seed.ts';
import { convertInstallmentToCashPpm, evaluatePropertyFRA191 } from '../server/engine/fra191.ts';
import { runUrbanSimulation } from '../server/engine/simulator.ts';
import { parseArabicPropertyDescription } from '../server/engine/nlpParser.ts';
import { resolveNewCairoCoordinates } from '../server/data/newCairoMaster.ts';
import {
  generateExecutiveGeminiBrief,
  getGeminiStatus,
  parsePropertyWithGeminiOrOffline,
} from '../server/engine/geminiBridge.ts';
import { redactSensitivePii } from '../server/security/piiRedactor.ts';
import { buildHomogeneousZonesReport } from '../server/engine/homogeneity.ts';
import { SAMPLE_REAL_NEW_CAIRO_CSV, importRealCsvDataset } from '../server/engine/csvImporter.ts';
import { runIaaoCalibrationStudy } from '../server/engine/calibration.ts';
import { computeValuationSealHash } from '../server/routes/integration.routes.ts';
import { buildQrCodeMatrix } from '../client/src/lib/qrSvg.ts';
import { hammingDistanceHex } from '../client/src/lib/visionAnalyzer.ts';
import {
  checkBuildingLaw119Height,
  findNearestBuildablePlot,
  recommendOptimalSite,
  validateInterventionPlacement,
} from '../client/src/lib/urbanPlacementValidator.ts';
import type { ZoneDbRow } from '../server/data/geo3d.ts';
import { getActiveSettings, getAllProperties, getAvmBundle } from '../server/state.ts';
import {
  ALL_PERMISSION_KEYS,
  ROLE_DEFAULT_PERMISSIONS,
  appendAuditLog,
  hashPassword,
  resolveUserPermissions,
  signJwt,
  verifyAuditChain,
  verifyJwt,
  verifyPassword,
} from '../server/security/auth.ts';

test('Security: scrypt password hashing & JWT signing/verification', () => {
  const { hash, salt } = hashPassword('Director@2026');
  assert.equal(verifyPassword('Director@2026', hash, salt), true);
  assert.equal(verifyPassword('WrongPass', hash, salt), false);

  const token = signJwt({
    id: 'usr-director',
    email: 'director@mof.gov.eg',
    name: 'أ. طارق محمود',
    role: 'director',
    department: 'وزارة المالية',
    license_no: 'FRA-2026-0412',
  });
  const verified = verifyJwt(token);
  assert.ok(verified);
  assert.equal(verified.role, 'director');
  assert.equal(verifyJwt(token + 'tampered'), null);
});

test('Database Seed + Cryptographic SHA-256 Audit Chain Integrity', () => {
  const db = getDb(':memory:');
  seedDatabase(db);

  const check1 = verifyAuditChain(db);
  assert.equal(check1.valid, true);
  assert.ok(check1.total_entries >= 4);

  appendAuditLog(db, {
    actor_id: 'usr-reviewer',
    actor_name: 'م. سارة',
    actor_role: 'reviewer',
    action: 'اختبار سجل التدقيق',
    entity_type: 'test',
    entity_id: 't-1',
    reason: 'تحقق من سلامة تسلسل البصمات التشفيرية',
    settings_version: 4,
  });

  const check2 = verifyAuditChain(db);
  assert.equal(check2.valid, true);
  assert.equal(check2.total_entries, check1.total_entries + 1);

  // Tamper with an audit entry directly and confirm chain detects tampering!
  db.prepare("UPDATE audit_log SET reason = 'تم التلاعب بالسبب' WHERE id = 1").run();
  const checkTampered = verifyAuditChain(db);
  assert.equal(checkTampered.valid, false);
  assert.equal(checkTampered.broken_at_id, 1);
});

test('FRA 191 Valuation Engine: Scope 101/102, 3 Approaches, Sequential Depreciation, Separate Rent, and AVM/SHAP', () => {
  const db = getDb(':memory:');
  seedDatabase(db);

  const activeSettings = getActiveSettings(db);
  const allProps = getAllProperties(db);
  const avmBundle = getAvmBundle(db, true);
  const zoneRow = db.prepare("SELECT * FROM zones WHERE id = 'nc-narges'").get() as Record<string, unknown>;

  const result = evaluatePropertyFRA191({
    scope: {
      purpose: 'الربط الضريبي العقاري الموحّد (مسار TAX-02)',
      intended_users: 'مصلحة الضرائب العقارية / وزارة المالية',
      basis_of_value: 'القيمة السوقية',
      valuation_date: '2026-12-09',
      currency: 'الجنيه المصري (EGP)',
    },
    input: {
      zone_id: 'nc-narges',
      city: 'القاهرة الجديدة',
      usage: 'سكني',
      property_type: 'شقة',
      area_m2: 155,
      floor: 3,
      rooms: 3,
      finishing: 'تشطيب كامل',
      view_type: 'إطلالة جزئية',
      year_built: 2021,
      utilities: 'مرافق كاملة ومصعد',
      structural_state: 'جيدة',
    },
    zoneRow: zoneRow as never,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });

  // Output MUST be labelled indicative (not market value)
  assert.equal(result.output_label, 'مؤشر قيمة استرشادي');
  assert.equal(result.report_18_items.length, 18);

  // Market approach must use 3 actual deals (never indicative ads!)
  assert.equal(result.approaches.market.available, true);
  assert.equal(result.approaches.market.comparables.length, 3);
  for (const c of result.approaches.market.comparables) {
    assert.notEqual(c.source_type, 'إعلان مؤشر');
  }

  // Income approach uses separate actual rents + unified DCF discount rate
  assert.equal(result.approaches.income.available, true);
  assert.ok((result.approaches.income.direct_cap_value || 0) > 1_000_000);
  assert.equal(result.approaches.income.dcf_rows.length, 5);

  // Cost approach exposes 3 separate depreciation lines in mandatory order
  assert.ok(result.approaches.cost.depreciation.physical_pct >= 0);
  assert.ok(result.approaches.cost.depreciated_replacement_value > 1_000_000);

  // AVM produces range + 5 SHAP factors + chronological validation metrics
  assert.ok(result.avm);
  assert.equal(result.avm.shap_factors.length, 5);
  assert.ok(result.avm.ppm_p10 <= result.avm.ppm_p50);
  assert.ok(result.avm.ppm_p50 <= result.avm.ppm_p90);
});

test('FRA 191 Statistical Honesty: <5 cases forces low confidence & land omits Income Approach with reason', () => {
  const db = getDb(':memory:');
  seedDatabase(db);

  const activeSettings = getActiveSettings(db);
  const allProps = getAllProperties(db);
  const avmBundle = getAvmBundle(db, true);
  const indZone = db.prepare("SELECT * FROM zones WHERE id = 'nc-ind'").get() as Record<string, unknown>;

  const resSparse = evaluatePropertyFRA191({
    scope: {
      purpose: 'دراسة صناعية',
      intended_users: 'جهاز المدينة',
      basis_of_value: 'القيمة السوقية',
      valuation_date: '2026-12-09',
      currency: 'الجنيه المصري (EGP)',
    },
    input: {
      zone_id: 'nc-ind',
      city: 'القاهرة الجديدة',
      usage: 'صناعي',
      property_type: 'وحدة صناعية',
      area_m2: 350,
      floor: 0,
      rooms: 0,
      finishing: 'نصف تشطيب',
      view_type: 'شارع رئيسي',
      year_built: 2022,
      utilities: 'مرافق كاملة',
      structural_state: 'جيدة',
    },
    zoneRow: indZone as never,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });

  assert.equal(resSparse.confidence.forced_low_under_5, true);
  assert.ok(resSparse.confidence.score <= 62);
  assert.equal(resSparse.pipeline.expanded_to_nearby, true);

  // Vacant land omits Income Approach with written justification
  const nargesZone = db.prepare("SELECT * FROM zones WHERE id = 'nc-narges'").get() as Record<string, unknown>;
  const resLand = evaluatePropertyFRA191({
    scope: {
      purpose: 'تقدير أرض',
      intended_users: 'المالك',
      basis_of_value: 'القيمة السوقية',
      valuation_date: '2026-12-09',
      currency: 'الجنيه المصري (EGP)',
    },
    input: {
      zone_id: 'nc-narges',
      city: 'القاهرة الجديدة',
      usage: 'أراضي',
      property_type: 'أرض فضاء',
      area_m2: 500,
      floor: 0,
      rooms: 0,
      finishing: 'أرض فضاء',
      view_type: 'شارع رئيسي',
      year_built: 2026,
      utilities: 'تحت الترفيق',
      structural_state: 'جيدة',
    },
    zoneRow: nargesZone as never,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });

  assert.equal(resLand.approaches.income.available, false);
  assert.ok(resLand.approaches.income.omission_reason && resLand.approaches.income.omission_reason.includes('أرض فضاء'));
});


test('Urban Decision Simulator: School/University Distance Decay, Tower Ray-Casting View Blocking & Cumulative Cap', () => {
  const db = getDb(':memory:');
  seedDatabase(db);
  const activeSettings = getActiveSettings(db);

  const buildings = [
    {
      id: 'B-FRONT',
      name: 'عمارة النرجس 1 (5 أدوار)',
      usage: 'سكني' as const,
      x: 0,
      z: 36,
      width: 13,
      depth: 10,
      floors: 5,
      base_floors: 5,
      base_ppm: 48000,
      unit_area_m2: 160,
      has_park_view: true,
    },
    {
      id: 'B-TALL',
      name: 'برج اللوتس (12 دور)',
      usage: 'سكني' as const,
      x: 2,
      z: 48,
      width: 13,
      depth: 10,
      floors: 12,
      base_floors: 12,
      base_ppm: 50000,
      unit_area_m2: 165,
      has_park_view: true,
    },
  ];

  // 1. Placing a 16-floor tower directly in front of the 5-floor building blocks all 5 floors!
  const simTower = runUrbanSimulation({
    buildings,
    interventions: [{ id: 'T1', type: 'tower', label: 'برج مقترح', x: 1, z: 20, floors: 16 }],
    timelineYear: 5,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
  });
  assert.equal(simTower.scenario_tag, 'سيناريو محاكاة — مش سعر منشور');
  const frontImp = simTower.impacts.find((i) => i.building_id === 'B-FRONT')!;
  assert.equal(frontImp.blocked_floors, 5, 'All 5 floors of front building must be blocked by 16-floor tower');
  assert.ok(frontImp.delta_pct < 0, 'Blocked building price must decline');

  // 2. Placing a University + School + Transit nearby must respect cumulative cap (<= 18%)!
  const simCap = runUrbanSimulation({
    buildings,
    interventions: [
      { id: 'U1', type: 'university', label: 'جامعة', x: 5, z: 36 },
      { id: 'S1', type: 'school', label: 'مدرسة', x: -5, z: 36 },
      { id: 'M1', type: 'transit', label: 'مونوريل', x: 0, z: 42 },
    ],
    timelineYear: 5,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
  });
  for (const imp of simCap.impacts) {
    assert.ok(imp.delta_pct <= 18, `Cumulative cap exceeded: ${imp.delta_pct}%`);
    assert.ok(imp.delta_pct > 0, 'Positive interventions must lift residential values');
  }
});


test('Visible AI Arabic NLP Parser & Real New Cairo Coordinate Resolver', () => {
  const parsed = parseArabicPropertyDescription(
    'شقة 175 متر في النرجس الدور الرابع 3 غرف بتبص على حديقة تشطيب سوبر لوكس مبني 2021 وفيها أسانسير'
  );
  assert.equal(parsed.extracted.zone_id, 'nc-narges');
  assert.equal(parsed.extracted.usage, 'سكني');
  assert.equal(parsed.extracted.area_m2, 175);
  assert.equal(parsed.extracted.floor, 4);
  assert.equal(parsed.extracted.rooms, 3);
  assert.equal(parsed.extracted.finishing, 'سوبر لوكس');
  assert.equal(parsed.extracted.year_built, 2021);
  assert.ok(parsed.chips.length >= 7);

  // Real GPS coordinates inside AUC / Lotus New Cairo
  const resolved = resolveNewCairoCoordinates(30.021, 31.503);
  assert.equal(resolved.zone.id, 'nc-lotus');
  assert.equal(resolved.inside_exact_zone, true);
  assert.ok(resolved.nearby_landmarks.length === 4);
  assert.ok(resolved.nearby_landmarks[0].name.includes('الجامعة الأمريكية') || resolved.nearby_landmarks[0].distance_m < 1500);
});


test('Multi-Model AI Suite: ml-random-forest + Quantile GBDT + Isolation Forest + K-Means++ Homogeneity', () => {
  const db = getDb(':memory:');
  seedDatabase(db);
  const bundle = getAvmBundle(db, true);

  // 1. Model Tournament compares 5 models (Ensemble, Random Forest, Depth-3 Quantile GBDT, Spatial GWR, Baseline)
  //    and ML Ensemble MUST genuinely outperform the naive Zone Median Baseline out-of-time!
  assert.equal(bundle.validation.tournament.length, 5);
  const ens = bundle.validation.tournament.find((m) => m.model_id === 'ensemble')!;
  const rf = bundle.validation.tournament.find((m) => m.model_id === 'rf')!;
  const gbdt = bundle.validation.tournament.find((m) => m.model_id === 'gbdt')!;
  const base = bundle.validation.tournament.find((m) => m.model_id === 'baseline')!;
  assert.ok(ens.mape_pct < base.mape_pct, `Expected Ensemble MAPE (${ens.mape_pct}%) < Baseline (${base.mape_pct}%)`);
  assert.ok(rf.mape_pct < base.mape_pct, `Expected Random Forest MAPE (${rf.mape_pct}%) < Baseline (${base.mape_pct}%)`);
  assert.ok(gbdt.mape_pct < base.mape_pct, `Expected Quantile GBDT MAPE (${gbdt.mape_pct}%) < Baseline (${base.mape_pct}%)`);
  assert.ok(bundle.validation.r2_score >= 0.85, `Expected solid real-market R² >= 0.85, got ${bundle.validation.r2_score}`);

  // 2. Unsupervised Isolation Forest detects the +104% Narges outlier automatically!
  assert.ok(bundle.anomalyScan.anomalies_detected >= 1, 'Isolation Forest must detect injected price outlier');
  assert.ok(bundle.anomalyScan.top_flagged[0].anomaly_score >= 0.61);

  // 3. Spatial-Price K-Means++ returns coherent Silhouette score
  assert.ok(bundle.spatialHomogeneity.homogeneity_pct >= 55);
  assert.ok(bundle.spatialHomogeneity.silhouette_score > 0);
});


test('Apartment-Level GPS Valuation & Real-World Meter 3D Simulation', () => {
  const db = getDb(':memory:');
  seedDatabase(db);
  const activeSettings = getActiveSettings(db);
  const allProps = getAllProperties(db);
  const avmBundle = getAvmBundle(db, true);
  const lotusZone = db.prepare("SELECT * FROM zones WHERE id = 'nc-lotus'").get() as Record<string, unknown>;

  // Apartment right next to AUC (30.0200, 31.4990) vs deeper inside Lotus (30.0340, 31.5220)
  const nearAuc = evaluatePropertyFRA191({
    scope: {
      purpose: 'تقييم شقة',
      intended_users: 'المالك',
      basis_of_value: 'القيمة السوقية',
      valuation_date: '2026-12-11',
      currency: 'الجنيه المصري (EGP)',
    },
    input: {
      zone_id: 'nc-lotus',
      city: 'القاهرة الجديدة',
      usage: 'سكني',
      property_type: 'شقة',
      area_m2: 160,
      floor: 3,
      rooms: 3,
      finishing: 'تشطيب كامل',
      view_type: 'إطلالة جزئية',
      year_built: 2021,
      utilities: 'مرافق كاملة ومصعد',
      structural_state: 'جيدة',
      lat: 30.02,
      lng: 31.499,
    },
    zoneRow: lotusZone as never,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });

  const farLotus = evaluatePropertyFRA191({
    scope: {
      purpose: 'تقييم شقة',
      intended_users: 'المالك',
      basis_of_value: 'القيمة السوقية',
      valuation_date: '2026-12-11',
      currency: 'الجنيه المصري (EGP)',
    },
    input: {
      zone_id: 'nc-lotus',
      city: 'القاهرة الجديدة',
      usage: 'سكني',
      property_type: 'شقة',
      area_m2: 160,
      floor: 3,
      rooms: 3,
      finishing: 'تشطيب كامل',
      view_type: 'إطلالة جزئية',
      year_built: 2021,
      utilities: 'مرافق كاملة ومصعد',
      structural_state: 'جيدة',
      lat: 30.034,
      lng: 31.522,
    },
    zoneRow: lotusZone as never,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });

  assert.equal(nearAuc.indicative_summary.micro_location?.gps_applied, true);
  assert.ok(
    (nearAuc.indicative_summary.price_range?.mid || 0) > (farLotus.indicative_summary.price_range?.mid || 0),
    'Apartment 70m from AUC must price higher than identical apartment 2.6km away in same zone'
  );
  assert.ok(typeof nearAuc.approaches.market.comparables[0]?.distance_m === 'number');

  // Verify real-world 360° Ray-casting & continuous distance decay!
  const realSim = runUrbanSimulation({
    useRealMeters: true,
    timelineYear: 5,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    buildings: [
      { id: 'R1', name: 'عمارة قريبة (60م شرق)', usage: 'سكني', x: 60, z: 0, width: 18, depth: 18, floors: 5, base_floors: 5, base_ppm: 45000, unit_area_m2: 150, has_park_view: true },
      { id: 'R2', name: 'عمارة متوسطة (320م)', usage: 'سكني', x: 320, z: 0, width: 18, depth: 18, floors: 5, base_floors: 5, base_ppm: 44000, unit_area_m2: 150, has_park_view: true },
      { id: 'R3', name: 'عمارة بعيدة (700م)', usage: 'سكني', x: 700, z: 0, width: 18, depth: 18, floors: 5, base_floors: 5, base_ppm: 43000, unit_area_m2: 150, has_park_view: true },
    ],
    interventions: [
      { id: 'TW-1', type: 'tower', label: 'برج 20 دور', x: 0, z: 0, floors: 20 },
      { id: 'UN-1', type: 'university', label: 'جامعة', x: 180, z: 0 },
    ],
  });
  const r1 = realSim.impacts.find((i) => i.building_id === 'R1')!;
  const r2 = realSim.impacts.find((i) => i.building_id === 'R2')!;
  const r3 = realSim.impacts.find((i) => i.building_id === 'R3')!;
  assert.equal(r1.blocked_floors, 5, '20-floor tower 60m away must block all 5 floors in 360° Ray-casting');
  assert.ok(realSim.sightline_rays.length >= 1, 'Must emit visible 3D sightline obstruction rays');
  assert.ok(r2.delta_pct > r3.delta_pct, `Continuous decay must give 140m (${r2.delta_pct}%) > 520m (${r3.delta_pct}%)`);
});

test('16 Homogeneous Zones & 8-Factor Scientific Homogeneity Index (IAAO COD + K-Means++)', () => {
  const db = getDb(':memory:');
  seedDatabase(db);
  const dbZones = db.prepare('SELECT * FROM zones').all() as unknown as ZoneDbRow[];
  const allProps = getAllProperties(db);
  const avmBundle = getAvmBundle(db, true);

  const report = buildHomogeneousZonesReport(dbZones, allProps, avmBundle);
  assert.ok(report.total_zones >= 16, `Must expose at least 16 homogeneous zones (got ${report.total_zones})`);
  assert.equal(report.zones.length, report.total_zones);
  for (const z of report.zones) {
    assert.equal(z.factors.length, 8, `Zone ${z.id} must have 8 scientific homogeneity factors`);
    const wSum = z.factors.reduce((s, f) => s + f.weight_pct, 0);
    assert.equal(wSum, 100, '8 homogeneity factor weights must sum to 100%');
    assert.ok(z.composite_homogeneity_score >= 35 && z.composite_homogeneity_score <= 100);
  }
  // Industrial zone (<5 cases) must be flagged transparently!
  const ind = report.zones.find((z) => z.id === 'nc-ind')!;
  assert.ok(ind.homogeneity_grade.includes('محدودة'));
});

test('Granular RBAC Permissions & Dynamic User Management Security', () => {
  // Director receives all 10 granular permissions by default; connected G2G agency receives 3
  assert.equal(ALL_PERMISSION_KEYS.length, 10);
  assert.equal(ROLE_DEFAULT_PERMISSIONS.director.length, 10);
  assert.equal(ROLE_DEFAULT_PERMISSIONS.agency.length, 3);

  // Custom override JSON filters invalid keys and honors granted permissions
  const custom = resolveUserPermissions('reviewer', JSON.stringify(['view_map', 'import_data', 'invalid_key']));
  assert.deepEqual(custom, ['view_map', 'import_data']);

  // Signed JWT preserves granular permissions
  const token = signJwt({
    id: 'usr-custom',
    email: 'custom@mof.gov.eg',
    name: 'م. اختبار',
    role: 'reviewer',
    department: 'إدارة المراجعة',
    permissions: custom,
  });
  const decoded = verifyJwt(token);
  assert.ok(decoded);
  assert.deepEqual(decoded.permissions, ['view_map', 'import_data']);
});

test('Real CSV/Excel Importer: Bilingual Parsing, Deduplication, Outlier Isolation & Live AI Retraining', () => {
  const db = getDb(':memory:');
  seedDatabase(db);

  // First import: 7 valid real New Cairo cases + 1 extreme outlier in Narges
  const res1 = importRealCsvDataset(db, SAMPLE_REAL_NEW_CAIRO_CSV, 'usr-director', 'دفعة اختبار سوق القاهرة الجديدة');
  assert.equal(res1.total_rows_read, 8);
  assert.equal(res1.inserted_active, 7, '7 real cases should be inserted as active');
  assert.equal(res1.flagged_outliers, 1, '1 extreme outlier (+170%) must be isolated automatically');
  assert.equal(res1.skipped_duplicates, 0);
  assert.ok(res1.ai_retrained.ensemble_mape_pct < res1.ai_retrained.baseline_mape_pct, 'Retrained AI must still beat baseline');

  // Re-importing the exact same CSV must skip all 8 rows as duplicates!
  const res2 = importRealCsvDataset(db, SAMPLE_REAL_NEW_CAIRO_CSV, 'usr-director', 'إعادة استيراد لاختبار التكرار');
  assert.equal(res2.inserted_active, 0);
  assert.equal(res2.skipped_duplicates, 8, 'Re-importing identical rows must deduplicate 100%');
});

test('Multi-City National Scalability: Dynamic Zone Creation from Real CSV (Sheikh Zayed & New Capital)', () => {
  const db = getDb(':memory:');
  seedDatabase(db);

  const multiCityCsv = [
    'title,city,district,usage,property_type,area_m2,floor,rooms,finishing,view_type,year_built,price_total,monthly_rent,payment_method,source_type,source_label,recorded_date,lat,lng',
    'شقة 180 م² — بيفرلي هيلز الشيخ زايد,الشيخ زايد,بيفرلي هيلز,سكني,شقة,180,2,3,سوبر لوكس,إطلالة كاملة على حديقة/محور,2022,10800000,45000,كاش,صفقة موثقة,سجل صفقات الشيخ زايد 2026,2026-12-01,30.0521,30.9682',
    'شقة 165 م² — بيفرلي هيلز المرحلة الثالثة,الشيخ زايد,بيفرلي هيلز,سكني,شقة,165,3,3,تشطيب كامل,إطلالة جزئية,2021,9570000,40000,كاش,صفقة موثقة,سجل صفقات الشيخ زايد 2026,2026-12-02,30.0518,30.9695',
    'شقة 170 م² — الحي السكني R7 العاصمة الإدارية,العاصمة الإدارية الجديدة,الحي السكني R7,سكني,شقة,170,4,3,سوبر لوكس,شارع رئيسي,2024,7480000,28000,كاش,طرح حكومي,طرح هيئة المجتمعات العمرانية 2026,2026-12-03,30.0045,31.7390',
  ].join('\n');

  const res = importRealCsvDataset(db, multiCityCsv, 'usr-director', 'توسعة متعددة المدن — زايد والعاصمة');
  assert.equal(res.inserted_active, 3, 'All 3 multi-city real records must import cleanly');
  assert.equal(res.zones_created.length, 2, 'Must dynamically create 2 new homogeneous zones outside New Cairo');

  const allZones = db.prepare('SELECT * FROM zones').all() as Array<{ id: string; city: string; name: string }>;
  const zayedZone = allZones.find((z) => z.city === 'الشيخ زايد');
  const capitalZone = allZones.find((z) => z.city === 'العاصمة الإدارية الجديدة');
  assert.ok(zayedZone, 'Sheikh Zayed zone must be persisted in SQLite');
  assert.ok(capitalZone, 'New Administrative Capital R7 zone must be persisted in SQLite');
});

test('Production AI & Calibration: Depth-3 Quantile GBDT + Spatial GWR Kriging + IAAO Ratio Study & 360° Solar Hours', () => {
  const db = getDb(':memory:');
  seedDatabase(db);
  const avmBundle = getAvmBundle(db, true);

  // 1. Verify Depth-3 Quantile GBDT + Spatial GWR Kriging in Model Tournament
  assert.equal(avmBundle.model50.maxDepth, 3, 'Quantile GBDT must use Depth-3 interaction trees');
  assert.ok(avmBundle.spatialAnchors.length > 50, 'Spatial GWR kernel must index historical coordinates');
  const gwrModel = avmBundle.validation.tournament.find((m) => m.model_id === 'gwr');
  assert.ok(gwrModel, 'Spatial GWR / Kriging must appear in the Chronological Model Tournament');

  // 2. Verify IAAO Ratio Study (Median Ratio, COD, PRD, PRB & Concept Drift)
  const iaao = runIaaoCalibrationStudy(avmBundle);
  assert.ok(iaao.sample_count >= 5, 'IAAO study must evaluate chronological holdout predictions');
  assert.ok(iaao.median_ratio >= 0.85 && iaao.median_ratio <= 1.15, `Median ratio ${iaao.median_ratio} should be near 1.0`);
  assert.ok(iaao.cod_pct <= 15.0, `IAAO COD (${iaao.cod_pct}%) must satisfy <=15% residential mass appraisal standard`);
  assert.equal(iaao.checks.length, 5, 'IAAO report must emit all 5 calibration checks');

  // 3. Verify 12-Sector 360° Multi-Ray Occlusion + Solar Hours + Facade Orientation
  const activeSettings = getActiveSettings(db);
  const sim = runUrbanSimulation({
    useRealMeters: true,
    timelineYear: 5,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    buildings: [
      { id: 'SOL-1', name: 'عمارة اختبار شمس', usage: 'سكني', x: 0, z: 0, width: 16, depth: 16, floors: 5, base_floors: 5, base_ppm: 45000, unit_area_m2: 160, has_park_view: true },
    ],
    interventions: [{ id: 'T-SOUTH', type: 'tower', label: 'برج جنوبي 22 دور', x: 0, z: -45, floors: 22 }],
  });
  const fl1 = sim.impacts[0]?.floor_breakdown[0];
  assert.ok(fl1, 'Must return floor breakdown');
  assert.ok(typeof fl1.sunlight_hours === 'number' && fl1.sunlight_hours < 8.0, 'Southern 22-floor tower must reduce solar hours');
  assert.ok(typeof fl1.occlusion_pct === 'number' && fl1.occlusion_pct > 0, 'Must compute 360° horizon occlusion %');
  assert.ok(['بحري', 'شرقي', 'قبلي', 'غربي'].includes(fl1.facade_orientation || ''));
});

test('Cryptographic SHA-256 Report Seal, Offline ISO/IEC 18004 QR Matrix & Perceptual dHash Distance', () => {
  // 1. Deterministic SHA-256 Valuation Report Seal
  const seal1 = computeValuationSealHash('VAL-2026-999', '2026-12-11T10:00:00Z', 4, '{"price":5500000}');
  const seal2 = computeValuationSealHash('VAL-2026-999', '2026-12-11T10:00:00Z', 4, '{"price":5500000}');
  const sealTampered = computeValuationSealHash('VAL-2026-999', '2026-12-11T10:00:00Z', 4, '{"price":9999999}');
  assert.equal(seal1, seal2);
  assert.notEqual(seal1, sealTampered, 'Any tampering with valuation result must alter the SHA-256 report seal');

  // 2. ISO/IEC 18004 Version 4-L (33x33) Scannable QR Matrix
  const qr = buildQrCodeMatrix(`RE01|VAL-2026-999|v4|${seal1.slice(0, 12)}|FRA191`);
  assert.equal(qr.length, 33);
  assert.equal(qr[0].length, 33);
  assert.equal(qr[0][0], true, 'Top-left finder pattern corner must be dark');
  assert.equal(qr[0][32], true, 'Top-right finder pattern corner must be dark');
  assert.equal(qr[32][0], true, 'Bottom-left finder pattern corner must be dark');
  assert.equal(qr[25][8], true, 'Version 4 dark module (25,8) must be set');

  // 3. Perceptual 64-bit dHash Hamming Distance
  assert.equal(hammingDistanceHex('0000000000000000', '0000000000000000'), 0);
  assert.equal(hammingDistanceHex('0000000000000000', '000000000000000f'), 4);
});

test('FRA Decree 191 Deep Compliance Suite: 5 Bases of Value, Time Adj, Annuity PV, Property Rights, 4 HBU Tests & Reconciliation Guard', () => {
  const db = getDb(':memory:');
  seedDatabase(db);
  const activeSettings = getActiveSettings(db);
  const allProps = getAllProperties(db);
  const avmBundle = getAvmBundle(db, true);
  const nargesZone = db.prepare("SELECT * FROM zones WHERE id = 'nc-narges'").get() as Record<string, unknown>;

  // 1. Exact Annuity PV installment conversion (Standards 104 & 410)
  const cash5yr = convertInstallmentToCashPpm(60000, 5, 9.5);
  const cash8yr = convertInstallmentToCashPpm(60000, 8, 9.5);
  assert.ok(cash5yr < 60000 && cash5yr > 45000, `5-year annuity PV should be realistic cash equivalent, got ${cash5yr}`);
  assert.ok(cash8yr < cash5yr, 'Longer installment term (8 yrs) must discount more than 5 yrs');

  const baseInput = {
    zone_id: 'nc-narges',
    city: 'القاهرة الجديدة',
    usage: 'سكني' as const,
    property_type: 'شقة',
    area_m2: 160,
    floor: 3,
    rooms: 3,
    finishing: 'تشطيب كامل',
    view_type: 'إطلالة جزئية',
    year_built: 2021,
    utilities: 'مرافق كاملة ومصعد',
    structural_state: 'جيدة',
    lat: 30.0145,
    lng: 31.4682,
  };

  // 2. Market Value with Property Rights, Special Assumptions, Time Adjustment, 4 HBU Tests & Live Band 11/13
  const marketVal = evaluatePropertyFRA191({
    scope: {
      purpose: 'حصر وتقييم أملاك الدولة وأجهزة المدن الجديدة',
      intended_users: 'لجنة التقييم المركزية — وزارة المالية',
      basis_of_value: 'القيمة السوقية',
      valuation_date: '2026-12-09',
      currency: 'الجنيه المصري (EGP)',
      property_rights: 'حق انتفاع محدد المدة',
      special_assumptions: 'افتراض تسليم الوحدة خالية من أي إشغالات خلال 60 يومًا',
    },
    input: baseInput,
    zoneRow: nargesZone as never,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });

  // Verify Time/Market Conditions adjustment + recency guard fields on all 3 comparables
  assert.equal(marketVal.approaches.market.comparables.length, 3);
  for (const comp of marketVal.approaches.market.comparables) {
    assert.equal(typeof comp.age_months, 'number');
    assert.equal(typeof comp.is_stale_over_12m, 'boolean');
    assert.equal(typeof comp.adjustments.time_pct, 'number');
    assert.ok(comp.adjustments.time_reason.length > 5);
  }
  // Verify exact Annuity PV formula documented in pipeline
  assert.ok(marketVal.pipeline.installment_pv_formula.includes('Annuity PV'));
  // Verify 4 explicit HBU tests
  assert.equal(marketVal.approaches.cost.hbu_tests.length, 4);
  // Verify Reconciliation metadata & spread calculation
  assert.equal(typeof marketVal.reconciliation.spread_pct, 'number');
  assert.equal(typeof marketVal.reconciliation.divergence_alert, 'boolean');
  assert.ok(marketVal.reconciliation.approaches_compared.length >= 3);
  // Verify Band 2 (Property Rights), Band 11 (5-model AVM MAPE/R²), Band 13 (ESG), Band 14 (Special Assumptions)
  const b2 = marketVal.report_18_items.find((i) => i.number === 2)!;
  const b11 = marketVal.report_18_items.find((i) => i.number === 11)!;
  const b13 = marketVal.report_18_items.find((i) => i.number === 13)!;
  const b14 = marketVal.report_18_items.find((i) => i.number === 14)!;
  assert.ok(b2.content.includes('حق انتفاع محدد المدة'), 'Band 2 must cite property rights');
  assert.ok(b11.content.includes('Random Forest') && b11.content.includes('MAPE='), 'Band 11 must cite live 5-model AVM metrics');
  assert.ok(b13.content.includes('العمر الفعلي') && b13.content.includes('مرافق'), 'Band 13 must cite measurable ESG metrics');
  assert.ok(b14.content.includes('الافتراضات الخاصة') && b14.content.includes('60 يومًا'), 'Band 14 must isolate Special Assumptions');

  // 3. Liquidation Value applies explicit -20% forced-sale discount & shortened marketing period
  const liqVal = evaluatePropertyFRA191({
    scope: {
      purpose: 'تصفية سريعة',
      intended_users: 'بنك مموّل',
      basis_of_value: 'قيمة التصفية',
      valuation_date: '2026-12-09',
      currency: 'الجنيه المصري (EGP)',
    },
    input: baseInput,
    zoneRow: nargesZone as never,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });
  assert.equal(liqVal.basis_effects.forced_sale_discount_pct, 20);
  assert.ok(
    (liqVal.indicative_summary.price_range?.mid || 0) < (marketVal.indicative_summary.price_range?.mid || 0) * 0.85,
    'Liquidation Value must be ~20% lower than Market Value'
  );
  const liqB14 = liqVal.report_18_items.find((i) => i.number === 14)!;
  assert.ok(liqB14.content.includes('30–60 يومًا'), 'Liquidation Band 14 must document shortened marketing period');

  // 4. Investment Value elevates Income Approach DCF as governing approach
  const invVal = evaluatePropertyFRA191({
    scope: {
      purpose: 'دراسة جدوى وتقييم استثماري',
      intended_users: 'صندوق استثمار عقاري',
      basis_of_value: 'القيمة الاستثمارية',
      valuation_date: '2026-12-09',
      currency: 'الجنيه المصري (EGP)',
    },
    input: baseInput,
    zoneRow: nargesZone as never,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });
  assert.ok(invVal.indicative_summary.closest_approach.includes('أسلوب الدخل'), 'Investment Value must prioritize Income DCF');
});

test('Urban Planning Guard: Road/Sidewalk Blocking, Building Collision, Monorail Snap, Law 119/2008, AI Optimal Site & Fiscal/Noise Engine', () => {
  const roads = [
    {
      name: 'محور التسعين الشمالي',
      highway: 'primary',
      coords: [
        [31.430, 30.010] as [number, number],
        [31.436, 30.010] as [number, number],
      ],
    },
    {
      name: 'ممر مشاة داخلي',
      highway: 'footway',
      coords: [
        [31.432, 30.0112] as [number, number],
        [31.434, 30.0112] as [number, number],
      ],
    },
    {
      name: 'شارع سكني داخلي',
      highway: 'residential',
      coords: [
        [31.431, 30.0125] as [number, number],
        [31.435, 30.0125] as [number, number],
      ],
    },
  ];

  const buildings = [
    {
      id: 'B-TEST-1',
      osm_id: 101,
      sector: 'tag5-core',
      zone_id: 'nc-narges',
      name: 'عمارة النرجس القائمة',
      usage: 'سكني' as const,
      floors: 5,
      base_floors: 5,
      footprint_m2: 260,
      unit_area_m2: 165,
      base_ppm: 48000,
      center: [31.433, 30.0106] as [number, number],
      ring: [
        [31.4329, 30.0105] as [number, number],
        [31.4331, 30.0105] as [number, number],
        [31.4331, 30.0107] as [number, number],
        [31.4329, 30.0107] as [number, number],
        [31.4329, 30.0105] as [number, number],
      ],
    },
    {
      id: 'B-TEST-2',
      osm_id: 102,
      sector: 'tag5-core',
      zone_id: 'nc-narges',
      name: 'عمارة الجوار 2',
      usage: 'سكني' as const,
      floors: 4,
      base_floors: 4,
      footprint_m2: 240,
      unit_area_m2: 160,
      base_ppm: 46000,
      center: [31.4322, 30.0106] as [number, number],
      ring: [
        [31.4321, 30.0105] as [number, number],
        [31.4323, 30.0105] as [number, number],
        [31.4323, 30.0107] as [number, number],
        [31.4321, 30.0107] as [number, number],
        [31.4321, 30.0105] as [number, number],
      ],
    },
  ];

  // 1. Placing a school directly on a primary road must be BLOCKED!
  const onRoad = validateInterventionPlacement({
    type: 'school',
    lng: 31.433,
    lat: 30.010,
    roads,
    buildings,
    existingInterventions: [],
  });
  assert.equal(onRoad.valid, false);
  assert.equal(onRoad.conflictType, 'road');

  // 2. Placing a school on a pedestrian footway/sidewalk must be BLOCKED!
  const onSidewalk = validateInterventionPlacement({
    type: 'school',
    lng: 31.433,
    lat: 30.0112,
    roads,
    buildings,
    existingInterventions: [],
  });
  assert.equal(onSidewalk.valid, false);
  assert.equal(onSidewalk.conflictType, 'sidewalk');

  // 3. Placing a tower directly on top of an existing building must be BLOCKED!
  const onBldg = validateInterventionPlacement({
    type: 'tower',
    lng: 31.433,
    lat: 30.0106,
    floors: 16,
    roads,
    buildings,
    existingInterventions: [],
  });
  assert.equal(onBldg.valid, false);
  assert.equal(onBldg.conflictType, 'building');

  // 4. Elevated Monorail (`transit`) snaps cleanly onto a primary arterial corridor without being blocked!
  const monorailOnAxis = validateInterventionPlacement({
    type: 'transit',
    lng: 31.433,
    lat: 30.01005,
    roads,
    buildings,
    existingInterventions: [],
  });
  assert.equal(monorailOnAxis.valid, true);
  assert.equal(monorailOnAxis.snappedToCorridor, true);

  // 5. Auto-Snap spirals out from a rejected road click to find a 100% legal vacant plot
  const snap = findNearestBuildablePlot({
    type: 'school',
    lng: 31.433,
    lat: 30.010,
    roads,
    buildings,
    existingInterventions: [],
  });
  assert.ok(snap && snap.validation.valid, 'Auto-Snap must recover a legal buildable plot');

  // 6. Egyptian Building Law 119/2008: 18 floors on a 10m residential street must flag non-compliant!
  const lawCheck = checkBuildingLaw119Height(31.433, 30.0125, 18, roads);
  assert.equal(lawCheck.compliant, false);
  assert.equal(lawCheck.streetWidthM, 10);
  assert.equal(lawCheck.legalMaxFloors, 4);

  // 7. AI Optimal Site Recommender picks a legal vacant site with high score
  const aiRec = recommendOptimalSite({
    type: 'school',
    center: [31.433, 30.0108],
    roads,
    buildings,
    existingInterventions: [],
  });
  assert.ok(aiRec && aiRec.score >= 35, 'AI Optimal Site Recommender must return a valid buildable site');

  // 8. Simulator computes Ministry Fiscal & Tax Uplift + micro-proximity noise friction (<55m from mall)
  const db = getDb(':memory:');
  seedDatabase(db);
  const activeSettings = getActiveSettings(db);
  const sim = runUrbanSimulation({
    useRealMeters: true,
    timelineYear: 5,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    buildings: [
      { id: 'N-1', name: 'عمارة ملاصقة للمول', usage: 'سكني', x: 0, z: 0, width: 16, depth: 16, floors: 5, base_floors: 5, base_ppm: 48000, unit_area_m2: 160, has_park_view: true },
      { id: 'N-2', name: 'عمارة مستفيدة على بُعد 160م', usage: 'سكني', x: 160, z: 0, width: 16, depth: 16, floors: 5, base_floors: 5, base_ppm: 48000, unit_area_m2: 160, has_park_view: true },
    ],
    interventions: [{ id: 'MALL-1', type: 'mall', label: 'مول تجاري', x: 35, z: 0 }],
  });
  assert.ok(sim.fiscal_impact.noise_affected_buildings >= 1, 'Building <55m from mall must register noise friction');
  assert.ok(sim.fiscal_impact.total_wealth_change_egp !== 0, 'Valuation impact must compute total market wealth delta in EGP');
  assert.ok(sim.fiscal_impact.annual_rental_uplift_egp !== 0, 'Valuation impact must compute annual rental value uplift in EGP (no tax calc per Q22)');
});

test('Official Hackathon Q&A Compliance (Q1, Q13, Q18, Q21): All 6 asset types + admin hierarchy + Q1 engineering/env profile', () => {
  const db = getDb(':memory:');
  seedDatabase(db);
  const allProps = getAllProperties(db);
  const activeSettings = getActiveSettings(db);
  const avmBundle = getAvmBundle(db);

  // Verify Q21: all 6 required property types have substantial active comparables
  const counts: Record<string, number> = {};
  for (const p of allProps) {
    if (!p.is_excluded) counts[p.usage] = (counts[p.usage] || 0) + 1;
  }
  for (const reqType of ['سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي']) {
    assert.ok((counts[reqType] || 0) >= 25, `Expected >=25 active records for usage ${reqType}, got ${counts[reqType] || 0}`);
  }

  // Verify Q1 + Q13: evaluate with Q1 outdoor/MEP/environmental attributes & verify admin_hierarchy + separate rent range
  const zRow = db.prepare('SELECT * FROM zones WHERE id = ?').get('oct-6th') as {
    id: string; city: string; name: string; code: string;
    residential_avg: number | null; commercial_avg: number | null; admin_avg: number | null;
    industrial_avg: number | null; hotel_avg: number | null; land_avg: number | null; last_updated: string;
  };
  assert.ok(zRow, '6th of October zone must exist in DB');

  const res = evaluatePropertyFRA191({
    scope: {
      purpose: 'تقييم للتصرف والبيع — جهاز إدارة والتصرف في الأموال المستردة والمتحفظ عليها',
      intended_users: 'جهاز إدارة والتصرف في الأموال المستردة والمتحفظ عليها',
      basis_of_value: 'القيمة السوقية',
      valuation_date: '2026-12-13',
      currency: 'الجنيه المصري (EGP)',
    },
    input: {
      zone_id: 'oct-6th',
      city: 'السادس من أكتوبر',
      usage: 'صناعي',
      property_type: 'مصنع مجهز',
      area_m2: 750,
      floor: 0,
      rooms: 3,
      finishing: 'تشطيب صناعي جاهز',
      view_type: 'شارع رئيسي',
      year_built: 2022,
      utilities: 'قدرة كهربائية ثلاثية الأوجه + مياه وصرف صناعي',
      structural_state: 'جيدة',
      outdoor_area_m2: 120,
      ceiling_height_m: 6.0,
      mep_power_water_sewage: 'ممتازة (قدرة كهربائية ومياه وصرف متكاملة)',
      environmental_quality: 'قريبة من نشاط صناعي / ضوضاء مرتفعة',
    },
    zoneRow: zRow,
    allProperties: allProps,
    settings: activeSettings.config,
    settingsVersion: activeSettings.version,
    avmBundle,
  });

  assert.ok(res.zone.admin_hierarchy?.admin_code === 'EG-GZ-OCT-01', 'Zone must expose official CAPMAS/MOF admin hierarchy code (Q13)');
  assert.ok(res.indicative_summary.sufficient_data, 'Industrial property in 6th of October must have sufficient data (Q21)');
  assert.ok((res.indicative_summary.price_range?.mid || 0) > 10_000_000, 'Industrial factory market value must be realistic');
  assert.ok((res.indicative_summary.rent_range_annual?.mid || 0) > 800_000, 'Industrial factory annual rent must be produced separately (Q6/Q11)');
  assert.ok((res.indicative_summary.q1_profile?.factors.length || 0) >= 2, 'Q1 outdoor/ceiling/MEP adjustments must be itemized');
});

test('Technical Execution Compliance (Dec 10 PDF): Automatic PII Redaction & 70/15/15 Train/Validation/Test Split', () => {
  const sampleWithPii =
    'شقة 175 متر في حي النرجس مبني 2021 بسعر 5600000 ج، رقم قومي المالك 29805140102345 وهاتف 01012345678 وبريد owner.test@example.com';
  const redacted = redactSensitivePii(sampleWithPii);
  assert.equal(redacted.redactedCount, 3, 'Must redact National ID, Egyptian phone, and email');
  assert.ok(!redacted.redactedText.includes('29805140102345'), 'Raw 14-digit National ID must never survive redaction');
  assert.ok(!redacted.redactedText.includes('01012345678'), 'Raw phone number must never survive redaction');
  assert.ok(!redacted.redactedText.includes('owner.test@example.com'), 'Raw email must never survive redaction');
  assert.ok(redacted.redactedText.includes('175 متر') && redacted.redactedText.includes('2021') && redacted.redactedText.includes('5600000'), 'Real estate specs & prices must remain intact');

  // Verify 3-way Train / Validation / Test chronological split in AVM
  const db = getDb(':memory:');
  seedDatabase(db);
  const bundle = getAvmBundle(db, true);
  assert.equal(bundle.validation.split_ratio, '70% Train / 15% Validation / 15% Test');
  assert.ok(bundle.validation.train_count > 100, 'Train partition must be populated');
  assert.ok(bundle.validation.val_count > 20, 'Validation partition must be populated');
  assert.ok(bundle.validation.test_count > 20, 'Test partition must be populated');
  assert.ok(bundle.validation.val_mape_pct > 0 && bundle.validation.val_mape_pct < 25, 'Validation MAPE must be healthy');
});

test('Hybrid Gemini AI Bridge (@google/genai): Status, PII-Safe Parsing & Executive Brief Fallback', async () => {
  const status = getGeminiStatus();
  assert.equal(status.sdk_package, '@google/genai');
  assert.equal(status.active_models.fast_extraction, 'gemini-3.5-flash-lite');
  assert.equal(status.active_models.executive_reasoning, 'gemini-4-hydrogen');
  assert.equal(status.pii_guard_active, true);

  const parsed = await parsePropertyWithGeminiOrOffline(
    'شقة 175 متر في حي النرجس مبني 2022 هاتفي 01099887766 ورقمي القومي 29901010101234',
    { runtimeApiKey: '' }
  );
  assert.equal(parsed.pii_redacted_count, 2, 'Bridge must redact PII even before model routing');
  assert.ok(!parsed.sanitized_text.includes('29901010101234'), 'National ID must be masked before LLM/NLP');
  assert.equal(parsed.extracted.area_m2, 175);
  assert.equal(parsed.extracted.zone_id, 'nc-narges');

  const brief = await generateExecutiveGeminiBrief(
    {
      lang: 'ar',
      zoneName: 'حي النرجس',
      city: 'القاهرة الجديدة',
      usage: 'سكني',
      areaM2: 175,
      basisOfValue: 'القيمة السوقية',
      marketMin: 5200000,
      marketMid: 5600000,
      marketMax: 6100000,
      annualRentMin: 260000,
      annualRentMax: 310000,
      confidenceScore: 86,
      closestApproach: 'أسلوب السوق',
      topFactors: [{ label: 'الموقع', impact_pct: 42, direction: 'up' }],
    },
    { runtimeApiKey: '' }
  );
  assert.ok(brief.brief.includes('191') && brief.brief.includes('175'), 'Executive brief must summarize FRA 191 evaluation cleanly');
});
