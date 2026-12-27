'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  Lock,
  Plus,
  ReceiptText,
  RefreshCw,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { useServerPaginatedResource } from '@/components/admin/useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '@/components/admin/useSearchAutocomplete';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import {
  computeMonthlyPayroll,
  formatVnd,
  type AttendanceItem,
  type FinanceTxItem,
  type PayrollItem,
  type StaffAllowanceItem,
  type StaffItem,
  type WarehouseItem,
} from '../types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface StaffViewProps {
  staff: StaffItem[];
  setStaff: React.Dispatch<React.SetStateAction<StaffItem[]>>;
  warehouses?: WarehouseItem[];
  setTransactions?: React.Dispatch<React.SetStateAction<FinanceTxItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function StaffView({
  staff,
  setStaff: setParentStaff,
  warehouses = [],
  setTransactions,
  dbConnected,
  showToast,
}: StaffViewProps) {
  const { locale, t } = useI18n();
  const { isRoot } = useAuth();
  const [subTab, setSubTab] = useState<'profiles' | 'attendance' | 'payroll'>('profiles');
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
  } = useDeferredSearch('');
  const [statusFilter, setStatusFilter] = useState<'all' | StaffItem['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailStaff, setDetailStaff] = useState<StaffItem | null>(null);

  const staffFilters = useMemo(
    () => ({
      status: statusFilter !== 'all' ? statusFilter : undefined,
    }),
    [statusFilter]
  );

  const paginatedStaff = useServerPaginatedResource<StaffItem>({
    endpoint: '/api/staff',
    enabled: dbConnected && subTab === 'profiles',
    fallbackItems: staff,
    query: submittedSearch,
    debounceMs: 0,
    filters: staffFilters,
    defaultLimit: 50,
    accumulate: true,
  });

  const staffAutocomplete = useSearchAutocomplete<StaffItem>({
    endpoint: '/api/staff',
    enabled: dbConnected && subTab === 'profiles',
    query: search,
    submittedQuery: submittedSearch,
    filters: staffFilters,
    limit: 8,
  });

  const setPaginatedStaffItems = paginatedStaff.setItems;
  const setStaff = useCallback<React.Dispatch<React.SetStateAction<StaffItem[]>>>(
    (updater) => {
      setParentStaff(updater);
      setPaginatedStaffItems(updater);
    },
    [setParentStaff, setPaginatedStaffItems]
  );

  // Create / Edit Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffItem | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftDept, setDraftDept] = useState('Kinh doanh');
  const [draftPos, setDraftPos] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftHubUserId, setDraftHubUserId] = useState('');
  const [draftWorkStatus, setDraftWorkStatus] = useState<'probation' | 'official' | 'resigned'>('official');
  const [draftJobDesc, setDraftJobDesc] = useState('');
  const [draftBaseSalary, setDraftBaseSalary] = useState<number>(12000000);
  const [draftAllowance, setDraftAllowance] = useState<number>(1000000);
  const [draftAllowances, setDraftAllowances] = useState<StaffAllowanceItem[]>([]);
  const [draftWorkDays, setDraftWorkDays] = useState<number>(26);
  const [draftStatus, setDraftStatus] = useState<StaffItem['status']>('active');
  const [draftJoinedAt, setDraftJoinedAt] = useState('25/11/2026');
  const [draftNote, setDraftNote] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StaffItem | null>(null);

  // Attendance state
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [attDate, setAttDate] = useState(todayIso);
  const [attendances, setAttendances] = useState<AttendanceItem[]>([]);
  const [attLoading, setAttLoading] = useState(false);
  const [attStaffId, setAttStaffId] = useState('');
  const [attShift, setAttShift] = useState<'full' | 'morning' | 'afternoon'>('full');
  const [attStatus, setAttStatus] = useState<AttendanceItem['status']>('present');
  const [attWarehouseId, setAttWarehouseId] = useState('');
  const [attNote, setAttNote] = useState('');

  // Payroll state
  const nowDate = useMemo(() => new Date(), []);
  const [prMonth, setPrMonth] = useState<number>(nowDate.getMonth() + 1);
  const [prYear, setPrYear] = useState<number>(nowDate.getFullYear());
  const [prStdDays, setPrStdDays] = useState<number>(26);
  const [payrolls, setPayrolls] = useState<PayrollItem[]>([]);
  const [prLoading, setPrLoading] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<PayrollItem | null>(null);
  const [adjBonus, setAdjBonus] = useState<number>(0);
  const [adjDeduction, setAdjDeduction] = useState<number>(0);
  const [adjNote, setAdjNote] = useState('');
  const [payTarget, setPayTarget] = useState<PayrollItem | null>(null);
  const [deletePayrollTarget, setDeletePayrollTarget] = useState<PayrollItem | null>(null);

  const loadAttendances = useCallback(async () => {
    setAttLoading(true);
    try {
      const res = await apiFetch(`/api/hr/attendances?date=${encodeURIComponent(attDate)}`);
      if (res.ok) {
        const data = await res.json();
        setAttendances(Array.isArray(data.items) ? data.items : []);
      }
    } finally {
      setAttLoading(false);
    }
  }, [attDate]);

  const loadPayrolls = useCallback(async () => {
    setPrLoading(true);
    try {
      const res = await apiFetch(`/api/hr/payrolls?month=${prMonth}&year=${prYear}`);
      if (res.ok) {
        const data = await res.json();
        setPayrolls(Array.isArray(data.items) ? data.items : []);
      }
    } finally {
      setPrLoading(false);
    }
  }, [prMonth, prYear]);

  useEffect(() => {
    if (subTab !== 'attendance') return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await apiFetch(`/api/hr/attendances?date=${encodeURIComponent(attDate)}`);
        if (!cancelled && res.ok) {
          const data = await res.json();
          setAttendances(Array.isArray(data.items) ? data.items : []);
        }
      } finally {
        if (!cancelled) setAttLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [subTab, attDate]);

  useEffect(() => {
    if (subTab !== 'payroll') return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await apiFetch(`/api/hr/payrolls?month=${prMonth}&year=${prYear}`);
        if (!cancelled && res.ok) {
          const data = await res.json();
          setPayrolls(Array.isArray(data.items) ? data.items : []);
        }
      } finally {
        if (!cancelled) setPrLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [subTab, prMonth, prYear]);

  const handleSaveAttendance = async () => {
    const targetStaffId = attStaffId || staff[0]?.id || '';
    if (!targetStaffId) return;
    const wh = warehouses.find((w) => w.id === attWarehouseId);
    const res = await apiFetch('/api/hr/attendances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        staffId: targetStaffId,
        date: attDate,
        shift: attShift,
        status: attStatus,
        warehouseId: wh?.id ?? '',
        warehouseName: wh?.name ?? '',
        note: attNote.trim(),
      }),
    });
    if (res.ok) {
      setAttNote('');
      showToast(t('toastSavedAttendance'));
      void loadAttendances();
    }
  };

  const handleGeneratePayroll = async () => {
    setPrLoading(true);
    try {
      const res = await apiFetch('/api/hr/payrolls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: prMonth, year: prYear, standardWorkDays: prStdDays }),
      });
      if (res.ok) {
        const data = await res.json();
        setPayrolls(Array.isArray(data.items) ? data.items : []);
        showToast(t('toastGeneratedPayroll'));
      }
    } finally {
      setPrLoading(false);
    }
  };

  const handleSaveAdjustment = async () => {
    if (!adjustTarget) return;
    const res = await apiFetch(`/api/hr/payrolls/${adjustTarget.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bonus: Math.max(0, Math.round(adjBonus)),
        deduction: Math.max(0, Math.round(adjDeduction)),
        note: adjNote.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.item) {
        setPayrolls((prev) => prev.map((p) => (p.id === data.item.id ? data.item : p)));
      }
      setAdjustTarget(null);
      showToast(t('toastUpdatedPayroll'));
    }
  };

  const handleTransitionPayroll = async (item: PayrollItem, status: 'draft' | 'locked' | 'paid') => {
    const res = await apiFetch(`/api/hr/payrolls/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.item) {
        setPayrolls((prev) => prev.map((p) => (p.id === data.item.id ? data.item : p)));
      }
      if (data.financeTransaction && setTransactions) {
        setTransactions((prev) => [data.financeTransaction, ...prev]);
      }
      showToast(status === 'paid' ? t('toastPaidPayroll') : t('toastUpdatedPayroll'));
    }
  };

  const handleDeletePayroll = async () => {
    if (!deletePayrollTarget) return;
    const res = await apiFetch(`/api/hr/payrolls/${deletePayrollTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setPayrolls((prev) => prev.filter((p) => p.id !== deletePayrollTarget.id));
      setDeletePayrollTarget(null);
      showToast(t('toastDeletedPayroll'));
    }
  };

  const statusMeta: Record<StaffItem['status'], { text: string; color: string }> = {
    active: { text: t('staffStatusActive'), color: 'text-emerald-600 dark:text-emerald-400' },
    on_leave: { text: t('staffStatusLeave'), color: 'text-amber-600 dark:text-amber-400' },
    inactive: { text: t('staffStatusInactive'), color: 'text-slate-400' },
  };

  const openCreate = () => {
    setEditing(null);
    setDraftName('');
    setDraftDept(t('staffDefaultDept'));
    setDraftPos('');
    setDraftPhone('');
    setDraftEmail('');
    setDraftHubUserId('');
    setDraftWorkStatus('official');
    setDraftJobDesc('');
    setDraftBaseSalary(12000000);
    setDraftAllowance(1000000);
    setDraftAllowances([]);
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
    setDraftHubUserId(item.hubUserId ?? '');
    setDraftWorkStatus(item.workStatus ?? 'official');
    setDraftJobDesc(item.jobDescription ?? '');
    setDraftBaseSalary(item.baseSalary);
    setDraftAllowance(item.allowance);
    setDraftAllowances(Array.isArray(item.allowances) ? item.allowances : []);
    setDraftWorkDays(item.workDays);
    setDraftStatus(item.status);
    setDraftJoinedAt(item.joinedAt);
    setDraftNote(item.note);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!draftName.trim() || !draftDept.trim() || !draftPos.trim()) return;
    const cleanedAllowances = draftAllowances
      .filter((a) => a.title.trim())
      .map((a) => ({ title: a.title.trim(), amount: Math.max(0, Math.round(a.amount)) }));
    const effectiveAllowance =
      cleanedAllowances.length > 0
        ? cleanedAllowances.reduce((s, a) => s + a.amount, 0)
        : Math.max(0, Math.round(draftAllowance));
    const payload = {
      fullName: draftName.trim(),
      department: draftDept.trim(),
      position: draftPos.trim(),
      phone: draftPhone.trim(),
      email: draftEmail.trim(),
      hubUserId: draftHubUserId.trim(),
      workStatus: draftWorkStatus,
      jobDescription: draftJobDesc.trim(),
      baseSalary: Math.max(0, Math.round(draftBaseSalary)),
      allowance: effectiveAllowance,
      allowances: cleanedAllowances,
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
    if (dbConnected && subTab === 'profiles') return paginatedStaff.items;
    return staff.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      return matchesSearch(search, s.fullName, s.staffCode, s.department, s.position);
    });
  }, [dbConnected, subTab, paginatedStaff.items, staff, search, statusFilter]);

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
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected && subTab === 'profiles' ? staffAutocomplete.loading : false}
      searchSuggestions={
        subTab === 'profiles'
          ? (dbConnected ? staffAutocomplete.items : filtered).slice(0, 8).map((s) => ({
              id: s.id,
              label: s.fullName,
              sublabel: [s.staffCode, s.department].filter(Boolean).join(' · '),
              value: s.fullName,
              meta: s.position || undefined,
            }))
          : undefined
      }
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
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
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
          {filtered.length} /{' '}
          {dbConnected && subTab === 'profiles' ? paginatedStaff.total : staff.length}{' '}
          {t('recordsCount')}
        </span>
      }
      fill={subTab === 'profiles'}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--tm-hairline)] pb-2">
          <Button
            type="button"
            size="sm"
            variant={subTab === 'profiles' ? 'default' : 'ghost'}
            onClick={() => setSubTab('profiles')}
            className="gap-1.5"
          >
            <Users className="h-3.5 w-3.5" />
            {t('hrTabProfiles')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={subTab === 'attendance' ? 'default' : 'ghost'}
            onClick={() => setSubTab('attendance')}
            className="gap-1.5"
          >
            <CalendarCheck2 className="h-3.5 w-3.5" />
            {t('hrTabAttendance')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={subTab === 'payroll' ? 'default' : 'ghost'}
            onClick={() => setSubTab('payroll')}
            className="gap-1.5"
          >
            <ReceiptText className="h-3.5 w-3.5" />
            {t('hrTabPayroll')}
          </Button>
        </div>

        {subTab === 'attendance' && (
          <div className="space-y-4">
            <BentoGrid>
              <BentoCard span={12} spanSm={6} title={t('hrTabAttendance')} bodyClassName="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                  <label className="block">
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {t('hrAttendanceDate')}
                    </span>
                    <AppInput
                      type="date"
                      value={attDate}
                      onChange={(e) => setAttDate(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-slate-600 dark:text-slate-300">{t('colStaff')}</span>
                    <AppSelect
                      value={attStaffId || staff[0]?.id || ''}
                      onValueChange={setAttStaffId}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    >
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.staffCode} · {s.fullName}
                        </option>
                      ))}
                    </AppSelect>
                  </label>
                  <label className="block">
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {t('hrAttendanceShift')}
                    </span>
                    <AppSelect
                      value={attShift}
                      onValueChange={(v) => setAttShift(v as 'full' | 'morning' | 'afternoon')}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    >
                      <option value="full">{t('hrShiftFull')}</option>
                      <option value="morning">{t('hrShiftMorning')}</option>
                      <option value="afternoon">{t('hrShiftAfternoon')}</option>
                    </AppSelect>
                  </label>
                  <label className="block">
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {t('hrAttendanceStatus')}
                    </span>
                    <AppSelect
                      value={attStatus}
                      onValueChange={(v) => setAttStatus(v as AttendanceItem['status'])}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    >
                      <option value="present">{t('hrAttPresent')}</option>
                      <option value="late">{t('hrAttLate')}</option>
                      <option value="half_day">{t('hrAttHalfDay')}</option>
                      <option value="leave_paid">{t('hrAttLeavePaid')}</option>
                      <option value="leave_unpaid">{t('hrAttLeaveUnpaid')}</option>
                      <option value="absent">{t('hrAttAbsent')}</option>
                    </AppSelect>
                  </label>
                  <label className="block">
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {t('hrAttendanceBranch')}
                    </span>
                    <AppSelect
                      value={attWarehouseId}
                      onValueChange={setAttWarehouseId}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    >
                      <option value="">—</option>
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </AppSelect>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <AppInput
                    value={attNote}
                    onChange={(e) => setAttNote(e.target.value)}
                    placeholder={t('fieldOrderNote')}
                    className="h-8 max-w-sm rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                  <Button type="button" size="sm" onClick={() => void handleSaveAttendance()}>
                    {t('hrAttendanceSave')}
                  </Button>
                </div>
              </BentoCard>
            </BentoGrid>

            <BentoCard span={12} spanSm={6} bodyClassName="space-y-2">
              {attLoading ? (
                <p className="text-xs text-slate-500">{t('loading')}</p>
              ) : attendances.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('hrAttendanceEmpty')}
                </p>
              ) : (
                attendances.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-[var(--tm-hairline)] p-2.5 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {a.staffName}{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          ({a.staffCode})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {a.date} · {a.shift} · {a.warehouseName || a.department}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                        {a.workUnits} {t('hrAttendanceWorkUnits')}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">{a.status}</span>
                    </div>
                  </div>
                ))
              )}
            </BentoCard>
          </div>
        )}

        {subTab === 'payroll' && (
          <div className="space-y-4">
            <BentoCard span={12} spanSm={6} bodyClassName="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className="block">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t('hrPayrollMonth')}
                  </span>
                  <AppInput
                    type="number"
                    min={1}
                    max={12}
                    value={prMonth}
                    onChange={(e) => setPrMonth(Math.min(12, Math.max(1, Number(e.target.value) || 1)))}
                    className="mt-1 h-8 w-20 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t('hrPayrollYear')}
                  </span>
                  <AppInput
                    type="number"
                    min={2020}
                    max={2100}
                    value={prYear}
                    onChange={(e) => setPrYear(Number(e.target.value) || nowDate.getFullYear())}
                    className="mt-1 h-8 w-24 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t('hrPayrollStdDays')}
                  </span>
                  <AppInput
                    type="number"
                    min={1}
                    max={31}
                    value={prStdDays}
                    onChange={(e) => setPrStdDays(Number(e.target.value) || 26)}
                    className="mt-1 h-8 w-20 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleGeneratePayroll()}
                disabled={prLoading}
                className="gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('hrPayrollGenerate')}
              </Button>
            </BentoCard>

            <BentoCard span={12} spanSm={6} bodyClassName="space-y-2.5">
              {prLoading ? (
                <p className="text-xs text-slate-500">{t('loading')}</p>
              ) : payrolls.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('hrPayrollEmpty')}</p>
              ) : (
                payrolls.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--tm-hairline)] p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {p.staffName}{' '}
                        <span className="font-mono text-[11px] text-slate-500">({p.code})</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {p.actualWorkDays}/{p.standardWorkDays}d · {t('fieldAllowance')}:{' '}
                        {formatVnd(p.allowancesTotal, locale)} · +{formatVnd(p.bonus, locale)} / -
                        {formatVnd(p.deduction, locale)}
                        {p.financeTxCode ? ` · ${p.financeTxCode}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                        {formatVnd(p.netSalary, locale)}
                      </span>
                      <span
                        className={cn(
                          'rounded px-2 py-0.5 text-[11px]',
                          p.status === 'paid'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : p.status === 'locked'
                              ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                              : 'bg-slate-500/10 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        {p.status === 'paid'
                          ? t('hrPayrollStatusPaid')
                          : p.status === 'locked'
                            ? t('hrPayrollStatusLocked')
                            : t('hrPayrollStatusDraft')}
                      </span>
                      {p.status === 'draft' && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAdjustTarget(p);
                              setAdjBonus(p.bonus);
                              setAdjDeduction(p.deduction);
                              setAdjNote(p.note);
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleTransitionPayroll(p, 'locked')}
                            title={t('hrPayrollLockAction')}
                          >
                            <Lock className="h-3.5 w-3.5" />
                          </Button>
                          {isRoot && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-rose-500"
                              onClick={() => setDeletePayrollTarget(p)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                      {p.status === 'locked' && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleTransitionPayroll(p, 'draft')}
                            title={t('hrPayrollUnlockAction')}
                          >
                            <Unlock className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setPayTarget(p)}
                            className="gap-1"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t('hrPayrollPayAction')}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </BentoCard>
          </div>
        )}

        {subTab === 'profiles' && (
        <>
        <BentoGrid className="shrink-0">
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
          loading={paginatedStaff.loading && filtered.length === 0}
          scrollable
          hasMore={dbConnected && paginatedStaff.hasMore}
          loadingMore={paginatedStaff.loadingMore}
          onLoadMore={paginatedStaff.loadMore}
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
        </>
        )}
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
              className="btn-glass-primary min-h-[40px] gap-1.5 px-4"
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
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!draftName.trim() || !draftDept.trim() || !draftPos.trim()}
              onClick={() => void handleSave()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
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
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('hrFieldWorkStatus')}
              </span>
              <AppSelect
                value={draftWorkStatus}
                onChange={(e) =>
                  setDraftWorkStatus(e.target.value as 'probation' | 'official' | 'resigned')
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="official">{t('hrWorkOfficial')}</option>
                <option value="probation">{t('hrWorkProbation')}</option>
                <option value="resigned">{t('hrWorkResigned')}</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldHubUserId')}
              </span>
              <AppInput
                type="text"
                value={draftHubUserId}
                onChange={(e) => setDraftHubUserId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
          <div className="space-y-2 rounded-lg border border-[var(--tm-hairline)] p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('hrFieldAllowancesList')}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setDraftAllowances((prev) => [...prev, { title: '', amount: 500000 }])
                }
              >
                <Plus className="mr-1 h-3 w-3" />
                {t('hrAddAllowance')}
              </Button>
            </div>
            {draftAllowances.map((al, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <AppInput
                  value={al.title}
                  placeholder={t('hrAllowanceTitle')}
                  onChange={(e) =>
                    setDraftAllowances((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                    )
                  }
                  className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs dark:border-white/10 dark:bg-[#0d1017]"
                />
                <AppInput
                  type="number"
                  min={0}
                  value={al.amount}
                  onChange={(e) =>
                    setDraftAllowances((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, amount: Number(e.target.value) || 0 } : x
                      )
                    )
                  }
                  className="h-8 w-28 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs dark:border-white/10 dark:bg-[#0d1017]"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0 text-rose-500"
                  onClick={() =>
                    setDraftAllowances((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('hrFieldJobDesc')}
            </span>
            <AppTextarea
              rows={2}
              value={draftJobDesc}
              onChange={(e) => setDraftJobDesc(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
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

      {/* Adjust Payroll Bonus & Deduction Modal */}
      <ResponsiveModal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={t('hrPayrollAdjustTitle')}
        description={adjustTarget ? `${adjustTarget.staffName} (${adjustTarget.code})` : undefined}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setAdjustTarget(null)}>
              {t('cancel')}
            </Button>
            <Button type="button" size="sm" onClick={() => void handleSaveAdjustment()}>
              {t('save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">{t('hrPayrollBonus')}</span>
            <AppInput
              type="number"
              min={0}
              value={adjBonus}
              onChange={(e) => setAdjBonus(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs dark:border-white/10 dark:bg-[#0d1017]"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('hrPayrollDeduction')}
            </span>
            <AppInput
              type="number"
              min={0}
              value={adjDeduction}
              onChange={(e) => setAdjDeduction(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs dark:border-white/10 dark:bg-[#0d1017]"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">{t('fieldOrderNote')}</span>
            <AppTextarea
              rows={2}
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-white/10 dark:bg-[#0d1017]"
            />
          </label>
        </div>
      </ResponsiveModal>

      <ConfirmModal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        onConfirm={() => {
          if (payTarget) void handleTransitionPayroll(payTarget, 'paid');
        }}
        variant="success"
        icon={CheckCircle2}
        title={t('hrPayrollPayConfirmTitle')}
        message={t('hrPayrollPayConfirmDesc')}
        confirmLabel={t('hrPayrollPayAction')}
      />

      <ConfirmModal
        open={Boolean(deletePayrollTarget)}
        onClose={() => setDeletePayrollTarget(null)}
        onConfirm={() => void handleDeletePayroll()}
        title={t('hrPayrollDeleteConfirmTitle')}
        message={t('hrPayrollDeleteConfirmDesc')}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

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
