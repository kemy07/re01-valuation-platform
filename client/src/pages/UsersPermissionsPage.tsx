import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  KeyRound,
  Lock,
  Save,
  Search,
  Shield,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { UserRole } from '../types/index.ts';

interface PermissionMeta {
  key: string;
  label: string;
  category: 'التقييم والخريطة' | 'الميدان والحوكمة' | 'الإدارة والأمن';
  description: string;
}

interface ManagedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  role_label: string;
  department: string;
  license_no: string | null;
  is_active: boolean;
  permissions: string[];
  created_at: string;
  updated_at: string | null;
}

interface UsersApiResponse {
  users: ManagedUser[];
  permission_catalog: PermissionMeta[];
  role_defaults: Record<UserRole, string[]>;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string; badge: string }> = [
  { value: 'director', label: 'مدير التقييم (مقيم مرخص)', badge: 'bg-amber-500/15 text-amber-400 border-amber-500/35' },
  { value: 'reviewer', label: 'مراجع فني (ضبط الجودة)', badge: 'bg-teal-500/15 text-teal-400 border-teal-500/35' },
  { value: 'inspector', label: 'مفتش ميداني (PWA أوفلاين)', badge: 'bg-sky-500/15 text-sky-400 border-sky-500/35' },
  { value: 'agency', label: 'جهة حكومية مستعلمة (G2G)', badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35' },
];

function roleBadgeClass(role: UserRole): string {
  return ROLE_OPTIONS.find((r) => r.value === role)?.badge || 'elevated-box';
}

export function UsersPermissionsPage() {
  const { user: currentUser, hasPermission } = useAuth();
  const { t } = useLanguage();
  const canManage = hasPermission('manage_users');

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [catalog, setCatalog] = useState<PermissionMeta[]>([]);
  const [roleDefaults, setRoleDefaults] = useState<Record<UserRole, string[]>>({
    director: [],
    reviewer: [],
    inspector: [],
    agency: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Directory filters
  const [searchQ, setSearchQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Right-pane Full User Profile + Permission Editor State
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('reviewer');
  const [editDept, setEditDept] = useState('');
  const [editLicense, setEditLicense] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [editReason, setEditReason] = useState('');
  const [savingPerms, setSavingPerms] = useState(false);

  // Reset Password mini-drawer
  const [showResetBox, setShowResetBox] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resetReason, setResetReason] = useState('');
  const [resettingPwd, setResettingPwd] = useState(false);

  // Add New User Modal
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addRole, setAddRole] = useState<UserRole>('reviewer');
  const [addDept, setAddDept] = useState('وحدة المراجعة الفنية — وزارة المالية');
  const [addLicense, setAddLicense] = useState('');
  const [addPerms, setAddPerms] = useState<string[]>([]);
  const [addReason, setAddReason] = useState('إضافة مستخدم جديد للعمل على المنظومة');
  const [creating, setCreating] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadUsers = async (keepSelectedId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<UsersApiResponse>('/api/v1/users');
      setUsers(data.users);
      setCatalog(data.permission_catalog);
      setRoleDefaults(data.role_defaults);
      const targetId = keepSelectedId || selectedId || data.users[0]?.id || null;
      setSelectedId(targetId);
      const picked = data.users.find((u) => u.id === targetId) || data.users[0];
      if (picked) {
        setEditName(picked.name);
        setEditEmail(picked.email);
        setEditRole(picked.role);
        setEditDept(picked.department);
        setEditLicense(picked.license_no || '');
        setEditActive(picked.is_active);
        setEditPerms([...picked.permissions]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تحميل قائمة المستخدمين والصلاحيات');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedId) || null,
    [users, selectedId]
  );

  const selectUserForEdit = (u: ManagedUser) => {
    setSelectedId(u.id);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditRole(u.role);
    setEditDept(u.department);
    setEditLicense(u.license_no || '');
    setEditActive(u.is_active);
    setEditPerms([...u.permissions]);
    setEditReason('');
    setShowResetBox(false);
    setError(null);
    setSuccessMsg(null);
  };

  const openAddModal = () => {
    setAddName('');
    setAddEmail('');
    setAddPassword('');
    setAddRole('reviewer');
    setAddDept('وحدة المراجعة الفنية — وزارة المالية');
    setAddLicense('');
    setAddPerms([...(roleDefaults.reviewer || [])]);
    setAddReason('إضافة مستخدم جديد للعمل على المنظومة');
    setError(null);
    setModalError(null);
    setAddOpen(true);
  };

  const togglePerm = (list: string[], setList: (next: string[]) => void, key: string) => {
    if (list.includes(key)) setList(list.filter((k) => k !== key));
    else setList([...list, key]);
  };

  const handleSavePermissions = async () => {
    if (!selectedUser) return;
    if (editName.trim().length < 2) {
      setError('يرجى إدخال الاسم الكامل (حرفين على الأقل).');
      return;
    }
    if (!editEmail.trim().includes('@')) {
      setError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    setSavingPerms(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ message: string; user: ManagedUser }>(
        `/api/v1/users/${selectedUser.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: editName.trim(),
            email: editEmail.trim().toLowerCase(),
            role: editRole,
            department: editDept.trim(),
            license_no: editLicense.trim() || null,
            is_active: editActive,
            permissions: editPerms,
            reason: editReason.trim() || 'تحديث بيانات وصلاحيات المستخدم',
          }),
        }
      );
      setSuccessMsg(res.message);
      setEditReason('');
      await loadUsers(selectedUser.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر حفظ بيانات المستخدم والصلاحيات');
    } finally {
      setSavingPerms(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setError(null);
    setSuccessMsg(null);
    if (addName.trim().length < 2) {
      setModalError('يرجى إدخال الاسم الكامل (حرفين على الأقل).');
      return;
    }
    if (!addEmail.trim().includes('@')) {
      setModalError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (addPassword.length < 6) {
      setModalError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return;
    }
    setCreating(true);
    try {
      const res = await apiFetch<{ message: string; user: ManagedUser }>('/api/v1/users', {
        method: 'POST',
        body: JSON.stringify({
          name: addName.trim(),
          email: addEmail.trim().toLowerCase(),
          password: addPassword,
          role: addRole,
          department: addDept.trim() || 'وزارة المالية',
          license_no: addLicense.trim() || null,
          permissions: addPerms,
          reason: addReason.trim() || 'إضافة مستخدم جديد للمنظومة',
        }),
      });
      setAddOpen(false);
      setRoleFilter('all');
      setSearchQ('');
      setSuccessMsg(`${res.message} — تم حفظ الحساب في قاعدة البيانات ويمكنه تسجيل الدخول فورًا بالبريد (${res.user.email}).`);
      await loadUsers(res.user.id);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'تعذر إنشاء المستخدم — تأكد من البريد الإلكتروني وكلمة المرور');
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async () => {
    if (!selectedUser) return;
    if (newPassword.length < 6 || resetReason.trim().length < 4) {
      setError('كلمة المرور يجب أن تكون 6 أحرف على الأقل مع ذكر السبب.');
      return;
    }
    setResettingPwd(true);
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>(`/api/v1/users/${selectedUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password: newPassword, reason: resetReason.trim() }),
      });
      setSuccessMsg(res.message);
      setNewPassword('');
      setResetReason('');
      setShowResetBox(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر تحديث كلمة المرور');
    } finally {
      setResettingPwd(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        (u.license_no || '').toLowerCase().includes(q)
      );
    });
  }, [users, searchQ, roleFilter]);

  const categories: Array<PermissionMeta['category']> = [
    'التقييم والخريطة',
    'الميدان والحوكمة',
    'الإدارة والأمن',
  ];

  return (
    <div className="space-y-4 text-xs">
      {/* Top Executive KPI & Add User CTA Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 items-stretch">
        <div className="surface-card rounded-2xl p-3.5">
          <div className="text-[10px] text-[var(--text-muted)] font-bold">إجمالي المستخدمين</div>
          <div className="text-xl font-extrabold text-teal-400 mt-1 tabular-nums">{users.length}</div>
        </div>
        <div className="surface-card rounded-2xl p-3.5">
          <div className="text-[10px] text-[var(--text-muted)] font-bold">الحسابات النشطة</div>
          <div className="text-xl font-extrabold text-emerald-400 mt-1 tabular-nums">
            {users.filter((u) => u.is_active).length}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-3.5">
          <div className="text-[10px] text-[var(--text-muted)] font-bold">{t('مقيمون بترخيص FRA', 'FRA-Licensed Appraisers')}</div>
          <div className="text-xl font-extrabold text-amber-400 mt-1 tabular-nums">
            {users.filter((u) => Boolean(u.license_no)).length}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-3.5">
          <div className="text-[10px] text-[var(--text-muted)] font-bold">{t('حسابات موقوفة', 'Suspended Accounts')}</div>
          <div className="text-xl font-extrabold text-red-400 mt-1 tabular-nums">
            {users.filter((u) => !u.is_active).length}
          </div>
        </div>
        <div className="col-span-2 lg:col-span-1 flex items-center">
          {canManage ? (
            <button
              type="button"
              onClick={openAddModal}
              className="w-full h-full min-h-[64px] px-4 py-3 rounded-2xl bg-gradient-to-l from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-teal-900/30 transition"
            >
              <UserPlus className="w-5 h-5" />
              <span>{t('إضافة مستخدم جديد', 'Add New User')}</span>
            </button>
          ) : (
            <div className="w-full h-full surface-card rounded-2xl p-3 flex items-center justify-center text-center text-[11px] text-amber-400 font-bold gap-1.5">
              <Lock className="w-4 h-4 shrink-0" />
              <span>{t('العرض فقط — منح الصلاحيات لمدير التقييم', 'View-only — Director manages RBAC')}</span>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Main 2-Column Layout: Directory (5 cols) + Granular Permissions Editor (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* DIRECTORY */}
        <div className="xl:col-span-5 surface-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-sm flex items-center gap-2 text-teal-400">
              <Users className="w-4 h-4" />
              <span>{t(`دليل المستخدمين (${filteredUsers.length})`, `User Directory (${filteredUsers.length})`)}</span>
            </h2>
          </div>

          {/* Search & Role Filter */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3 top-2.5" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="ابحث بالاسم، البريد، الإدارة، أو رقم القيد..."
                className="w-full pr-9 pl-3 py-2 rounded-xl elevated-box focus:outline-none focus:border-teal-400"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                { id: 'all' as const, label: 'الكل' },
                { id: 'director' as const, label: 'مدير تقييم' },
                { id: 'reviewer' as const, label: 'مراجع فني' },
                { id: 'inspector' as const, label: 'مفتش ميداني' },
                { id: 'agency' as const, label: 'جهة حكومية (G2G)' },
              ].map((rf) => (
                <button
                  key={rf.id}
                  type="button"
                  onClick={() => setRoleFilter(rf.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    roleFilter === rf.id
                      ? 'bg-teal-600 text-white border-teal-500'
                      : 'elevated-box text-[var(--text-muted)]'
                  }`}
                >
                  {rf.label}
                </button>
              ))}
            </div>
          </div>

          {/* Users List */}
          <div className="space-y-2 max-h-[520px] overflow-y-auto pl-1">
            {loading ? (
              <div className="p-6 text-center text-[var(--text-muted)]">جاري تحميل المستخدمين...</div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-[var(--text-muted)]">لا يوجد مستخدم مطابق لبحثك</div>
            ) : (
              filteredUsers.map((u) => {
                const isSel = u.id === selectedId;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => selectUserForEdit(u)}
                    className={`w-full text-right p-3 rounded-xl border transition cursor-pointer space-y-1.5 ${
                      isSel
                        ? 'bg-teal-600/20 border-teal-400 shadow'
                        : 'elevated-box hover:border-teal-500/40'
                    } ${!u.is_active ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-extrabold text-sm flex items-center gap-1.5 truncate">
                        <span>{u.name}</span>
                        {u.id === currentUser?.id && (
                          <span className="px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 text-[9.5px]">أنت</span>
                        )}
                      </div>
                      <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold shrink-0 ${roleBadgeClass(u.role)}`}>
                        {u.role_label}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[var(--text-muted)] truncate" dir="ltr">
                      {u.email}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                      <span className="text-[var(--text-muted)] truncate">{u.department}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {u.license_no && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-mono font-bold whitespace-nowrap bidi-ltr">
                            {u.license_no}
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-slate-500/15 text-teal-400 font-bold whitespace-nowrap">
                          <span className="bidi-num">
                            {u.permissions.length} / {catalog.length || 10}
                          </span>{' '}
                          صلاحية
                        </span>
                        {!u.is_active && (
                          <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 font-bold whitespace-nowrap">
                            موقوف
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* LIVE GRANULAR PERMISSIONS MATRIX EDITOR */}
        <div className="xl:col-span-7 surface-card rounded-2xl p-5 space-y-4">
          {selectedUser ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div>
                  <div className="text-[11px] font-bold text-teal-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>إدارة صلاحيات الحساب المحدد (موثّق بسلسلة SHA-256)</span>
                  </div>
                  <h2 className="text-base font-extrabold mt-0.5">{selectedUser.name}</h2>
                  <div className="text-[11px] text-[var(--text-muted)] font-mono" dir="ltr">
                    {selectedUser.email} · ID: {selectedUser.id}
                  </div>
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => setShowResetBox((v) => !v)}
                    className="px-3 py-1.5 rounded-xl elevated-box hover:border-amber-400 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>تغيير كلمة المرور</span>
                  </button>
                )}
              </div>

              {/* Collapsible Reset Password Drawer */}
              {showResetBox && canManage && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2.5">
                  <div className="font-extrabold text-amber-300 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4" />
                    <span>إعادة تعيين كلمة المرور لـ «{selectedUser.name}» (تشفير scrypt)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="كلمة المرور الجديدة (6 أحرف+)"
                      className="px-3 py-2 rounded-lg surface-card"
                    />
                    <input
                      type="text"
                      value={resetReason}
                      onChange={(e) => setResetReason(e.target.value)}
                      placeholder="سبب التغيير (لتوثيق التدقيق)"
                      className="px-3 py-2 rounded-lg surface-card"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowResetBox(false)}
                      className="px-3 py-1.5 rounded-lg elevated-box font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={resettingPwd}
                      onClick={handleResetPassword}
                      className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer"
                    >
                      {resettingPwd ? 'جاري التحديث...' : 'اعتماد كلمة المرور الجديدة'}
                    </button>
                  </div>
                </div>
              )}

              {/* Full Editable User Profile: Name, Email, Role, Status, Department, License */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[var(--text-secondary)] mb-1">
                    {t('الاسم الكامل', 'Full Name')}
                  </label>
                  <input
                    type="text"
                    disabled={!canManage}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl font-semibold disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[var(--text-secondary)] mb-1">
                    {t('البريد الإلكتروني', 'Email Address')}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    disabled={!canManage}
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl font-mono text-left disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[var(--text-secondary)] mb-1">
                    {t('الدور المؤسسي (RBAC)', 'Institutional Role')}
                  </label>
                  <select
                    disabled={!canManage}
                    value={editRole}
                    onChange={(e) => {
                      const r = e.target.value as UserRole;
                      setEditRole(r);
                      if (roleDefaults[r]?.length) setEditPerms([...roleDefaults[r]]);
                    }}
                    className="w-full h-10 px-3 rounded-xl font-bold disabled:opacity-60"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[var(--text-secondary)] mb-1">
                    {t('حالة الحساب', 'Account Status')}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => setEditActive(true)}
                      className={`h-10 rounded-xl font-bold border cursor-pointer disabled:opacity-60 transition ${
                        editActive
                          ? 'btn-sovereign'
                          : 'elevated-box text-[var(--text-muted)]'
                      }`}
                    >
                      {t('نشط', 'Active')}
                    </button>
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() => setEditActive(false)}
                      className={`h-10 rounded-xl font-bold border cursor-pointer disabled:opacity-60 transition ${
                        !editActive
                          ? 'bg-rose-600 text-white border-rose-500'
                          : 'elevated-box text-[var(--text-muted)]'
                      }`}
                    >
                      {t('موقوف', 'Suspended')}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[var(--text-secondary)] mb-1">
                    {t('الإدارة / الجهة', 'Department / Entity')}
                  </label>
                  <input
                    type="text"
                    disabled={!canManage}
                    value={editDept}
                    onChange={(e) => setEditDept(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[var(--text-secondary)] mb-1 flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t('رقم قيد الرقابة المالية', 'FRA License No.')}</span>
                  </label>
                  <input
                    type="text"
                    disabled={!canManage}
                    value={editLicense}
                    onChange={(e) => setEditLicense(e.target.value)}
                    placeholder="FRA-2026-1044"
                    className="w-full h-10 px-3 rounded-xl font-mono disabled:opacity-60"
                    dir="ltr"
                  />
                </div>
              </div>

              {/* Granular 10-Permission Matrix */}
              <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm text-teal-400 flex items-center gap-1.5">
                    <Shield className="w-4 h-4" />
                    <span>
                      الصلاحيات التفصيلية الممنوحة (
                      <span className="bidi-num">
                        {editPerms.length} / {catalog.length}
                      </span>
                      )
                    </span>
                  </div>
                  {canManage && (
                    <div className="flex gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setEditPerms([...(roleDefaults[editRole] || [])])}
                        className="px-2.5 py-1 rounded-lg elevated-box hover:border-teal-400 font-bold cursor-pointer"
                      >
                        استعادة افتراضي الدور
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditPerms(catalog.map((c) => c.key))}
                        className="px-2.5 py-1 rounded-lg elevated-box hover:border-emerald-400 font-bold cursor-pointer"
                      >
                        تحديد الكل
                      </button>
                    </div>
                  )}
                </div>

                {categories.map((cat) => (
                  <div key={cat} className="space-y-1.5">
                    <div className="text-[11px] font-extrabold text-amber-400">{cat}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {catalog
                        .filter((p) => p.category === cat)
                        .map((perm) => {
                          const checked = editPerms.includes(perm.key);
                          return (
                            <label
                              key={perm.key}
                              className={`p-2.5 rounded-xl border flex items-start gap-2.5 transition ${
                                canManage ? 'cursor-pointer' : 'opacity-80'
                              } ${
                                checked
                                  ? 'bg-teal-500/15 border-teal-400/60'
                                  : 'elevated-box hover:border-slate-600'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={!canManage}
                                checked={checked}
                                onChange={() => togglePerm(editPerms, setEditPerms, perm.key)}
                                className="mt-1 accent-teal-500 w-4 h-4 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-extrabold text-[11.5px] leading-snug">{perm.label}</div>
                                <div className="text-[10px] text-[var(--text-muted)] leading-snug mt-0.5">
                                  {perm.description}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Audit Reason (with Sensible Default) + Unified Save CTA */}
              {canManage && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                  <div>
                    <label className="block font-bold text-[var(--text-secondary)] mb-1">
                      {t('مسبّب التعديل (اختياري — يُسجل في SHA-256)', 'Audit Reason (Optional — SHA-256 logged)')}
                    </label>
                    <input
                      type="text"
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      placeholder={t('تحديث بيانات الحساب والصلاحيات', 'Account profile & permission update')}
                      className="w-full h-10 px-3.5 rounded-xl"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingPerms}
                      onClick={handleSavePermissions}
                      className="h-10 px-6 rounded-xl btn-sovereign font-extrabold flex items-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {savingPerms
                          ? t('جاري الحفظ...', 'Saving...')
                          : t('حفظ بيانات وصلاحيات المستخدم', 'Save User Profile & Permissions')}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-10 text-center text-[var(--text-muted)]">
              اختر مستخدمًا من القائمة على اليمين لإدارة صلاحياته أو أضف مستخدمًا جديدًا.
            </div>
          )}
        </div>
      </div>

      {/* ================= ADD NEW USER MODAL ================= */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <form
            onSubmit={handleCreateUser}
            className="modal-surface rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 space-y-4 shadow-2xl border border-teal-500/40"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-teal-400" />
                <div>
                  <h3 className="text-base font-extrabold">إضافة مستخدم جديد وتخصيص صلاحياته</h3>
                  <p className="text-[11px] text-[var(--text-muted)] m-0">
                    يُحفظ الحساب مباشرةً في قاعدة البيانات بتشفير scrypt ويمكنه تسجيل الدخول فورًا.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-2 rounded-xl elevated-box hover:border-red-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/45 text-red-300 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-extrabold mb-1">الاسم الكامل *</label>
                <input
                  required
                  type="text"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="مثال: م. خالد المنياوي"
                  className="w-full px-3 py-2 rounded-xl elevated-box"
                />
              </div>
              <div>
                <label className="block font-extrabold mb-1">البريد الإلكتروني *</label>
                <input
                  required
                  type="email"
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  placeholder="khaled@mof.gov.eg"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl elevated-box text-left"
                />
              </div>
              <div>
                <label className="block font-extrabold mb-1">كلمة المرور *</label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  placeholder="6 أحرف على الأقل"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl elevated-box text-left"
                />
              </div>
              <div>
                <label className="block font-extrabold mb-1">الدور المؤسسي *</label>
                <select
                  value={addRole}
                  onChange={(e) => {
                    const r = e.target.value as UserRole;
                    setAddRole(r);
                    setAddPerms([...(roleDefaults[r] || [])]);
                  }}
                  className="w-full px-3 py-2 rounded-xl elevated-box font-bold"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-extrabold mb-1">الإدارة / الجهة *</label>
                <input
                  required
                  type="text"
                  value={addDept}
                  onChange={(e) => setAddDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl elevated-box"
                />
              </div>
              <div>
                <label className="block font-extrabold mb-1">رقم قيد الرقابة المالية (اختياري)</label>
                <input
                  type="text"
                  value={addLicense}
                  onChange={(e) => setAddLicense(e.target.value)}
                  placeholder="FRA-2026-XXXX"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl elevated-box font-mono text-left"
                />
              </div>
            </div>

            {/* Granular Permissions Selection on Creation */}
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="font-extrabold text-teal-400">
                الصلاحيات الممنوحة عند الإنشاء ({addPerms.length} / {catalog.length}):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pl-1">
                {catalog.map((perm) => {
                  const checked = addPerms.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className={`p-2 rounded-xl border flex items-center gap-2 cursor-pointer ${
                        checked ? 'bg-teal-500/15 border-teal-400/60' : 'elevated-box'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePerm(addPerms, setAddPerms, perm.key)}
                        className="accent-teal-500 w-3.5 h-3.5 shrink-0"
                      />
                      <span className="font-bold text-[11px]">{perm.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-extrabold mb-1 text-amber-400">سبب إنشاء الحساب (سجل التدقيق) *</label>
              <input
                required
                type="text"
                value={addReason}
                onChange={(e) => setAddReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl elevated-box"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-4 py-2 rounded-xl elevated-box font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-6 py-2 rounded-xl bg-gradient-to-l from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
              >
                <UserPlus className="w-4 h-4" />
                <span>{creating ? 'جاري الإنشاء...' : 'إنشاء المستخدم ومنح الصلاحيات'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
