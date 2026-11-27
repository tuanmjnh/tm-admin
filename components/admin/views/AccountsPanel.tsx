'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Edit3,
  FileJson,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { useAuth, type ClientAccountRole } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { PageAction } from '@/components/tm-ui/types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

export interface SystemAccountItem {
  id: string;
  email: string;
  displayName: string;
  role: ClientAccountRole;
  linkedEntityCode: string;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface AccountsPanelProps {
  showToast: (msg: string) => void;
  onRecordAudit?: (
    action: string,
    summary: string,
    targetCode?: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
}

export function AccountsPanel({ showToast, onRecordAudit }: AccountsPanelProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { user, authenticated, getAuthHeader } = useAuth();
  const isAdmin = authenticated && user?.role === 'admin';

  const [accounts, setAccounts] = useState<SystemAccountItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<'all' | ClientAccountRole>('all');

  // Slideover state
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<SystemAccountItem | null>(null);
  const [draftEmail, setDraftEmail] = useState<string>('');
  const [draftName, setDraftName] = useState<string>('');
  const [draftRole, setDraftRole] = useState<ClientAccountRole>('staff');
  const [draftEntityCode, setDraftEntityCode] = useState<string>('');
  const [draftPassword, setDraftPassword] = useState<string>('');
  const [draftActive, setDraftActive] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');

  const [deleteTarget, setDeleteTarget] = useState<SystemAccountItem | null>(null);

  const loadAccounts = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/accounts', {
        headers: getAuthHeader(),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data?.error || 'Unable to load accounts');
        setLoading(false);
        return;
      }
      setAccounts(Array.isArray(data.items) ? (data.items as SystemAccountItem[]) : []);
    } catch {
      setLoadError(
        locale === 'vi' ? 'Không thể kết nối máy chủ tài khoản.' : 'Unable to reach accounts service.'
      );
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader, isAdmin, locale]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    async function fetchInitial() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await fetch('/api/accounts', {
          headers: getAuthHeader(),
          cache: 'no-store',
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(data?.error || 'Unable to load accounts');
          return;
        }
        setAccounts(Array.isArray(data.items) ? (data.items as SystemAccountItem[]) : []);
      } catch {
        if (!cancelled) {
          setLoadError(
            locale === 'vi'
              ? 'Không thể kết nối máy chủ tài khoản.'
              : 'Unable to reach accounts service.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchInitial();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, getAuthHeader, locale]);

  const roleLabels: Record<ClientAccountRole, string> = {
    admin: t('accountRoleAdmin'),
    staff: t('accountRoleStaff'),
    customer: t('accountRoleCustomer'),
    supplier: t('accountRoleSupplier'),
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (roleFilter !== 'all' && acc.role !== roleFilter) return false;
      if (!q) return true;
      return (
        acc.displayName.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        acc.linkedEntityCode.toLowerCase().includes(q)
      );
    });
  }, [accounts, roleFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setDraftEmail('');
    setDraftName('');
    setDraftRole('staff');
    setDraftEntityCode('');
    setDraftPassword('');
    setDraftActive(true);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (acc: SystemAccountItem) => {
    setEditing(acc);
    setDraftEmail(acc.email);
    setDraftName(acc.displayName);
    setDraftRole(acc.role);
    setDraftEntityCode(acc.linkedEntityCode);
    setDraftPassword('');
    setDraftActive(acc.active);
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async () => {
    setFormError('');
    setSubmitting(true);
    try {
      if (editing) {
        const payload: Record<string, unknown> = {
          displayName: draftName.trim(),
          role: draftRole,
          linkedEntityCode: draftEntityCode.trim().toUpperCase(),
          active: draftActive,
        };
        if (draftPassword.length > 0) {
          payload.newPassword = draftPassword;
        }
        const res = await fetch(`/api/accounts/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data?.item) {
          setFormError(data?.error || 'Unable to update account');
          setSubmitting(false);
          return;
        }
        setAccounts((prev) =>
          prev.map((a) => (a.id === editing.id ? (data.item as SystemAccountItem) : a))
        );
        onRecordAudit?.(
          t('accountsEditTitle'),
          `${data.item.email} (${data.item.role})`,
          data.item.linkedEntityCode || data.item.email,
          draftRole === 'admin' || draftPassword.length > 0 ? 'critical' : 'warning'
        );
        showToast(t('accountsToastUpdated'));
        setFormOpen(false);
      } else {
        const res = await fetch('/api/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
          body: JSON.stringify({
            email: draftEmail.trim(),
            displayName: draftName.trim(),
            password: draftPassword,
            role: draftRole,
            linkedEntityCode: draftEntityCode.trim().toUpperCase(),
            active: draftActive,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.item) {
          setFormError(data?.error || 'Unable to create account');
          setSubmitting(false);
          return;
        }
        setAccounts((prev) => [data.item as SystemAccountItem, ...prev]);
        onRecordAudit?.(
          t('accountsCreateTitle'),
          `${data.item.email} (${data.item.role})`,
          data.item.linkedEntityCode || data.item.email,
          draftRole === 'admin' ? 'critical' : 'warning'
        );
        showToast(t('accountsToastCreated'));
        setFormOpen(false);
      }
    } catch {
      setFormError(locale === 'vi' ? 'Lỗi kết nối máy chủ.' : 'Network error while saving.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (acc: SystemAccountItem) => {
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ active: !acc.active }),
      });
      const data = await res.json();
      if (!res.ok || !data?.item) {
        showToast(data?.error || 'Unable to update account status');
        return;
      }
      setAccounts((prev) =>
        prev.map((a) => (a.id === acc.id ? (data.item as SystemAccountItem) : a))
      );
      showToast(t('accountsToastUpdated'));
    } catch {
      // Ignore transient error
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        headers: getAuthHeader(),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Unable to delete account');
        return;
      }
      setAccounts((prev) => prev.filter((a) => a.id !== target.id));
      onRecordAudit?.(
        t('actionDelete'),
        `${target.email} (${target.role})`,
        target.linkedEntityCode || target.email,
        'critical'
      );
      showToast(t('accountsToastDeleted'));
    } catch {
      // Ignore transient error
    }
  };

  if (!isAdmin) {
    return (
      <BentoCard solid>
        <div className="flex flex-col items-start justify-between gap-4 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
              <Lock className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('accountsLockedTitle')}
              </h3>
              <p className="max-w-xl text-xs text-slate-500 dark:text-slate-400">
                {t('accountsLockedDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-500"
          >
            {t('accountsSignInBtn')}
          </button>
        </div>
      </BentoCard>
    );
  }

  return (
    <>
      <BentoCard solid flush>
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 dark:border-white/[0.07] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <AppInput
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Email, tên, mã liên kết..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 dark:border-white/10 dark:bg-white/[0.03]">
              {(['all', 'admin', 'staff', 'customer', 'supplier'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={cn(
                    'whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                    roleFilter === r
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  )}
                >
                  {r === 'all' ? t('filterAll') : roleLabels[r]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAccounts()}
              aria-label="Reload accounts"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </button>
            <button
              type="button"
              onClick={() => {
                downloadJson('tm-admin-accounts.json', {
                  exportedAt: new Date().toISOString(),
                  total: accounts.length,
                  items: accounts,
                });
                showToast(t('toastJsonDownloaded'));
              }}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>{t('actionExportJson')}</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('accountsCreateBtn')}</span>
            </button>
          </div>
        </div>

        {loadError && (
          <div className="border-b border-rose-200 bg-rose-50/70 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
            {loadError}
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-slate-400">
                <th className="px-4 py-2.5 font-medium">{t('accountsColUser')}</th>
                <th className="px-4 py-2.5 font-medium">{t('accountsColRole')}</th>
                <th className="px-4 py-2.5 font-medium">{t('accountsColEntity')}</th>
                <th className="px-4 py-2.5 font-medium">{t('accountsColStatus')}</th>
                <th className="px-4 py-2.5 font-medium">{t('accountsColLastLogin')}</th>
                <th className="w-12 px-4 py-2.5 text-right font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {loading && accounts.length === 0 ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx} className="h-12">
                    <td colSpan={6} className="px-4 py-3">
                      <div className="h-3.5 w-2/5 animate-pulse rounded bg-slate-200/80 dark:bg-white/10" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-400">
                    {t('accountsEmpty')}
                  </td>
                </tr>
              ) : (
                filtered.map((acc) => {
                  const isSelf = user?.id === acc.id;
                  const rowActions: PageAction[] = [
                    {
                      id: 'edit',
                      label: t('actionEdit'),
                      icon: Edit3,
                      onSelect: () => openEdit(acc),
                    },
                    {
                      id: 'toggle',
                      label: acc.active ? t('accountsStatusDisabled') : t('accountsStatusActive'),
                      icon: acc.active ? UserX : UserCheck,
                      disabled: isSelf,
                      onSelect: () => void handleToggleActive(acc),
                    },
                    {
                      id: 'delete',
                      label: t('actionDelete'),
                      icon: Trash2,
                      tone: 'danger',
                      disabled: isSelf,
                      onSelect: () => setDeleteTarget(acc),
                    },
                  ];

                  return (
                    <tr
                      key={acc.id}
                      className="h-12 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {acc.displayName}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-normal text-indigo-600 dark:text-indigo-400">
                              · {locale === 'vi' ? 'Bạn' : 'You'}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {acc.email}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                        {roleLabels[acc.role]}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {acc.linkedEntityCode || '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={cn(
                            'font-medium',
                            acc.active
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          )}
                        >
                          {acc.active ? t('accountsStatusActive') : t('accountsStatusDisabled')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {acc.lastLoginAt
                          ? new Date(acc.lastLoginAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <DropdownMenu
                          actions={rowActions}
                          sheetTitle={acc.displayName}
                          trigger={({ toggle }) => (
                            <button
                              type="button"
                              onClick={toggle}
                              aria-label={t('recordActions')}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/8 dark:hover:text-white"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          )}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </BentoCard>

      {/* CREATE / EDIT ACCOUNT SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('accountsEditTitle') : t('accountsCreateTitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={
                submitting ||
                !draftName.trim() ||
                (!editing && (!draftEmail.trim() || draftPassword.length < 8)) ||
                (Boolean(editing) && draftPassword.length > 0 && draftPassword.length < 8)
              }
              onClick={() => void handleSave()}
              className="min-h-[40px] rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
              {formError}
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('authFieldEmail')}
            </span>
            <AppInput
              type="email"
              disabled={Boolean(editing)}
              value={draftEmail}
              onChange={(e) => setDraftEmail(e.target.value)}
              placeholder="name@company.vn"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-60 dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldFullName')}
            </span>
            <AppInput
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('accountsColRole')}
            </span>
            <AppSelect
              value={draftRole}
              onChange={(e) => setDraftRole(e.target.value as ClientAccountRole)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            >
              <option value="admin">{t('accountRoleAdmin')}</option>
              <option value="staff">{t('accountRoleStaff')}</option>
              <option value="customer">{t('accountRoleCustomer')}</option>
              <option value="supplier">{t('accountRoleSupplier')}</option>
            </AppSelect>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('authFieldEntityCode')}
            </span>
            <AppInput
              type="text"
              value={draftEntityCode}
              onChange={(e) => setDraftEntityCode(e.target.value)}
              placeholder="NV-001 / KH-001 / NCC-001"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs uppercase text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {editing ? t('accountsFieldNewPassword') : t('authFieldPassword')}
            </span>
            <AppInput
              type="password"
              autoComplete="new-password"
              value={draftPassword}
              onChange={(e) => setDraftPassword(e.target.value)}
              placeholder={editing ? '••••••••' : t('authFieldPasswordHint')}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
            <span className="mt-1 block text-[11px] text-slate-400">
              {editing ? t('accountsPasswordOptionalHint') : t('authFieldPasswordHint')}
            </span>
          </label>

          {editing && (
            <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-700 dark:text-slate-300">
              <AppInput
                type="checkbox"
                checked={draftActive}
                onChange={(e) => setDraftActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{t('accountsStatusActive')}</span>
            </label>
          )}
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title={t('actionDelete')}
        message={deleteTarget ? `${deleteTarget.displayName} (${deleteTarget.email})` : ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </>
  );
}
