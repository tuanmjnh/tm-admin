'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import dynamic from 'next/dynamic';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileJson,
  FileText,
  Filter,
  MapPin,
  Plus,
  ShoppingBag,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { parseCustomerImportText, SAMPLE_CUSTOMERS_JSON } from '@/lib/csvImport';
import { CopyableText, CopyButton } from '@/components/tm-ui/CopyButton';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page, type PageActiveFilter } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover, type SlideoverTab } from '@/components/tm-ui/ResponsiveSlideover';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '../useSearchAutocomplete';
import {
  formatVnd,
  type CustomerItem,
  type CustomerSegmentItem,
  type OrderItem,
  type QuotationItem,
} from '../types';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';

const CustomerFormWorkspace = dynamic(
  () => import('./customers/CustomerFormWorkspace').then((m) => m.CustomerFormWorkspace),
  { ssr: false }
);

interface CustomersViewProps {
  customers: CustomerItem[];
  setCustomers: React.Dispatch<React.SetStateAction<CustomerItem[]>>;
  customerSegments: CustomerSegmentItem[];
  setCustomerSegments: React.Dispatch<React.SetStateAction<CustomerSegmentItem[]>>;
  orders: OrderItem[];
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

interface Customer360Summary {
  ordersCount: number;
  cancelledOrdersCount: number;
  totalSpent: number;
  paidTotal: number;
  unpaidTotal: number;
  unpaidOrdersCount: number;
  avgOrderValue: number;
  quotationsCount: number;
  convertedQuotationsCount: number;
  lastOrderAt: string | null;
}

export function CustomersView({
  customers,
  setCustomers: setParentCustomers,
  customerSegments,
  setCustomerSegments,
  orders,
  dbConnected,
  showToast,
}: CustomersViewProps) {
  const { locale, t } = useI18n();
  const [subTab, setSubTab] = useState<'customers' | 'segments'>('customers');
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
  } = useDeferredSearch('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerItem['segment']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailCustomer, setDetailCustomer] = useState<CustomerItem | null>(null);
  const [detailTab, setDetailTab] = useState<'profile' | 'addresses' | 'orders' | 'quotations'>(
    'profile'
  );
  const [detailOrders, setDetailOrders] = useState<OrderItem[]>([]);
  const [detailQuotations, setDetailQuotations] = useState<QuotationItem[]>([]);
  const [detailSummary, setDetailSummary] = useState<Customer360Summary | null>(null);
  const [inspectedOrder, setInspectedOrder] = useState<OrderItem | null>(null);

  // Full-page Create/Edit Customer Workspace
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerItem | null>(null);

  // Segment CRUD state
  const [segFormOpen, setSegFormOpen] = useState(false);
  const [editingSeg, setEditingSeg] = useState<CustomerSegmentItem | null>(null);
  const [segCode, setSegCode] = useState('');
  const [segTitle, setSegTitle] = useState('');
  const [segDesc, setSegDesc] = useState('');
  const [segDiscount, setSegDiscount] = useState(0);
  const [segFreeShip, setSegFreeShip] = useState(false);
  const [segMinSpent, setSegMinSpent] = useState(0);
  const [segMinOrders, setSegMinOrders] = useState(0);
  const [segSort, setSegSort] = useState(0);
  const [segSaving, setSegSaving] = useState(false);
  const [segError, setSegError] = useState<string | null>(null);
  const [deleteSegTarget, setDeleteSegTarget] = useState<CustomerSegmentItem | null>(null);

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
  const getSegmentMeta = (seg: unknown) =>
    segmentMeta[(seg as CustomerItem['segment'])] ?? segmentMeta.retail;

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
    setFormOpen(true);
  };

  const openEdit = (item: CustomerItem) => {
    setDetailCustomer(null);
    setEditing(item);
    setFormOpen(true);
  };

