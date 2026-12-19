'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Clock,
  Edit3,
  FileJson,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MonitorSmartphone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Unlock,
  UserCheck,
  UserCog,
  UserPlus,
  UserX,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { useAuth, type ClientAccountRole } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { CopyableText } from '@/components/tm-ui/CopyButton';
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

import {
  MyMfaAndPolicyPanel,
  SecurityApprovalQueue,
  StageSecurityActionSlideover,
  type SecurityActionType,
} from '@/components/admin/views/accounts/AccountSecurityCenter';

export interface SystemAccountItem {
  id: string;
  email: string;
  username?: string;
  displayName: string;
  role: ClientAccountRole;
  roleCodes?: string[];
  linkedEntityCode: string;
  active: boolean;
  mfaEnabled?: boolean;
  recoveryCodesRemaining?: number;
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
  lockLevel?: number;
  lastLoginAt: string | null;
  createdAt: string;
}

interface RoleOptionItem {
  id: string;
  code: string;
  name: string;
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
  root: 'danger',
  admin: 'accent',
  staff: 'info',
  customer: 'success',
  supplier: 'warning',
};

export function AccountsPanel({ showToast, onRecordAudit }: AccountsPanelProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { user, isRoot, isAdminOrRoot } = useAuth();
  const isAdmin = isAdminOrRoot;

  const [accounts, setAccounts] = useState<SystemAccountItem[]>([]);
  const [dbRoles, setDbRoles] = useState<RoleOptionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<'all' | ClientAccountRole>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [activeTab, setActiveTab] = useState<'accounts' | 'approvals' | 'security'>('accounts');
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [stageTarget, setStageTarget] = useState<{
    account: SystemAccountItem;
    actionType: SecurityActionType;
  } | null>(null);

  // Slideover state for both Create and Edit
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<SystemAccountItem | null>(null);
  const [draftEmail, setDraftEmail] = useState<string>('');
  const [draftUsername, setDraftUsername] = useState<string>('');
  const [draftName, setDraftName] = useState<string>('');
  const [draftPassword, setDraftPassword] = useState<string>('');
  const [draftRole, setDraftRole] = useState<ClientAccountRole>('staff');
  const [draftRoleCodes, setDraftRoleCodes] = useState<string[]>([]);
  const [draftEntityCode, setDraftEntityCode] = useState<string>('');
  const [draftActive, setDraftActive] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');

  const [deleteTarget, setDeleteTarget] = useState<SystemAccountItem | null>(null);

  // User Session Management Slideover
  interface UserSessionEntry {
    id: string;
    jti: string;
    accountId: string;
    email: string;
    displayName: string;
    role: ClientAccountRole;
    userAgent: string;
    ip: string;
    status: 'active' | 'revoked' | 'expired';
    isCurrent: boolean;
    revokedAt: string | null;
    revokedBy: string;
    createdAt: string;
    expiresAt: string;
  }
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [sessionsAccount, setSessionsAccount] = useState<SystemAccountItem | null>(null);
  const [sessions, setSessions] = useState<UserSessionEntry[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<
    | { type: 'single'; jti: string; label: string }
    | { type: 'all'; accountId: string; label: string }
    | null
  >(null);
  const [revoking, setRevoking] = useState(false);

  const loadSessions = useCallback(async (account?: SystemAccountItem | null) => {
    setSessionsLoading(true);
    try {
      const qs = account ? `?accountId=${encodeURIComponent(account.id)}` : '';
      const res = await apiFetch(`/api/accounts/sessions${qs}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setSessions(Array.isArray(data?.items) ? (data.items as UserSessionEntry[]) : []);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const openSessions = useCallback(
    (account: SystemAccountItem | null = null) => {
      setSessionsAccount(account);
      setSessionsOpen(true);
      void loadSessions(account);
    },
    [loadSessions]
  );

  const handleConfirmRevoke = async () => {
    if (!revokeTarget || revoking) return;
    setRevoking(true);
    try {
      const payload =
        revokeTarget.type === 'single'
          ? { action: 'revoke_session', jti: revokeTarget.jti }
          : { action: 'revoke_user_sessions', accountId: revokeTarget.accountId };
      const res = await apiFetch('/api/accounts/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        showToast(t('accountsSessionRevokedToast'));
        onRecordAudit?.(
          t('accountsRevokeSessionBtn'),
          revokeTarget.label,
          revokeTarget.type === 'single' ? revokeTarget.jti.slice(0, 12) : revokeTarget.accountId,
          'warning'
        );
        setRevokeTarget(null);
        await loadSessions(sessionsAccount);
      }
    } finally {
      setRevoking(false);
    }
  };

  const loadAccounts = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setLoadError('');
    try {
      const [accRes, roleRes] = await Promise.all([
        apiFetch('/api/accounts', { cache: 'no-store' }),
        apiFetch('/api/roles', { cache: 'no-store' }).catch(() => null),
      ]);
      const data = await accRes.json();
      if (!accRes.ok) {
        setLoadError(data?.error || t('accountsNetworkError'));
        setLoading(false);
        return;
      }
      setAccounts(Array.isArray(data.items) ? (data.items as SystemAccountItem[]) : []);
      if (roleRes && roleRes.ok) {
        const rData = await roleRes.json();
        if (Array.isArray(rData.items)) {
          setDbRoles(
            (rData.items as RoleOptionItem[]).map((r) => ({
              id: r.id,
              code: r.code,
              name: r.name,
            }))
          );
        }
      }
    } catch {
      setLoadError(t('accountsNetworkError'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, t]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    async function fetchInitial() {
      setLoading(true);
      setLoadError('');
      try {
        const [accRes, roleRes, pendingRes] = await Promise.all([
          apiFetch('/api/accounts', { cache: 'no-store' }),
          apiFetch('/api/roles', { cache: 'no-store' }).catch(() => null),
          apiFetch('/api/accounts/security-actions?status=pending', { cache: 'no-store' }).catch(() => null),
        ]);
        const data = await accRes.json();
        if (cancelled) return;
        if (!accRes.ok) {
          setLoadError(data?.error || t('accountsNetworkError'));
          return;
        }
        setAccounts(Array.isArray(data.items) ? (data.items as SystemAccountItem[]) : []);
        if (roleRes && roleRes.ok) {
          const rData = await roleRes.json();
          if (!cancelled && Array.isArray(rData.items)) {
            setDbRoles(
              (rData.items as RoleOptionItem[]).map((r) => ({
                id: r.id,
                code: r.code,
                name: r.name,
              }))
            );
          }
        }
        if (pendingRes && pendingRes.ok) {
          const pData = await pendingRes.json();
          if (!cancelled && typeof pData?.pendingCount === 'number') {
            setPendingApprovalsCount(pData.pendingCount);
          }
        }
      } catch {
        if (!cancelled) {
          setLoadError(t('accountsNetworkError'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchInitial();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, t]);

  const roleLabels: Record<ClientAccountRole, string> = useMemo(
    () => ({
      root: t('accountRoleRoot'),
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
        (acc.username ?? '').toLowerCase().includes(q) ||
        acc.linkedEntityCode.toLowerCase().includes(q)
      );
    });
  }, [accounts, roleFilter, search]);

  const openCreate = useCallback(() => {
    setEditing(null);
    setDraftEmail('');
    setDraftUsername('');
    setDraftName('');
    setDraftPassword('');
    setDraftRole('staff');
    setDraftRoleCodes([]);
    setDraftEntityCode('');
    setDraftActive(true);
    setFormError('');
    setFormOpen(true);
  }, []);

  const openEdit = useCallback((acc: SystemAccountItem) => {
    setEditing(acc);
    setDraftEmail(acc.email);
    setDraftUsername(acc.username ?? '');
    setDraftName(acc.displayName);
    setDraftPassword('');
    setDraftRole(acc.role);
    setDraftRoleCodes(Array.isArray(acc.roleCodes) ? acc.roleCodes : []);
    setDraftEntityCode(acc.linkedEntityCode);
    setDraftActive(acc.active);
    setFormError('');
    setFormOpen(true);
  }, []);

  const toggleRoleCode = (code: string) => {
    const normalized = code.toLowerCase();
    setDraftRoleCodes((prev) =>
      prev.includes(normalized) ? prev.filter((c) => c !== normalized) : [...prev, normalized]
    );
  };

  const handleSave = async () => {
    setFormError('');
    if (!draftName.trim()) {
      setFormError(t('acctNameRequired'));
      return;
    }
    if (!editing) {
      if (!draftEmail.trim()) {
        setFormError(t('acctEmailRequired'));
        return;
      }
      if (draftPassword.length < 8) {
        setFormError(t('acctPasswordMinLength'));
        return;
      }
    } else if (draftPassword && draftPassword.length < 8) {
      setFormError(t('acctNewPasswordMinLength'));
      return;
    }

    setSubmitting(true);
    try {
      if (!editing) {
        const res = await apiFetch('/api/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: draftEmail.trim(),
            username: draftUsername.trim(),
            displayName: draftName.trim(),
            password: draftPassword,
            role: draftRole,
            roleCodes: draftRole === 'staff' ? draftRoleCodes : [],
            linkedEntityCode: draftEntityCode.trim().toUpperCase(),
            active: draftActive,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.item) {
          setFormError(data?.error || t('accountsSaveError'));
          setSubmitting(false);
          return;
        }
        setAccounts((prev) => [data.item as SystemAccountItem, ...prev]);
        onRecordAudit?.(
          t('acctAuditCreate'),
          `${data.item.email} (${data.item.role})`,
          data.item.linkedEntityCode || data.item.email,
          draftRole === 'root' || draftRole === 'admin' ? 'critical' : 'warning'
        );
        showToast(t('acctToastCreated'));
        setFormOpen(false);
      } else {
        const isSelf = user?.id === editing.id;
        const payload: Record<string, unknown> = {
          username: draftUsername.trim(),
          displayName: draftName.trim(),
          role: draftRole,
          roleCodes: draftRole === 'staff' ? draftRoleCodes : [],
          linkedEntityCode: draftEntityCode.trim().toUpperCase(),
          active: isSelf ? true : draftActive,
        };
        if (draftPassword.trim()) {
          payload.newPassword = draftPassword;
        }
        const res = await apiFetch(`/api/accounts/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data?.item) {
          setFormError(data?.error || t('accountsSaveError'));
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
          draftRole === 'root' || draftRole === 'admin' || Boolean(draftPassword)
            ? 'critical'
            : 'warning'
        );
        showToast(t('accountsToastUpdated'));
        setFormOpen(false);
      }
    } catch {
      setFormError(t('accountsSaveError'));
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
                    · {t('accountsBadgeYou')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                <CopyableText
                  value={acc.email}
                  label={t('fieldEmail')}
                  revealOnHover
                  textClassName="text-[11px]"
                />
                {acc.username && <span className="truncate">· @{acc.username}</span>}
              </div>
            </div>
          );
        },
      },
      {
        key: 'role',
        label: t('accountsColRole'),
        render: (acc) => (
          <div className="flex flex-wrap items-center gap-1">
            <StatusBadge label={roleLabels[acc.role]} tone={ROLE_TONE[acc.role]} />
            {acc.role === 'staff' &&
              (acc.roleCodes ?? []).map((rc) => (
                <span
                  key={rc}
                  className="rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300"
                >
                  {rc}
                </span>
              ))}
          </div>
        ),
      },
      {
        key: 'linkedEntityCode',
        label: t('accountsColEntity'),
        render: (acc) => (
          <CopyableText
            value={acc.linkedEntityCode}
            label={t('accountsColEntity')}
            revealOnHover
            textClassName="text-[11px] text-slate-500 dark:text-slate-400"
          />
        ),
      },
      {
        key: 'status',
        label: t('accountsColStatus'),
        render: (acc) => {
          const isLocked = Boolean(acc.lockedUntil && new Date(acc.lockedUntil).getTime() > Date.now());
          return (
            <div className="flex flex-wrap items-center gap-1">
              <StatusBadge
                label={acc.active ? t('accountsStatusActive') : t('accountsStatusDisabled')}
                tone={acc.active ? 'success' : 'danger'}
                dot
              />
              {acc.mfaEnabled && <StatusBadge label={t('secBadgeMfa')} tone="info" />}
              {isLocked && <StatusBadge label={t('secBadgeLocked')} tone="warning" dot />}
            </div>
          );
        },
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
      const lockedByRoot = acc.role === 'root' && !isRoot;
      const isLocked = Boolean(acc.lockedUntil && new Date(acc.lockedUntil).getTime() > Date.now());
      const actions: PageAction[] = [
        {
          id: 'edit',
          label: t('actionEdit'),
          icon: Edit3,
          disabled: lockedByRoot,
          onSelect: () => openEdit(acc),
        },
        {
          id: 'sessions',
          label: t('accountsManageSessions'),
          icon: MonitorSmartphone,
          disabled: lockedByRoot,
          onSelect: () => openSessions(acc),
        },
        {
          id: 'stage-role',
          label: t('secStageChangeRole'),
          icon: UserCog,
          disabled: lockedByRoot,
          onSelect: () => setStageTarget({ account: acc, actionType: 'change_role' }),
        },
        {
          id: 'stage-password',
          label: t('secStageResetPassword'),
          icon: KeyRound,
          disabled: lockedByRoot,
          onSelect: () => setStageTarget({ account: acc, actionType: 'reset_password' }),
        },
        ...(acc.mfaEnabled
          ? [
              {
                id: 'stage-mfa',
                label: t('secStageResetMfa'),
                icon: ShieldOff,
                disabled: lockedByRoot,
                onSelect: () => setStageTarget({ account: acc, actionType: 'reset_mfa' as const }),
              },
            ]
          : []),
        ...(isLocked || (acc.failedLoginAttempts ?? 0) > 0
          ? [
              {
                id: 'stage-unlock',
                label: t('secStageUnlock'),
                icon: Unlock,
                disabled: lockedByRoot,
                onSelect: () => setStageTarget({ account: acc, actionType: 'unlock_account' as const }),
              },
            ]
          : []),
        {
          id: 'toggle',
          label: acc.active ? t('accountsStatusDisabled') : t('accountsStatusActive'),
          icon: acc.active ? UserX : UserCheck,
          disabled: isSelf || lockedByRoot,
          onSelect: () => void handleToggleActive(acc),
        },
      ];
      if (isRoot) {
        actions.push({
          id: 'delete',
          label: t('actionDelete'),
          icon: Trash2,
          tone: 'danger',
          disabled: isSelf,
          onSelect: () => setDeleteTarget(acc),
        });
      }
      return actions;
    },
    [handleToggleActive, isRoot, openEdit, openSessions, t, user?.id]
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
        {/* Top Mode Tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-1 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-[5px] px-3 text-xs font-normal transition-colors',
              activeTab === 'accounts'
                ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>{t('secTabAccounts')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-[5px] px-3 text-xs font-normal transition-colors',
              activeTab === 'approvals'
                ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>
              {t('secTabApprovals')}
              {pendingApprovalsCount > 0 ? ` (${pendingApprovalsCount})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-[5px] px-3 text-xs font-normal transition-colors',
              activeTab === 'security'
                ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t('secTabSecurity')}</span>
          </button>
        </div>

        {activeTab === 'approvals' && (
          <SecurityApprovalQueue
            showToast={showToast}
            onChanged={(count) => {
              setPendingApprovalsCount(count);
              void loadAccounts();
            }}
          />
        )}

        {activeTab === 'security' && <MyMfaAndPolicyPanel showToast={showToast} />}

        {activeTab === 'accounts' && (
          <>
        {/* Toolbar */}
        <div className="glass-panel surface-solid flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <AppInput
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('accountsSearchPlaceholder')}
              startAdornment={<Search className="h-3.5 w-3.5" />}
              wrapperClassName="min-w-[200px] flex-1 sm:flex-initial"
              className="h-8 w-full text-xs"
            />

            <div className="inline-flex rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5">
              {(['all', 'root', 'admin', 'staff', 'customer', 'supplier'] as const).map((r) => (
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
              aria-label={t('accountsReloadLabel')}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openSessions(null)}
            >
              <MonitorSmartphone className="h-3.5 w-3.5" />
              <span>{t('accountsSessionsBtn')}</span>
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
              <UserPlus className="h-3.5 w-3.5" />
              <span>{t('acctNewButton')}</span>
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
          onRowClick={(acc) => {
            if (acc.role === 'root' && !isRoot) return;
            openEdit(acc);
          }}
          rowActions={buildRowActions}
          emptyTitle={t('accountsEmpty')}
          emptyDescription={t('acctEmptyDesc')}
          renderCard={(acc, actionsMenu) => {
            const isSelf = user?.id === acc.id;
            const lockedByRoot = acc.role === 'root' && !isRoot;
            return (
              <div
                onClick={() => {
                  if (!lockedByRoot) openEdit(acc);
                }}
                className={cn(
                  'glass-panel surface-solid flex h-full flex-col justify-between gap-3 p-4 transition-colors',
                  lockedByRoot ? 'cursor-default' : 'cursor-pointer hover:border-indigo-500/35'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate font-display text-xs font-medium text-slate-900 dark:text-slate-100">
                        {acc.displayName}
                      </h3>
                      {isSelf && (
                        <span className="text-[11px] font-normal text-indigo-600 dark:text-indigo-400">
                          · {t('accountsBadgeYou')}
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
                  {acc.mfaEnabled && <StatusBadge label={t('secBadgeMfa')} tone="info" />}
                  {acc.lockedUntil && new Date(acc.lockedUntil).getTime() > Date.now() && (
                    <StatusBadge label={t('secBadgeLocked')} tone="warning" dot />
                  )}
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
            loading: t('accountsLoading'),
          }}
        />
          </>
        )}
      </div>

      {/* CREATE / EDIT STANDALONE ACCOUNT SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('accountsEditTitle') : t('acctCreateTitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="md" onClick={() => setFormOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              size="md"
              disabled={submitting || !draftName.trim() || (!editing && !draftEmail.trim())}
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
              className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-60 dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('acctUsernameOptional')}
            </span>
            <AppInput
              type="text"
              value={draftUsername}
              onChange={(e) => setDraftUsername(e.target.value)}
              placeholder="nhanvien01"
              className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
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
              className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {editing ? t('acctResetPasswordLabel') : t('authFieldPassword')}
            </span>
            <AppPasswordInput
              value={draftPassword}
              onChange={(e) => setDraftPassword(e.target.value)}
              placeholder={t('acctPasswordPlaceholder')}
              className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('accountsColRole')}
            </span>
            <AppSelect
              value={draftRole}
              onChange={(e) => setDraftRole(e.target.value as ClientAccountRole)}
              className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            >
              {isRoot && <option value="root">{t('accountRoleRoot')}</option>}
              <option value="admin">{t('accountRoleAdmin')}</option>
              <option value="staff">{t('accountRoleStaff')}</option>
              <option value="customer">{t('accountRoleCustomer')}</option>
              <option value="supplier">{t('accountRoleSupplier')}</option>
            </AppSelect>
          </label>

          {draftRole === 'staff' && dbRoles.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('acctRbacRolesLabel')}
              </span>
              <div className="flex flex-wrap gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2">
                {dbRoles
                  .filter((r) => r.code.toLowerCase() !== 'admin' && r.code.toLowerCase() !== 'root')
                  .map((r) => {
                    const checked = draftRoleCodes.includes(r.code.toLowerCase());
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggleRoleCode(r.code)}
                        className={cn(
                          'rounded-md border px-2 py-1 text-[11px] font-normal transition-colors',
                          checked
                            ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                            : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] text-slate-600 hover:border-[var(--tm-hairline-strong)] dark:text-slate-300'
                        )}
                      >
                        {r.name}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('authFieldEntityCode')}
            </span>
            <AppInput
              type="text"
              value={draftEntityCode}
              onChange={(e) => setDraftEntityCode(e.target.value)}
              placeholder="NV-001 / KH-001 / NCC-001"
              className="mt-1.5 h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-xs uppercase text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={editing && user?.id === editing.id ? true : draftActive}
              disabled={Boolean(editing && user?.id === editing.id)}
              onChange={(e) => setDraftActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-60"
            />
            <span>{t('accountsStatusActive')}</span>
          </label>
        </div>
      </ResponsiveSlideover>

      <ResponsiveSlideover
        open={sessionsOpen}
        onClose={() => setSessionsOpen(false)}
        title={
          sessionsAccount
            ? `${t('accountsSessionsTitle')} · ${sessionsAccount.displayName}`
            : t('accountsSessionsTitle')
        }
        subtitle={
          sessionsAccount ? sessionsAccount.email : t('accountsSessionsSubtitle')
        }
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex items-center justify-between gap-2">
            {sessionsAccount && sessions.some((s) => s.status === 'active') ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                onClick={() =>
                  setRevokeTarget({
                    type: 'all',
                    accountId: sessionsAccount.id,
                    label: `${sessionsAccount.displayName} (${sessionsAccount.email})`,
                  })
                }
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('accountsForceLogoutAllBtn')}</span>
              </Button>
            ) : (
              <div />
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadSessions(sessionsAccount)}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', sessionsLoading && 'animate-spin')} />
              <span>{t('accountsReloadLabel')}</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {sessionsLoading ? (
            <div className="flex items-center justify-center py-10 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--tm-hairline-strong)] py-10 text-center">
              <MonitorSmartphone className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('accountsSessionsEmpty')}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {sessions.map((sess) => {
                const lockedByRoot = sess.role === 'root' && !isRoot;
                return (
                  <div
                    key={sess.id}
                    className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                            {sess.displayName}
                          </span>
                          <StatusBadge
                            label={
                              sess.status === 'active'
                                ? t('accountsSessionActive')
                                : sess.status === 'revoked'
                                  ? t('accountsSessionRevoked')
                                  : t('accountsSessionExpired')
                            }
                            tone={
                              sess.status === 'active'
                                ? 'success'
                                : sess.status === 'revoked'
                                  ? 'danger'
                                  : 'neutral'
                            }
                            dot
                          />
                          {sess.isCurrent && (
                            <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-600 dark:text-indigo-300">
                              {t('accountsSessionCurrent')}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {sess.email} {sess.ip ? `· ${sess.ip}` : ''}
                        </p>
                      </div>
                      {sess.status === 'active' && !lockedByRoot && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 shrink-0 text-rose-600 hover:text-rose-700 dark:text-rose-400"
                          onClick={() =>
                            setRevokeTarget({
                              type: 'single',
                              jti: sess.jti,
                              label: `${sess.email} (${sess.ip || sess.jti.slice(0, 8)})`,
                            })
                          }
                        >
                          <LogOut className="h-3 w-3" />
                          <span>{t('accountsRevokeSessionBtn')}</span>
                        </Button>
                      )}
                    </div>
                    {sess.userAgent && (
                      <p className="line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {sess.userAgent}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono tabular-nums text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(sess.createdAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
                      </span>
                      <span>
                        {t('accountsSessionExpires')}:{' '}
                        {new Date(sess.expiresAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
                      </span>
                      {sess.revokedBy && (
                        <span className="text-rose-500">
                          {t('accountsSessionRevokedBy')}: {sess.revokedBy}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={() => void handleConfirmRevoke()}
        title={t('accountsRevokeConfirmTitle')}
        message={
          revokeTarget?.type === 'all'
            ? t('accountsForceLogoutAllConfirm').replace('{target}', revokeTarget.label)
            : revokeTarget
              ? t('accountsRevokeSingleConfirm').replace('{target}', revokeTarget.label)
              : ''
        }
        confirmLabel={t('accountsRevokeSessionBtn')}
        danger
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title={t('actionDelete')}
        message={deleteTarget ? `${deleteTarget.displayName} (${deleteTarget.email})` : ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      <StageSecurityActionSlideover
        open={Boolean(stageTarget)}
        target={stageTarget?.account ?? null}
        actionType={stageTarget?.actionType ?? 'unlock_account'}
        onClose={() => setStageTarget(null)}
        onStaged={() => {
          setPendingApprovalsCount((c) => c + 1);
          setActiveTab('approvals');
        }}
        showToast={showToast}
      />
    </>
  );
}
