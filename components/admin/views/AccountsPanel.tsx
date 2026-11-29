'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Edit3,
  FileJson,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { useAuth, type ClientAccountRole } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ListFooter } from '@/components/tm-ui/ListFooter';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import { ViewModeToggle } from '@/components/tm-ui/ViewModeToggle';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput, AppPasswordInput } from '@/components/ui/input';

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

const ROLE_TONE: Record<ClientAccountRole, StatusTone> = {
  admin: 'accent',
  staff: 'info',
  customer: 'success',
  supplier: 'warning',
};

export function AccountsPanel({ showToast, onRecordAudit }: AccountsPanelProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { user, authenticated } = useAuth();
  const isAdmin = authenticated && user?.role === 'admin';

  const [accounts, setAccounts] = useState<SystemAccountItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<'all' | ClientAccountRole>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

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
      const res = await apiFetch('/api/accounts', { cache: 'no-store' });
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
  }, [isAdmin, locale]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    async function fetchInitial() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await apiFetch('/api/accounts', { cache: 'no-store' });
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
  }, [isAdmin, locale]);

  const roleLabels: Record<ClientAccountRole, string> = useMemo(
    () => ({
      admin: t('accountRoleAdmin'),
      staff: t('accountRoleStaff'),
      customer: t('accountRoleCustomer'),
      supplier: t('accountRoleSupplier'),
    }),
    [t]
  );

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

  const openCreate = useCallback(() => {
    setEditing(null);
    setDraftEmail('');
    setDraftName('');
    setDraftRole('staff');
    setDraftEntityCode('');
    setDraftPassword('');
    setDraftActive(true);
    setFormError('');
    setFormOpen(true);
  }, []);

  const openEdit = useCallback((acc: SystemAccountItem) => {
    setEditing(acc);
    setDraftEmail(acc.email);
    setDraftName(acc.displayName);
    setDraftRole(acc.role);
    setDraftEntityCode(acc.linkedEntityCode);
    setDraftPassword('');
    setDraftActive(acc.active);
    setFormError('');
    setFormOpen(true);
  }, []);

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
        const res = await apiFetch(`/api/accounts/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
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
        const res = await apiFetch('/api/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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

  const handleToggleActive = useCallback(
    async (acc: SystemAccountItem) => {
      try {
        const res = await apiFetch(`/api/accounts/${encodeURIComponent(acc.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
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
    },
    [showToast, t]
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await apiFetch(`/api/accounts/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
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

  const columns = useMemo<GridColumn<SystemAccountItem>[]>(
    () => [
      {
        key: 'user',
        label: t('accountsColUser'),
        render: (acc) => {
          const isSelf = user?.id === acc.id;
          return (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                <span className="truncate">{acc.displayName}</span>
                {isSelf && (
                  <span className="text-[11px] font-normal text-indigo-600 dark:text-indigo-400">
                    · {locale === 'vi' ? 'Bạn' : 'You'}
                  </span>
                )}
              </div>
              <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {acc.email}
              </div>
            </div>
          );
        },
      },
      {
        key: 'role',
        label: t('accountsColRole'),
        render: (acc) => (
          <StatusBadge label={roleLabels[acc.role]} tone={ROLE_TONE[acc.role]} />
        ),
      },
      {
        key: 'linkedEntityCode',
        label: t('accountsColEntity'),
        render: (acc) => (
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {acc.linkedEntityCode || '—'}
          </span>
        ),
      },
      {
        key: 'status',
        label: t('accountsColStatus'),
        render: (acc) => (
          <StatusBadge
            label={acc.active ? t('accountsStatusActive') : t('accountsStatusDisabled')}
            tone={acc.active ? 'success' : 'danger'}
            dot
          />
        ),
      },
      {
        key: 'lastLoginAt',
        label: t('accountsColLastLogin'),
        render: (acc) => (
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {acc.lastLoginAt
              ? new Date(acc.lastLoginAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')
              : '—'}
          </span>
        ),
      },
    ],
    [locale, roleLabels, t, user?.id]
  );

  const buildRowActions = useCallback(
    (acc: SystemAccountItem): PageAction[] => {
      const isSelf = user?.id === acc.id;
      return [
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
    },
    [handleToggleActive, openEdit, t, user?.id]
  );

  if (!isAdmin) {
    return (
      <BentoCard solid>
        <div className="flex flex-col items-start justify-between gap-4 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-600 dark:text-slate-300">
              <Lock className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xs font-medium text-slate-900 dark:text-white">
                {t('accountsLockedTitle')}
              </h3>
              <p className="max-w-xl text-xs text-slate-500 dark:text-slate-400">
                {t('accountsLockedDesc')}
              </p>
            </div>
          </div>
          <Button size="md" onClick={() => router.push('/login')} className="shrink-0">
            {t('accountsSignInBtn')}
          </Button>
        </div>
      </BentoCard>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {/* Toolbar */}
        <div className="glass-panel surface-solid flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <AppInput
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Email, tên, mã liên kết..."
                className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] pr-3 pl-8 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
              />
            </div>

            <div className="inline-flex rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5">
              {(['all', 'admin', 'staff', 'customer', 'supplier'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={cn(
                    'whitespace-nowrap rounded-[5px] px-2.5 py-1 text-[11px] font-normal transition-colors',
                    roleFilter === r
                      ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  )}
                >
                  {r === 'all' ? t('filterAll') : roleLabels[r]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ViewModeToggle
              value={viewMode}
              onChange={setViewMode}
              labels={{ list: t('viewList'), grid: t('viewGrid') }}
            />
            <Button
              variant="outline"
              size="icon"
              onClick={() => void loadAccounts()}
              aria-label="Reload accounts"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                downloadJson('tm-admin-accounts.json', {
                  exportedAt: new Date().toISOString(),
                  total: accounts.length,
                  items: accounts,
                });
                showToast(t('toastJsonDownloaded'));
              }}
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>{t('actionExportJson')}</span>
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t('accountsCreateBtn')}</span>
            </Button>
          </div>
        </div>

        {loadError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
            {loadError}
          </div>
        )}

        <GridList
          items={filtered}
          columns={columns}
          viewMode={viewMode}
          loading={loading && accounts.length === 0}
          onRowClick={openEdit}
          rowActions={buildRowActions}
          emptyTitle={t('accountsEmpty')}
          emptyDescription={
            locale === 'vi'
              ? 'Tạo tài khoản mới hoặc thay đổi điều kiện tìm kiếm/bộ lọc.'
              : 'Create a new account or adjust search and role filters.'
          }
          emptyAction={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t('accountsCreateBtn')}</span>
            </Button>
          }
          renderCard={(acc, actionsMenu) => {
            const isSelf = user?.id === acc.id;
            return (
              <div
                onClick={() => openEdit(acc)}
                className="glass-panel surface-solid flex h-full cursor-pointer flex-col justify-between gap-3 p-4 transition-colors hover:border-indigo-500/35"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate font-display text-xs font-medium text-slate-900 dark:text-slate-100">
                        {acc.displayName}
                      </h3>
                      {isSelf && (
                        <span className="text-[11px] font-normal text-indigo-600 dark:text-indigo-400">
                          · {locale === 'vi' ? 'Bạn' : 'You'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {acc.email}
                    </p>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>{actionsMenu}</div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge label={roleLabels[acc.role]} tone={ROLE_TONE[acc.role]} />
                  <StatusBadge
                    label={acc.active ? t('accountsStatusActive') : t('accountsStatusDisabled')}
                    tone={acc.active ? 'success' : 'danger'}
                    dot
                  />
                </div>

                <div className="flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  <span>{acc.linkedEntityCode || '—'}</span>
                  <span>
                    {acc.lastLoginAt
                      ? new Date(acc.lastLoginAt).toLocaleDateString(
                          locale === 'vi' ? 'vi-VN' : 'en-US'
                        )
                      : '—'}
                  </span>
                </div>
              </div>
            );
          }}
        />

        <ListFooter
          count={filtered.length}
          loading={loading}
          labels={{
            records: t('recordsCount'),
            loading: locale === 'vi' ? 'Đang tải...' : 'Loading...',
          }}
        />
      </div>

      {/* CREATE / EDIT ACCOUNT SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('accountsEditTitle') : t('accountsCreateTitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="md" onClick={() => setFormOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              size="md"
              disabled={
                submitting ||
                !draftName.trim() ||
                (!editing && (!draftEmail.trim() || draftPassword.length < 8)) ||
                (Boolean(editing) && draftPassword.length > 0 && draftPassword.length < 8)
              }
              onClick={() => void handleSave()}
            >
              {t('save')}
            </Button>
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
            <AppPasswordInput
              autoComplete="new-password"
              value={draftPassword}
              onChange={(e) => setDraftPassword(e.target.value)}
              placeholder={editing ? '••••••••' : t('authFieldPasswordHint')}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white pl-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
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
