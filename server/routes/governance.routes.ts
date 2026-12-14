import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import {
  type AuthenticatedRequest,
  appendAuditLog,
  requireAuth,
  requireRole,
  verifyAuditChain,
} from '../security/auth.ts';
import type { SettingItem } from '../db/seed.ts';
import { broadcastEvent, getActiveSettings, getAvmBundle } from '../state.ts';

const ALLOWED_ZONE_FIELDS: Record<string, string> = {
  residential_avg: 'متوسط السكني (ج/م²)',
  commercial_avg: 'متوسط التجاري (ج/م²)',
  admin_avg: 'متوسط الإداري (ج/م²)',
  industrial_avg: 'متوسط الصناعي (ج/م²)',
  hotel_avg: 'متوسط الفندقي (ج/م²)',
  land_avg: 'متوسط الأراضي (ج/م²)',
};

const createWorkflowSchema = z.object({
  zone_id: z.string().min(2),
  field_name: z.enum(['residential_avg', 'commercial_avg', 'admin_avg', 'industrial_avg', 'hotel_avg', 'land_avg']),
  new_value: z.number().min(5000).max(500000),
  reason: z.string().min(8, 'يجب كتابة مسبّب فني واضح لا يقل عن 8 أحرف (التعديل سبب مكتوب مش زرار)'),
});

const decisionSchema = z.object({
  reason: z.string().min(5, 'يرجى كتابة سبب القرار للتوثيق في سجل التدقيق'),
  retrain_as_general_rule: z.boolean().optional(),
});

