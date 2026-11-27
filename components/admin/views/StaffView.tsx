'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import { ChevronDown, Download, Edit3, Eye, FileJson, Filter, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { computeMonthlyPayroll, formatVnd, type StaffItem } from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface StaffViewProps {
  staff: StaffItem[];
  setStaff: React.Dispatch<React.SetStateAction<StaffItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function StaffView({ staff, setStaff, dbConnected, showToast }: StaffViewProps) {
  const { locale, t } = useI18n();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StaffItem['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailStaff, setDetailStaff] = useState<StaffItem | null>(null);

  // Create / Edit Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffItem | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftDept, setDraftDept] = useState('Kinh doanh');
  const [draftPos, setDraftPos] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftBaseSalary, setDraftBaseSalary] = useState<number>(12000000);
  const [draftAllowance, setDraftAllowance] = useState<number>(1000000);
  const [draftWorkDays, setDraftWorkDays] = useState<number>(26);
  const [draftStatus, setDraftStatus] = useState<StaffItem['status']>('active');
  const [draftJoinedAt, setDraftJoinedAt] = useState('25/11/2026');
  const [draftNote, setDraftNote] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StaffItem | null>(null);

  const statusMeta: Record<StaffItem['status'], { text: string; color: string }> = {
    active: { text: t('staffStatusActive'), color: 'text-emerald-600 dark:text-emerald-400' },
    on_leave: { text: t('staffStatusLeave'), color: 'text-amber-600 dark:text-amber-400' },
    inactive: { text: t('staffStatusInactive'), color: 'text-slate-400' },
  };

  const openCreate = () => {
    setEditing(null);
    setDraftName('');
    setDraftDept(locale === 'vi' ? 'Kinh doanh' : 'Sales');
    setDraftPos('');
    setDraftPhone('');
    setDraftEmail('');
    setDraftBaseSalary(12000000);
    setDraftAllowance(1000000);
    setDraftWorkDays(26);
    setDraftStatus('active');
    setDraftJoinedAt('25/11/2026');
    setDraftNote('');
    setFormOpen(true);
  };

  const openEdit = (item: StaffItem) => {
    setDetailStaff(null);
    setEditing(item);
    setDraftName(item.fullName);
    setDraftDept(item.department);
    setDraftPos(item.position);
    setDraftPhone(item.phone);
    setDraftEmail(item.email);
    setDraftBaseSalary(item.baseSalary);
    setDraftAllowance(item.allowance);
    setDraftWorkDays(item.workDays);
    setDraftStatus(item.status);
    setDraftJoinedAt(item.joinedAt);
    setDraftNote(item.note);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!draftName.trim() || !draftDept.trim() || !draftPos.trim()) return;
    const payload = {
      fullName: draftName.trim(),
      department: draftDept.trim(),
      position: draftPos.trim(),
      phone: draftPhone.trim(),
      email: draftEmail.trim(),
      baseSalary: Math.max(0, Math.round(draftBaseSalary)),
      allowance: Math.max(0, Math.round(draftAllowance)),
      workDays: Math.min(31, Math.max(0, Math.round(draftWorkDays))),
      status: draftStatus,
      joinedAt: draftJoinedAt.trim() || '25/11/2026',
      note: draftNote.trim(),
    };

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/staff/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setStaff((prev) => prev.map((s) => (s.id === editing.id ? data.item : s)));
              showToast(t('toastSavedStaff'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setStaff((prev) => prev.map((s) => (s.id === editing.id ? { ...s, ...payload } : s)));
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/staff', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setStaff((prev) => [data.item, ...prev]);
              showToast(t('toastSavedStaff'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setStaff((prev) => [
        {
          id: `stf-${Date.now()}`,
          staffCode: `NV-${String(Math.floor(100 + Math.random() * 900))}`,
          ...payload,
        },
        ...prev,
      ]);
    }
    showToast(t('toastSavedStaff'));
    setFormOpen(false);
  };

  const summary = useMemo(() => {
    let activeCount = 0;
    let onLeaveCount = 0;
    let monthlyPayroll = 0;
    for (const s of staff) {
      if (s.status === 'active') activeCount++;
      if (s.status === 'on_leave') onLeaveCount++;
      if (s.status !== 'inactive') {
        monthlyPayroll += computeMonthlyPayroll(s);
      }
    }
    return { activeCount, onLeaveCount, monthlyPayroll };
  }, [staff]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.staffCode.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.position.toLowerCase().includes(q)
      );
    });
  }, [staff, search, statusFilter]);

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-staff',
        label: t('actionCreateStaff'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'export-staff-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-payroll.csv',
            [
              t('colStaff'),
              t('colDepartment'),
              t('fieldPosition'),
              t('fieldBaseSalary'),
              t('fieldAllowance'),
              t('fieldWorkDays'),
              t('colEstPayroll'),
            ],
            filtered.map((s) => [
              s.fullName,
              s.department,
              s.position,
              s.baseSalary,
              s.allowance,
              s.workDays,
              computeMonthlyPayroll(s),
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-staff-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-payroll.json', {
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered.map((s) => ({
              ...s,
              estimatedMonthlyPayroll: computeMonthlyPayroll(s),
            })),
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, filtered]
  );

  const filterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'active', label: t('staffStatusActive'), onSelect: () => setStatusFilter('active') },
      { id: 'on_leave', label: t('staffStatusLeave'), onSelect: () => setStatusFilter('on_leave') },
      { id: 'inactive', label: t('staffStatusInactive'), onSelect: () => setStatusFilter('inactive') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const columns: GridColumn<StaffItem>[] = [
    {
      key: 'fullName',
      label: t('colStaff'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.fullName}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono text-[11px]">{item.staffCode}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{item.position}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'department',
      label: t('colDepartment'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">{item.department}</span>
      ),
    },
    {
      key: 'workDays',
      label: t('colWorkDays'),
      align: 'right',
      widthClass: 'w-24',
      render: (item) => (
        <span className="text-xs text-slate-700 dark:text-slate-200">{item.workDays}/26</span>
      ),
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-32',
      render: (item) => (
        <span className={cn('text-xs font-medium', statusMeta[item.status].color)}>
          {statusMeta[item.status].text}
        </span>
      ),
    },
    {
      key: 'payroll',
      label: t('colEstPayroll'),
      align: 'right',
      widthClass: 'w-36',
      render: (item) => (
        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          {formatVnd(computeMonthlyPayroll(item), locale)}
        </span>
      ),
    },
  ];

  const activeStatusLabel =
    statusFilter === 'all' ? t('filterAll') : statusMeta[statusFilter].text;

  return (
    <Page
      title={t('staffTitle')}
      subtitle={t('staffSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('staffSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <DropdownMenu
          actions={filterActions}
          align="left"
          sheetTitle={t('colStatus')}
          widthClass="w-44"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/85 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
            >
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {t('colStatus')}: {activeStatusLabel}
              </span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filtered.length} / {staff.length} {t('recordsCount')}
        </span>
      }
    >
      <div className="space-y-4">
        <BentoGrid>
          <BentoCard span={4} spanSm={3} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('staffActiveCount')}</p>
              <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {summary.activeCount} / {staff.length}
              </p>
            </div>
          </BentoCard>
          <BentoCard span={4} spanSm={3} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('staffOnLeaveCount')}
              </p>
              <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-amber-600 dark:text-amber-400">
                {summary.onLeaveCount}
              </p>
            </div>
          </BentoCard>
          <BentoCard span={4} spanSm={6} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('staffMonthlyPayroll')}
              </p>
              <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {formatVnd(summary.monthlyPayroll, locale)}
              </p>
            </div>
          </BentoCard>
        </BentoGrid>

        <GridList
          items={filtered}
          columns={columns}
          viewMode={viewMode}
          onRowClick={(item) => setDetailStaff(item)}
          rowActions={(item) => [
            {
              id: 'view',
              label: t('staffDetailTitle'),
              icon: Eye,
              onSelect: () => setDetailStaff(item),
            },
            {
              id: 'edit',
              label: t('actionEdit'),
              icon: Edit3,
              onSelect: () => openEdit(item),
            },
            {
              id: 'delete',
              label: t('deleteConfirmBtn'),
              icon: Trash2,
              tone: 'danger',
              onSelect: () => setDeleteTarget(item),
            },
          ]}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setDetailStaff(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {item.staffCode} · {item.department}
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.fullName}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {item.position}
                  </p>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                <span className={cn('font-medium', statusMeta[item.status].color)}>
                  {statusMeta[item.status].text}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(computeMonthlyPayroll(item), locale)}
                </span>
              </div>
            </article>
          )}
        />
      </div>

      {/* Staff Detail Slideover */}
      <ResponsiveSlideover
        open={Boolean(detailStaff)}
        onClose={() => setDetailStaff(null)}
        title={detailStaff?.fullName ?? ''}
        description={
          detailStaff
            ? `${detailStaff.staffCode} · ${detailStaff.department} · ${detailStaff.position}`
            : undefined
        }
        size="md"
        footer={
          detailStaff && (
            <button
              type="button"
              onClick={() => openEdit(detailStaff)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{t('actionEdit')}</span>
            </button>
          )
        }
      >
        {detailStaff && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('colWorkDays')}</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                  {detailStaff.workDays} / 26
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('colEstPayroll')}</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(computeMonthlyPayroll(detailStaff), locale)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 px-3.5 text-xs dark:divide-white/[0.06] dark:border-white/10">
              <div className="flex justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldBaseSalary')}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(detailStaff.baseSalary, locale)}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldAllowance')}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(detailStaff.allowance, locale)}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldPhone')}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {detailStaff.phone || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldEmail')}</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {detailStaff.email || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldJoinedAt')}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {detailStaff.joinedAt || '—'}
                </span>
              </div>
            </div>

            {detailStaff.note && (
              <p className="text-xs text-slate-500 dark:text-slate-400">{detailStaff.note}</p>
            )}
          </div>
        )}
      </ResponsiveSlideover>

      {/* Create / Edit Staff Slideover */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('editStaffTitle') : t('createStaffTitle')}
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
              disabled={!draftName.trim() || !draftDept.trim() || !draftPos.trim()}
              onClick={() => void handleSave()}
              className="min-h-[40px] rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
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
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldDepartment')}
              </span>
              <AppInput
                type="text"
                value={draftDept}
                onChange={(e) => setDraftDept(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldPosition')}
              </span>
              <AppInput
                type="text"
                value={draftPos}
                onChange={(e) => setDraftPos(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldBaseSalary')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftBaseSalary}
                onChange={(e) => setDraftBaseSalary(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldAllowance')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftAllowance}
                onChange={(e) => setDraftAllowance(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldWorkDays')}
              </span>
              <AppInput
                type="number"
                min={0}
                max={31}
                value={draftWorkDays}
                onChange={(e) => setDraftWorkDays(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldStatus')}
              </span>
              <AppSelect
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value as StaffItem['status'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="active">{t('staffStatusActive')}</option>
                <option value="on_leave">{t('staffStatusLeave')}</option>
                <option value="inactive">{t('staffStatusInactive')}</option>
              </AppSelect>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldPhone')}
              </span>
              <AppInput
                type="text"
                value={draftPhone}
                onChange={(e) => setDraftPhone(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldJoinedAt')}
              </span>
              <AppInput
                type="text"
                value={draftJoinedAt}
                onChange={(e) => setDraftJoinedAt(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldEmail')}
            </span>
            <AppInput
              type="email"
              value={draftEmail}
              onChange={(e) => setDraftEmail(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldOrderNote')}
            </span>
            <AppTextarea
              rows={2}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setStaff((prev) => prev.filter((s) => s.id !== id));
          if (dbConnected) {
            void apiFetch(`/api/staff/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          showToast(t('toastDeletedStaff'));
          setDeleteTarget(null);
        }}
        title={t('deleteStaffConfirmTitle')}
        message={deleteTarget?.fullName ?? ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