  // Hydrate full detail + Customer 360° orders, quotations & financial summary
  useEffect(() => {
    if (!detailCustomer?.id || !dbConnected) {
      setDetailOrders([]);
      setDetailQuotations([]);
      setDetailSummary(null);
      return;
    }
    let cancelled = false;
    void apiFetch(`/api/customers/${encodeURIComponent(detailCustomer.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.item) {
          setDetailCustomer((curr) => (curr?.id === data.item.id ? (data.item as CustomerItem) : curr));
        }
        if (Array.isArray(data.recentOrders)) {
          setDetailOrders(data.recentOrders as OrderItem[]);
        }
        if (Array.isArray(data.recentQuotations)) {
          setDetailQuotations(data.recentQuotations as QuotationItem[]);
        }
        if (data.summary && typeof data.summary === 'object') {
          setDetailSummary(data.summary as Customer360Summary);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [detailCustomer?.id, dbConnected]);

  const openCreateSegment = () => {
    setEditingSeg(null);
    setSegError(null);
    setSegCode('');
    setSegTitle('');
    setSegDesc('');
    setSegDiscount(0);
    setSegFreeShip(false);
    setSegMinSpent(0);
    setSegMinOrders(0);
    setSegSort(customerSegments.length);
    setSegFormOpen(true);
  };

  const openEditSegment = (seg: CustomerSegmentItem) => {
    setEditingSeg(seg);
    setSegError(null);
    setSegCode(seg.code);
    setSegTitle(seg.title);
    setSegDesc(seg.description || '');
    setSegDiscount(seg.defaultDiscountPercent || 0);
    setSegFreeShip(Boolean(seg.freeShipping));
    setSegMinSpent(seg.autoJoinCriteria?.minSpent ?? 0);
    setSegMinOrders(seg.autoJoinCriteria?.minOrders ?? 0);
    setSegSort(seg.sort ?? 0);
    setSegFormOpen(true);
  };

  const handleSaveSegment = async () => {
    if (!segCode.trim() || !segTitle.trim() || segSaving) return;
    setSegSaving(true);
    setSegError(null);
    const payload = {
      code: segCode.trim().toUpperCase(),
      title: segTitle.trim(),
      description: segDesc.trim(),
      defaultDiscountPercent: Math.min(100, Math.max(0, Number(segDiscount) || 0)),
      freeShipping: segFreeShip,
      autoJoinCriteria: {
        minSpent: Math.max(0, Math.round(Number(segMinSpent) || 0)),
        minOrders: Math.max(0, Math.round(Number(segMinOrders) || 0)),
      },
      sort: Math.max(0, Math.round(Number(segSort) || 0)),
      active: true,
    };

    try {
      const endpoint = editingSeg
        ? `/api/customer-segments/${encodeURIComponent(editingSeg.id)}`
        : '/api/customer-segments';
      const res = await apiFetch(endpoint, {
        method: editingSeg ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.item) {
        setSegError(data?.error || t('portalApiError'));
        setSegSaving(false);
        return;
      }
      const saved = data.item as CustomerSegmentItem;
      if (editingSeg) {
        setCustomerSegments((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
      } else {
        setCustomerSegments((prev) => [...prev, saved]);
      }
      showToast(t('toastSavedSegment'));
      setSegFormOpen(false);
    } catch {
      setSegError(t('portalApiError'));
    } finally {
      setSegSaving(false);
    }
  };

  const customerFilters = useMemo(() => ({ segment: segmentFilter }), [segmentFilter]);
  const paginatedCustomers = useServerPaginatedResource<CustomerItem>({
    endpoint: '/api/customers',
    enabled: dbConnected && subTab === 'customers',
    fallbackItems: customers,
    defaultLimit: 50,
    query: submittedSearch,
    debounceMs: 0,
    filters: customerFilters,
    accumulate: true,
  });

  const customerAutocomplete = useSearchAutocomplete<CustomerItem>({
    endpoint: '/api/customers',
    enabled: dbConnected && subTab === 'customers',
    query: search,
    submittedQuery: submittedSearch,
    filters: customerFilters,
    limit: 8,
  });

  const { setItems: setPaginatedCustomerItems } = paginatedCustomers;
  const setCustomers: React.Dispatch<React.SetStateAction<CustomerItem[]>> = useCallback(
    (updater) => {
      setParentCustomers(updater);
      setPaginatedCustomerItems(updater);
    },
    [setParentCustomers, setPaginatedCustomerItems]
  );

  const filtered = useMemo(() => {
    if (dbConnected) return paginatedCustomers.items;
    return customers.filter((c) => {
      if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
      return matchesSearch(search, c.name, c.customerCode, c.phone, c.email);
    });
  }, [dbConnected, paginatedCustomers.items, customers, search, segmentFilter]);

  const matchedOrders = useMemo(() => {
    if (!detailCustomer) return [];
    if (detailOrders.length > 0) return detailOrders;
    const nameKey = detailCustomer.name.trim().toLowerCase();
    const phoneKey = detailCustomer.phone.replace(/\s+/g, '');
    return orders.filter((o) => {
      const samePhone = phoneKey && o.customerPhone.replace(/\s+/g, '') === phoneKey;
      const sameName = o.customerName.trim().toLowerCase() === nameKey;
      return Boolean(samePhone || sameName);
    });
  }, [detailCustomer, detailOrders, orders]);

  const resolved360Summary = useMemo<Customer360Summary | null>(() => {
    if (!detailCustomer) return null;
    if (detailSummary) return detailSummary;
    const activeOrders = matchedOrders.filter((o) => o.status !== 'cancelled');
    const ordersCount = activeOrders.length || detailCustomer.totalOrders;
    const totalSpent =
      activeOrders.length > 0
        ? activeOrders.reduce((s, o) => s + o.total, 0)
        : detailCustomer.totalSpent;
    const paidTotal = activeOrders.reduce(
      (s, o) => s + (o.paymentStatus === 'paid' ? o.total : Math.min(o.total, o.paidAmount ?? 0)),
      0
    );
    const unpaidOrdersCount = activeOrders.filter(
      (o) => o.paymentStatus === 'unpaid' || o.paymentStatus === 'partial'
    ).length;
    const unpaidTotal = Math.max(0, totalSpent - paidTotal);
    return {
      ordersCount,
      cancelledOrdersCount: matchedOrders.filter((o) => o.status === 'cancelled').length,
      totalSpent,
      paidTotal,
      unpaidTotal,
      unpaidOrdersCount,
      avgOrderValue: ordersCount > 0 ? Math.round(totalSpent / ordersCount) : 0,
      quotationsCount: detailQuotations.length,
      convertedQuotationsCount: detailQuotations.filter((q) => q.status === 'converted').length,
      lastOrderAt: matchedOrders[0]?.createdAt ?? null,
    };
  }, [detailCustomer, detailSummary, matchedOrders, detailQuotations]);

  const filteredSegments = useMemo(() => {
    if (!search.trim()) return customerSegments;
    return customerSegments.filter((s) => matchesSearch(search, s.code, s.title, s.description));
  }, [customerSegments, search]);

  const pageActions: PageAction[] = useMemo(
    () =>
      subTab === 'segments'
        ? [
            {
              id: 'create-segment',
              label: t('actionCreateSegment'),
              icon: Plus,
              primary: true,
              onSelect: openCreateSegment,
            },
          ]
        : [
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
              getSegmentMeta(c.segment).text,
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
    [locale, filtered, subTab, customerSegments.length]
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
        <div className="flex min-w-0 items-center gap-2.5">
          {item.avatar ? (
            <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/5">
              <SmartImage
                src={item.avatar}
                alt={item.name}
                width={32}
                height={32}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--tm-hairline)] bg-indigo-500/10 text-xs font-medium text-indigo-600 dark:text-indigo-300">
              {(item.name || '?').trim().charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-900 dark:text-slate-100">
              {item.name}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <CopyableText
                value={item.customerCode}
                label={t('colCustomerCode')}
                revealOnHover
                textClassName="text-[11px]"
              />
              {item.phone && (
                <>
                  <span aria-hidden="true">·</span>
                  <CopyableText
                    value={item.phone}
                    label={t('fieldPhone')}
                    revealOnHover
                    textClassName="text-[11px]"
                  />
                </>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'segment',
      label: t('colSegment'),
      widthClass: 'w-32',
      render: (item) => (
        <div className="flex flex-col">
          <span className={cn('text-xs font-medium', getSegmentMeta(item.segment).color)}>
            {getSegmentMeta(item.segment).text}
          </span>
          {item.segmentCode && (
            <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
              {item.segmentCode}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'loyaltyPoints',
      label: t('fieldLoyaltyPoints'),
      align: 'right',
      widthClass: 'w-24',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-amber-600 dark:text-amber-400">
          {(item.loyaltyPoints ?? 0).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
        </span>
      ),
    },
    {
      key: 'totalOrders',
      label: t('colTotalOrders'),
      align: 'right',
      widthClass: 'w-24',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
          {item.totalOrders}
        </span>
      ),
    },
    {
      key: 'totalSpent',
      label: t('colTotalSpent'),
      align: 'right',
      widthClass: 'w-36',
      render: (item) => (
        <span className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
          {formatVnd(item.totalSpent, locale)}
        </span>
      ),
    },
  ];

  const segmentColumns: GridColumn<CustomerSegmentItem>[] = [
    {
      key: 'code',
      label: t('segmentColCode'),
      render: (item) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {item.code}
            </span>
            <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
              {item.title}
            </span>
          </div>
          {item.description && (
            <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {item.description}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'discount',
      label: t('segmentColDiscount'),
      align: 'right',
      widthClass: 'w-32',
      render: (item) => (
        <span className="font-mono text-xs font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
          {item.defaultDiscountPercent}%
        </span>
      ),
    },
    {
      key: 'shipping',
      label: t('segmentColShipping'),
      widthClass: 'w-36',
      render: (item) => (
        <StatusBadge
          label={item.freeShipping ? t('segmentFreeShipping') : t('segmentStandardShipping')}
          tone={item.freeShipping ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'criteria',
      label: t('segmentColCriteria'),
      align: 'right',
      widthClass: 'w-44',
      render: (item) => (
        <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
          ≥ {formatVnd(item.autoJoinCriteria?.minSpent ?? 0, locale)} · ≥{' '}
          {item.autoJoinCriteria?.minOrders ?? 0}
        </span>
      ),
    },
  ];

  const activeSegmentLabel =
    segmentFilter === 'all' ? t('filterAll') : getSegmentMeta(segmentFilter).text;

  if (formOpen) {
    return (
      <CustomerFormWorkspace
        key={editing?.id ?? 'new'}
        editing={editing}
        customerSegments={customerSegments}
        orders={orders}
        dbConnected={dbConnected}
        onBack={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={(saved, isEdit) => {
          if (isEdit) {
            setCustomers((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
          } else {
            setCustomers((prev) => [saved, ...prev]);
          }
        }}
        showToast={showToast}
      />
    );
  }

  return (
    <Page
      title={t('customersTitle')}
      subtitle={t('customersSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected && subTab === 'customers' ? customerAutocomplete.loading : false}
      searchSuggestions={(dbConnected && subTab === 'customers' ? customerAutocomplete.items : filtered).slice(0, 8).map((c) => ({
        id: c.id,
        label: c.name,
        sublabel: [c.customerCode, c.phone].filter(Boolean).join(' · '),
        value: c.name,
        meta: formatVnd(c.totalSpent, locale),
      }))}
      searchPlaceholder={t('customersSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      activeFilters={
        subTab === 'customers' && segmentFilter !== 'all'
          ? ([
              {
                id: 'segment',
                label: `${t('colSegment')}: ${getSegmentMeta(segmentFilter).text}`,
                onRemove: () => setSegmentFilter('all'),
              },
            ] satisfies PageActiveFilter[])
          : []
      }
      onResetFilters={() => setSegmentFilter('all')}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 dark:border-white/10 dark:bg-white/[0.04]"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'customers'}
              onClick={() => setSubTab('customers')}
              className={cn(
                'h-7 rounded-md px-3 text-xs font-normal transition-colors whitespace-nowrap',
                subTab === 'customers'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              {t('tabCustomers')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'segments'}
              onClick={() => setSubTab('segments')}
              className={cn(
                'h-7 rounded-md px-3 text-xs font-normal transition-colors whitespace-nowrap',
                subTab === 'segments'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              {t('tabCustomerSegments')} ({customerSegments.length})
            </button>
          </div>

          {subTab === 'customers' && (
            <DropdownMenu
              actions={filterActions}
              align="left"
              sheetTitle={t('colSegment')}
              widthClass="w-44"
              trigger={({ toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
                >
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    {t('colSegment')}: {activeSegmentLabel}
                  </span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </button>
              )}
            />
          )}
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {subTab === 'customers'
            ? paginatedCustomers.total
            : `${filteredSegments.length} / ${customerSegments.length}`}{' '}
          {t('recordsCount')}
        </span>
      }
      loading={subTab === 'customers' ? paginatedCustomers.loading : false}
      fill
    >
      {subTab === 'segments' ? (
        <GridList
          items={filteredSegments}
          columns={segmentColumns}
          viewMode={viewMode}
          scrollable
          emptyTitle={t('segmentEmpty')}
          onRowClick={openEditSegment}
          rowActions={(item) => [
            {
              id: 'edit',
              label: t('actionEdit'),
              icon: Edit3,
              onSelect: () => openEditSegment(item),
            },
            {
              id: 'delete',
              label: t('deleteConfirmBtn'),
              icon: Trash2,
              tone: 'danger',
              onSelect: () => setDeleteSegTarget(item),
            },
          ]}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEditSegment(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {item.code}
                  </div>
                  <h3 className="mt-0.5 truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                  {item.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {item.description}
                    </p>
                  )}
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                <StatusBadge
                  label={item.freeShipping ? t('segmentFreeShipping') : t('segmentStandardShipping')}
                  tone={item.freeShipping ? 'success' : 'neutral'}
                />
                <span className="font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                  -{item.defaultDiscountPercent}%
                </span>
              </div>
            </article>
          )}
        />
      ) : (
      <GridList
        items={filtered}
        columns={columns}
        viewMode={viewMode}
        loading={paginatedCustomers.loading && filtered.length === 0}
        scrollable
        hasMore={dbConnected && paginatedCustomers.hasMore}
        loadingMore={paginatedCustomers.loadingMore}
        onLoadMore={paginatedCustomers.loadMore}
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
                  <span className={cn('font-sans font-medium', getSegmentMeta(item.segment).color)}>
                    {getSegmentMeta(item.segment).text}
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
      )}

      {/* Customer Profile Detail Slideover (Tabbed + Prev/Next) */}
      <ResponsiveSlideover
        open={Boolean(detailCustomer)}
        onClose={() => {
          setDetailCustomer(null);
          setDetailTab('profile');
          setDetailQuotations([]);
          setDetailSummary(null);
          setInspectedOrder(null);
        }}
        title={detailCustomer?.name ?? ''}
        description={
          detailCustomer
            ? `${detailCustomer.customerCode} · ${getSegmentMeta(detailCustomer.segment).text}`
            : undefined
        }
        icon={User}
        size="lg"
        tabs={
          [
            { id: 'profile', label: t('slideoverTabProfile'), icon: User },
            {
              id: 'addresses',
              label: t('slideoverTabAddressesBank'),
              icon: MapPin,
              badge:
                (detailCustomer?.addresses?.length ?? 0) +
                  (detailCustomer?.bankAccounts?.length ?? 0) || undefined,
            },
            {
              id: 'orders',
              label: t('customerOrderHistory'),
              icon: ShoppingBag,
              badge: matchedOrders.length || undefined,
            },
            {
              id: 'quotations',
              label: t('custTabQuotations'),
              icon: FileText,
              badge: detailQuotations.length || undefined,
            },
          ] satisfies SlideoverTab[]
        }
        activeTab={detailTab}
        onTabChange={(id) =>
          setDetailTab(id as 'profile' | 'addresses' | 'orders' | 'quotations')
        }
        navigation={(() => {
          const idx = detailCustomer ? filtered.findIndex((c) => c.id === detailCustomer.id) : -1;
          if (idx < 0) return undefined;
          return {
            currentIndex: idx,
            total: filtered.length,
            onPrev: () => {
              if (idx > 0) setDetailCustomer(filtered[idx - 1]);
            },
            onNext: () => {
              if (idx < filtered.length - 1) setDetailCustomer(filtered[idx + 1]);
            },
          };
        })()}
        footer={
          detailCustomer && (
            <Button
              type="button"
              size="sm"
              onClick={() => openEdit(detailCustomer)}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{t('actionEdit')}</span>
            </Button>
          )
        }
      >
        {detailCustomer && detailTab === 'profile' && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
              {detailCustomer.avatar ? (
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/5">
                  <SmartImage
                    src={detailCustomer.avatar}
                    alt={detailCustomer.name}
                    width={48}
                    height={48}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[var(--tm-hairline)] bg-indigo-500/10 text-base font-medium text-indigo-600 dark:text-indigo-300">
                  {(detailCustomer.name || '?').trim().charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                    {detailCustomer.name}
                  </span>
                  <StatusBadge
                    label={detailCustomer.active ? t('statusActive') : t('statusInactive')}
                    tone={detailCustomer.active ? 'success' : 'neutral'}
                  />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  <CopyableText value={detailCustomer.customerCode} label={t('colCustomerCode')} />
                  {detailCustomer.gender && (
                    <span>
                      ·{' '}
                      {detailCustomer.gender === 'male'
                        ? t('customerGenderMale')
                        : detailCustomer.gender === 'female'
                          ? t('customerGenderFemale')
                          : t('customerGenderOther')}
                    </span>
                  )}
                  {detailCustomer.birthday && <span>· {detailCustomer.birthday}</span>}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colTotalOrders')}</p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                  {detailCustomer.totalOrders}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colTotalSpent')}</p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(detailCustomer.totalSpent, locale)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('fieldLoyaltyPoints')}
                </p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-amber-600 dark:text-amber-400">
                  {(detailCustomer.loyaltyPoints ?? 0).toLocaleString(
                    locale === 'vi' ? 'vi-VN' : 'en-US'
                  )}
                </p>
              </div>
            </div>

            {resolved360Summary && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('cust360DebtLabel')}
                  </p>
                  <p
                    className={cn(
                      'mt-1 font-mono text-xs font-medium tabular-nums',
                      resolved360Summary.unpaidTotal > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-700 dark:text-slate-200'
                    )}
                  >
                    {formatVnd(resolved360Summary.unpaidTotal, locale)}
                  </p>
                  {resolved360Summary.unpaidOrdersCount > 0 && (
                    <p className="mt-0.5 text-[10px] text-rose-500/80 dark:text-rose-400/80">
                      {resolved360Summary.unpaidOrdersCount} {t('cust360UnpaidOrdersHint')}
                    </p>
                  )}
                </div>
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('cust360PaidLabel')}
                  </p>
                  <p className="mt-1 font-mono text-xs font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatVnd(resolved360Summary.paidTotal, locale)}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('cust360AvgOrderLabel')}
                  </p>
                  <p className="mt-1 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-white">
                    {formatVnd(resolved360Summary.avgOrderValue, locale)}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('cust360QuotationsLabel')}
                  </p>
                  <p className="mt-1 font-mono text-xs font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                    {resolved360Summary.convertedQuotationsCount} /{' '}
                    {resolved360Summary.quotationsCount}
                  </p>
                  {resolved360Summary.lastOrderAt && (
                    <p className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                      {t('cust360LastOrderLabel')}:{' '}
                      {(() => {
                        const dt = new Date(resolved360Summary.lastOrderAt);
                        return Number.isNaN(dt.getTime())
                          ? resolved360Summary.lastOrderAt
                          : dt.toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US');
                      })()}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 px-3.5 text-xs dark:divide-white/[0.06] dark:border-white/10">
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldPhone')}</span>
                <CopyableText
                  value={detailCustomer.phone}
                  label={t('fieldPhone')}
                  textClassName="text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldEmail')}</span>
                <CopyableText
                  value={detailCustomer.email}
                  label={t('fieldEmail')}
                  mono={false}
                  textClassName="text-slate-900 dark:text-slate-100"
                />
              </div>
              {detailCustomer.segmentCode && (
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">
                    {t('fieldSegmentCode')}
                  </span>
                  <CopyableText
                    value={detailCustomer.segmentCode}
                    label={t('fieldSegmentCode')}
                    textClassName="text-indigo-600 dark:text-indigo-400"
                  />
                </div>
              )}
              {detailCustomer.hubUserId && (
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">{t('fieldHubUserId')}</span>
                  <CopyableText
                    value={detailCustomer.hubUserId}
                    label={t('fieldHubUserId')}
                    textClassName="text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
              {detailCustomer.address && (
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <span className="shrink-0 text-slate-500 dark:text-slate-400">
                    {t('fieldAddress')}
                  </span>
                  <div className="flex items-start gap-1 text-right text-slate-900 dark:text-slate-100">
                    <span>{detailCustomer.address}</span>
                    <CopyButton value={detailCustomer.address} label={t('fieldAddress')} />
                  </div>
                </div>
              )}
            </div>

            {detailCustomer.note && (
              <p className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/35 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                {detailCustomer.note}
              </p>
            )}
          </div>
        )}

        {detailCustomer && detailTab === 'addresses' && (
          <div className="space-y-4">
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <MapPin className="h-3.5 w-3.5" />
                <span>
                  {t('customerSectionAddresses')} ({detailCustomer.addresses?.length ?? 0})
                </span>
              </h4>
              {detailCustomer.addresses && detailCustomer.addresses.length > 0 ? (
                <div className="space-y-2">
                  {detailCustomer.addresses.map((addr, idx) => {
                    const addrLine = [addr.street, addr.ward, addr.district, addr.city]
                      .filter(Boolean)
                      .join(', ');
                    return (
                      <div
                        key={addr.id || idx}
                        className="rounded-lg border border-slate-200/80 p-3 text-xs dark:border-white/10"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {addr.label || addr.recipientName || `#${idx + 1}`}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {addr.isDefault && (
                              <StatusBadge label={t('customerDefaultBadge')} tone="info" />
                            )}
                            {addrLine && <CopyButton value={addrLine} label={t('fieldAddress')} />}
                          </div>
                        </div>
                        {(addr.recipientName || addr.phone) && (
                          <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {addr.recipientName && <span>{addr.recipientName}</span>}
                            {addr.recipientName && addr.phone && <span aria-hidden="true">·</span>}
                            {addr.phone && (
                              <CopyableText
                                value={addr.phone}
                                label={t('fieldPhone')}
                                textClassName="text-[11px]"
                              />
                            )}
                          </div>
                        )}
                        <p className="mt-1 text-slate-700 dark:text-slate-200">
                          {addrLine || '—'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-lg border border-[var(--tm-hairline)] p-3 text-xs text-slate-500 dark:text-slate-400">
                  {detailCustomer.address || t('emptyDesc')}
                </p>
              )}
            </div>

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <CreditCard className="h-3.5 w-3.5" />
                <span>
                  {t('customerSectionBankAccounts')} ({detailCustomer.bankAccounts?.length ?? 0})
                </span>
              </h4>
              {detailCustomer.bankAccounts && detailCustomer.bankAccounts.length > 0 ? (
                <div className="space-y-2">
                  {detailCustomer.bankAccounts.map((bank, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200/80 p-3 text-xs dark:border-white/10"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {bank.bankName}
                          {bank.branch ? ` · ${bank.branch}` : ''}
                        </span>
                        {bank.isDefault && (
                          <StatusBadge label={t('customerDefaultBadge')} tone="info" />
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-slate-700 dark:text-slate-200">
                        <CopyableText
                          value={bank.accountNumber}
                          label={t('customerSectionBankAccounts')}
                        />
                        {bank.accountHolder && (
                          <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                            · {bank.accountHolder}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-[var(--tm-hairline)] p-3 text-xs text-slate-500 dark:text-slate-400">
                  {t('emptyDesc')}
                </p>
              )}
            </div>
          </div>
        )}

        {detailCustomer && detailTab === 'orders' && (
          <div>
            {matchedOrders.length === 0 ? (
              <p className="rounded-lg border border-slate-200/80 p-4 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                {t('customerNoOrders')}
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
                {matchedOrders.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setInspectedOrder(ord)}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                          {ord.orderCode}
                        </span>
                        <CopyButton value={ord.orderCode} label={t('colOrderCode')} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {ord.createdAt} · {ord.items.length} {t('orderItemsList').toLowerCase()}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {formatVnd(ord.total, locale)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ord.status}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {detailCustomer && detailTab === 'quotations' && (
          <div>
            {detailQuotations.length === 0 ? (
              <p className="rounded-lg border border-slate-200/80 p-4 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                {t('cust360NoQuotations')}
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
                {detailQuotations.map((qt) => (
                  <div
                    key={qt.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                          {qt.quotationCode}
                        </span>
                        <CopyButton value={qt.quotationCode} label={t('quotationColCode')} />
                        <StatusBadge
                          label={
                            qt.status === 'converted'
                              ? t('quotationStatusConverted')
                              : qt.status === 'accepted'
                                ? t('quotationStatusAccepted')
                                : qt.status === 'sent'
                                  ? t('quotationStatusSent')
                                  : qt.status === 'rejected'
                                    ? t('quotationStatusRejected')
                                    : qt.status === 'expired'
                                      ? t('quotationStatusExpired')
                                      : t('quotationStatusDraft')
                          }
                          tone={
                            qt.status === 'converted' || qt.status === 'accepted'
                              ? 'success'
                              : qt.status === 'sent'
                                ? 'info'
                                : qt.status === 'rejected'
                                  ? 'danger'
                                  : qt.status === 'expired'
                                    ? 'warning'
                                    : 'neutral'
                          }
                        />
                        {qt.convertedOrderCode && (
                          <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                            → {qt.convertedOrderCode}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                        {qt.title || qt.customerName} · {qt.createdAt}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVnd(qt.total, locale)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </ResponsiveSlideover>

      {/* Nested Quick-View Modal for an Order from Customer History */}
      <ResponsiveModal
        open={Boolean(inspectedOrder)}
        onClose={() => setInspectedOrder(null)}
        title={inspectedOrder ? `${t('orderDetailsTitle')} ${inspectedOrder.orderCode}` : ''}
        description={
          inspectedOrder
            ? `${inspectedOrder.customerName} · ${inspectedOrder.createdAt}`
            : undefined
        }
        icon={ShoppingBag}
        size="md"
      >
        {inspectedOrder && (
          <div className="space-y-3.5 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                <p className="text-[11px] text-slate-500">{t('colStatus')}</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  {inspectedOrder.status}
                </p>
              </div>
              <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                <p className="text-[11px] text-slate-500">{t('colPayment')}</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  {inspectedOrder.paymentStatus}
                </p>
              </div>
              <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                <p className="text-[11px] text-slate-500">{t('colTotal')}</p>
                <p className="mt-0.5 font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(inspectedOrder.total, locale)}
                </p>
              </div>
            </div>

            {inspectedOrder.items.length > 0 && (
              <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)]">
                {inspectedOrder.items.map((line, i) => (
                  <div
                    key={`${line.sku}-${i}`}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {line.productName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {line.quantity} × {formatVnd(line.unitPrice, locale)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVnd(line.lineTotal, locale)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1 rounded-md border border-[var(--tm-hairline)] p-3">
              <div className="flex justify-between text-slate-500">
                <span>{t('orderSubtotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(inspectedOrder.subtotal, locale)}
                </span>
              </div>
              {inspectedOrder.discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>{t('fieldDiscount')}</span>
                  <span className="font-mono tabular-nums">
                    -{formatVnd(inspectedOrder.discount, locale)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--tm-hairline)] pt-1.5 font-medium text-slate-900 dark:text-white">
                <span>{t('colTotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(inspectedOrder.total, locale)}
                </span>
              </div>
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Create / Edit Customer Segment Slideover */}
      <ResponsiveSlideover
        open={segFormOpen}
        onClose={() => setSegFormOpen(false)}
        title={editingSeg ? t('segmentEditTitle') : t('segmentCreateTitle')}
        size="sm"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSegFormOpen(false)}
              className="h-9 rounded-md font-normal"
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={segSaving || !segCode.trim() || !segTitle.trim()}
              onClick={() => void handleSaveSegment()}
              className="h-9 rounded-md bg-indigo-600 font-normal text-white hover:bg-indigo-500"
            >
              {t('save')}
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          {segError && (
            <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {segError}
            </div>
          )}
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('segmentFieldCode')} *
            </span>
            <AppInput
              type="text"
              maxLength={40}
              value={segCode}
              onChange={(e) => setSegCode(e.target.value.toUpperCase())}
              className="mt-1.5 font-mono uppercase"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('segmentFieldTitle')} *
            </span>
            <AppInput
              type="text"
              maxLength={120}
              value={segTitle}
              onChange={(e) => setSegTitle(e.target.value)}
              className="mt-1.5"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('segmentFieldDiscount')}
              </span>
              <AppInput
                type="number"
                min={0}
                max={100}
                value={segDiscount}
                onChange={(e) =>
                  setSegDiscount(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                }
                className="mt-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('segmentFieldSort')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={segSort}
                onChange={(e) => setSegSort(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 font-mono tabular-nums"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={segFreeShip}
              onChange={(e) => setSegFreeShip(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{t('segmentFreeShipping')}</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('segmentFieldMinSpent')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={segMinSpent}
                onChange={(e) => setSegMinSpent(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('segmentFieldMinOrders')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={segMinOrders}
                onChange={(e) => setSegMinOrders(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 font-mono tabular-nums"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldOrderNote')}
            </span>
            <AppTextarea
              rows={2}
              maxLength={400}
              value={segDesc}
              onChange={(e) => setSegDesc(e.target.value)}
              className="mt-1.5"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteSegTarget)}
        onClose={() => setDeleteSegTarget(null)}
        onConfirm={() => {
          if (!deleteSegTarget) return;
          const id = deleteSegTarget.id;
          void apiFetch(`/api/customer-segments/${encodeURIComponent(id)}`, {
            method: 'DELETE',
          }).then((res) => {
            if (res.ok) {
              setCustomerSegments((prev) => prev.filter((s) => s.id !== id));
              showToast(t('toastDeletedSegment'));
            }
          });
          setDeleteSegTarget(null);
        }}
        title={t('segmentDeleteConfirmTitle')}
        message={
          deleteSegTarget
            ? `${deleteSegTarget.code} · ${deleteSegTarget.title}. ${t('segmentDeleteConfirmDesc')}`
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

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
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={validImportRows.length === 0 || importing}
              onClick={() => void handleConfirmCustomerImport()}
              className="btn-glass-primary min-h-[40px] gap-1.5 px-4 disabled:opacity-45"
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
            <label className="btn-glass-primary min-h-[38px] cursor-pointer gap-2 px-3.5">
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
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('importCsvDownloadTemplate')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCustomerJsonTemplate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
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
                          <span className={cn('font-medium', getSegmentMeta(row.segment).color)}>
                            {getSegmentMeta(row.segment).text}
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
