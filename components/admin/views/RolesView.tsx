'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  FileJson,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { EmptyState } from '@/components/tm-ui/EmptyState';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RowActions } from '@/components/tm-ui/RowActions';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { PageAction } from '@/components/tm-ui/types';
import {
  PERMISSION_MODULES,
  type PermissionAction,
  type PermissionModuleKey,
  type RoleItem,
} from '../types';
import { AccountsPanel } from './AccountsPanel';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface RolesViewProps {
  roles: RoleItem[];
  setRoles: React.Dispatch<React.SetStateAction<RoleItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onRecordAudit?: (
    action: string,
    summary: string,
    targetCode?: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
}

const ALL_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'export'];

export function RolesView({
  roles,
  setRoles,
  dbConnected,
  showToast,
  onRecordAudit,
}: RolesViewProps) {
  const { locale, t } = useI18n();
  const { isRoot } = useAuth();
  const [activeTab, setActiveTab] = useState<'roles' | 'accounts'>('roles');
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id ?? '');
  const [dirty, setDirty] = useState(false);

  // Create / Edit Role Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RoleItem | null>(null);
  const [draftCode, setDraftCode] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftMembers, setDraftMembers] = useState<number>(1);
  const [deleteTarget, setDeleteTarget] = useState<RoleItem | null>(null);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  const moduleLabels: Record<PermissionModuleKey, string> = {
    orders: t('rolesModOrders'),
    shipping: t('rolesModShipping'),
    pos: t('rolesModPos'),
    products: t('rolesModProducts'),
    inventory: t('rolesModInventory'),
    customers: t('rolesModCustomers'),
    promotions: t('rolesModPromotions'),
    purchasing: t('rolesModPurchasing'),
    finance: t('rolesModFinance'),
    staff: t('rolesModStaff'),
    content: t('rolesModContent'),
    data: t('rolesModData'),
    settings: t('rolesModSettings'),
  };

  const actionLabels: Record<PermissionAction, string> = {
    view: t('rolesPermView'),
    create: t('rolesPermCreate'),
    edit: t('rolesPermEdit'),
    delete: t('rolesPermDelete'),
    export: t('rolesPermExport'),
  };

  const togglePermission = (mod: PermissionModuleKey, action: PermissionAction) => {
    if (!selectedRole || selectedRole.isSystem) return;
    if (action === 'delete' && selectedRole.code !== 'root') return;
    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== selectedRole.id) return r;
        const curr = new Set(r.permissions[mod] ?? []);
        if (curr.has(action)) {
          curr.delete(action);
        } else {
          curr.add(action);
          if (action !== 'view') curr.add('view');
        }
        return {
          ...r,
          permissions: {
            ...r.permissions,
            [mod]: ALL_ACTIONS.filter((a) => curr.has(a)),
          },
        };
      })
    );
    setDirty(true);
  };

  const toggleModuleAll = (mod: PermissionModuleKey) => {
    if (!selectedRole || selectedRole.isSystem) return;
    const assignableActions: PermissionAction[] =
      selectedRole.code === 'root'
        ? [...ALL_ACTIONS]
        : ALL_ACTIONS.filter((a) => a !== 'delete');
    const currentAssignable = (selectedRole.permissions[mod] ?? []).filter((a) =>
      assignableActions.includes(a)
    );
    const nextActions =
      currentAssignable.length === assignableActions.length ? [] : [...assignableActions];
    setRoles((prev) =>
      prev.map((r) =>
        r.id === selectedRole.id
          ? { ...r, permissions: { ...r.permissions, [mod]: nextActions } }
          : r
      )
    );
    setDirty(true);
  };

  const handleSaveMatrix = async () => {
    if (!selectedRole) return;
    if (dbConnected) {
      try {
        await apiFetch(`/api/roles/${encodeURIComponent(selectedRole.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ permissions: selectedRole.permissions }),
        });
      } catch {
        // Ignore network error
      }
    }
    setDirty(false);
    onRecordAudit?.(
      t('rolesSaveMatrix'),
      `${selectedRole.name} (${selectedRole.code})`,
      selectedRole.code,
      'critical'
    );
    showToast(t('toastSavedRole'));
  };

  const openCreate = () => {
    setEditing(null);
    setDraftCode('');
    setDraftName('');
    setDraftDesc('');
    setDraftMembers(1);
    setFormOpen(true);
  };

  const openEdit = (role: RoleItem) => {
    setEditing(role);
    setDraftCode(role.code);
    setDraftName(role.name);
    setDraftDesc(role.description);
    setDraftMembers(role.memberCount);
    setFormOpen(true);
  };

  const handleSaveRoleInfo = async () => {
    const code = draftCode.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const name = draftName.trim();
    if (!code || !name) return;

    if (editing) {
      const payload = {
        name,
        description: draftDesc.trim(),
        memberCount: Math.max(0, draftMembers),
      };
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/roles/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setRoles((prev) => prev.map((r) => (r.id === editing.id ? data.item : r)));
              onRecordAudit?.(t('rolesEditTitle'), `${name} (${code})`, code, 'warning');
              showToast(t('toastSavedRole'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      setRoles((prev) =>
        prev.map((r) => (r.id === editing.id ? { ...r, ...payload } : r))
      );
      onRecordAudit?.(t('rolesEditTitle'), `${name} (${code})`, code, 'warning');
      showToast(t('toastSavedRole'));
    } else {
      const defaultPerms: Record<string, PermissionAction[]> = Object.fromEntries(
        PERMISSION_MODULES.map((m) => [m, ['view']])
      );
      const payload = {
        code,
        name,
        description: draftDesc.trim(),
        isSystem: false,
        memberCount: Math.max(0, draftMembers),
        permissions: defaultPerms,
      };
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/roles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setRoles((prev) => [...prev, data.item]);
              setSelectedRoleId(data.item.id);
              onRecordAudit?.(t('rolesCreateTitle'), `${name} (${code})`, code, 'critical');
              showToast(t('toastSavedRole'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      const created: RoleItem = {
        id: `role-${Date.now()}`,
        ...payload,
      };
      setRoles((prev) => [...prev, created]);
      setSelectedRoleId(created.id);
      onRecordAudit?.(t('rolesCreateTitle'), `${name} (${code})`, code, 'critical');
      showToast(t('toastSavedRole'));
    }
    setFormOpen(false);
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-role',
        label: t('rolesActionCreate'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'save-matrix',
        label: t('rolesSaveMatrix'),
        icon: Save,
        primary: true,
        tone: 'neutral',
        disabled: !dirty || Boolean(selectedRole?.isSystem),
        onSelect: () => void handleSaveMatrix(),
      },
      {
        id: 'export-roles-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-roles-permissions.json', {
            exportedAt: new Date().toISOString(),
            total: roles.length,
            items: roles,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, dirty, selectedRole, roles]
  );

  return (
    <Page
      title={t('rolesTitle')}
      subtitle={t('rolesSubtitle')}
      actions={activeTab === 'roles' ? pageActions : []}
    >
      {/* Segmented Switch: Role Matrix vs System Accounts */}
      <div className="mb-4 inline-flex rounded-xl border border-slate-200/90 bg-white/80 p-1 dark:border-white/10 dark:bg-white/[0.03]">
        <button
          type="button"
          onClick={() => setActiveTab('roles')}
          className={cn(
            'whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors',
            activeTab === 'roles'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          )}
        >
          {t('accountsTabRoles')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={cn(
            'whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors',
            activeTab === 'accounts'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          )}
        >
          {t('accountsTabUsers')}
        </button>
      </div>

      {activeTab === 'accounts' ? (
        <AccountsPanel showToast={showToast} onRecordAudit={onRecordAudit} />
      ) : (
        <BentoGrid>
        {/* Left: Roles List */}
        <BentoCard span={4} spanSm={6} solid flush>
          {roles.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={ShieldCheck}
                title={t('rolesTitle')}
                description={t('rolesSubtitle')}
                actionLabel={t('rolesActionCreate')}
                actionIcon={Plus}
                onAction={openCreate}
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {roles.map((role) => {
                const active = selectedRole?.id === role.id;
                const roleActions: PageAction[] = [
                  {
                    id: 'edit',
                    label: t('actionEdit'),
                    icon: Edit3,
                    onSelect: () => openEdit(role),
                  },
                  ...(isRoot
                    ? [
                        {
                          id: 'delete',
                          label: t('actionDelete'),
                          icon: Trash2,
                          tone: 'danger' as const,
                          disabled: role.isSystem,
                          onSelect: () => setDeleteTarget(role),
                        },
                      ]
                    : []),
                ];

                return (
                  <div
                    key={role.id}
                    className={cn(
                      'flex items-start justify-between gap-2 p-4 transition-colors',
                      active
                        ? 'bg-indigo-600/[0.07] dark:bg-indigo-500/[0.12]'
                        : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.02]'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoleId(role.id);
                        setDirty(false);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <ShieldCheck
                          className={cn(
                            'h-4 w-4 shrink-0',
                            active
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : 'text-slate-400'
                          )}
                        />
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {role.name}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {role.description}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-slate-400">
                        <span>{role.memberCount} {t('rolesMembersUnit')}</span>
                        {role.isSystem && (
                          <StatusBadge label={t('rolesSystemBadge')} tone="accent" />
                        )}
                      </div>
                    </button>
                    <RowActions
                      actions={roleActions}
                      label={t('recordActions')}
                      sheetTitle={role.name}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </BentoCard>

        {/* Right: Granular Permission Matrix */}
        <BentoCard
          span={8}
          spanSm={6}
          solid
          flush
          title={
            selectedRole
              ? `${t('rolesPermMatrixTitle')} · ${selectedRole.name}`
              : t('rolesPermMatrixTitle')
          }
          subtitle={t('rolesPermMatrixSubtitle')}
        >
          {selectedRole && (
            <div className="overflow-x-auto">
              <div className="border-b border-amber-500/20 bg-amber-500/8 px-4 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                {t('rootOnlyDeleteHint')}
              </div>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-slate-400">
                    <th className="sticky left-0 z-10 border-r border-[var(--tm-hairline)] bg-slate-50 px-4 py-2.5 font-medium dark:bg-[#141822]">
                      {t('auditColModule')}
                    </th>
                    {ALL_ACTIONS.map((act) => (
                      <th key={act} className="w-20 px-2 py-2.5 text-center font-medium">
                        {actionLabels[act]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {PERMISSION_MODULES.map((mod) => {
                    const granted = selectedRole.permissions[mod] ?? [];
                    const allChecked = granted.length === ALL_ACTIONS.length;
                    return (
                      <tr
                        key={mod}
                        className="group h-12 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                      >
                        <td className="sticky left-0 z-10 border-r border-[var(--tm-hairline)] bg-white px-4 py-2.5 transition-colors group-hover:bg-slate-50 dark:bg-[#0e1118] dark:group-hover:bg-[#141822]">
                          <button
                            type="button"
                            disabled={selectedRole.isSystem}
                            onClick={() => toggleModuleAll(mod)}
                            className="text-left font-medium text-slate-800 hover:text-indigo-600 disabled:cursor-default disabled:hover:text-slate-800 dark:text-slate-200 dark:hover:text-indigo-400 dark:disabled:hover:text-slate-200"
                          >
                            {moduleLabels[mod]}
                            <span className="ml-2 font-mono text-[10px] font-normal text-slate-400">
                              {allChecked ? '✓' : `${granted.length}/${ALL_ACTIONS.length}`}
                            </span>
                          </button>
                        </td>
                        {ALL_ACTIONS.map((act) => {
                          const isDeleteLocked =
                            act === 'delete' && selectedRole.code !== 'root';
                          const has = isDeleteLocked ? false : granted.includes(act);
                          return (
                            <td key={act} className="px-2 py-2.5 text-center">
                              <button
                                type="button"
                                disabled={selectedRole.isSystem || isDeleteLocked}
                                title={isDeleteLocked ? t('rootOnlyDeleteHint') : undefined}
                                onClick={() => togglePermission(mod, act)}
                                aria-pressed={has}
                                aria-label={`${moduleLabels[mod]} - ${actionLabels[act]}`}
                                className={cn(
                                  'inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors disabled:opacity-45',
                                  has
                                    ? 'border-indigo-500 bg-indigo-600 text-white'
                                    : 'border-slate-200 bg-white text-transparent hover:border-slate-300 dark:border-white/12 dark:bg-white/[0.03]'
                                )}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </BentoCard>
      </BentoGrid>
      )}

      {/* CREATE / EDIT ROLE SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('rolesEditTitle') : t('rolesCreateTitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!draftCode.trim() || !draftName.trim()}
              onClick={() => void handleSaveRoleInfo()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('rolesFieldCode')}
            </span>
            <AppInput
              type="text"
              disabled={Boolean(editing)}
              value={draftCode}
              onChange={(e) => setDraftCode(e.target.value)}
              placeholder="warehouse_staff"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-60 dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('rolesFieldName')}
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
              {t('rolesFieldMembers')}
            </span>
            <AppInput
              type="number"
              min={0}
              value={draftMembers}
              onChange={(e) => setDraftMembers(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('rolesFieldDesc')}
            </span>
            <AppTextarea
              rows={3}
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const targetId = deleteTarget.id;
          setRoles((prev) => {
            const next = prev.filter((r) => r.id !== targetId);
            if (selectedRoleId === targetId) {
              setSelectedRoleId(next[0]?.id ?? '');
            }
            return next;
          });
          if (dbConnected) {
            void apiFetch(`/api/roles/${encodeURIComponent(targetId)}`, {
              method: 'DELETE',
            });
          }
          onRecordAudit?.(
            t('actionDelete'),
            `${deleteTarget.name} (${deleteTarget.code})`,
            deleteTarget.code,
            'critical'
          );
          showToast(t('toastDeletedRole'));
          setDeleteTarget(null);
        }}
        title={t('actionDelete')}
        message={deleteTarget ? deleteTarget.name : ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
