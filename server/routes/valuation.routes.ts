import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import {
  type AuthenticatedRequest,
  appendAuditLog,
  requireAuth,
} from '../security/auth.ts';
import { evaluatePropertyFRA191 } from '../engine/fra191.ts';
import {
  generateExecutiveGeminiBrief,
  getGeminiStatus,
  parsePropertyWithGeminiOrOffline,
} from '../engine/geminiBridge.ts';
import { redactSensitivePii } from '../security/piiRedactor.ts';
import { getActiveSettings, getAllProperties, getAvmBundle } from '../state.ts';

const valuationRequestSchema = z.object({
  // Mandatory Standard 101 & 102 BEFORE any calculation!
  scope: z.object({
    purpose: z.string().min(3, 'يجب تحديد الغرض من التقييم أولًا (معيار 101)'),
    intended_users: z.string().min(2, 'يجب تحديد المستخدم المقصود (معيار 101)'),
    basis_of_value: z.enum([
      'القيمة السوقية',
      'القيمة العادلة',
      'القيمة الاستثمارية',
      'تكلفة الإحلال',
      'قيمة التصفية',
    ]),
    valuation_date: z.string().min(8),
    currency: z.string().default('الجنيه المصري (EGP)'),
    assumptions: z.string().optional(),
    property_rights: z.string().optional(),
    special_assumptions: z.string().optional(),
  }),
  // 9 Arabic property fields
  property: z.object({
    zone_id: z.string().min(2, 'يرجى تحديد المنطقة المتجانسة'),
    city: z.string().min(2),
    usage: z.enum(['سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي']),
    property_type: z.string().min(2),
    area_m2: z.number().min(20, 'المساحة يجب أن تكون 20 م² على الأقل').max(50000),
    floor: z.number().min(0).max(50),
    rooms: z.number().min(0).max(30),
    finishing: z.string().min(2),
    view_type: z.string().min(2),
    year_built: z.number().min(1950).max(2026),
    utilities: z.string().min(2),
    structural_state: z.string().min(2),
    lng: z.number().optional(),
    lat: z.number().optional(),
    outdoor_area_m2: z.number().min(0).max(10000).optional(),
    ceiling_height_m: z.number().min(2.2).max(12).optional(),
    total_building_floors: z.number().min(1).max(80).optional(),
    wall_floor_materials: z.string().optional(),
    elevator_efficiency: z.string().optional(),
    mep_power_water_sewage: z.string().optional(),
    environmental_quality: z.string().optional(),
  }),
});

