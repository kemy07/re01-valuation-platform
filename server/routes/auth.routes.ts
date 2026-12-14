import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import {
  type AuthenticatedRequest,
  type UserRole,
  appendAuditLog,
  loginRateLimiter,
  requireAuth,
  resolveUserPermissions,
  signJwt,
  verifyPassword,
} from '../security/auth.ts';

const loginSchema = z.object({
  email: z.string().email('يرجى إدخال بريد إلكتروني صحيح'),
  password: z.string().min(6, 'كلمة المرور غير مكتملة'),
});

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/demo-accounts', (_req, res) => {
    const rows = db
      .prepare("SELECT id, email, name, role, department, license_no FROM users WHERE is_active = 1 ORDER BY CASE role WHEN 'director' THEN 1 WHEN 'reviewer' THEN 2 WHEN 'inspector' THEN 3 ELSE 4 END, created_at DESC LIMIT 25")
      .all();
    res.json({ accounts: rows });
  });

  router.post('/login', loginRateLimiter, (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات دخول غير صالحة' });
      return;
    }
    const { email, password } = parsed.data;
    const userRow = db
      .prepare('SELECT * FROM users WHERE lower(email) = lower(?)')
      .get(email) as
      | {
          id: string;
          email: string;
          name: string;
          role: UserRole;
          department: string;
          license_no: string | null;
          password_hash: string;
          password_salt: string;
          permissions_json: string | null;
          is_active: number;
        }
      | undefined;

    if (!userRow || !verifyPassword(password, userRow.password_hash, userRow.password_salt)) {
      res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
      return;
    }

    if (userRow.is_active === 0) {
      res.status(403).json({ error: 'هذا الحساب موقوف مؤقتًا من إدارة المنظومة — يرجى مراجعة مدير التقييم.' });
      return;
    }

    const user = {
      id: userRow.id,
      email: userRow.email,
      name: userRow.name,
      role: userRow.role,
      department: userRow.department,
      license_no: userRow.license_no,
      permissions: resolveUserPermissions(userRow.role, userRow.permissions_json),
    };

    const token = signJwt(user);

    appendAuditLog(db, {
      actor_id: user.id,
      actor_name: user.name,
      actor_role: user.role,
      action: 'تسجيل دخول آمن للمنظومة',
      entity_type: 'session',
      entity_id: user.id,
      reason: `دخول مصادق عليه بدور ${user.role}`,
    });

    res.json({ token, user });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    // Always sync live role, active status & granular permissions from SQLite
    const row = db
      .prepare('SELECT id, email, name, role, department, license_no, permissions_json, is_active FROM users WHERE id = ?')
      .get(req.user!.id) as
      | {
          id: string;
          email: string;
          name: string;
          role: UserRole;
          department: string;
          license_no: string | null;
          permissions_json: string | null;
          is_active: number;
        }
      | undefined;
    if (!row || row.is_active === 0) {
      res.status(403).json({ error: 'تم إيقاف الحساب أو إلغاؤه' });
      return;
    }
    res.json({
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        department: row.department,
        license_no: row.license_no,
        permissions: resolveUserPermissions(row.role, row.permissions_json),
      },
    });
  });

  return router;
}
