'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Download,
  Edit3,
  FileJson,
  Filter,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { formatMoneyWithConfig, type SystemConfigData } from '@/lib/systemConfig';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { CopyableText } from '@/components/tm-ui/CopyButton';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import type { PromotionItem } from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface PromotionsViewProps {
  promotions: PromotionItem[];
  setPromotions: React.Dispatch<React.SetStateAction<PromotionItem[]>>;
  configForm: SystemConfigData;
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onRecordAudit?: (
    action: string,
    summary: string,
    targetCode?: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
}

export function PromotionsView({
  promotions,
  setPromotions,
  configForm,
  dbConnected,
  showToast,
  onRecordAudit,
}: PromotionsViewProps) {
  const { locale, t } = useI18n();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PromotionItem['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  // Create/Edit Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PromotionItem | null>(null);
  const [draftCode, setDraftCode] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftType, setDraftType] = useState<PromotionItem['discountType']>('percent');
  const [draftValue, setDraftValue] = useState<number>(10);
  const [draftMaxDiscount, setDraftMaxDiscount] = useState<number>(500000);
  const [draftMinOrder, setDraftMinOrder] = useState<number>(1000000);
  const [draftChannel, setDraftChannel] = useState<PromotionItem['channel']>('all');
  const [draftMaxUses, setDraftMaxUses] = useState<number>(100);
  const [draftStartsAt, setDraftStartsAt] = useState('25/11/2026');
  const [draftEndsAt, setDraftEndsAt] = useState('31/12/2026');
  const [draftStatus, setDraftStatus] = useState<PromotionItem['status']>('active');
  const [draftNote, setDraftNote] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PromotionItem | null>(null);

  const statusMeta: Record<PromotionItem['status'], { text: string; color: string }> = {
    active: { text: t('promoStatusActive'), color: 'text-emerald-600 dark:text-emerald-400' },
    scheduled: { text: t('promoStatusScheduled'), color: 'text-indigo-600 dark:text-indigo-400' },
    paused: { text: t('promoStatusPaused'), color: 'text-amber-600 dark:text-amber-400' },
    expired: { text: t('promoStatusExpired'), color: 'text-slate-400' },
  };

  const channelLabel: Record<PromotionItem['channel'], string> = {
    all: t('promoChanAll'),
    pos: t('promoChanPos'),
    website: t('promoChanWebsite'),
    wholesale: t('promoChanWholesale'),
  };

  const formatDiscountDisplay = (item: PromotionItem): string => {
    if (item.discountType === 'free_shipping') return t('promoTypeFreeShip');
    if (item.discountType === 'percent') return `${item.discountValue}%`;
    return formatMoneyWithConfig(item.discountValue, configForm);
  };

  const activeCount = useMemo(
    () => promotions.filter((p) => p.status === 'active').length,
    [promotions]
  );
  const totalRedeemed = useMemo(
    () => promotions.reduce((sum, p) => sum + p.usedCount, 0),
    [promotions]
  );
  const scheduledCount = useMemo(
    () => promotions.filter((p) => p.status === 'scheduled').length,
    [promotions]
  );
  const pausedCount = useMemo(
    () => promotions.filter((p) => p.status === 'paused').length,
    [promotions]
  );

  const filteredPromotions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return promotions.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        channelLabel[p.channel].toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promotions, search, statusFilter, locale]);

  const openCreate = () => {
    setEditing(null);
    setDraftCode('');
    setDraftName('');
    setDraftType('percent');
    setDraftValue(10);
    setDraftMaxDiscount(500000);
    setDraftMinOrder(1000000);
    setDraftChannel('all');
    setDraftMaxUses(100);
    setDraftStartsAt('25/11/2026');
    setDraftEndsAt('31/12/2026');
    setDraftStatus('active');
    setDraftNote('');
    setFormOpen(true);
  };

  const openEdit = (item: PromotionItem) => {
    setEditing(item);
    setDraftCode(item.code);
    setDraftName(item.name);
    setDraftType(item.discountType);
    setDraftValue(item.discountValue);
    setDraftMaxDiscount(item.maxDiscount);
    setDraftMinOrder(item.minOrderValue);
    setDraftChannel(item.channel);
    setDraftMaxUses(item.maxUses);
    setDraftStartsAt(item.startsAt);
    setDraftEndsAt(item.endsAt);
    setDraftStatus(item.status);
    setDraftNote(item.note);
    setFormOpen(true);
  };

  const handleSave = async () => {
    const code = draftCode.trim().toUpperCase();
    const name = draftName.trim();
    if (!code || !name) return;

    const payload = {
      code,
      name,
      discountType: draftType,
      discountValue: draftType === 'free_shipping' ? 0 : Math.max(0, draftValue),
      maxDiscount: draftType === 'percent' ? Math.max(0, draftMaxDiscount) : Math.max(0, draftValue),
      minOrderValue: Math.max(0, draftMinOrder),
      channel: draftChannel,
      maxUses: Math.max(0, draftMaxUses),
      startsAt: draftStartsAt.trim(),
      endsAt: draftEndsAt.trim(),
      status: draftStatus,
      note: draftNote.trim(),
    };

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/promotions/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setPromotions((prev) => prev.map((p) => (p.id === editing.id ? data.item : p)));
              onRecordAudit?.(t('promoEditTitle'), `${code} · ${name}`, code);
              showToast(t('toastSavedPromo'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      setPromotions((prev) =>
        prev.map((p) => (p.id === editing.id ? { ...p, ...payload } : p))
      );
      onRecordAudit?.(t('promoEditTitle'), `${code} · ${name}`, code);
      showToast(t('toastSavedPromo'));
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/promotions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setPromotions((prev) => [data.item, ...prev]);
              onRecordAudit?.(t('promoCreateTitle'), `${code} · ${name}`, code);
              showToast(t('toastSavedPromo'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      const created: PromotionItem = {
        id: `promo-${Date.now()}`,
        usedCount: 0,
        ...payload,
      };
      setPromotions((prev) => [created, ...prev]);
      onRecordAudit?.(t('promoCreateTitle'), `${code} · ${name}`, code);
      showToast(t('toastSavedPromo'));
    }
    setFormOpen(false);
  };

  const handleToggleStatus = (item: PromotionItem) => {
    const nextStatus: PromotionItem['status'] = item.status === 'active' ? 'paused' : 'active';
    setPromotions((prev) =>
      prev.map((p) => (p.id === item.id ? { ...p, status: nextStatus } : p))
    );
    if (dbConnected) {
      void apiFetch(`/api/promotions/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
    }
    onRecordAudit?.(
      nextStatus === 'active' ? t('promoResume') : t('promoPause'),
      `${item.code} · ${item.name}`,
      item.code
    );
    showToast(t('toastUpdatedStatus'));
  };

  const handleExportCsv = () => {
    downloadCsv(
      'tm-admin-promotions.csv',
      [
        t('promoColCode'),
        t('promoColName'),
        t('promoColValue'),
        t('promoFieldMinOrder'),
        t('promoFieldChannel'),
        t('promoColUsage'),
        t('promoColPeriod'),
        t('colStatus'),
      ],
      filteredPromotions.map((p) => [
        p.code,
        p.name,
        formatDiscountDisplay(p),
        p.minOrderValue,
        channelLabel[p.channel],
        `${p.usedCount}/${p.maxUses || '∞'}`,
        `${p.startsAt} - ${p.endsAt}`,
        statusMeta[p.status].text,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleExportJson = () => {
    downloadJson('tm-admin-promotions.json', {
      exportedAt: new Date().toISOString(),
      total: filteredPromotions.length,
      items: filteredPromotions,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-promo',
        label: t('promoActionCreate'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'export-promo',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: handleExportCsv,
      },
      {
        id: 'export-promo-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: handleExportJson,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, filteredPromotions]
  );

  const statusFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'active', label: t('promoStatusActive'), onSelect: () => setStatusFilter('active') },
      { id: 'scheduled', label: t('promoStatusScheduled'), onSelect: () => setStatusFilter('scheduled') },
      { id: 'paused', label: t('promoStatusPaused'), onSelect: () => setStatusFilter('paused') },
      { id: 'expired', label: t('promoStatusExpired'), onSelect: () => setStatusFilter('expired') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const columns: GridColumn<PromotionItem>[] = [
    {
      key: 'code',
      label: t('promoColCode'),
      widthClass: 'w-32',
      render: (item) => (
        <CopyableText
          value={item.code}
          label={t('promoColCode')}
          textClassName="text-xs font-semibold text-indigo-600 dark:text-indigo-400"
        />
      ),
    },
    {
      key: 'name',
      label: t('promoColName'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.name}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {channelLabel[item.channel]} · {t('promoFieldMinOrder')}:{' '}
            {formatMoneyWithConfig(item.minOrderValue, configForm)}
          </div>
        </div>
      ),
    },
    {
      key: 'value',
      label: t('promoColValue'),
      align: 'right',
      widthClass: 'w-32',
      render: (item) => (
        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {formatDiscountDisplay(item)}
        </span>
      ),
    },
    {
      key: 'usage',
      label: t('promoColUsage'),
      align: 'right',
      widthClass: 'w-24',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
          {item.usedCount}/{item.maxUses || '∞'}
        </span>
      ),
    },
    {
      key: 'period',
      label: t('promoColPeriod'),
      widthClass: 'w-44',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {item.startsAt} → {item.endsAt}
        </span>
      ),
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-28',
      render: (item) => (
        <span className={cn('text-xs font-medium', statusMeta[item.status].color)}>
          {statusMeta[item.status].text}
        </span>
      ),
    },
  ];

  const activeFilterLabel =
    statusFilter === 'all' ? t('filterAll') : statusMeta[statusFilter].text;

  return (
    <Page
      title={t('promoTitle')}
      subtitle={t('promoSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('promoSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <DropdownMenu
          actions={statusFilterActions}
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
                {t('colStatus')}: {activeFilterLabel}
              </span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filteredPromotions.length} / {promotions.length} {t('recordsCount')}
        </span>
      }
      fill
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <BentoGrid className="shrink-0">
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('promoKpiActive')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {activeCount}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('promoKpiRedeemed')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {totalRedeemed.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('promoKpiScheduled')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
              {scheduledCount}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('promoKpiPaused')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {pausedCount}
            </p>
          </BentoCard>
        </BentoGrid>

        <GridList
          items={filteredPromotions}
          columns={columns}
          viewMode={viewMode}
          scrollable
          onRowClick={(item) => openEdit(item)}
          rowActions={(item) => [
            {
              id: 'edit',
              label: t('actionEdit'),
              icon: Edit3,
              onSelect: () => openEdit(item),
            },
            {
              id: 'toggle',
              label: item.status === 'active' ? t('promoPause') : t('promoResume'),
              icon: item.status === 'active' ? PauseCircle : PlayCircle,
              onSelect: () => handleToggleStatus(item),
            },
            {
              id: 'delete',
              label: t('actionDelete'),
              icon: Trash2,
              tone: 'danger',
              onSelect: () => setDeleteTarget(item),
            },
          ]}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {item.code}
                    </span>
                    <span className={cn('text-xs font-medium', statusMeta[item.status].color)}>
                      {statusMeta[item.status].text}
                    </span>
                  </div>
                  <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {channelLabel[item.channel]} · {item.startsAt} → {item.endsAt}
                  </p>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatDiscountDisplay(item)}
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {item.usedCount}/{item.maxUses || '∞'}
                </span>
              </div>
            </article>
          )}
        />
      </div>

      {/* CREATE / EDIT PROMOTION SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('promoEditTitle') : t('promoCreateTitle')}
        size="md"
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
              onClick={() => void handleSave()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('promoFieldCode')}
              </span>
              <AppInput
                type="text"
                value={draftCode}
                onChange={(e) => setDraftCode(e.target.value.toUpperCase())}
                placeholder="SALE15"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('promoFieldChannel')}
              </span>
              <AppSelect
                value={draftChannel}
                onChange={(e) => setDraftChannel(e.target.value as PromotionItem['channel'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="all">{t('promoChanAll')}</option>
                <option value="pos">{t('promoChanPos')}</option>
                <option value="website">{t('promoChanWebsite')}</option>
                <option value="wholesale">{t('promoChanWholesale')}</option>
              </AppSelect>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('promoFieldName')}
            </span>
            <AppInput
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('promoFieldType')}
              </span>
              <AppSelect
                value={draftType}
                onChange={(e) =>
                  setDraftType(e.target.value as PromotionItem['discountType'])
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="percent">{t('promoTypePercent')}</option>
                <option value="fixed">{t('promoTypeFixed')}</option>
                <option value="free_shipping">{t('promoTypeFreeShip')}</option>
              </AppSelect>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldStatus')}
              </span>
              <AppSelect
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value as PromotionItem['status'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="active">{t('promoStatusActive')}</option>
                <option value="scheduled">{t('promoStatusScheduled')}</option>
                <option value="paused">{t('promoStatusPaused')}</option>
                <option value="expired">{t('promoStatusExpired')}</option>
              </AppSelect>
            </label>
          </div>

          {draftType !== 'free_shipping' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('promoFieldValue')} {draftType === 'percent' ? '(%)' : '(₫)'}
                </span>
                <AppInput
                  type="number"
                  min={0}
                  max={draftType === 'percent' ? 100 : undefined}
                  value={draftValue}
                  onChange={(e) => setDraftValue(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>

              {draftType === 'percent' && (
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('promoFieldMaxDiscount')}
                  </span>
                  <AppInput
                    type="number"
                    min={0}
                    value={draftMaxDiscount}
                    onChange={(e) =>
                      setDraftMaxDiscount(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('promoFieldMinOrder')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftMinOrder}
                onChange={(e) => setDraftMinOrder(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('promoFieldMaxUses')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftMaxUses}
                onChange={(e) => setDraftMaxUses(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('promoFieldStartsAt')}
              </span>
              <AppInput
                type="text"
                value={draftStartsAt}
                onChange={(e) => setDraftStartsAt(e.target.value)}
                placeholder="01/12/2026"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('promoFieldEndsAt')}
              </span>
              <AppInput
                type="text"
                value={draftEndsAt}
                onChange={(e) => setDraftEndsAt(e.target.value)}
                placeholder="31/12/2026"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('invFieldNote')}
            </span>
            <AppTextarea
              rows={2}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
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
          setPromotions((prev) => prev.filter((p) => p.id !== targetId));
          if (dbConnected) {
            void apiFetch(`/api/promotions/${encodeURIComponent(targetId)}`, {
              method: 'DELETE',
            });
          }
          onRecordAudit?.(
            t('actionDelete'),
            `${deleteTarget.code} · ${deleteTarget.name}`,
            deleteTarget.code,
            'warning'
          );
          showToast(t('toastDeletedPromo'));
          setDeleteTarget(null);
        }}
        title={t('actionDelete')}
        message={deleteTarget ? `${deleteTarget.code} · ${deleteTarget.name}` : ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