export function createValuationRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/ai/gemini-status', requireAuth, (req: AuthenticatedRequest, res) => {
    const runtimeKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
    res.json(getGeminiStatus(runtimeKey));
  });

  // Hybrid AI Feature #1: Google Gemini 3.5 Flash-Lite + Sovereign Offline NLP Fallback
  // Automatic Pre-Processing PII Masking (ITIDA Technical Guidelines Dec 10, 2026 — zero sensitive storage)
  router.post('/ai/parse-arabic', requireAuth, async (req: AuthenticatedRequest, res) => {
    const rawText = String(req.body?.text || '').trim();
    if (rawText.length < 4) {
      res.status(400).json({ error: 'اكتب جملة قصيرة تصف العقار (مثال: شقة 165م في النرجس الدور الرابع تشطيب سوبر لوكس)' });
      return;
    }
    const runtimeKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
    const result = await parsePropertyWithGeminiOrOffline(rawText, { runtimeApiKey: runtimeKey });
    res.json(result);
  });

  // Hybrid AI Feature #2: Google Gemini 4 Hydrogen Executive FRA-191 Briefing (Strictly Zero PII, store: false)
  router.post('/ai/gemini-brief', requireAuth, async (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const runtimeKey = typeof req.headers['x-gemini-api-key'] === 'string' ? req.headers['x-gemini-api-key'] : undefined;
    const brief = await generateExecutiveGeminiBrief(
      {
        lang: body.lang === 'en' ? 'en' : 'ar',
        zoneName: String(body.zoneName || 'حي النرجس'),
        city: String(body.city || 'القاهرة الجديدة'),
        usage: String(body.usage || 'سكني'),
        areaM2: Number(body.areaM2 || 160),
        basisOfValue: String(body.basisOfValue || 'القيمة السوقية'),
        marketMin: typeof body.marketMin === 'number' ? body.marketMin : null,
        marketMid: typeof body.marketMid === 'number' ? body.marketMid : null,
        marketMax: typeof body.marketMax === 'number' ? body.marketMax : null,
        annualRentMin: typeof body.annualRentMin === 'number' ? body.annualRentMin : null,
        annualRentMax: typeof body.annualRentMax === 'number' ? body.annualRentMax : null,
        confidenceScore: Number(body.confidenceScore || 85),
        closestApproach: String(body.closestApproach || 'أسلوب السوق'),
        topFactors: Array.isArray(body.topFactors) ? body.topFactors : [],
      },
      { runtimeApiKey: runtimeKey }
    );
    res.json(brief);
  });

  router.post('/valuate', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = valuationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'يرجى استكمال جميع الخانات الإلزامية قبل الحساب',
        issues: parsed.error.issues,
      });
      return;
    }

    const { scope: rawScope, property } = parsed.data;
    // Automatically mask any accidental PII (National ID / phone / email) in free-text fields before processing or DB storage
    const cleanSpecial = rawScope.special_assumptions ? redactSensitivePii(rawScope.special_assumptions).redactedText : undefined;
    const cleanAssumptions = rawScope.assumptions ? redactSensitivePii(rawScope.assumptions).redactedText : undefined;
    const scope = { ...rawScope, special_assumptions: cleanSpecial, assumptions: cleanAssumptions };
    const zoneRow = db.prepare('SELECT * FROM zones WHERE id = ?').get(property.zone_id) as
      | {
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
          last_updated: string;
        }
      | undefined;

    if (!zoneRow) {
      res.status(404).json({ error: 'المنطقة المحددة غير موجودة في الخريطة المعتمدة' });
      return;
    }

    const activeSettings = getActiveSettings(db);
    const allProps = getAllProperties(db);
    const avmBundle = getAvmBundle(db);

    const directorRow = db
      .prepare("SELECT name, license_no FROM users WHERE role = 'director' LIMIT 1")
      .get() as { name: string; license_no: string | null } | undefined;

    const output = evaluatePropertyFRA191({
      scope,
      input: property,
      zoneRow,
      allProperties: allProps,
      settings: activeSettings.config,
      settingsVersion: activeSettings.version,
      avmBundle,
      appraiserName: req.user?.role === 'director' || req.user?.role === 'reviewer' ? directorRow?.name : undefined,
      appraiserLicense: req.user?.role === 'director' || req.user?.role === 'reviewer' ? directorRow?.license_no || undefined : undefined,
    });

    const valId = `VAL-${Date.now().toString().slice(-7)}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO valuations
      (id, user_id, user_name, user_role, zone_id, city, scope_json, basis_of_value, input_json, result_json, settings_version, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'indicative', ?)`
    ).run(
      valId,
      req.user!.id,
      req.user!.name,
      req.user!.role,
      zoneRow.id,
      zoneRow.city,
      JSON.stringify(scope),
      scope.basis_of_value,
      JSON.stringify(property),
      JSON.stringify(output),
      activeSettings.version,
      nowIso
    );

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: 'إصدار مؤشر تقييم استرشادي',
      entity_type: 'valuation',
      entity_id: valId,
      reason: `تقييم استرشادي (${scope.basis_of_value}) في ${zoneRow.name} على الإصدار #${activeSettings.version}`,
      after_obj: {
        zone_id: zoneRow.id,
        usage: property.usage,
        area_m2: property.area_m2,
        confidence: output.confidence.score,
        price_mid: output.indicative_summary.price_range?.mid ?? null,
      },
      settings_version: activeSettings.version,
    });

    res.json({ id: valId, created_at: nowIso, status: 'indicative', result: output });
  });

  router.get('/valuations', requireAuth, (req: AuthenticatedRequest, res) => {
    const isStaff = req.user!.role === 'director' || req.user!.role === 'reviewer';
    const rows = isStaff
      ? db.prepare('SELECT id, user_name, user_role, zone_id, city, basis_of_value, settings_version, status, created_at, input_json, result_json FROM valuations ORDER BY created_at DESC LIMIT 30').all()
      : db
          .prepare('SELECT id, user_name, user_role, zone_id, city, basis_of_value, settings_version, status, created_at, input_json, result_json FROM valuations WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
          .all(req.user!.id);

    res.json({
      valuations: (rows as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        input: JSON.parse(String(r.input_json)),
        result: JSON.parse(String(r.result_json)),
      })),
    });
  });

  router.post('/valuations/:id/request-review', requireAuth, (req: AuthenticatedRequest, res) => {
    const row = db.prepare('SELECT id, status FROM valuations WHERE id = ?').get(String(req.params.id)) as
      | { id: string; status: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'بطاقة التقييم غير موجودة' });
      return;
    }
    db.prepare("UPDATE valuations SET status = 'review_requested' WHERE id = ?").run(row.id);

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: 'تحويل بطاقة تقييم لطلب مراجعة بشرية',
      entity_type: 'valuation',
      entity_id: row.id,
      reason: redactSensitivePii(String(req.body?.note || 'طلب مراجعة فنية واعتماد من مقيم مرخص')).redactedText,
      before_obj: { status: row.status },
      after_obj: { status: 'review_requested' },
      settings_version: getActiveSettings(db).version,
    });

    res.json({ id: row.id, status: 'review_requested', message: 'تم إرسال الطلب للجنة المراجعة البشرية بنجاح.' });
  });

  return router;
}
