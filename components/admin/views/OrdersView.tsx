'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Download,
  Eye,
  FileJson,
  Filter,
  Plus,
  Printer,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { KanbanBoard, type KanbanColumnDef } from '@/components/tm-ui/KanbanBoard';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { SavedViewsBar } from '@/components/tm-ui/SavedViewsBar';
import { ServerPaginationBar } from '@/components/tm-ui/ServerPaginationBar';
import {
  PrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/tm-ui/PrintableDocumentModal';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import {
  formatVnd,
  type OrderItem,
  type OrderType,
  type ProductItem,
  type SupplierItem,
} from '../types';
import { OrderFulfillmentPanel } from './OrderFulfillmentPanel';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

interface OrdersViewProps {
  orders: OrderItem[];
  setOrders: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  suppliers?: SupplierItem[];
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
  onOpenShipping,
  dbConnected,
  showToast,
}: OrdersViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderItem['status']>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | OrderType>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailOrder, setDetailOrder] = useState<OrderItem | null>(null);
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

  // Create Order Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [channel, setChannel] = useState<OrderItem['channel']>('pos');
  const [orderType, setOrderType] = useState<OrderType>('retail');
  const [packageCode, setPackageCode] = useState('');
  const [investorName, setInvestorName] = useState('');
  const [receivingUnit, setReceivingUnit] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [vatRate, setVatRate] = useState<number>(0);
  const [discount, setDiscount] = useState<number>(0);
  const [note, setNote] = useState('');
  const [draftLines, setDraftLines] = useState<
    Array<{ productId: string; quantity: number }>
  >([]);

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
    const firstAvailable = products.find((p) => p.stock > 0) ?? products[0];
    setCustomerName('');
    setCustomerPhone('');
    setChannel('pos');
    setOrderType('retail');
    setPackageCode('');
    setInvestorName('');
    setReceivingUnit('');
    setDueDate('');
    setVatRate(0);
    setDiscount(0);
    setNote('');
    setDraftLines(firstAvailable ? [{ productId: firstAvailable.id, quantity: 1 }] : []);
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

  const resolvedLines = useMemo(() => {
    return draftLines
      .map((l) => {
        const prod = products.find((p) => p.id === l.productId);
        if (!prod) return null;
        const qty = Math.max(1, l.quantity);
        return {
          productId: prod.id,
          sku: prod.sku,
          productName: resolveLocalized(prod.name, locale, defaultContentLocale),
          quantity: qty,
          unitPrice: prod.price,
          lineTotal: qty * prod.price,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [draftLines, products, locale, defaultContentLocale]);

  const draftSubtotal = resolvedLines.reduce((s, l) => s + l.lineTotal, 0);
  const draftTaxableBase = Math.max(0, draftSubtotal - Math.min(discount, draftSubtotal));
  const safeVatRate = Math.max(0, Math.min(100, Number(vatRate) || 0));
  const draftVatAmount =
    safeVatRate > 0 ? Math.round((draftTaxableBase * safeVatRate) / 100) : 0;
  const draftTotal = draftTaxableBase + draftVatAmount;

  const handleCreateOrder = async () => {
    if (!customerName.trim() || resolvedLines.length === 0) return;

    // Client-side pre-check for local consistency
    for (const line of resolvedLines) {
      const p = products.find((x) => x.id === line.productId);
      if (p && p.stock < line.quantity) {
        showToast(t('toastInsufficientStock'));
        return;
      }
    }

    const isProject = orderType === 'project_tender';
    const payload = {
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      channel: isProject && channel === 'pos' ? ('wholesale' as const) : channel,
      orderType,
      packageCode: packageCode.trim(),
      investorName: investorName.trim(),
      receivingUnit: receivingUnit.trim(),
      dueDate: dueDate.trim(),
      vatRate: safeVatRate,
      items: resolvedLines.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        productName: l.productName,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
      })),
      discount: Math.max(0, Math.round(discount)),
      paymentStatus: !isProject && channel === 'pos' ? ('paid' as const) : ('unpaid' as const),
      status: !isProject && channel === 'pos' ? ('completed' as const) : ('pending' as const),
      note: note.trim(),
    };

    if (dbConnected) {
      try {
        const idempotencyKey =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `ord-${crypto.randomUUID()}`
            : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const res = await apiFetch('/api/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(payload),
        });
        if (res.status === 409) {
          showToast(t('toastInsufficientStock'));
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setOrders((prev) => [data.item, ...prev]);
            // Sync local product stock view
            setProducts((prev) =>
              prev.map((p) => {
                const orderedQty = resolvedLines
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
            showToast(t('toastCreatedOrder'));
            setCreateOpen(false);
            return;
          }
        }
      } catch {
        // Fall through locally
      }
    }

    const created: OrderItem = {
      id: `ord-${Date.now()}`,
      orderCode: `DH-2611-${String(Math.floor(1000 + Math.random() * 9000))}`,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      customerEmail: '',
      channel: payload.channel,
      orderType: payload.orderType,
      packageCode: payload.packageCode,
      investorName: payload.investorName,
      receivingUnit: payload.receivingUnit,
      dueDate: payload.dueDate,
      vatRate: payload.vatRate,
      linkedPurchaseOrderIds: [],
      items: resolvedLines,
      subtotal: draftSubtotal,
      discount: payload.discount,
      total: draftTotal,
      paymentStatus: payload.paymentStatus,
      status: payload.status,
      note: payload.note,
      createdAt: '25/11/2026',
    };
    setOrders((prev) => [created, ...prev]);
    setProducts((prev) =>
      prev.map((p) => {
        const orderedQty = resolvedLines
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
    showToast(t('toastCreatedOrder'));
    setCreateOpen(false);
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
    query: search,
    filters: orderFilters,
    accumulate: true,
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
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (orderTypeFilter !== 'all' && (o.orderType ?? 'retail') !== orderTypeFilter) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        (o.packageCode ?? '').toLowerCase().includes(q) ||
        (o.investorName ?? '').toLowerCase().includes(q) ||
        (o.receivingUnit ?? '').toLowerCase().includes(q)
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

  const orderTypeFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('orderTypeFilterAll'), onSelect: () => setOrderTypeFilter('all') },
      { id: 'retail', label: t('orderTypeRetail'), onSelect: () => setOrderTypeFilter('retail') },
      {
        id: 'wholesale',
        label: t('orderTypeWholesale'),
        onSelect: () => setOrderTypeFilter('wholesale'),
      },
      {
        id: 'project_tender',
        label: t('orderTypeProjectTender'),
        onSelect: () => setOrderTypeFilter('project_tender'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const filterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'pending', label: t('orderStatusPending'), onSelect: () => setStatusFilter('pending') },
      {
        id: 'confirmed',
        label: t('orderStatusConfirmed'),
        onSelect: () => setStatusFilter('confirmed'),
      },
      {
        id: 'shipping',
        label: t('orderStatusShipping'),
        onSelect: () => setStatusFilter('shipping'),
      },
      {
        id: 'completed',
        label: t('orderStatusCompleted'),
        onSelect: () => setStatusFilter('completed'),
      },
      {
        id: 'cancelled',
        label: t('orderStatusCancelled'),
        onSelect: () => setStatusFilter('cancelled'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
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
            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
              {item.orderCode}
            </span>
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
            <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {item.investorName ? item.investorName : null}
              {item.investorName && item.customerPhone ? ' · ' : ''}
              {item.customerPhone ? <span className="font-mono">{item.customerPhone}</span> : null}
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

  const activeFilterLabel =
    statusFilter === 'all' ? t('filterAll') : statusMeta[statusFilter].text;
  const activeTypeFilterLabel =
    orderTypeFilter === 'all' ? t('orderTypeFilterAll') : orderTypeLabel[orderTypeFilter];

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

  return (
    <Page
      title={t('ordersTitle')}
      subtitle={t('ordersSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('ordersSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      allowKanban
      filters={
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu
            actions={orderTypeFilterActions}
            align="left"
            sheetTitle={t('orderTypeLabel')}
            widthClass="w-48"
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
              >
                <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  {t('orderTypeLabel')}: {activeTypeFilterLabel}
                </span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            )}
          />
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
                  {t('colStatus')}: {activeFilterLabel}
                </span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            )}
          />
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
          setSearch(next.search);
          setStatusFilter(next.statusFilter as 'all' | OrderItem['status']);
          setOrderTypeFilter((next.orderTypeFilter ?? 'all') as 'all' | OrderType);
          setViewMode(next.viewMode);
        }}
        onToast={showToast}
      />

      {selectedIds.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-indigo-500/30 bg-indigo-500/[0.06] px-3 py-2 text-xs dark:bg-indigo-500/[0.1]">
          <span className="font-mono font-medium tabular-nums text-indigo-700 dark:text-indigo-300">
            {t('bulkSelectedPrefix')}: {selectedIds.length}
          </span>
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
          <div className="ml-auto flex items-center gap-1.5">
            <Button
              size="sm"
              disabled={!bulkOrderAction || bulkRunning}
              onClick={() => setBulkConfirmOpen(true)}
            >
              {bulkRunning ? t('bulkProcessing') : t('bulkApplyBtn')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkRunning}
              onClick={() => {
                setSelectedIds([]);
                setBulkOrderAction('');
              }}
            >
              {t('bulkClearBtn')}
            </Button>
          </div>
        </div>
      )}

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
                <button
                  type="button"
                  onClick={() => setDetailOrder(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {item.orderCode}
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
                </button>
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

      {/* Order Detail Slideover */}
      <ResponsiveSlideover
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={detailOrder ? `${t('orderDetailsTitle')} ${detailOrder.orderCode}` : ''}
        description={
          detailOrder
            ? `${detailOrder.customerName} · ${channelLabel[detailOrder.channel]} · ${detailOrder.createdAt}`
            : undefined
        }
        size="lg"
        footer={
          detailOrder && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrintTarget(detailOrder)}
                className="h-9 rounded-md font-normal"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t('docPrintAction')}</span>
              </Button>
              {(detailOrder.paymentStatus === 'unpaid' || detailOrder.paymentStatus === 'partial') &&
                detailOrder.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => void updateOrderPatch(detailOrder, { paymentStatus: 'paid' })}
                    className="min-h-[40px] rounded-md border border-slate-200 px-3.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
                  >
                    {t('orderMarkPaid')}
                  </button>
                )}
              {detailOrder.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => void updateOrderPatch(detailOrder, { status: 'confirmed' })}
                  className="btn-glass-primary min-h-[40px] px-4"
                >
                  {t('orderNextConfirm')}
                </button>
              )}
              {detailOrder.status === 'confirmed' && (
                <button
                  type="button"
                  onClick={() => void updateOrderPatch(detailOrder, { status: 'shipping' })}
                  className="btn-glass-primary min-h-[40px] px-4"
                >
                  {t('orderNextShip')}
                </button>
              )}
              {detailOrder.status === 'shipping' && (
                <button
                  type="button"
                  onClick={() =>
                    void updateOrderPatch(detailOrder, {
                      status: 'completed',
                      paymentStatus: 'paid',
                    })
                  }
                  className="min-h-[40px] rounded-md bg-emerald-600 px-4 text-xs font-normal text-white hover:bg-emerald-500"
                >
                  {t('orderNextComplete')}
                </button>
              )}
            </>
          )
        }
      >
        {detailOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.02]">
              <div>
                <p className="text-slate-500 dark:text-slate-400">{t('colStatus')}</p>
                <p className={cn('mt-1 font-medium', statusMeta[detailOrder.status].color)}>
                  {statusMeta[detailOrder.status].text}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">{t('colPayment')}</p>
                <p
                  className={cn(
                    'mt-1 font-medium',
                    paymentMeta[detailOrder.paymentStatus].color
                  )}
                >
                  {paymentMeta[detailOrder.paymentStatus].text}
                </p>
              </div>
              {detailOrder.customerPhone && (
                <div className="col-span-2 border-t border-slate-200/70 pt-2.5 dark:border-white/[0.06]">
                  <span className="text-slate-500 dark:text-slate-400">
                    {t('fieldCustomerPhone')}:{' '}
                  </span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {detailOrder.customerPhone}
                  </span>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('orderItemsList')}
              </h4>
              <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
                {detailOrder.items.map((line, i) => (
                  <div
                    key={`${line.sku}-${i}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {line.productName}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {line.quantity} × {formatVnd(line.unitPrice, locale)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVnd(line.lineTotal, locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-slate-200/80 p-3.5 text-xs dark:border-white/10">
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
                          Math.max(0, detailOrder.subtotal - detailOrder.discount)
                      ),
                      locale
                    )}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200/70 pt-2 text-sm font-semibold text-slate-900 dark:border-white/[0.06] dark:text-white">
                <span>{t('colTotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(detailOrder.total, locale)}
                </span>
              </div>
            </div>

            {detailOrder.note && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <strong className="font-medium text-slate-700 dark:text-slate-200">
                  {t('fieldOrderNote')}:{' '}
                </strong>
                {detailOrder.note}
              </p>
            )}

            <OrderFulfillmentPanel
              order={detailOrder}
              dbConnected={dbConnected}
              suppliers={suppliers}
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
          </div>
        )}
      </ResponsiveSlideover>

      {/* Create Order Modal */}
      <ResponsiveModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('createOrderTitle')}
        description={t('createOrderDesc')}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!customerName.trim() || resolvedLines.length === 0}
              onClick={() => void handleCreateOrder()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('actionCreateOrder')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldCustomerName')}
              </span>
              <AppInput
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldCustomerPhone')}
              </span>
              <AppInput
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('orderTypeLabel')}
              </span>
              <AppSelect
                value={orderType}
                onChange={(e) => {
                  const nextType = e.target.value as OrderType;
                  setOrderType(nextType);
                  if (nextType === 'project_tender' && channel === 'pos') {
                    setChannel('wholesale');
                  }
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="retail">{t('orderTypeRetail')}</option>
                <option value="wholesale">{t('orderTypeWholesale')}</option>
                <option value="project_tender">{t('orderTypeProjectTender')}</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldChannel')}
              </span>
              <AppSelect
                value={channel}
                onChange={(e) => setChannel(e.target.value as OrderItem['channel'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="pos">{t('orderChannelPos')}</option>
                <option value="website">{t('orderChannelWebsite')}</option>
                <option value="wholesale">{t('orderChannelWholesale')}</option>
              </AppSelect>
            </label>
          </div>

          {orderType === 'project_tender' && (
            <div className="space-y-3 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.04] p-3.5 dark:bg-indigo-500/[0.08]">
              <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                <Briefcase className="h-3.5 w-3.5" />
                <span>{t('orderTenderSectionTitle')}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('orderFieldPackageCode')}
                  </span>
                  <AppInput
                    type="text"
                    value={packageCode}
                    onChange={(e) => setPackageCode(e.target.value)}
                    placeholder={t('orderFieldPackageCodePlaceholder')}
                    className="mt-1 h-9 font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('orderFieldDueDate')}
                  </span>
                  <AppInput
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="mt-1 h-9 font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('orderFieldInvestor')}
                  </span>
                  <AppInput
                    type="text"
                    value={investorName}
                    onChange={(e) => setInvestorName(e.target.value)}
                    placeholder={t('orderFieldInvestorPlaceholder')}
                    className="mt-1 h-9 text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('orderFieldReceivingUnit')}
                  </span>
                  <AppInput
                    type="text"
                    value={receivingUnit}
                    onChange={(e) => setReceivingUnit(e.target.value)}
                    placeholder={t('orderFieldReceivingUnitPlaceholder')}
                    className="mt-1 h-9 text-xs"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('orderItemsList')}
              </span>
              <button
                type="button"
                onClick={() => {
                  const p = products[0];
                  if (p) setDraftLines((prev) => [...prev, { productId: p.id, quantity: 1 }]);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('orderAddLine')}</span>
              </button>
            </div>

            {draftLines.map((line, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <AppSelect
                  value={line.productId}
                  onChange={(e) =>
                    setDraftLines((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x))
                    )
                  }
                  className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {resolveLocalized(p.name, locale, defaultContentLocale)} ({t('colStock')}:{' '}
                      {p.stock})
                    </option>
                  ))}
                </AppSelect>
                <AppInput
                  type="number"
                  min={1}
                  value={line.quantity}
                  onChange={(e) =>
                    setDraftLines((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                      )
                    )
                  }
                  className="h-10 w-20 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
                {draftLines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove line"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldDiscount')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('orderFieldVatRate')}
              </span>
              <AppInput
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={vatRate}
                onChange={(e) => setVatRate(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldOrderNote')}
              </span>
              <AppInput
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>

          <div className="space-y-1 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-white/10 dark:bg-white/[0.025]">
            {draftVatAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {t('orderVatAmountLabel')} ({safeVatRate}%)
                </span>
                <span className="font-mono tabular-nums">{formatVnd(draftVatAmount, locale)}</span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('colTotal')}
              </span>
              <span className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatVnd(draftTotal, locale)}
              </span>
            </div>
          </div>
        </div>
      </ResponsiveModal>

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
