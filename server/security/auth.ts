import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';

export type UserRole = 'director' | 'reviewer' | 'inspector' | 'agency';

export type PermissionKey =
  | 'view_map'
  | 'run_valuation'
  | 'use_simulator_3d'
  | 'submit_inspection'
  | 'review_proposals'
  | 'approve_publish'
  | 'import_data'
  | 'edit_settings'
  | 'view_audit_log'
  | 'manage_users';

export interface PermissionMeta {
  key: PermissionKey;
  label: string;
  category: 'التقييم والخريطة' | 'الميدان والحوكمة' | 'الإدارة والأمن';
  description: string;
}

export const PERMISSION_CATALOG: PermissionMeta[] = [
  {
    key: 'view_map',
    label: 'استعراض الخريطة والمناطق المتجانسة',
    category: 'التقييم والخريطة',
    description: 'تصفح خريطة القمر الصناعي، الوحدات الموثقة، وتحليل الـ 24 نطاقًا متجانسًا عبر 7 مدن.',
  },
  {
    key: 'run_valuation',
    label: 'تشغيل التقييم والذكاء الاصطناعي (قرار 191)',
    category: 'التقييم والخريطة',
    description: 'إصدار مؤشر قيمة استرشادي وتقارير الأساليب الثلاثة ومسودة الـ 18 بندًا.',
  },
  {
    key: 'use_simulator_3d',
    label: 'محاكي القرار العمراني ثلاثي الأبعاد (3D)',
    category: 'التقييم والخريطة',
    description: 'إضافة وتحريك المدارس والجامعات والأبراج وتعلية الأدوار في السيناريوهات.',
  },
  {
    key: 'submit_inspection',
    label: 'إدخال ومزامنة المعاينات الميدانية',
    category: 'الميدان والحوكمة',
    description: 'توثيق حالات ميدانية بالصور والإحداثيات (أوفلاين) بوزن ثقة مرتفع.',
  },
  {
    key: 'review_proposals',
    label: 'المراجعة الفنية واستبعاد الحالات الشاذة',
    category: 'الميدان والحوكمة',
    description: 'تقديم ومراجعة مقترحات تعديل المؤشرات وفحص الشذوذ بمسوّغ مكتوب.',
  },
  {
    key: 'approve_publish',
    label: 'الاعتماد النهائي والنشر الفوري',
    category: 'الميدان والحوكمة',
    description: 'اعتماد ونشر مؤشرات المناطق الرسمية على الخريطة عبر WebSockets.',
  },
  {
    key: 'import_data',
    label: 'استيراد دفعات الصفقات (CSV / JSON)',
    category: 'الميدان والحوكمة',
    description: 'رفع دفعات بيانات موثقة من الجهات الحكومية وإدراجها في قاعدة البيانات.',
  },
  {
    key: 'edit_settings',
    label: 'تعديل إعدادات ومعاملات الوزارة',
    category: 'الإدارة والأمن',
    description: 'تحديث الأوزان النسبية ومعدلات الرسملة والخصم بإصدارات مؤرخة.',
  },
  {
    key: 'view_audit_log',
    label: 'فحص سجل التدقيق التشفيري (SHA-256)',
    category: 'الإدارة والأمن',
    description: 'الاطلاع على سجل الحوكمة والتحقق الرياضي من عدم التلاعب بالبيانات.',
  },
  {
    key: 'manage_users',
    label: 'إدارة المستخدمين ومنح/سحب الصلاحيات',
    category: 'الإدارة والأمن',
    description: 'إضافة مستخدمين جدد، تعديل الأدوار والصلاحيات التفصيلية، أو إيقاف الحسابات.',
  },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_CATALOG.map((p) => p.key);

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  director: [...ALL_PERMISSION_KEYS],
  reviewer: [
    'view_map',
    'run_valuation',
    'use_simulator_3d',
    'review_proposals',
    'import_data',
    'view_audit_log',
  ],
  inspector: ['view_map', 'run_valuation', 'submit_inspection'],
  agency: ['view_map', 'run_valuation', 'use_simulator_3d'],
};

export function resolveUserPermissions(role: UserRole, permissionsJson?: string | null): PermissionKey[] {
  if (permissionsJson) {
    try {
      const parsed = JSON.parse(permissionsJson);
      if (Array.isArray(parsed)) {
        return parsed.filter((k): k is PermissionKey => ALL_PERMISSION_KEYS.includes(k as PermissionKey));
      }
    } catch {
      // fall back to role defaults
    }
  }
  return [...(ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.agency)];
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  license_no?: string | null;
  permissions?: PermissionKey[];
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

const JWT_SECRET =
  process.env.RE01_JWT_SECRET ||
  're01-mof-egypt-local-offline-signing-key-2026-secure';

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function signJwt(user: AuthUser, expiresInSeconds = 8 * 3600): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
      license_no: user.license_no || null,
      permissions: user.permissions || ROLE_DEFAULT_PERMISSIONS[user.role],
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest();
  return `${header}.${payload}.${base64UrlEncode(signature)}`;
}

export function verifyJwt(token: string): AuthUser | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(payload));
    const now = Math.floor(Date.now() / 1000);
    if (!decoded.exp || decoded.exp < now) return null;
    return {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
      department: decoded.department,
      license_no: decoded.license_no,
      permissions: Array.isArray(decoded.permissions)
        ? decoded.permissions
        : ROLE_DEFAULT_PERMISSIONS[decoded.role as UserRole] || [],
    };
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    res.status(401).json({ error: 'مطلوب تسجيل الدخول للوصول إلى هذه الخدمة' });
    return;
  }
  const user = verifyJwt(token);
  if (!user) {
    res.status(401).json({ error: 'جلسة الدخول غير صالحة أو منتهية، يرجى إعادة تسجيل الدخول' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'مطلوب تسجيل الدخول أولًا' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `ليس لديك صلاحية تنفيذ هذا الإجراء بدور (${roleArabicLabel(req.user.role)})`,
        required_roles: allowedRoles,
      });
      return;
    }
    next();
  };
}