export function createGovernanceRouter(db: DatabaseSync): Router {
  const router = Router();

  // ==================== 5-STAGE APPROVAL WORKFLOWS ====================

  router.get('/workflows', requireAuth, requireRole('reviewer', 'director'), (_req, res) => {
    const rows = db.prepare('SELECT * FROM zone_change_requests ORDER BY updated_at DESC').all();
    res.json({ workflows: rows });
  });

  // Reviewer creates a reasoned adjustment (cannot self-approve!)
  router.post('/workflows', requireAuth, requireRole('reviewer'), (req: AuthenticatedRequest, res) => {
    const parsed = createWorkflowSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات التعديل غير مكتملة' });
      return;
    }

    const { zone_id, field_name, new_value, reason } = parsed.data;
    const zone = db.prepare('SELECT * FROM zones WHERE id = ?').get(zone_id) as Record<string, unknown> | undefined;
    if (!zone) {
      res.status(404).json({ error: 'المنطقة غير موجودة' });
      return;
    }

    const oldValue = Number(zone[field_name] || 0);
    const changePct = oldValue > 0 ? Number((((new_value - oldValue) / oldValue) * 100).toFixed(2)) : 100;
    const activeSettings = getActiveSettings(db);
    const alertThresh = Number(activeSettings.config.alert_threshold_pct?.value ?? 5);
    const requiresAlert = Math.abs(changePct) >= alertThresh ? 1 : 0;

    const id = `WFL-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO zone_change_requests
      (id, zone_id, zone_name, proposed_by, proposed_by_name, field_name, field_label, old_value, new_value, change_pct, requires_alert, reason, status, reviewed_by, reviewed_by_name, approved_by, approved_by_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'reviewed', ?, ?, NULL, NULL, ?, ?)`
    ).run(
      id,
      zone_id,
      `${zone.name} — ${zone.city}`,
      req.user!.id,
      req.user!.name,
      field_name,
      ALLOWED_ZONE_FIELDS[field_name],
      oldValue,
      new_value,
      changePct,
      requiresAlert,
      reason,
      req.user!.id,
      req.user!.name,
      nowIso,
      nowIso
    );

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: requiresAlert
        ? `تعديل مؤشر منطقة مسبّب (تنبيه تغير ${changePct}% > ${alertThresh}%)`
        : 'تعديل مؤشر منطقة مسبّب بانتظار الاعتماد',
      entity_type: 'zone_change_request',
      entity_id: id,
      reason,
      before_obj: { [field_name]: oldValue },
      after_obj: { [field_name]: new_value, change_pct: changePct },
      settings_version: activeSettings.version,
    });

    if (requiresAlert) {
      broadcastEvent('WORKFLOW_ALERT', {
        id,
        zone_name: `${zone.name} — ${zone.city}`,
        change_pct: changePct,
        threshold: alertThresh,
      });
    }

    res.status(201).json({
      id,
      change_pct: changePct,
      requires_alert: Boolean(requiresAlert),
      message: requiresAlert
        ? `تم تسجيل التعديل مع تفعيل تنبيه التغير الكبير (${changePct}%) وإرساله لمدير التقييم قبل النشر.`
        : 'تم رفع التعديل المسبّب لمدير التقييم للاعتماد والنشر.',
    });
  });

  // Reviewer advances a draft to reviewed
  router.post('/workflows/:id/review', requireAuth, requireRole('reviewer'), (req: AuthenticatedRequest, res) => {
    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message });
      return;
    }
    const wf = db.prepare('SELECT * FROM zone_change_requests WHERE id = ?').get(String(req.params.id)) as
      | { id: string; status: string }
      | undefined;
    if (!wf) {
      res.status(404).json({ error: 'الطلب غير موجود' });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare(
      "UPDATE zone_change_requests SET status = 'reviewed', reviewed_by = ?, reviewed_by_name = ?, updated_at = ? WHERE id = ?"
    ).run(req.user!.id, req.user!.name, nowIso, wf.id);

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: 'اعتماد مرحلة المراجعة الفنية (المرحلة 1)',
      entity_type: 'zone_change_request',
      entity_id: wf.id,
      reason: parsed.data.reason,
      before_obj: { status: wf.status },
      after_obj: { status: 'reviewed' },
      settings_version: getActiveSettings(db).version,
    });

    res.json({ id: wf.id, status: 'reviewed' });
  });

  // Director approves & publishes live via WebSockets (Stage 2 approval — strict separation of duties!)
  router.post('/workflows/:id/approve', requireAuth, requireRole('director'), (req: AuthenticatedRequest, res) => {
    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message });
      return;
    }
    const wf = db.prepare('SELECT * FROM zone_change_requests WHERE id = ?').get(String(req.params.id)) as
      | {
          id: string;
          zone_id: string;
          zone_name: string;
          field_name: string;
          old_value: number;
          new_value: number;
          change_pct: number;
          status: string;
        }
      | undefined;

    if (!wf) {
      res.status(404).json({ error: 'طلب الاعتماد غير موجود' });
      return;
    }
    if (!ALLOWED_ZONE_FIELDS[wf.field_name]) {
      res.status(400).json({ error: 'حقل غير مصرح بتعديله' });
      return;
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const activeVersion = getActiveSettings(db).version;

    // Apply update to live zone table
    db.prepare(`UPDATE zones SET ${wf.field_name} = ?, last_updated = ?, settings_version = ? WHERE id = ?`).run(
      wf.new_value,
      today,
      activeVersion,
      wf.zone_id
    );

    db.prepare(
      "UPDATE zone_change_requests SET status = 'published', approved_by = ?, approved_by_name = ?, updated_at = ? WHERE id = ?"
    ).run(req.user!.id, req.user!.name, nowIso, wf.id);

    const retrainAsRule = parsed.data.retrain_as_general_rule !== false;
    if (retrainAsRule) {
      getAvmBundle(db, true);
    }

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: retrainAsRule
        ? 'اعتماد ونشر تعديل مؤشر منطقة + إدراجه كقاعدة عامة في إعادة تدريب النموذج'
        : 'اعتماد ونشر تعديل مؤشر منطقة (حالة استثنائية — لا تُعمّم على تدريب النموذج)',
      entity_type: 'zone',
      entity_id: wf.zone_id,
      reason: parsed.data.reason,
      before_obj: { [wf.field_name]: wf.old_value },
      after_obj: { [wf.field_name]: wf.new_value, change_pct: wf.change_pct, retrain_as_general_rule: retrainAsRule },
      settings_version: activeVersion,
    });

    // Real-time WebSocket push to Connected Government Agencies (G2G) & 3D Map!
    broadcastEvent('ZONE_PUBLISHED', {
      workflow_id: wf.id,
      zone_id: wf.zone_id,
      zone_name: wf.zone_name,
      field_name: wf.field_name,
      old_value: wf.old_value,
      new_value: wf.new_value,
      change_pct: wf.change_pct,
      approved_by: req.user!.name,
      last_updated: today,
      retrain_as_general_rule: retrainAsRule,
    });

    res.json({
      id: wf.id,
      status: 'published',
      retrained: retrainAsRule,
      message: retrainAsRule
        ? 'تم الاعتماد والنشر الفوري عبر WebSockets والـ API مع إدراج التعديل كقاعدة عامة في إعادة تدريب النموذج.'
        : 'تم الاعتماد والنشر الفوري كحالة استثنائية موثّقة دون تعميمها على تدريب النموذج الآلي (حماية ضد التحيز).',
    });
  });

  router.post('/workflows/:id/reject', requireAuth, requireRole('director'), (req: AuthenticatedRequest, res) => {
    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare(
      "UPDATE zone_change_requests SET status = 'rejected', approved_by = ?, approved_by_name = ?, updated_at = ? WHERE id = ?"
    ).run(req.user!.id, req.user!.name, nowIso, String(req.params.id));

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: 'رفض تعديل مؤشر منطقة',
      entity_type: 'zone_change_request',
      entity_id: String(req.params.id),
      reason: parsed.data.reason,
      after_obj: { status: 'rejected' },
      settings_version: getActiveSettings(db).version,
    });

    res.json({ id: req.params.id, status: 'rejected' });
  });

  // ==================== MINISTRY SETTINGS WITH VERSIONING ====================

  router.get('/settings', requireAuth, (req: AuthenticatedRequest, res) => {
    const active = getActiveSettings(db);
    const isAgency = req.user!.role === 'agency';

    if (isAgency) {
      // Respect per-parameter "مشارك مع الجهات الحكومية (G2G) / داخلي لوزارة المالية فقط" switch!
      const sharedConfig: Record<string, SettingItem> = {};
      for (const [k, item] of Object.entries(active.config)) {
        const legacyFlag = (item as unknown as { visible_to_citizen?: boolean }).visible_to_citizen;
        if (item.visible_to_agencies ?? legacyFlag) sharedConfig[k] = item;
      }
      res.json({
        active: { ...active, config: sharedConfig },
        history: [],
      });
      return;
    }

    const history = db
      .prepare('SELECT version, created_by, created_by_role, reason, is_active, created_at FROM settings_versions ORDER BY version DESC')
      .all();
    res.json({ active, history });
  });

  router.post('/settings', requireAuth, requireRole('director'), (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      reason: z.string().min(6, 'يجب كتابة سبب تعديل المعاملات لتوثيق الإصدار الجديد'),
      updates: z.record(
        z.string(),
        z.object({
          value: z.union([z.number(), z.array(z.number())]),
          visible_to_agencies: z.boolean(),
        })
      ),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الإعدادات غير صالحة' });
      return;
    }

    const current = getActiveSettings(db);
    const nextConfig: Record<string, SettingItem> = structuredClone(current.config);
    const diffBefore: Record<string, unknown> = {};
    const diffAfter: Record<string, unknown> = {};

    for (const [k, upd] of Object.entries(parsed.data.updates)) {
      if (!nextConfig[k]) continue;
      const curVisible = nextConfig[k].visible_to_agencies ?? false;
      if (
        JSON.stringify(nextConfig[k].value) !== JSON.stringify(upd.value) ||
        curVisible !== upd.visible_to_agencies
      ) {
        diffBefore[k] = { value: nextConfig[k].value, visible_to_agencies: curVisible };
        nextConfig[k].value = upd.value;
        nextConfig[k].visible_to_agencies = upd.visible_to_agencies;
        diffAfter[k] = { value: upd.value, visible_to_agencies: upd.visible_to_agencies };
      }
    }

    const nextVersion = current.version + 1;
    const nowIso = new Date().toISOString();

    db.prepare('UPDATE settings_versions SET is_active = 0').run();
    db.prepare(
      `INSERT INTO settings_versions (version, created_by, created_by_role, reason, is_active, config_json, created_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`
    ).run(nextVersion, req.user!.name, req.user!.role, parsed.data.reason, JSON.stringify(nextConfig), nowIso);

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: `اعتماد إصدار إعدادات وزارة جديد (#${nextVersion})`,
      entity_type: 'settings',
      entity_id: `v${nextVersion}`,
      reason: parsed.data.reason,
      before_obj: diffBefore,
      after_obj: diffAfter,
      settings_version: nextVersion,
    });

    broadcastEvent('SETTINGS_UPDATED', {
      version: nextVersion,
      updated_by: req.user!.name,
      reason: parsed.data.reason,
    });

    res.status(201).json({
      version: nextVersion,
      message: `تم حفظ وتفعيل الإصدار #${nextVersion}. التقييمات الجديدة تُحسب عليه والقديمة تظل على إصدارها دون تغيير في صمت.`,
    });
  });

  // ==================== IMMUTABLE AUDIT LOG & INTEGRITY CHECK ====================

  router.get('/audit', requireAuth, requireRole('reviewer', 'director'), (req, res) => {
    const roleFilter = typeof req.query.role === 'string' ? req.query.role : '';
    const entityFilter = typeof req.query.entity_type === 'string' ? req.query.entity_type : '';

    let sql = 'SELECT * FROM audit_log WHERE 1=1';
    const args: string[] = [];
    if (roleFilter && roleFilter !== 'الكل') {
      sql += ' AND actor_role = ?';
      args.push(roleFilter);
    }
    if (entityFilter && entityFilter !== 'الكل') {
      sql += ' AND entity_type = ?';
      args.push(entityFilter);
    }
    sql += ' ORDER BY id DESC LIMIT 150';

    const entries = db.prepare(sql).all(...args);
    const integrity = verifyAuditChain(db);
    res.json({ entries, integrity });
  });

  // Controlled human-reviewed AVM retraining (PDF p. 18!)
  router.post('/avm/retrain', requireAuth, requireRole('director'), (req: AuthenticatedRequest, res) => {
    const reason = String(req.body?.reason || 'إعادة تدريب النموذج الآلي بعد مراجعة بشرية للتعديلات المعتمدة');
    const bundle = getAvmBundle(db, true);

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: 'إعادة تدريب النموذج الآلي (AVM) بعد المراجعة البشرية',
      entity_type: 'avm_model',
      entity_id: 'quantile-gbdt',
      reason,
      after_obj: bundle.validation,
      settings_version: getActiveSettings(db).version,
    });

    res.json({ validation: bundle.validation, message: 'تم تحديث تدريب النموذج والتحقق الزمني بنجاح.' });
  });

  return router;
}
