'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { parseCustomerImportText, SAMPLE_CUSTOMERS_JSON } from '@/lib/csvImport';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { formatVnd, type CustomerItem, type OrderItem } from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface CustomersViewProps {
  customers: CustomerItem[];
  setCustomers: React.Dispatch<React.SetStateAction<CustomerItem[]>>;
  orders: OrderItem[];
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function CustomersView({
  customers,
  setCustomers,
  orders,
  dbConnected,
  showToast,
}: CustomersViewProps) {
  const { locale, t } = useI18n();
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerItem['segment']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailCustomer, setDetailCustomer] = useState<CustomerItem | null>(null);

  // Create/Edit Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerItem | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftSegment, setDraftSegment] = useState<CustomerItem['segment']>('retail');
  const [draftAddress, setDraftAddress] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CustomerItem | null>(null);

  // Bulk CSV & JSON Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importRaw, setImportRaw] = useState('');
  const [importing, setImporting] = useState(false);

  const parsedImport = useMemo(() => parseCustomerImportText(importRaw), [importRaw]);
  const parsedImportRows = parsedImport.rows;
  const detectedImportFormat = parsedImport.format;
  const validImportRows = useMemo(
    () => parsedImportRows.filter((r) => r.valid),
    [parsedImportRows]
  );
  const errorImportRows = useMemo(
    () => parsedImportRows.filter((r) => !r.valid),
    [parsedImportRows]
  );

  const segmentMeta: Record<CustomerItem['segment'], { text: string; color: string }> = {
    retail: { text: t('segmentRetail'), color: 'text-slate-600 dark:text-slate-300' },
    vip: { text: t('segmentVip'), color: 'text-amber-600 dark:text-amber-400' },
    wholesale: { text: t('segmentWholesale'), color: 'text-indigo-600 dark:text-indigo-400' },
  };

  const handleImportFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportRaw(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleDownloadCustomerCsvTemplate = () => {
    downloadCsv(
      'tm-admin-customers-template.csv',
      ['name', 'phone', 'email', 'segment', 'address', 'note'],
      [
        [
          'Công ty TNHH Thương mại An Khang',
          '0909 551 230',
          'muahang@ankhang.vn',
          'wholesale',
          '45 Điện Biên Phủ, Quận 1, TP. HCM',
          'Đại lý khu vực miền Nam',
        ],
        [
          'Phạm Quỳnh Anh',
          '0938 210 994',
          'quynhanh.pham@gmail.com',
          'vip',
          '112 Võ Văn Tần, Quận 3, TP. HCM',
          'Khách hàng thân thiết',
        ],
      ]
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleDownloadCustomerJsonTemplate = () => {
    downloadJson('tm-admin-customers-template.json', SAMPLE_CUSTOMERS_JSON);
    showToast(t('toastJsonDownloaded'));
  };

  const handleConfirmCustomerImport = async () => {
    if (validImportRows.length === 0 || importing) return;
    setImporting(true);
    const createdList: CustomerItem[] = [];
    const batchKey = new Date().getTime();

    for (let idx = 0; idx < validImportRows.length; idx++) {
      const row = validImportRows[idx];
      const payload = {
        name: row.name,
        phone: row.phone,
        email: row.email,
        segment: row.segment,
        address: row.address,
        note: row.note,
        active: true,
      };

      let saved: CustomerItem | null = null;
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/customers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) saved = data.item;
          }
        } catch {
          // Local fallback
        }
      }

      if (!saved) {
        saved = {
          id: `cust-imp-${batchKey}-${idx}`,
          customerCode: `KH-${String(2000 + ((batchKey + idx) % 7999))}`,
          ...payload,
          totalOrders: 0,
          totalSpent: 0,
          createdAt: '25/11/2026',
        };
      }
      createdList.push(saved);
    }

    setCustomers((prev) => [...createdList, ...prev]);
    setImporting(false);
    setImportOpen(false);
    setImportRaw('');
    showToast(`${t('toastImportedCustomers')} (${createdList.length})`);
  };

  const openCreate = () => {
    setEditing(null);
    setDraftName('');
    setDraftPhone('');
    setDraftEmail('');
    setDraftSegment('retail');
    setDraftAddress('');
    setDraftNote('');
    setFormOpen(true);
  };

  const openEdit = (item: CustomerItem) => {
    setDetailCustomer(null);
    setEditing(item);
    setDraftName(item.name);
    setDraftPhone(item.phone);
    setDraftEmail(item.email);
    setDraftSegment(item.segment);
    setDraftAddress(item.address);
    setDraftNote(item.note);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!draftName.trim()) return;
    const payload = {
      name: draftName.trim(),
      phone: draftPhone.trim(),
      email: draftEmail.trim(),
      segment: draftSegment,
      address: draftAddress.trim(),
      note: draftNote.trim(),
      active: true,
    };

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/customers/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setCustomers((prev) => prev.map((c) => (c.id === editing.id ? data.item : c)));
              showToast(t('toastSavedCustomer'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setCustomers((prev) =>
        prev.map((c) => (c.id === editing.id ? { ...c, ...payload } : c))
      );
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/customers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setCustomers((prev) => [data.item, ...prev]);
              showToast(t('toastSavedCustomer'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      const created: CustomerItem = {
        id: `cust-${Date.now()}`,
        customerCode: `KH-${String(Math.floor(1000 + Math.random() * 9000))}`,
        ...payload,
        totalOrders: 0,
        totalSpent: 0,
        createdAt: '25/11/2026',
      };
      setCustomers((prev) => [created, ...prev]);
    }
    showToast(t('toastSavedCustomer'));
    setFormOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [customers, search, segmentFilter]);

  const matchedOrders = useMemo(() => {
    if (!detailCustomer) return [];
    const nameKey = detailCustomer.name.trim().toLowerCase();
    const phoneKey = detailCustomer.phone.replace(/\s+/g, '');
    return orders.filter((o) => {
      const samePhone = phoneKey && o.customerPhone.replace(/\s+/g, '') === phoneKey;
      const sameName = o.customerName.trim().toLowerCase() === nameKey;
      return Boolean(samePhone || sameName);
    });
  }, [detailCustomer, orders]);

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-customer',
        label: t('actionCreateCustomer'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'import-customers',
        label: t('actionImportCsv'),
        icon: Upload,
        onSelect: () => {
          setImportRaw('');
          setImportOpen(true);
        },
      },
      {
        id: 'export-customers-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-customers.csv',
            [
              t('colCustomerCode'),
              t('colCustomer'),
              t('fieldPhone'),
              t('fieldEmail'),
              t('colSegment'),
              t('colTotalOrders'),
              t('colTotalSpent'),
            ],
            filtered.map((c) => [
              c.customerCode,
              c.name,
              c.phone,
              c.email,
              segmentMeta[c.segment].text,
              c.totalOrders,
              c.totalSpent,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-customers-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-customers.json', {
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered,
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
      { id: 'all', label: t('filterAll'), onSelect: () => setSegmentFilter('all') },
      { id: 'retail', label: t('segmentRetail'), onSelect: () => setSegmentFilter('retail') },
      { id: 'vip', label: t('segmentVip'), onSelect: () => setSegmentFilter('vip') },
      { id: 'wholesale', label: t('segmentWholesale'), onSelect: () => setSegmentFilter('wholesale') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const columns: GridColumn<CustomerItem>[] = [
    {
      key: 'name',
      label: t('colCustomer'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.name}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono text-[11px]">{item.customerCode}</span>
            {item.phone && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px]">{item.phone}</span>
              </>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'segment',
      label: t('colSegment'),
      widthClass: 'w-28',
      render: (item) => (
        <span className={cn('text-xs font-medium', segmentMeta[item.segment].color)}>
          {segmentMeta[item.segment].text}
        </span>
      ),
    },
    {
      key: 'totalOrders',
      label: t('colTotalOrders'),
      align: 'right',
      widthClass: 'w-24',
      render: (item) => (
        <span className="text-xs text-slate-700 dark:text-slate-200">{item.totalOrders}</span>
      ),
    },
    {
      key: 'totalSpent',
      label: t('colTotalSpent'),
      align: 'right',
      widthClass: 'w-36',
      render: (item) => (
        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          {formatVnd(item.totalSpent, locale)}
        </span>
      ),
    },
  ];

  const activeSegmentLabel =
    segmentFilter === 'all' ? t('filterAll') : segmentMeta[segmentFilter].text;

  return (
    <Page
      title={t('customersTitle')}
      subtitle={t('customersSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('customersSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <DropdownMenu
          actions={filterActions}
          align="left"
          sheetTitle={t('colSegment')}
          widthClass="w-44"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/85 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
            >
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {t('colSegment')}: {activeSegmentLabel}
              </span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filtered.length} / {customers.length} {t('recordsCount')}
        </span>
      }
    >
      <GridList
        items={filtered}
        columns={columns}
        viewMode={viewMode}
        onRowClick={(item) => setDetailCustomer(item)}
        rowActions={(item) => [
          {
            id: 'view',
            label: t('customerDetailTitle'),
            icon: Eye,
            onSelect: () => setDetailCustomer(item),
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
                onClick={() => setDetailCustomer(item)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {item.customerCode} ·{' '}
                  <span className={cn('font-sans font-medium', segmentMeta[item.segment].color)}>
                    {segmentMeta[item.segment].text}
                  </span>
                </div>
                <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {item.name}
                </h3>
                {item.phone && (
                  <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {item.phone}
                  </p>
                )}
              </button>
              <div className="shrink-0">{actionsMenu}</div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
              <span className="text-slate-500 dark:text-slate-400">
                {item.totalOrders} {t('colTotalOrders').toLowerCase()}
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatVnd(item.totalSpent, locale)}
              </span>
            </div>
          </article>
        )}
      />

      {/* Customer Profile Detail Slideover */}
      <ResponsiveSlideover
        open={Boolean(detailCustomer)}
        onClose={() => setDetailCustomer(null)}
        title={detailCustomer?.name ?? ''}
        description={
          detailCustomer
            ? `${detailCustomer.customerCode} · ${segmentMeta[detailCustomer.segment].text}`
            : undefined
        }
        size="md"
        footer={
          detailCustomer && (
            <button
              type="button"
              onClick={() => openEdit(detailCustomer)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{t('actionEdit')}</span>
            </button>
          )
        }
      >
        {detailCustomer && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('colTotalOrders')}</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                  {detailCustomer.totalOrders}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('colTotalSpent')}</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(detailCustomer.totalSpent, locale)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 px-3.5 text-xs dark:divide-white/[0.06] dark:border-white/10">
              <div className="flex justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldPhone')}</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {detailCustomer.phone || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldEmail')}</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {detailCustomer.email || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <span className="shrink-0 text-slate-500 dark:text-slate-400">
                  {t('fieldAddress')}
                </span>
                <span className="text-right text-slate-900 dark:text-slate-100">
                  {detailCustomer.address || '—'}
                </span>
              </div>
            </div>

            {detailCustomer.note && (
              <p className="text-xs text-slate-500 dark:text-slate-400">{detailCustomer.note}</p>
            )}

            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('customerOrderHistory')}
              </h4>
              {matchedOrders.length === 0 ? (
                <p className="rounded-xl border border-slate-200/80 p-3.5 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                  {t('customerNoOrders')}
                </p>
              ) : (
                <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
                  {matchedOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {ord.orderCode}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {ord.createdAt}
                        </p>
                      </div>
                      <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {formatVnd(ord.total, locale)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ResponsiveSlideover>

      {/* Create / Edit Customer Slideover */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('editCustomerTitle') : t('createCustomerTitle')}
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
              disabled={!draftName.trim()}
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
              {t('fieldCustomerName')}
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
                {t('colSegment')}
              </span>
              <AppSelect
                value={draftSegment}
                onChange={(e) => setDraftSegment(e.target.value as CustomerItem['segment'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="retail">{t('segmentRetail')}</option>
                <option value="vip">{t('segmentVip')}</option>
                <option value="wholesale">{t('segmentWholesale')}</option>
              </AppSelect>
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
              {t('fieldAddress')}
            </span>
            <AppInput
              type="text"
              value={draftAddress}
              onChange={(e) => setDraftAddress(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldOrderNote')}
            </span>
            <AppTextarea
              rows={3}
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
          setCustomers((prev) => prev.filter((c) => c.id !== id));
          if (dbConnected) {
            void apiFetch(`/api/customers/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          showToast(t('toastDeletedCustomer'));
          setDeleteTarget(null);
        }}
        title={t('deleteCustomerConfirmTitle')}
        message={deleteTarget?.name ?? ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      {/* Bulk CSV & JSON Customer Import Modal */}
      <ResponsiveModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={t('importCustomersTitle')}
        description={t('importCustomersDesc')}
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={validImportRows.length === 0 || importing}
              onClick={() => void handleConfirmCustomerImport()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>
                {t('importCustomersConfirmBtn')} ({validImportRows.length})
              </span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500">
              <Upload className="h-3.5 w-3.5" />
              <span>{t('importCsvChooseFile')}</span>
              <AppInput
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleImportFileUpload}
                className="sr-only"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCustomerCsvTemplate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('importCsvDownloadTemplate')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCustomerJsonTemplate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <FileJson className="h-3.5 w-3.5" />
                <span>{t('importJsonDownloadTemplate')}</span>
              </button>
            </div>
          </div>

          <label className="block">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('importCsvPasteLabel')}
              </span>
              {importRaw.trim().length > 0 && (
                <span className="font-mono text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {t('importDetectedFormat')}: {detectedImportFormat.toUpperCase()}
                </span>
              )}
            </div>
            <AppTextarea
              rows={5}
              value={importRaw}
              onChange={(e) => setImportRaw(e.target.value)}
              placeholder={
                'Công ty TNHH An Khang,0909551230,muahang@ankhang.vn,wholesale,Quận 1 TP.HCM\n— hoặc dán JSON: [{"name":"Phạm Quỳnh Anh","phone":"0938210994","segment":"vip"}]'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          {parsedImportRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {t('importCsvPreviewTitle')}
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {validImportRows.length} {t('importCsvValidCount')}
                  </span>
                  {errorImportRows.length > 0 && (
                    <span className="text-red-600 dark:text-red-400">
                      {errorImportRows.length} {t('importCsvErrorCount')}
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-56 overflow-auto rounded-xl border border-slate-200/80 dark:border-white/10">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-medium text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-slate-400">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">{t('colCustomer')}</th>
                      <th className="px-3 py-2">{t('fieldPhone')}</th>
                      <th className="px-3 py-2">{t('fieldEmail')}</th>
                      <th className="px-3 py-2">{t('colSegment')}</th>
                      <th className="px-3 py-2">{t('colStatus')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                    {parsedImportRows.slice(0, 50).map((row) => (
                      <tr key={row.rowNumber} className="h-9">
                        <td className="px-3 py-1.5 font-mono text-slate-400 tabular-nums">
                          {row.rowNumber}
                        </td>
                        <td className="max-w-[200px] truncate px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                          {row.name || '—'}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                          {row.phone || '—'}
                        </td>
                        <td className="max-w-[180px] truncate px-3 py-1.5 text-slate-600 dark:text-slate-300">
                          {row.email || '—'}
                        </td>
                        <td className="px-3 py-1.5">
                          <span className={cn('font-medium', segmentMeta[row.segment].color)}>
                            {segmentMeta[row.segment].text}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 font-medium">
                          {row.valid ? (
                            <span className="text-emerald-600 dark:text-emerald-400">OK</span>
                          ) : (
                            <span className="text-red-600 dark:text-red-400">{row.error}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </ResponsiveModal>
    </Page>
  );
}