export function requirePermission(permission: PermissionKey) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'مطلوب تسجيل الدخول أولًا' });
      return;
    }
    const perms = req.user.permissions || ROLE_DEFAULT_PERMISSIONS[req.user.role] || [];
    if (!perms.includes(permission) && req.user.role !== 'director') {
      const meta = PERMISSION_CATALOG.find((p) => p.key === permission);
      res.status(403).json({
        error: `ليس لديك صلاحية «${meta?.label || permission}» — تواصل مع مدير التقييم لمنح الصلاحية.`,
        required_permission: permission,
      });
      return;
    }
    next();
  };
}

export function roleArabicLabel(role: UserRole): string {
  switch (role) {
    case 'director':
      return 'مدير التقييم';
    case 'reviewer':
      return 'مراجع فني';
    case 'inspector':
      return 'مفتش ميداني';
    case 'agency':
      return 'جهة حكومية مستعلمة (G2G)';
  }
}

// Simple in-memory rate limiter for auth endpoint
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function loginRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'local';
  const now = Date.now();
  const rec = loginAttempts.get(key);
  if (!rec || now > rec.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    next();
    return;
  }
  rec.count += 1;
  if (rec.count > 40) {
    res.status(429).json({ error: 'محاولات تسجيل دخول كثيرة جدًا، حاول مرة أخرى بعد قليل' });
    return;
  }
  next();
}

// ==================== IMMUTABLE HASH-CHAINED AUDIT LOG ====================

export interface AuditInput {
  actor_id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  reason: string;
  before_obj?: unknown;
  after_obj?: unknown;
  settings_version?: number | null;
  timestamp?: string;
}

export function computeAuditHash(payload: {
  prev_hash: string;
  timestamp: string;
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  reason: string;
  before_json: string | null;
  after_json: string | null;
  settings_version: number | null;
}): string {
  const canonical = [
    payload.prev_hash,
    payload.timestamp,
    payload.actor_id,
    payload.action,
    payload.entity_type,
    payload.entity_id,
    payload.reason,
    payload.before_json ?? '',
    payload.after_json ?? '',
    payload.settings_version ?? '',
  ].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function appendAuditLog(db: DatabaseSync, entry: AuditInput): { id: number; entry_hash: string } {
  const lastRow = db
    .prepare('SELECT entry_hash FROM audit_log ORDER BY id DESC LIMIT 1')
    .get() as { entry_hash: string } | undefined;

  const prev_hash = lastRow?.entry_hash || 'GENESIS_RE01_MOF_EGYPT_2026';
  const timestamp = entry.timestamp || new Date().toISOString();
  const before_json = entry.before_obj !== undefined ? JSON.stringify(entry.before_obj) : null;
  const after_json = entry.after_obj !== undefined ? JSON.stringify(entry.after_obj) : null;
  const settings_version = entry.settings_version ?? null;

  const entry_hash = computeAuditHash({
    prev_hash,
    timestamp,
    actor_id: entry.actor_id,
    action: entry.action,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id,
    reason: entry.reason,
    before_json,
    after_json,
    settings_version,
  });

  const result = db
    .prepare(
      `INSERT INTO audit_log
      (timestamp, actor_id, actor_name, actor_role, action, entity_type, entity_id, reason, before_json, after_json, settings_version, prev_hash, entry_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      timestamp,
      entry.actor_id,
      entry.actor_name,
      entry.actor_role,
      entry.action,
      entry.entity_type,
      entry.entity_id,
      entry.reason,
      before_json,
      after_json,
      settings_version,
      prev_hash,
      entry_hash
    );

  return { id: Number(result.lastInsertRowid), entry_hash };
}

export function verifyAuditChain(db: DatabaseSync): {
  valid: boolean;
  total_entries: number;
  broken_at_id: number | null;
  latest_hash: string | null;
} {
  const rows = db
    .prepare('SELECT * FROM audit_log ORDER BY id ASC')
    .all() as Array<{
    id: number;
    timestamp: string;
    actor_id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    reason: string;
    before_json: string | null;
    after_json: string | null;
    settings_version: number | null;
    prev_hash: string;
    entry_hash: string;
  }>;

  let expectedPrev = 'GENESIS_RE01_MOF_EGYPT_2026';
  let latestHash: string | null = null;

  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return { valid: false, total_entries: rows.length, broken_at_id: row.id, latest_hash: latestHash };
    }
    const recomputed = computeAuditHash({
      prev_hash: row.prev_hash,
      timestamp: row.timestamp,
      actor_id: row.actor_id,
      action: row.action,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      reason: row.reason,
      before_json: row.before_json,
      after_json: row.after_json,
      settings_version: row.settings_version,
    });
    if (recomputed !== row.entry_hash) {
      return { valid: false, total_entries: rows.length, broken_at_id: row.id, latest_hash: latestHash };
    }
    expectedPrev = row.entry_hash;
    latestHash = row.entry_hash;
  }

  return {
    valid: true,
    total_entries: rows.length,
    broken_at_id: null,
    latest_hash: latestHash,
  };
}
