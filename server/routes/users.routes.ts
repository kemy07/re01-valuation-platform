import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import {
  ALL_PERMISSION_KEYS,
  type AuthenticatedRequest,
  PERMISSION_CATALOG,
  type PermissionKey,
  ROLE_DEFAULT_PERMISSIONS,
  type UserRole,
  appendAuditLog,
  hashPassword,
  requireAuth,
  requirePermission,
  requireRole,
  resolveUserPermissions,
  roleArabicLabel,
} from '../security/auth.ts';
import { broadcastEvent, getActiveSettings } from '../state.ts';

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'يرجى إدخال الاسم الكامل (حرفين على الأقل)'),
  email: z.string().trim().email('يرجى إدخال بريد إلكتروني صحيح'),
  password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل'),
  role: z.enum(['director', 'reviewer', 'inspector', 'agency']),
  department: z.string().trim().min(2, 'يرجى تحديد الإدارة أو الجهة التابع لها').default('وزارة المالية'),
  license_no: z.string().nullable().optional(),
  permissions: z.array(z.string()).optional(),
  reason: z.preprocess(
    (v) => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : 'إضافة مستخدم جديد للمنظومة'),
    z.string().min(2)
  ),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'يرجى إدخال الاسم الكامل (حرفين على الأقل)').optional(),
  email: z.string().trim().email('يرجى إدخال بريد إلكتروني صحيح').optional(),
  role: z.enum(['director', 'reviewer', 'inspector', 'agency']),
  department: z.string().trim().min(2, 'يرجى إدخال الإدارة أو الجهة التابع لها').optional(),
  license_no: z.string().nullable().optional(),
  permissions: z.array(z.string()),
  is_active: z.boolean().optional(),
  reason: z.preprocess(
    (v) => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : 'تحديث بيانات وصلاحيات المستخدم'),
    z.string().min(2)
  ),
});

const resetPasswordSchema = z.object({
  new_password: z.string().min(6, 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل'),
  reason: z.string().min(4, 'يرجى كتابة سبب إعادة تعيين كلمة المرور'),
});

interface UserDbRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  license_no: string | null;
  permissions_json: string | null;
  is_active: number;
  created_at: string;
  updated_at: string | null;
}

function sanitizePermissions(raw: string[] | undefined, role: UserRole): PermissionKey[] {
  if (!raw) return [...ROLE_DEFAULT_PERMISSIONS[role]];
  const valid = raw.filter((k): k is PermissionKey => ALL_PERMISSION_KEYS.includes(k as PermissionKey));
  return Array.from(new Set(valid));
}

