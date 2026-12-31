'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import dynamic from 'next/dynamic';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileJson,
  MapPin,
  Plus,
  Printer,
  ShoppingBag,
  Truck,
  Warehouse,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { CopyableText, CopyButton } from '@/components/tm-ui/CopyButton';
import { FloatingBulkBar } from '@/components/tm-ui/FloatingBulkBar';
import { GridList } from '@/components/tm-ui/GridList';
import { KanbanBoard, type KanbanColumnDef } from '@/components/tm-ui/KanbanBoard';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { resolveInventoryCapabilities } from '@/lib/inventoryPolicy';
import type { InventoryPolicyConfig } from '@/lib/systemConfig';
import { Page, type PageActiveFilter } from '@/components/tm-ui/Page';
import { SavedViewsBar } from '@/components/tm-ui/SavedViewsBar';
import { ServerPaginationBar } from '@/components/tm-ui/ServerPaginationBar';
import {
  PrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/tm-ui/PrintableDocumentModal';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover, type SlideoverTab } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '../useSearchAutocomplete';
import {
  formatVnd,
  type OrderItem,
  type OrderType,
  type ProductItem,
  type SupplierItem,
  type WarehouseItem,
} from '../types';
import { OrderFulfillmentPanel } from './OrderFulfillmentPanel';
import { OrderPaymentPanel } from './orders/OrderPaymentPanel';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';

const OrderFormWorkspace = dynamic(
  () => import('./orders/OrderFormWorkspace').then((m) => m.OrderFormWorkspace),
  { ssr: false }
);

interface OrdersViewProps {
  orders: OrderItem[];
  setOrders: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  suppliers?: SupplierItem[];
  warehouses?: WarehouseItem[];
  inventoryPolicy?: InventoryPolicyConfig;
  onOpenShipping?: () => void;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function OrdersView({
  orders,
  setOrders: setParentOrders,
  products,
  setProducts,
  suppliers = [],
  warehouses = [],
  inventoryPolicy,
  onOpenShipping,
  dbConnected,
  showToast,
}: OrdersViewProps) {
  const { locale, t } = useI18n();
  const invCaps = useMemo(
    () => resolveInventoryCapabilities({ policy: inventoryPolicy }),
    [inventoryPolicy]
  );
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
    apply: applySearch,
  } = useDeferredSearch('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderItem['status']>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | OrderType>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailOrder, setDetailOrder] = useState<OrderItem | null>(null);
  const [detailTab, setDetailTab] = useState<'items' | 'payment' | 'fulfillment'>('items');
  const [printTarget, setPrintTarget] = useState<OrderItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OrderItem | null>(null);
  const [kanbanMovingId, setKanbanMovingId] = useState<string | null>(null);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkOrderAction, setBulkOrderAction] = useState<
    '' | 'confirmed' | 'shipping' | 'completed' | 'paid' | 'unpaid'
  >('');
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);

  // Full-page Create Order Workspace
  const [createOpen, setCreateOpen] = useState(false);

  const statusMeta: Record<OrderItem['status'], { text: string; color: string }> = {
    pending: { text: t('orderStatusPending'), color: 'text-amber-600 dark:text-amber-400' },
    confirmed: { text: t('orderStatusConfirmed'), color: 'text-indigo-600 dark:text-indigo-400' },
    shipping: { text: t('orderStatusShipping'), color: 'text-sky-600 dark:text-sky-400' },
    completed: { text: t('orderStatusCompleted'), color: 'text-emerald-600 dark:text-emerald-400' },
    cancelled: { text: t('orderStatusCancelled'), color: 'text-slate-400' },
  };

  const paymentMeta: Record<OrderItem['paymentStatus'], { text: string; color: string }> = {
    unpaid: { text: t('paymentUnpaid'), color: 'text-amber-600 dark:text-amber-400' },
    partial: { text: t('paymentPartial'), color: 'text-sky-600 dark:text-sky-400' },
    paid: { text: t('paymentPaid'), color: 'text-emerald-600 dark:text-emerald-400' },
    refunded: { text: t('paymentRefunded'), color: 'text-slate-500 dark:text-slate-400' },
  };

  const channelLabel: Record<OrderItem['channel'], string> = {
    pos: t('orderChannelPos'),
    website: t('orderChannelWebsite'),
    wholesale: t('orderChannelWholesale'),
  };

  const orderTypeLabel: Record<OrderType, string> = {
    retail: t('orderTypeRetail'),
    wholesale: t('orderTypeWholesale'),
    project_tender: t('orderTypeProjectTender'),
  };

  const openCreateModal = () => {
    setCreateOpen(true);
  };

  const updateOrderPatch = async (
    order: OrderItem,
    patch: Partial<Pick<OrderItem, 'status' | 'paymentStatus'>>
  ) => {
    if (
      order.status === 'cancelled' &&
      patch.status !== undefined &&
      patch.status !== 'cancelled'
    ) {
      showToast(t('orderReopenBlocked'));
      return;
    }

    const isCancelling = order.status !== 'cancelled' && patch.status === 'cancelled';

    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/orders/${encodeURIComponent(order.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (res.status === 409) {
          showToast(t('orderTransitionBlocked'));
          return;
        }
      } catch {
        // Fall through to local update
      }
    }

    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...patch } : o)));
    if (detailOrder?.id === order.id) {
      setDetailOrder((curr) => (curr ? { ...curr, ...patch } : null));
    }
    if (isCancelling && order.items.length > 0) {
      setProducts((prev) =>
        prev.map((p) => {
          const restoredQty = order.items
            .filter((l) => l.productId === p.id)
            .reduce((s, l) => s + l.quantity, 0);
          if (!restoredQty) return p;
          const nextStock = p.stock + restoredQty;
          return {
            ...p,
            stock: nextStock,
            status: nextStock > 0 && p.status === 'out_of_stock' ? 'active' : p.status,
          };
        })
      );
    }
    showToast(
      isCancelling ? t('orderCancelledRestored') : t('toastUpdatedOrder')
    );
  };

  const orderFilters = useMemo(
    () => ({ status: statusFilter, orderType: orderTypeFilter }),
    [statusFilter, orderTypeFilter]
  );
  const paginatedOrders = useServerPaginatedResource<OrderItem>({
    endpoint: '/api/orders',
    enabled: dbConnected,
    fallbackItems: orders,
    defaultLimit: 50,
    query: submittedSearch,
    debounceMs: 0,
    filters: orderFilters,
    accumulate: true,
  });

  const orderAutocomplete = useSearchAutocomplete<OrderItem>({
    endpoint: '/api/orders',
    enabled: dbConnected,
    query: search,
    submittedQuery: submittedSearch,
    filters: orderFilters,
    limit: 8,
  });

  const { setItems: setPaginatedOrderItems } = paginatedOrders;
  const setOrders: React.Dispatch<React.SetStateAction<OrderItem[]>> = useCallback(
    (updater) => {
      setParentOrders(updater);
      setPaginatedOrderItems(updater);
    },
    [setParentOrders, setPaginatedOrderItems]
  );

  const filtered = useMemo(() => {
    if (dbConnected) return paginatedOrders.items;
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (orderTypeFilter !== 'all' && (o.orderType ?? 'retail') !== orderTypeFilter) return false;
      return matchesSearch(
        search,
        o.orderCode,
        o.customerName,
        o.customerPhone,
        o.packageCode,
        o.investorName,
        o.receivingUnit
      );
    });
  }, [dbConnected, paginatedOrders.items, orders, search, statusFilter, orderTypeFilter]);

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-order',
        label: t('actionCreateOrder'),
        icon: Plus,
        primary: true,
        onSelect: openCreateModal,
      },
      {
        id: 'export-orders-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-orders.csv',
            [
              t('colOrderCode'),
              t('colCustomer'),
              t('fieldChannel'),
              t('colTotal'),
              t('colPayment'),
              t('colStatus'),
              t('colUpdated'),
            ],
            filtered.map((o) => [
              o.orderCode,
              o.customerName,
              channelLabel[o.channel],
              o.total,
              paymentMeta[o.paymentStatus].text,
              statusMeta[o.status].text,
              o.createdAt,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-orders-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-orders.json', {
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, products, filtered]
  );

  const activeFilterChips = useMemo<PageActiveFilter[]>(() => {
    const chips: PageActiveFilter[] = [];
    if (orderTypeFilter !== 'all') {
      chips.push({
        id: 'orderType',
        label: `${t('orderTypeLabel')}: ${orderTypeLabel[orderTypeFilter]}`,
        onRemove: () => setOrderTypeFilter('all'),
      });
    }
    if (statusFilter !== 'all') {
      chips.push({
        id: 'status',
        label: `${t('colStatus')}: ${statusMeta[statusFilter].text}`,
        onRemove: () => setStatusFilter('all'),
      });
    }
    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderTypeFilter, statusFilter, locale]);

  const resetAllFilters = () => {
    setOrderTypeFilter('all');
    setStatusFilter('all');
  };

  const detailOrderIndex = useMemo(
    () => (detailOrder ? filtered.findIndex((o) => o.id === detailOrder.id) : -1),
    [detailOrder, filtered]
  );

  const detailSlideoverTabs = useMemo<SlideoverTab[]>(
    () => [
      {
        id: 'items',
        label: t('slideoverTabOrderItems'),
        icon: ShoppingBag,
        badge: detailOrder ? detailOrder.items.length : undefined,
      },
      {
        id: 'payment',
        label: t('colPayment'),
        icon: CreditCard,
      },
      ...(invCaps.trackingEnabled
        ? [
            {
              id: 'fulfillment',
              label: t('slideoverTabFulfillment'),
              icon: Truck,
            },
          ]
        : []),
    ],
    [t, detailOrder, invCaps.trackingEnabled]
  );

  const buildOrderActions = (item: OrderItem): PageAction[] => {
    const acts: PageAction[] = [
      {
        id: 'view',
        label: t('orderDetailsTitle'),
        icon: Eye,
        onSelect: () => setDetailOrder(item),
      },
      {
        id: 'print',
        label: t('docPrintAction'),
        icon: Printer,
        onSelect: () => setPrintTarget(item),
      },
    ];
    if (
      (item.paymentStatus === 'unpaid' || item.paymentStatus === 'partial') &&
      item.status !== 'cancelled'
    ) {
      acts.push({
        id: 'mark-paid',
        label: t('orderMarkPaid'),
        icon: CreditCard,
        onSelect: () => void updateOrderPatch(item, { paymentStatus: 'paid' }),
      });
    }
    if (item.status === 'pending') {
      acts.push({
        id: 'confirm',
        label: t('orderNextConfirm'),
        icon: CheckCircle2,
        onSelect: () => void updateOrderPatch(item, { status: 'confirmed' }),
      });
    }
    if (item.status === 'confirmed') {
      acts.push({
        id: 'ship',
        label: t('orderNextShip'),
        icon: Truck,
        onSelect: () => void updateOrderPatch(item, { status: 'shipping' }),
      });
    }
    if (item.status === 'shipping') {
      acts.push({
        id: 'complete',
        label: t('orderNextComplete'),
        icon: CheckCircle2,
        onSelect: () => void updateOrderPatch(item, { status: 'completed', paymentStatus: 'paid' }),
      });
    }
    if (item.status !== 'completed' && item.status !== 'cancelled') {
      acts.push({
        id: 'cancel',
        label: t('orderCancelAction'),
        icon: XCircle,
        tone: 'danger',
        onSelect: () => setCancelTarget(item),
      });
    }
    return acts;
  };

  const columns: GridColumn<OrderItem>[] = [
    {
      key: 'orderCode',
      label: t('colOrderCode'),
      widthClass: 'w-44',
      render: (item) => (
        <div>
          <div className="flex items-center gap-1.5">
            <CopyableText
              value={item.orderCode}
              label={t('colOrderCode')}
              revealOnHover
              textClassName="text-xs font-semibold text-slate-900 dark:text-slate-100"
            />
            {item.orderType === 'project_tender' && (
              <span className="inline-flex items-center gap-0.5 rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-300">
                <Briefcase className="h-2.5 w-2.5" />
                <span>{item.packageCode || t('orderTypeProjectTender')}</span>
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {item.createdAt}
            {item.dueDate ? ` · ${t('orderFieldDueDate')}: ${item.dueDate}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'customer',
      label: t('colCustomer'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.customerName}
          </div>
          {(item.investorName || item.customerPhone) && (
            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              {item.investorName ? <span className="truncate">{item.investorName}</span> : null}
              {item.investorName && item.customerPhone ? <span aria-hidden="true">·</span> : null}
              {item.customerPhone ? (
                <CopyableText
                  value={item.customerPhone}
                  label={t('fieldPhone')}
                  revealOnHover
                  textClassName="text-[11px]"
                />
              ) : null}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'channel',
      label: t('colChannel'),
      widthClass: 'w-28',
      render: (item) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {channelLabel[item.channel]}
        </span>
      ),
    },
    {
      key: 'payment',
      label: t('colPayment'),
      widthClass: 'w-32',
      render: (item) => (
        <span className={cn('text-xs font-medium', paymentMeta[item.paymentStatus].color)}>
          {paymentMeta[item.paymentStatus].text}
        </span>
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
      key: 'total',
      label: t('colTotal'),
      align: 'right',
      widthClass: 'w-36',
      render: (item) => (
        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          {formatVnd(item.total, locale)}
        </span>
      ),
    },
  ];

  const handleExecuteBulkOrders = async () => {
    if (selectedIds.length === 0 || !bulkOrderAction || bulkRunning) return;
    setBulkRunning(true);
    try {
      const isPayment = bulkOrderAction === 'paid' || bulkOrderAction === 'unpaid';
      const body = isPayment
        ? { action: 'set_payment', ids: selectedIds, paymentStatus: bulkOrderAction }
        : { action: 'set_status', ids: selectedIds, status: bulkOrderAction };

      if (dbConnected) {
        const res = await apiFetch('/api/orders/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          showToast(data?.error || t('bulkToastFailed'));
          return;
        }
        if (Array.isArray(data.items)) {
          const updatedMap = new Map<string, OrderItem>(
            (data.items as OrderItem[]).map((item) => [item.id, item])
          );
          setOrders((prev) => prev.map((o) => updatedMap.get(o.id) ?? o));
        }
      } else {
        const idSet = new Set(selectedIds);
        setOrders((prev) =>
          prev.map((o) => {
            if (!idSet.has(o.id) || o.status === 'cancelled') return o;
            if (isPayment) {
              return { ...o, paymentStatus: bulkOrderAction };
            }
            if (bulkOrderAction === 'completed') {
              return { ...o, status: 'completed', paymentStatus: 'paid' };
            }
            return { ...o, status: bulkOrderAction };
          })
        );
      }

      showToast(`${t('bulkToastSuccess')} (${selectedIds.length})`);
      setSelectedIds([]);
      setBulkOrderAction('');
    } catch {
      showToast(t('bulkToastFailed'));
    } finally {
      setBulkRunning(false);
    }
  };

  const orderKanbanColumns = useMemo<KanbanColumnDef<OrderItem, OrderItem['status']>[]>(
    () => [
      {
        id: 'pending',
        title: t('orderStatusPending'),
        tone: 'warning',
        renderSummary: (cols) => (
          <span className="font-mono tabular-nums">
            {formatVnd(cols.reduce((s, o) => s + o.total, 0), locale)}
          </span>
        ),
      },
      {
        id: 'confirmed',
        title: t('orderStatusConfirmed'),
        tone: 'info',
        renderSummary: (cols) => (
          <span className="font-mono tabular-nums">
            {formatVnd(cols.reduce((s, o) => s + o.total, 0), locale)}
          </span>
        ),
      },
      {
        id: 'shipping',
        title: t('orderStatusShipping'),
        tone: 'info',
        renderSummary: (cols) => (
          <span className="font-mono tabular-nums">
            {formatVnd(cols.reduce((s, o) => s + o.total, 0), locale)}
          </span>
        ),
      },
      {
        id: 'completed',
        title: t('orderStatusCompleted'),
        tone: 'success',
        renderSummary: (cols) => (
          <span className="font-mono tabular-nums">
            {formatVnd(cols.reduce((s, o) => s + o.total, 0), locale)}
          </span>
        ),
      },
      {
        id: 'cancelled',
        title: t('orderStatusCancelled'),
        tone: 'danger',
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const handleKanbanMoveOrder = async (item: OrderItem, nextStatus: OrderItem['status']) => {
    if (nextStatus === item.status) return;
    if (nextStatus === 'cancelled') {
      setCancelTarget(item);
      return;
    }
    setKanbanMovingId(item.id);
    try {
      await updateOrderPatch(
        item,
        nextStatus === 'completed'
          ? { status: 'completed', paymentStatus: 'paid' }
          : { status: nextStatus }
      );
    } finally {
      setKanbanMovingId(null);
    }
  };

  if (createOpen) {
    return (
      <OrderFormWorkspace
        products={products}
        dbConnected={dbConnected}
        onBack={() => setCreateOpen(false)}
        onCreated={(created, deductedLines) => {
          setOrders((prev) => [created, ...prev]);
          setProducts((prev) =>
            prev.map((p) => {
              const orderedQty = deductedLines
                .filter((l) => l.productId === p.id)
                .reduce((s, l) => s + l.quantity, 0);
              if (!orderedQty) return p;
              const nextStock = Math.max(0, p.stock - orderedQty);
              return {
                ...p,
                stock: nextStock,
                status: nextStock === 0 && p.status === 'active' ? 'out_of_stock' : p.status,
              };
            })
          );
        }}
        showToast={showToast}
      />
    );
  }

  return (
    <Page
      title={t('ordersTitle')}
      subtitle={t('ordersSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected ? orderAutocomplete.loading : false}
      searchSuggestions={(dbConnected ? orderAutocomplete.items : filtered).slice(0, 8).map((o) => ({
        id: o.id,
        label: o.orderCode,
        sublabel: [o.customerName, o.customerPhone].filter(Boolean).join(' · '),
        value: o.orderCode,
        meta: formatVnd(o.total, locale),
      }))}
      searchPlaceholder={t('ordersSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      allowKanban
      filterPopover
      activeFilters={activeFilterChips}
      onResetFilters={resetAllFilters}
      filters={
        <div className="space-y-2.5">
          <div>
            <p className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('orderTypeLabel')}
            </p>
            <AppSelect
              value={orderTypeFilter}
              onValueChange={(v) => setOrderTypeFilter(v as 'all' | OrderType)}
            >
              <option value="all">{t('orderTypeFilterAll')}</option>
              <option value="retail">{t('orderTypeRetail')}</option>
              <option value="wholesale">{t('orderTypeWholesale')}</option>
              <option value="project_tender">{t('orderTypeProjectTender')}</option>
            </AppSelect>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('colStatus')}
            </p>
            <AppSelect
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as 'all' | OrderItem['status'])}
            >
              <option value="all">{t('filterAll')}</option>
              <option value="pending">{t('orderStatusPending')}</option>
              <option value="confirmed">{t('orderStatusConfirmed')}</option>
              <option value="shipping">{t('orderStatusShipping')}</option>
              <option value="completed">{t('orderStatusCompleted')}</option>
              <option value="cancelled">{t('orderStatusCancelled')}</option>
            </AppSelect>
          </div>
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {paginatedOrders.total} {t('recordsCount')}
        </span>
      }
      footerRight={
        viewMode === 'kanban' ? (
          <ServerPaginationBar
            page={paginatedOrders.page}
            limit={paginatedOrders.limit}
            total={paginatedOrders.total}
            totalPages={paginatedOrders.totalPages}
            loading={paginatedOrders.loading}
            onPageChange={paginatedOrders.setPage}
            onLimitChange={paginatedOrders.setLimit}
          />
        ) : undefined
      }
      loading={paginatedOrders.loading}
      fill={viewMode !== 'kanban'}
    >
      <SavedViewsBar
        storageKey="orders"
        currentState={{ search, statusFilter, orderTypeFilter, viewMode }}
        builtinPresets={[
          {
            id: 'default',
            label: t('savedViewAllDefault'),
            state: { search: '', statusFilter: 'all', orderTypeFilter: 'all', viewMode: 'list' },
          },
          {
            id: 'project-tenders',
            label: t('orderTenderSavedPreset'),
            state: {
              search: '',
              statusFilter: 'all',
              orderTypeFilter: 'project_tender',
              viewMode: 'list',
            },
          },
          {
            id: 'kanban-all',
            label: t('viewKanban'),
            state: { search: '', statusFilter: 'all', orderTypeFilter: 'all', viewMode: 'kanban' },
          },
          {
            id: 'pending-only',
            label: t('orderStatusPending'),
            state: { search: '', statusFilter: 'pending', orderTypeFilter: 'all', viewMode: 'list' },
          },
        ]}
        onApplyView={(next) => {
          applySearch(next.search);
          setStatusFilter(next.statusFilter as 'all' | OrderItem['status']);
          setOrderTypeFilter((next.orderTypeFilter ?? 'all') as 'all' | OrderType);
          setViewMode(next.viewMode);
        }}
        onToast={showToast}
      />

      <FloatingBulkBar
        selectedCount={selectedIds.length}
        disabled={bulkRunning}
        onClear={() => {
          setSelectedIds([]);
          setBulkOrderAction('');
        }}
      >
        <div className="w-56">
          <AppSelect
            value={bulkOrderAction}
            onValueChange={(v) =>
              setBulkOrderAction(
                v as '' | 'confirmed' | 'shipping' | 'completed' | 'paid' | 'unpaid'
              )
            }
          >
            <option value="">{t('bulkOrderActionPlaceholder')}</option>
            <option value="confirmed">{t('bulkOrderSetConfirmed')}</option>
            <option value="shipping">{t('bulkOrderSetShipping')}</option>
            <option value="completed">{t('bulkOrderSetCompleted')}</option>
            <option value="paid">{t('bulkOrderSetPaid')}</option>
            <option value="unpaid">{t('bulkOrderSetUnpaid')}</option>
          </AppSelect>
        </div>
        <Button
          size="sm"
          disabled={!bulkOrderAction || bulkRunning}
          onClick={() => setBulkConfirmOpen(true)}
          className="ml-auto"
        >
          {bulkRunning ? t('bulkProcessing') : t('bulkApplyBtn')}
        </Button>
      </FloatingBulkBar>

      {viewMode === 'kanban' ? (
        <KanbanBoard<OrderItem, OrderItem['status']>
          items={filtered}
          loading={paginatedOrders.loading && filtered.length === 0}
          movingId={kanbanMovingId}
          getColumnId={(item) => item.status}
          canMoveTo={(item, nextStatus) => item.status !== 'cancelled' && item.status !== nextStatus}
          onMoveItem={handleKanbanMoveOrder}
          onCardClick={(item) => setDetailOrder(item)}
          columns={orderKanbanColumns}
          renderCard={(item) => (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {item.orderCode}
                </span>
                <span className="font-mono text-[11px] text-slate-400">{item.createdAt}</span>
              </div>
              <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                {item.customerName}
              </p>
              <div className="flex items-center justify-between border-t border-[var(--tm-hairline)] pt-1.5 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">
                  {channelLabel[item.channel]}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(item.total, locale)}
                </span>
              </div>
            </div>
          )}
        />
      ) : (
        <GridList
          items={filtered}
          columns={columns}
          viewMode={viewMode}
          loading={paginatedOrders.loading && filtered.length === 0}
          scrollable
          hasMore={dbConnected && paginatedOrders.hasMore}
          loadingMore={paginatedOrders.loadingMore}
          onLoadMore={paginatedOrders.loadMore}
          selectable
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onRowClick={(item) => setDetailOrder(item)}
          rowActions={buildOrderActions}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailOrder(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDetailOrder(item);
                    }
                  }}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {item.orderCode}
                    </span>
                    <span
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <CopyButton value={item.orderCode} label={t('colOrderCode')} />
                    </span>
                    {item.orderType === 'project_tender' && (
                      <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-300">
                        {item.packageCode || t('orderTypeProjectTender')}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.customerName}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {channelLabel[item.channel]} · {item.createdAt}
                    {item.dueDate ? ` · ${item.dueDate}` : ''}
                  </p>
                </div>
                <div className="shrink-0">{actionsMenu}</div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                <span className={cn('font-medium', statusMeta[item.status].color)}>
                  {statusMeta[item.status].text}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(item.total, locale)}
                </span>
              </div>
            </article>
          )}
        />
      )}

      {/* Order Detail Slideover (Tabbed + Prev/Next) */}
      <ResponsiveSlideover
        open={Boolean(detailOrder)}
        onClose={() => {
          setDetailOrder(null);
          setDetailTab('items');
        }}
        title={detailOrder ? `${t('orderDetailsTitle')} ${detailOrder.orderCode}` : ''}
        description={
          detailOrder
            ? `${detailOrder.customerName} · ${channelLabel[detailOrder.channel]} · ${detailOrder.createdAt}`
            : undefined
        }
        icon={ShoppingBag}
        size={invCaps.trackingEnabled && detailTab === 'fulfillment' ? 'xl' : 'lg'}
        tabs={detailSlideoverTabs}
        activeTab={!invCaps.trackingEnabled && detailTab === 'fulfillment' ? 'items' : detailTab}
        onTabChange={(id) => setDetailTab(id as 'items' | 'payment' | 'fulfillment')}
        navigation={
          detailOrderIndex >= 0
            ? {
                currentIndex: detailOrderIndex,
                total: filtered.length,
                onPrev: () => {
                  if (detailOrderIndex > 0) setDetailOrder(filtered[detailOrderIndex - 1]);
                },
                onNext: () => {
                  if (detailOrderIndex < filtered.length - 1) {
                    setDetailOrder(filtered[detailOrderIndex + 1]);
                  }
                },
              }
            : undefined
        }
        footer={
          detailOrder && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrintTarget(detailOrder)}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t('docPrintAction')}</span>
              </Button>
              {(detailOrder.paymentStatus === 'unpaid' || detailOrder.paymentStatus === 'partial') &&
                detailOrder.status !== 'cancelled' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void updateOrderPatch(detailOrder, { paymentStatus: 'paid' })}
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>{t('orderMarkPaid')}</span>
                  </Button>
                )}
              {detailOrder.status === 'pending' && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void updateOrderPatch(detailOrder, { status: 'confirmed' })}
                >
                  {t('orderNextConfirm')}
                </Button>
              )}
              {detailOrder.status === 'confirmed' && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void updateOrderPatch(detailOrder, { status: 'shipping' })}
                >
                  {t('orderNextShip')}
                </Button>
              )}
              {detailOrder.status === 'shipping' && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    void updateOrderPatch(detailOrder, {
                      status: 'completed',
                      paymentStatus: 'paid',
                    })
                  }
                  className="bg-emerald-600 text-white hover:bg-emerald-500"
                >
                  {t('orderNextComplete')}
                </Button>
              )}
            </>
          )
        }
      >
        {detailOrder && detailTab === 'items' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3 text-xs">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colStatus')}</p>
                <p className={cn('mt-1 font-medium', statusMeta[detailOrder.status].color)}>
                  {statusMeta[detailOrder.status].text}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3 text-xs">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colPayment')}</p>
                <p
                  className={cn(
                    'mt-1 font-medium',
                    paymentMeta[detailOrder.paymentStatus].color
                  )}
                >
                  {paymentMeta[detailOrder.paymentStatus].text}
                </p>
              </div>
              <div className="col-span-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3 text-xs sm:col-span-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colTotal')}</p>
                <p className="mt-1 font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(detailOrder.total, locale)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)] px-3.5 text-xs">
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-500 dark:text-slate-400">{t('colOrderCode')}</span>
                <CopyableText
                  value={detailOrder.orderCode}
                  label={t('colOrderCode')}
                  textClassName="font-medium text-indigo-600 dark:text-indigo-400"
                />
              </div>
              {detailOrder.customerPhone && (
                <div className="flex items-center justify-between gap-2 py-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    {t('fieldCustomerPhone')}
                  </span>
                  <CopyableText
                    value={detailOrder.customerPhone}
                    label={t('fieldCustomerPhone')}
                    textClassName="text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
              {(detailOrder.warehouseName || detailOrder.deliveryMode) && (
                <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                    <Truck className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {detailOrder.deliveryMode === 'at_counter'
                        ? t('orderDeliveryAtCounter')
                        : t('orderDeliveryShip')}
                    </span>
                  </span>
                  {detailOrder.warehouseName && (
                    <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                      <Warehouse className="h-3.5 w-3.5 text-slate-400" />
                      <span>{detailOrder.warehouseName}</span>
                    </span>
                  )}
                </div>
              )}
              {detailOrder.deliveryMode !== 'at_counter' &&
                detailOrder.shippingAddress &&
                (detailOrder.shippingAddress.street || detailOrder.shippingAddress.city) && (() => {
                  const fullAddr = [
                    detailOrder.shippingAddress.recipientName,
                    detailOrder.shippingAddress.phone,
                    detailOrder.shippingAddress.street,
                    detailOrder.shippingAddress.ward,
                    detailOrder.shippingAddress.district,
                    detailOrder.shippingAddress.city,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <div className="flex items-start justify-between gap-2 py-2 text-slate-600 dark:text-slate-300">
                      <div className="flex items-start gap-1.5 min-w-0">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{fullAddr}</span>
                      </div>
                      <CopyButton value={fullAddr} label={t('fieldAddress')} />
                    </div>
                  );
                })()}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('orderItemsList')} ({detailOrder.items.length})
              </h4>
              <div className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
                {detailOrder.items.map((line, i) => (
                  <div
                    key={`${line.sku}-${i}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {line.productName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <CopyableText
                          value={line.variantSku || line.sku}
                          label={t('fieldSku')}
                          revealOnHover
                          textClassName="text-[11px]"
                        />
                        {line.variantSku && (
                          <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-600 dark:text-indigo-300">
                            {t('colVariantSku')}: {line.variantSku}
                          </span>
                        )}
                        <span>
                          · {line.quantity} × {formatVnd(line.unitPrice, locale)}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVnd(line.lineTotal, locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 rounded-lg border border-slate-200/80 p-3.5 text-xs dark:border-white/10">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>{t('orderSubtotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(detailOrder.subtotal, locale)}
                </span>
              </div>
              {detailOrder.discount > 0 && (
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>{t('fieldDiscount')}</span>
                  <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    -{formatVnd(detailOrder.discount, locale)}
                  </span>
                </div>
              )}
              {(detailOrder.vatRate ?? 0) > 0 && (
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>
                    {t('orderVatAmountLabel')} ({detailOrder.vatRate}%)
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatVnd(
                      Math.max(
                        0,
                        detailOrder.total -
                          (detailOrder.shippingFee ?? 0) -
                          Math.max(0, detailOrder.subtotal - detailOrder.discount)
                      ),
                      locale
                    )}
                  </span>
                </div>
              )}
              {(detailOrder.shippingFee ?? 0) > 0 && (
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>{t('orderFieldShippingFee')}</span>
                  <span className="font-mono tabular-nums">
                    {formatVnd(detailOrder.shippingFee ?? 0, locale)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200/70 pt-2 text-sm font-medium text-slate-900 dark:border-white/[0.06] dark:text-white">
                <span>{t('colTotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(detailOrder.total, locale)}
                </span>
              </div>
            </div>

            {detailOrder.note && (
              <p className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/35 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                <strong className="font-medium text-slate-700 dark:text-slate-200">
                  {t('fieldOrderNote')}:{' '}
                </strong>
                {detailOrder.note}
              </p>
            )}
          </div>
        )}

        {detailOrder && detailTab === 'payment' && (
          <OrderPaymentPanel
            order={detailOrder}
            dbConnected={dbConnected}
            onOrderUpdated={(updated) => {
              setDetailOrder(updated);
              setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
            }}
            showToast={showToast}
          />
        )}

        {detailOrder && invCaps.trackingEnabled && detailTab === 'fulfillment' && (
          <OrderFulfillmentPanel
            order={detailOrder}
            dbConnected={dbConnected}
            suppliers={suppliers}
            products={products}
            warehouses={warehouses}
            onProductsUpdated={setProducts}
            onOrderUpdated={(updated) => {
              setDetailOrder(updated);
              setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
            }}
            onOpenShipping={
              onOpenShipping
                ? () => {
                    setDetailOrder(null);
                    onOpenShipping();
                  }
                : undefined
            }
            showToast={showToast}
          />
        )}
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) void updateOrderPatch(cancelTarget, { status: 'cancelled' });
        }}
        variant="warning"
        icon={XCircle}
        title={t('orderCancelAction')}
        message={
          cancelTarget
            ? t('orderCancelConfirmMsg')
                .replace('{code}', cancelTarget.orderCode)
                .replace('{customer}', cancelTarget.customerName)
            : ''
        }
        confirmLabel={t('orderCancelAction')}
      />

      <PrintableDocumentModal
        open={Boolean(printTarget)}
        onClose={() => setPrintTarget(null)}
        onPrintError={showToast}
        documentData={
          printTarget
            ? ({
                kind: 'order',
                code: printTarget.orderCode,
                issuedAt: printTarget.createdAt,
                statusText: statusMeta[printTarget.status].text,
                paymentText: paymentMeta[printTarget.paymentStatus].text,
                channelText: channelLabel[printTarget.channel],
                customerName: printTarget.customerName,
                customerPhone: printTarget.customerPhone || undefined,
                items: printTarget.items,
                subtotal: printTarget.subtotal,
                discount: printTarget.discount,
                total: printTarget.total,
                note: printTarget.note || undefined,
              } satisfies PrintableDocumentData)
            : null
        }
      />
      <ConfirmModal
        open={bulkConfirmOpen}
        onClose={() => setBulkConfirmOpen(false)}
        onConfirm={() => {
          setBulkConfirmOpen(false);
          void handleExecuteBulkOrders();
        }}
        variant="warning"
        icon={CheckCircle2}
        title={`${t('bulkConfirmTitle')} (${selectedIds.length})`}
        message={t('bulkConfirmOrdersDesc')}
      />
    </Page>
  );
}