export function createUsersRouter(db: DatabaseSync): Router {
  const router = Router();

  // List all users + granular permission catalog & role defaults (Director & Reviewer)
  router.get('/users', requireAuth, requireRole('director', 'reviewer'), (_req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT id, email, name, role, department, license_no, permissions_json, is_active, created_at, updated_at
         FROM users
         ORDER BY CASE role WHEN 'director' THEN 1 WHEN 'reviewer' THEN 2 WHEN 'inspector' THEN 3 ELSE 4 END, created_at DESC`
      )
      .all() as unknown as UserDbRow[];

    const users = rows.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      role_label: roleArabicLabel(u.role),
      department: u.department,
      license_no: u.license_no,
      is_active: u.is_active !== 0,
      permissions: resolveUserPermissions(u.role, u.permissions_json),
      created_at: u.created_at,
      updated_at: u.updated_at,
    }));

    res.json({
      users,
      permission_catalog: PERMISSION_CATALOG,
      role_defaults: ROLE_DEFAULT_PERMISSIONS,
    });
  });

  // Create a new user with scrypt password hashing + custom granular permissions (Director / manage_users)
  router.post(
    '/users',
    requireAuth,
    requirePermission('manage_users'),
    (req: AuthenticatedRequest, res) => {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات المستخدم غير مكتملة' });
        return;
      }

      const d = parsed.data;
      const existing = db
        .prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
        .get(d.email.trim()) as { id: string } | undefined;
      if (existing) {
        res.status(409).json({ error: 'البريد الإلكتروني مسجّل بالفعل لمستخدم آخر' });
        return;
      }

      const id = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const { hash, salt } = hashPassword(d.password);
      const perms = sanitizePermissions(d.permissions, d.role);
      const nowIso = new Date().toISOString();
      const lic = d.license_no?.trim() || null;

      db.prepare(
        `INSERT INTO users
         (id, email, name, role, department, license_no, password_hash, password_salt, permissions_json, is_active, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(
        id,
        d.email.trim().toLowerCase(),
        d.name.trim(),
        d.role,
        d.department.trim(),
        lic,
        hash,
        salt,
        JSON.stringify(perms),
        nowIso,
        nowIso
      );

      appendAuditLog(db, {
        actor_id: req.user!.id,
        actor_name: req.user!.name,
        actor_role: req.user!.role,
        action: `إضافة مستخدم جديد (${roleArabicLabel(d.role)})`,
        entity_type: 'user',
        entity_id: id,
        reason: d.reason,
        after_obj: {
          email: d.email.trim().toLowerCase(),
          name: d.name.trim(),
          role: d.role,
          department: d.department.trim(),
          license_no: lic,
          permissions_count: perms.length,
          permissions: perms,
        },
        settings_version: getActiveSettings(db).version,
      });

      broadcastEvent('USER_UPDATED', {
        action: 'created',
        user_id: id,
        user_name: d.name.trim(),
        role: roleArabicLabel(d.role),
        actor: req.user!.name,
      });

      res.status(201).json({
        message: `تم إنشاء حساب «${d.name.trim()}» بنجاح وتوثيقه في سجل التدقيق التشفيري.`,
        user: {
          id,
          email: d.email.trim().toLowerCase(),
          name: d.name.trim(),
          role: d.role,
          role_label: roleArabicLabel(d.role),
          department: d.department.trim(),
          license_no: lic,
          is_active: true,
          permissions: perms,
          created_at: nowIso,
          updated_at: nowIso,
        },
      });
    }
  );

  // Update user's full profile (name, email, department, license_no), role, granular permissions, and active status
  const handleUpdateUser = (req: AuthenticatedRequest, res: import('express').Response) => {
    const targetId = String(req.params.id);
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات تعديل المستخدم غير مكتملة' });
      return;
    }

    const target = db
      .prepare(
        'SELECT id, email, name, role, department, license_no, permissions_json, is_active, created_at, updated_at FROM users WHERE id = ?'
      )
      .get(targetId) as unknown as UserDbRow | undefined;
    if (!target) {
      res.status(404).json({ error: 'المستخدم غير موجود' });
      return;
    }

    const d = parsed.data;
    const nextName = d.name?.trim() || target.name;
    const nextEmail = d.email?.trim().toLowerCase() || target.email;

    if (nextEmail !== target.email.toLowerCase()) {
      const conflict = db
        .prepare('SELECT id FROM users WHERE lower(email) = lower(?) AND id != ?')
        .get(nextEmail, target.id) as { id: string } | undefined;
      if (conflict) {
        res.status(409).json({ error: 'البريد الإلكتروني مستخدم بالفعل لحساب آخر' });
        return;
      }
    }

    const nextPerms = sanitizePermissions(d.permissions, d.role);
    const nextActive = d.is_active !== undefined ? d.is_active : target.is_active !== 0;

    // Institutional anti-lockout guards: never allow director to freeze themselves or remove last director!
    if (target.id === req.user!.id && (!nextActive || !nextPerms.includes('manage_users') || d.role !== 'director')) {
      res.status(400).json({
        error: 'حماية أمنية: لا يمكنك إيقاف حسابك الشخصي أو سحب صلاحية إدارة المستخدمين من نفسك.',
      });
      return;
    }
    if (target.role === 'director' && (d.role !== 'director' || !nextActive)) {
      const activeDirectors = db
        .prepare("SELECT COUNT(*) as c FROM users WHERE role = 'director' AND is_active = 1 AND id != ?")
        .get(target.id) as { c: number };
      if (activeDirectors.c === 0) {
        res.status(400).json({
          error: 'حماية أمنية: يجب الإبقاء على مدير تقييم نشط واحد على الأقل في المنظومة.',
        });
        return;
      }
    }

    const prevPerms = resolveUserPermissions(target.role, target.permissions_json);
    const nextDept = d.department?.trim() || target.department;
    const nextLic = d.license_no !== undefined ? d.license_no?.trim() || null : target.license_no;
    const nowIso = new Date().toISOString();

    db.prepare(
      `UPDATE users
       SET name = ?, email = ?, role = ?, department = ?, license_no = ?, permissions_json = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextName, nextEmail, d.role, nextDept, nextLic, JSON.stringify(nextPerms), nextActive ? 1 : 0, nowIso, target.id);

    appendAuditLog(db, {
      actor_id: req.user!.id,
      actor_name: req.user!.name,
      actor_role: req.user!.role,
      action: `تعديل بيانات وصلاحيات المستخدم «${nextName}»`,
      entity_type: 'user_permissions',
      entity_id: target.id,
      reason: d.reason,
      before_obj: {
        name: target.name,
        email: target.email,
        role: target.role,
        department: target.department,
        license_no: target.license_no,
        is_active: target.is_active !== 0,
        permissions: prevPerms,
      },
      after_obj: {
        name: nextName,
        email: nextEmail,
        role: d.role,
        department: nextDept,
        license_no: nextLic,
        is_active: nextActive,
        permissions: nextPerms,
      },
      settings_version: getActiveSettings(db).version,
    });

    broadcastEvent('USER_UPDATED', {
      action: 'updated',
      user_id: target.id,
      user_name: nextName,
      role: roleArabicLabel(d.role),
      actor: req.user!.name,
    });

    res.json({
      message: `تم حفظ تعديلات بيانات وصلاحيات «${nextName}» وتوثيقها في سجل SHA-256.`,
      user: {
        id: target.id,
        email: nextEmail,
        name: nextName,
        role: d.role,
        role_label: roleArabicLabel(d.role),
        department: nextDept,
        license_no: nextLic,
        is_active: nextActive,
        permissions: nextPerms,
        created_at: target.created_at,
        updated_at: nowIso,
      },
    });
  };

  router.patch('/users/:id', requireAuth, requirePermission('manage_users'), handleUpdateUser);
  router.patch('/users/:id/permissions', requireAuth, requirePermission('manage_users'), handleUpdateUser);

  // Securely reset user password (Director / manage_users)
  router.post(
    '/users/:id/reset-password',
    requireAuth,
    requirePermission('manage_users'),
    (req: AuthenticatedRequest, res) => {
      const targetId = String(req.params.id);
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات غير مكتملة' });
        return;
      }

      const target = db.prepare('SELECT id, name FROM users WHERE id = ?').get(targetId) as
        | { id: string; name: string }
        | undefined;
      if (!target) {
        res.status(404).json({ error: 'المستخدم غير موجود' });
        return;
      }

      const { hash, salt } = hashPassword(parsed.data.new_password);
      const nowIso = new Date().toISOString();
      db.prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?').run(
        hash,
        salt,
        nowIso,
        target.id
      );

      appendAuditLog(db, {
        actor_id: req.user!.id,
        actor_name: req.user!.name,
        actor_role: req.user!.role,
        action: `إعادة تعيين كلمة مرور المستخدم «${target.name}»`,
        entity_type: 'user_security',
        entity_id: target.id,
        reason: parsed.data.reason,
        settings_version: getActiveSettings(db).version,
      });

      res.json({ message: `تم تحديث كلمة المرور للمستخدم «${target.name}» بنجاح وتشفيرها بـ scrypt.` });
    }
  );

  return router;
}
