'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import React, { useCallback, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowRightCircle,
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  Plus,
  Printer,
  Send,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { useServerPaginatedResource } from '@/components/admin/useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '@/components/admin/useSearchAutocomplete';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { KanbanBoard, type KanbanColumnDef } from '@/components/tm-ui/KanbanBoard';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { SavedViewsBar } from '@/components/tm-ui/SavedViewsBar';
import { ServerPaginationBar } from '@/components/tm-ui/ServerPaginationBar';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import {
  formatVnd,
  type CustomerItem,
  type OrderItem,
  type OrderType,
  type ProductItem,
  type QuotationItem,
  type QuotationStatus,
  type WarehouseItem,
} from '../types';
import type { CompanyFormData } from './SettingsView';

const QuotationPrintStudioModal = dynamic(
  () => import('./QuotationPrintStudioModal').then((m) => m.QuotationPrintStudioModal),
  { ssr: false }
);

interface QuotationsViewProps {
  quotations: QuotationItem[];
  setQuotations: React.Dispatch<React.SetStateAction<QuotationItem[]>>;
  customers: CustomerItem[];
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  setOrders: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  warehouses?: WarehouseItem[];
  companyForm?: CompanyFormData;
  dbConnected?: boolean;
  showToast: (msg: string) => void;
}

interface DraftQuotationLine {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
}

type StatusBadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

function computeDefaultValidUntil(daysAhead = 14): string {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return date.toISOString().slice(0, 10);
}

export function QuotationsView({
  quotations,
  setQuotations: setParentQuotations,
  customers,
  products,
  setProducts,
  setOrders,
  warehouses = [],
  companyForm,
  dbConnected = false,
  showToast,
}: QuotationsViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
    apply: applySearch,
  } = useDeferredSearch('');
  const [statusFilter, setStatusFilter] = useState<'all' | QuotationStatus>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailItem, setDetailItem] = useState<QuotationItem | null>(null);
  const [printTarget, setPrintTarget] = useState<QuotationItem | null>(null);

  const quotationFilters = useMemo(
    () => ({
      status: statusFilter !== 'all' ? statusFilter : undefined,
    }),
    [statusFilter]
  );

  const paginatedQuotations = useServerPaginatedResource<QuotationItem>({
    endpoint: '/api/quotations',
    enabled: dbConnected,
    fallbackItems: quotations,
    query: submittedSearch,
    debounceMs: 0,
    filters: quotationFilters,
    defaultLimit: 50,
    accumulate: true,
  });

  const quotationAutocomplete = useSearchAutocomplete<QuotationItem>({
    endpoint: '/api/quotations',
    enabled: dbConnected,
    query: search,
    submittedQuery: submittedSearch,
    filters: quotationFilters,
    limit: 8,
  });

  const setPaginatedQuotationItems = paginatedQuotations.setItems;
  const setQuotations = useCallback<React.Dispatch<React.SetStateAction<QuotationItem[]>>>(
    (updater) => {
      setParentQuotations(updater);
      setPaginatedQuotationItems(updater);
    },
    [setParentQuotations, setPaginatedQuotationItems]
  );

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<QuotationItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftCustomerId, setDraftCustomerId] = useState('');
  const [draftCustomerName, setDraftCustomerName] = useState('');
  const [draftCustomerPhone, setDraftCustomerPhone] = useState('');
  const [draftCustomerEmail, setDraftCustomerEmail] = useState('');
  const [draftHubUserId, setDraftHubUserId] = useState('');
  const [draftStatus, setDraftStatus] = useState<Exclude<QuotationStatus, 'converted'>>('draft');
  const [draftValidUntil, setDraftValidUntil] = useState('');
  const [draftOrderType, setDraftOrderType] = useState<OrderType>('wholesale');
  const [draftPackageCode, setDraftPackageCode] = useState('');
  const [draftInvestorName, setDraftInvestorName] = useState('');
  const [draftReceivingUnit, setDraftReceivingUnit] = useState('');
  const [draftVatRate, setDraftVatRate] = useState(0);
  const [draftWarehouseId, setDraftWarehouseId] = useState('');
  const [draftDiscount, setDraftDiscount] = useState(0);
  const [draftShippingFee, setDraftShippingFee] = useState(0);
  const [draftNote, setDraftNote] = useState('');
  const [draftInternalNote, setDraftInternalNote] = useState('');
  const [draftLines, setDraftLines] = useState<DraftQuotationLine[]>([]);

  // Confirm modals
  const [deleteTarget, setDeleteTarget] = useState<QuotationItem | null>(null);
  const [convertTarget, setConvertTarget] = useState<QuotationItem | null>(null);
  const [converting, setConverting] = useState(false);
  const [kanbanMovingId, setKanbanMovingId] = useState<string | null>(null);

  const statusMeta: Record<QuotationStatus, { label: string; tone: StatusBadgeTone }> = {
    draft: { label: t('quotationStatusDraft'), tone: 'neutral' },
    sent: { label: t('quotationStatusSent'), tone: 'info' },
    accepted: { label: t('quotationStatusAccepted'), tone: 'success' },
    rejected: { label: t('quotationStatusRejected'), tone: 'danger' },
    expired: { label: t('quotationStatusExpired'), tone: 'warning' },
    converted: { label: t('quotationStatusConverted'), tone: 'success' },
  };

  const getStatusMeta = (st: unknown) =>
    statusMeta[st as QuotationStatus] ?? statusMeta.draft;

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setDraftTitle('');
    setDraftCustomerId('');
    setDraftCustomerName('');
    setDraftCustomerPhone('');
    setDraftCustomerEmail('');
    setDraftHubUserId('');
    setDraftStatus('draft');
    setDraftValidUntil(computeDefaultValidUntil(14));
    setDraftOrderType('wholesale');
    setDraftPackageCode('');
    setDraftInvestorName('');
    setDraftReceivingUnit('');
    setDraftVatRate(0);
    setDraftWarehouseId(warehouses.find((w) => w.isDefault)?.id || warehouses[0]?.id || '');
    setDraftDiscount(0);
    setDraftShippingFee(0);
    setDraftNote('');
    setDraftInternalNote('');
    const firstProd = products[0];
    setDraftLines(
      firstProd
        ? [
            {
              productId: firstProd.id,
              sku: firstProd.sku,
              variantSku: '',
              productName: resolveLocalized(firstProd.name, locale, defaultContentLocale),
              quantity: 1,
              unitPrice: firstProd.price,
              costPrice: firstProd.costPrice ?? 0,
            },
          ]
        : []
    );
    setFormOpen(true);
  };

  const openEdit = (item: QuotationItem) => {
    if (item.status === 'converted') return;
    setDetailItem(null);
    setEditing(item);
    setFormError(null);
    setDraftTitle(item.title || '');
    setDraftCustomerId(item.customerId || '');
    setDraftCustomerName(item.customerName || '');
    setDraftCustomerPhone(item.customerPhone || '');
    setDraftCustomerEmail(item.customerEmail || '');
    setDraftHubUserId(item.hubUserId || '');
    setDraftStatus(item.status);
    setDraftValidUntil(item.validUntil ? item.validUntil.slice(0, 10) : '');
    setDraftOrderType(item.orderType ?? 'wholesale');
    setDraftPackageCode(item.packageCode || '');
    setDraftInvestorName(item.investorName || '');
    setDraftReceivingUnit(item.receivingUnit || '');
    setDraftVatRate(item.vatRate ?? 0);
    setDraftWarehouseId(item.warehouseId || '');
    setDraftDiscount(item.discount || 0);
    setDraftShippingFee(item.shippingFee || 0);
    setDraftNote(item.note || '');
    setDraftInternalNote(item.internalNote || '');
    setDraftLines(
      item.items.map((l) => ({
        productId: l.productId || '',
        sku: l.sku || '',
        variantSku: l.variantSku || '',
        productName: l.productName,
        quantity: Math.max(1, l.quantity),
        unitPrice: Math.max(0, l.unitPrice),
        costPrice: Math.max(0, l.costPrice ?? 0),
      }))
    );
    setFormOpen(true);
  };

  const handleSelectCustomer = (customerId: string) => {
    setDraftCustomerId(customerId);
    const matched = customers.find((c) => c.id === customerId);
    if (matched) {
      setDraftCustomerName(matched.name);
      setDraftCustomerPhone(matched.phone || '');
      setDraftCustomerEmail(matched.email || '');
      setDraftHubUserId(matched.hubUserId || '');
    }
  };

  const handleAddLine = () => {
    const firstProd = products[0];
    if (firstProd) {
      setDraftLines((prev) => [
        ...prev,
        {
          productId: firstProd.id,
          sku: firstProd.sku,
          variantSku: '',
          productName: resolveLocalized(firstProd.name, locale, defaultContentLocale),
          quantity: 1,
          unitPrice: firstProd.price,
          costPrice: firstProd.costPrice ?? 0,
        },
      ]);
    } else {
      setDraftLines((prev) => [
        ...prev,
        {
          productId: '',
          sku: '',
          variantSku: '',
          productName: '',
          quantity: 1,
          unitPrice: 0,
          costPrice: 0,
        },
      ]);
    }
  };

  const draftSummary = useMemo(() => {
    const subtotal = draftLines.reduce(
      (sum, l) => sum + Math.max(1, l.quantity) * Math.max(0, Math.round(l.unitPrice)),
      0
    );
    const estimatedCost = draftLines.reduce(
      (sum, l) => sum + Math.max(1, l.quantity) * Math.max(0, Math.round(l.costPrice)),
      0
    );
    const discount = Math.min(subtotal, Math.max(0, Math.round(draftDiscount)));
    const taxableBase = Math.max(0, subtotal - discount);
    const vatRate = Math.min(100, Math.max(0, Number(draftVatRate) || 0));
    const vatAmount = vatRate > 0 ? Math.round((taxableBase * vatRate) / 100) : 0;
    const shippingFee = Math.max(0, Math.round(draftShippingFee));
    const total = Math.max(0, taxableBase + vatAmount + shippingFee);
    const estimatedProfit = taxableBase - estimatedCost;
    const marginPct = total > 0 ? Math.round((estimatedProfit / total) * 100) : 0;
    return {
      subtotal,
      discount,
      vatRate,
      vatAmount,
      shippingFee,
      total,
      estimatedCost,
      estimatedProfit,
      marginPct,
    };
  }, [draftLines, draftDiscount, draftVatRate, draftShippingFee]);

  const handleSave = async () => {
    if (!draftCustomerName.trim() || draftLines.length === 0 || saving) return;
    const cleanedItems = draftLines
      .filter((l) => l.productName.trim().length > 0)
      .map((l) => ({
        productId: l.productId,
        sku: l.sku.trim(),
        variantSku: (l.variantSku || '').trim(),
        productName: l.productName.trim(),
        quantity: Math.max(1, Math.round(l.quantity)),
        unitPrice: Math.max(0, Math.round(l.unitPrice)),
        costPrice: Math.max(0, Math.round(l.costPrice)),
      }));

    if (cleanedItems.length === 0) return;

    setSaving(true);
    setFormError(null);
    const payload = {
      title: draftTitle.trim(),
      customerId: draftCustomerId,
      customerName: draftCustomerName.trim(),
      customerPhone: draftCustomerPhone.trim(),
      customerEmail: draftCustomerEmail.trim(),
      hubUserId: draftHubUserId.trim(),
      orderType: draftOrderType,
      packageCode: draftPackageCode.trim(),
      investorName: draftInvestorName.trim(),
      receivingUnit: draftReceivingUnit.trim(),
      vatRate: Math.min(100, Math.max(0, Number(draftVatRate) || 0)),
      warehouseId: draftWarehouseId.trim(),
      items: cleanedItems,
      discount: Math.max(0, Math.round(draftDiscount)),
      shippingFee: Math.max(0, Math.round(draftShippingFee)),
      status: draftStatus,
      validUntil: draftValidUntil ? new Date(`${draftValidUntil}T23:59:59Z`).toISOString() : null,
      note: draftNote.trim(),
      internalNote: draftInternalNote.trim(),
    };

    try {
      const endpoint = editing
        ? `/api/quotations/${encodeURIComponent(editing.id)}`
        : '/api/quotations';
      const res = await apiFetch(endpoint, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.item) {
        setFormError(data?.error || t('portalApiError'));
        setSaving(false);
        return;
      }
      const saved = data.item as QuotationItem;
      if (editing) {
        setQuotations((prev) => prev.map((q) => (q.id === saved.id ? saved : q)));
      } else {
        setQuotations((prev) => [saved, ...prev]);
      }
      showToast(t('toastSavedQuotation'));
      setFormOpen(false);
    } catch {
      setFormError(t('portalApiError'));
    } finally {
      setSaving(false);
    }
  };

  const handleKanbanStatusMove = async (item: QuotationItem, targetStatus: QuotationStatus) => {
    if (item.status === 'converted' || item.status === targetStatus) return;
    if (targetStatus === 'converted') {
      if (canConvert(item)) setConvertTarget(item);
      return;
    }
    setKanbanMovingId(item.id);
    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/quotations/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: targetStatus }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.item) {
          const updated = data.item as QuotationItem;
          setQuotations((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
          if (detailItem?.id === updated.id) setDetailItem(updated);
          showToast(t('toastSavedQuotation'));
          setKanbanMovingId(null);
          return;
        }
      } catch {
        // Soft fail
      }
    }
    setQuotations((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, status: targetStatus } : q))
    );
    showToast(t('toastSavedQuotation'));
    setKanbanMovingId(null);
  };

  const handleMarkSent = async (item: QuotationItem) => {
    if (item.status !== 'draft') return;
    try {
      const res = await apiFetch(`/api/quotations/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'sent' }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.item) {
        const updated = data.item as QuotationItem;
        setQuotations((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
        if (detailItem?.id === updated.id) setDetailItem(updated);
        showToast(t('toastSavedQuotation'));
      }
    } catch {
      showToast(t('portalApiError'));
    }
  };

  const handleConfirmConvert = async () => {
    if (!convertTarget || converting) return;
    setConverting(true);
    try {
      const res = await apiFetch(
        `/api/quotations/${encodeURIComponent(convertTarget.id)}/convert`,
        { method: 'POST' }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || t('portalApiError'));
        setConverting(false);
        setConvertTarget(null);
        return;
      }
      if (data?.quotation) {
        const updatedQ = data.quotation as QuotationItem;
        setQuotations((prev) => prev.map((q) => (q.id === updatedQ.id ? updatedQ : q)));
        if (detailItem?.id === updatedQ.id) setDetailItem(updatedQ);
      }
      if (data?.order) {
        const createdOrder = data.order as OrderItem;
        setOrders((prev) => [createdOrder, ...prev]);
        // Reflect stock deduction on linked products
        const deductedByProduct = new Map<string, number>();
        for (const line of createdOrder.items) {
          if (line.productId) {
            deductedByProduct.set(
              line.productId,
              (deductedByProduct.get(line.productId) ?? 0) + line.quantity
            );
          }
        }
        if (deductedByProduct.size > 0) {
          setProducts((prev) =>
            prev.map((p) => {
              const qty = deductedByProduct.get(p.id);
              if (!qty) return p;
              const nextStock = Math.max(0, p.stock - qty);
              return {
                ...p,
                stock: nextStock,
                status: nextStock === 0 ? 'out_of_stock' : p.status,
              };
            })
          );
        }
        showToast(`${t('toastConvertedQuotation')}: ${createdOrder.orderCode}`);
      } else {
        showToast(t('toastConvertedQuotation'));
      }
    } catch {
      showToast(t('portalApiError'));
    } finally {
      setConverting(false);
      setConvertTarget(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    try {
      const res = await apiFetch(`/api/quotations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setQuotations((prev) => prev.filter((q) => q.id !== id));
        if (detailItem?.id === id) setDetailItem(null);
        showToast(t('toastDeletedQuotation'));
      } else {
        const data = await res.json().catch(() => null);
        showToast(data?.error || t('portalApiError'));
      }
    } catch {
      showToast(t('portalApiError'));
    } finally {
      setDeleteTarget(null);
    }
  };

  const filtered = useMemo(() => {
    if (dbConnected) return paginatedQuotations.items;
    return quotations.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return matchesSearch(
        search,
        item.quotationCode,
        item.title,
        item.customerName,
        item.customerPhone,
        item.convertedOrderCode
      );
    });
  }, [dbConnected, paginatedQuotations.items, quotations, search, statusFilter]);

  const kpis = useMemo(() => {
    let pendingCount = 0;
    let openValue = 0;
    let convertedCount = 0;
    for (const q of quotations) {
      if (q.status === 'draft' || q.status === 'sent' || q.status === 'accepted') {
        pendingCount += 1;
        openValue += q.total;
      } else if (q.status === 'converted') {
        convertedCount += 1;
      }
    }
    return { total: quotations.length, pendingCount, openValue, convertedCount };
  }, [quotations]);

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-quotation',
        label: t('actionCreateQuotation'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'export-quotations-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-quotations.csv',
            [
              t('quotationColCode'),
              t('quotationFieldTitle'),
              t('quotationColCustomer'),
              t('fieldPhone'),
              t('quotationColStatus'),
              t('quotationColTotal'),
              t('quotationColProfit'),
              t('quotationConvertedOrder'),
            ],
            filtered.map((q) => [
              q.quotationCode,
              q.title,
              q.customerName,
              q.customerPhone,
              getStatusMeta(q.status).label,
              q.total,
              q.estimatedProfit ?? 0,
              q.convertedOrderCode || '',
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-quotations-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-quotations.json', {
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, filtered, products]
  );

  const filterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'draft', label: t('quotationStatusDraft'), onSelect: () => setStatusFilter('draft') },
      { id: 'sent', label: t('quotationStatusSent'), onSelect: () => setStatusFilter('sent') },
      {
        id: 'accepted',
        label: t('quotationStatusAccepted'),
        onSelect: () => setStatusFilter('accepted'),
      },
      {
        id: 'converted',
        label: t('quotationStatusConverted'),
        onSelect: () => setStatusFilter('converted'),
      },
      {
        id: 'rejected',
        label: t('quotationStatusRejected'),
        onSelect: () => setStatusFilter('rejected'),
      },
      {
        id: 'expired',
        label: t('quotationStatusExpired'),
        onSelect: () => setStatusFilter('expired'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const columns: GridColumn<QuotationItem>[] = [
    {
      key: 'code',
      label: t('quotationColCode'),
      widthClass: 'w-40',
      render: (item) => (
        <div className="min-w-0">
          <div className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
            {item.quotationCode}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {item.createdAt}
          </div>
        </div>
      ),
    },
    {
      key: 'customer',
      label: t('quotationColCustomer'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.title || item.customerName}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="truncate">{item.customerName}</span>
            {item.customerPhone && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{item.customerPhone}</span>
              </>
            )}
            {item.convertedOrderCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  → {item.convertedOrderCode}
                </span>
              </>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: t('quotationColStatus'),
      widthClass: 'w-32',
      render: (item) => (
        <StatusBadge
          label={getStatusMeta(item.status).label}
          tone={getStatusMeta(item.status).tone}
          dot
        />
      ),
    },
    {
      key: 'profit',
      label: t('quotationColProfit'),
      align: 'right',
      widthClass: 'w-32',
      render: (item) => (
        <span
          className={cn(
            'font-mono text-xs tabular-nums',
            (item.estimatedProfit ?? 0) >= 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-rose-600 dark:text-rose-400'
          )}
        >
          {formatVnd(item.estimatedProfit ?? 0, locale)}
        </span>
      ),
    },
    {
      key: 'total',
      label: t('quotationColTotal'),
      align: 'right',
      widthClass: 'w-36',
      render: (item) => (
        <span className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
          {formatVnd(item.total, locale)}
        </span>
      ),
    },
  ];

  const activeFilterLabel =
    statusFilter === 'all' ? t('filterAll') : getStatusMeta(statusFilter).label;

  const canConvert = (item: QuotationItem) =>
    item.status !== 'converted' && item.status !== 'rejected' && item.status !== 'expired';

  const buildRowActions = (item: QuotationItem): PageAction[] => {
    const acts: PageAction[] = [
      {
        id: 'view',
        label: t('quotationDetailTitle'),
        icon: Eye,
        onSelect: () => setDetailItem(item),
      },
      {
        id: 'print',
        label: t('docPrintAction'),
        icon: Printer,
        onSelect: () => setPrintTarget(item),
      },
    ];
    if (item.status !== 'converted') {
      acts.push({
        id: 'edit',
        label: t('actionEdit'),
        icon: Edit3,
        onSelect: () => openEdit(item),
      });
    }
    if (item.status === 'draft') {
      acts.push({
        id: 'mark-sent',
        label: t('quotationMarkSentAction'),
        icon: Send,
        onSelect: () => void handleMarkSent(item),
      });
    }
    if (canConvert(item)) {
      acts.push({
        id: 'convert',
        label: t('quotationConvertBtn'),
        icon: ArrowRightCircle,
        onSelect: () => setConvertTarget(item),
      });
    }
    if (item.status !== 'converted') {
      acts.push({
        id: 'delete',
        label: t('deleteConfirmBtn'),
        icon: Trash2,
        tone: 'danger',
        onSelect: () => setDeleteTarget(item),
      });
    }
    return acts;
  };

  return (
    <Page
      title={t('quotationsTitle')}
      subtitle={t('quotationsSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected ? quotationAutocomplete.loading : false}
      searchSuggestions={(dbConnected ? quotationAutocomplete.items : filtered).slice(0, 8).map((item) => ({
        id: item.id,
        label: item.quotationCode,
        sublabel: [item.customerName, item.title].filter(Boolean).join(' · '),
        value: item.quotationCode,
        meta: formatVnd(item.total, locale),
      }))}
      searchPlaceholder={t('quotationsSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      allowKanban
      filters={
        <DropdownMenu
          actions={filterActions}
          align="left"
          sheetTitle={t('quotationColStatus')}
          widthClass="w-48"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
            >
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {t('quotationColStatus')}: {activeFilterLabel}
              </span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filtered.length} / {dbConnected ? paginatedQuotations.total : quotations.length}{' '}
          {t('recordsCount')}
        </span>
      }
      footerRight={
        dbConnected && viewMode === 'kanban' ? (
          <ServerPaginationBar
            page={paginatedQuotations.page}
            limit={paginatedQuotations.limit}
            total={paginatedQuotations.total}
            totalPages={paginatedQuotations.totalPages}
            loading={paginatedQuotations.loading}
            onPageChange={paginatedQuotations.setPage}
            onLimitChange={paginatedQuotations.setLimit}
          />
        ) : undefined
      }
      fill={viewMode !== 'kanban'}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <BentoGrid className="shrink-0">
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('quotationKpiTotal')}
            </p>
            <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-slate-900 dark:text-white">
              {kpis.total}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('quotationKpiPending')}
            </p>
            <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
              {kpis.pendingCount}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('quotationKpiValue')}
            </p>
            <p className="mt-2 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
              {formatVnd(kpis.openValue, locale)}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('quotationKpiConverted')}
            </p>
            <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
              {kpis.convertedCount}
            </p>
          </BentoCard>
        </BentoGrid>

        <SavedViewsBar
          storageKey="quotations"
          currentState={{ search, statusFilter, viewMode }}
          onApplyView={(next) => {
            applySearch(next.search);
            setStatusFilter(next.statusFilter as 'all' | QuotationStatus);
            setViewMode(next.viewMode);
          }}
          builtinPresets={[
            {
              id: 'default-list',
              label: t('savedViewAllDefault'),
              state: { search: '', statusFilter: 'all', viewMode: 'list' },
            },
            {
              id: 'sent-quotes',
              label: t('quotationStatusSent'),
              state: { search: '', statusFilter: 'sent', viewMode: 'list' },
            },
            {
              id: 'kanban-quotes',
              label: t('viewKanban'),
              state: { search: '', statusFilter: 'all', viewMode: 'kanban' },
            },
          ]}
          onToast={showToast}
          className="mb-0 shrink-0"
        />

        {viewMode === 'kanban' ? (
          <KanbanBoard<QuotationItem, QuotationStatus>
            items={filtered}
            loading={dbConnected ? paginatedQuotations.loading : false}
            movingId={kanbanMovingId}
            getColumnId={(item) => item.status}
            canMoveTo={(item, nextStatus) =>
              item.status !== 'converted' &&
              (nextStatus !== 'converted' || canConvert(item))
            }
            onMoveItem={handleKanbanStatusMove}
            onCardClick={(item) => setDetailItem(item)}
            columns={
              [
                {
                  id: 'draft',
                  title: t('quotationStatusDraft'),
                  tone: 'neutral',
                },
                {
                  id: 'sent',
                  title: t('quotationStatusSent'),
                  tone: 'info',
                  renderSummary: (colItems) => (
                    <span className="font-mono tabular-nums">
                      {formatVnd(colItems.reduce((s, q) => s + q.total, 0), locale)}
                    </span>
                  ),
                },
                {
                  id: 'accepted',
                  title: t('quotationStatusAccepted'),
                  tone: 'success',
                  renderSummary: (colItems) => (
                    <span className="font-mono tabular-nums">
                      {formatVnd(colItems.reduce((s, q) => s + q.total, 0), locale)}
                    </span>
                  ),
                },
                {
                  id: 'converted',
                  title: t('quotationStatusConverted'),
                  tone: 'success',
                  renderSummary: (colItems) => (
                    <span className="font-mono tabular-nums">
                      {formatVnd(colItems.reduce((s, q) => s + q.total, 0), locale)}
                    </span>
                  ),
                },
                {
                  id: 'rejected',
                  title: t('quotationStatusRejected'),
                  tone: 'danger',
                },
              ] satisfies KanbanColumnDef<QuotationItem, QuotationStatus>[]
            }
            renderCard={(item) => (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {item.quotationCode}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">{item.createdAt}</span>
                </div>
                <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                  {item.title || item.customerName}
                </p>
                <div className="flex items-center justify-between border-t border-[var(--tm-hairline)] pt-1.5 text-[11px]">
                  <span className="truncate text-slate-500 dark:text-slate-400">
                    {item.customerName}
                  </span>
                  <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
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
          loading={dbConnected ? paginatedQuotations.loading : false}
          scrollable
          hasMore={dbConnected && paginatedQuotations.hasMore}
          loadingMore={paginatedQuotations.loadingMore}
          onLoadMore={paginatedQuotations.loadMore}
          emptyTitle={t('quotationEmpty')}
          onRowClick={(item) => setDetailItem(item)}
          rowActions={buildRowActions}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setDetailItem(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      {item.quotationCode}
                    </span>
                    <StatusBadge
                      label={getStatusMeta(item.status).label}
                      tone={getStatusMeta(item.status).tone}
                      dot
                    />
                  </div>
                  <h3 className="mt-1.5 truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                    {item.title || item.customerName}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {item.customerName}
                    {item.customerPhone ? ` · ${item.customerPhone}` : ''}
                  </p>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                <span className="font-mono text-[11px] tabular-nums text-emerald-600 dark:text-emerald-400">
                  {t('quotationColProfit')}: {formatVnd(item.estimatedProfit ?? 0, locale)}
                </span>
                <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(item.total, locale)}
                </span>
              </div>
            </article>
          )}
        />
        )}
      </div>

      {/* Quotation Detail Slideover */}
      <ResponsiveSlideover
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem ? `${detailItem.quotationCode}` : ''}
        description={
          detailItem
            ? `${detailItem.customerName} · ${getStatusMeta(detailItem.status).label}`
            : undefined
        }
        size="md"
        footer={
          detailItem && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrintTarget(detailItem)}
                className="h-9 rounded-md font-normal"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t('docPrintAction')}</span>
              </Button>
              {detailItem.status !== 'converted' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEdit(detailItem)}
                  className="h-9 rounded-md font-normal"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{t('actionEdit')}</span>
                </Button>
              )}
              {canConvert(detailItem) && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setConvertTarget(detailItem)}
                  className="h-9 rounded-md bg-emerald-600 font-normal text-white hover:bg-emerald-500"
                >
                  <ArrowRightCircle className="h-3.5 w-3.5" />
                  <span>{t('quotationConvertBtn')}</span>
                </Button>
              )}
            </div>
          )
        }
      >
        {detailItem && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5 text-xs">
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {detailItem.title || detailItem.quotationCode}
                </p>
                <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                  {detailItem.customerName}
                  {detailItem.customerPhone ? ` · ${detailItem.customerPhone}` : ''}
                  {detailItem.customerEmail ? ` · ${detailItem.customerEmail}` : ''}
                </p>
              </div>
              <StatusBadge
                label={getStatusMeta(detailItem.status).label}
                tone={getStatusMeta(detailItem.status).tone}
                dot
              />
            </div>

            {detailItem.convertedOrderCode && (
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                <span>{t('quotationConvertedOrder')}</span>
                <span className="font-mono font-medium">{detailItem.convertedOrderCode}</span>
              </div>
            )}

            {(detailItem.packageCode || detailItem.investorName || detailItem.receivingUnit || detailItem.orderType) && (
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3 text-xs sm:grid-cols-2">
                {detailItem.orderType && (
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('quotationFieldOrderType')}
                    </span>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                      {detailItem.orderType === 'project_tender'
                        ? t('orderTypeProjectTender')
                        : detailItem.orderType === 'retail'
                          ? t('orderTypeRetail')
                          : t('orderTypeWholesale')}
                    </p>
                  </div>
                )}
                {detailItem.packageCode && (
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('quotationFieldPackageCode')}
                    </span>
                    <p className="mt-0.5 font-mono font-medium text-indigo-600 dark:text-indigo-400">
                      {detailItem.packageCode}
                    </p>
                  </div>
                )}
                {detailItem.investorName && (
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('quotationFieldInvestorName')}
                    </span>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                      {detailItem.investorName}
                    </p>
                  </div>
                )}
                {detailItem.receivingUnit && (
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('quotationFieldReceivingUnit')}
                    </span>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                      {detailItem.receivingUnit}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)]">
              {detailItem.items.map((line, idx) => (
                <div
                  key={`${line.sku}-${line.variantSku || 'base'}-${idx}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {line.productName}
                      </p>
                      {line.variantSku && (
                        <span className="rounded border border-indigo-500/25 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                          {line.variantSku}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {line.sku ? `${line.sku} · ` : ''}
                      {line.quantity} × {formatVnd(line.unitPrice, locale)}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatVnd(line.lineTotal, locale)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5 text-xs">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>{t('orderSubtotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(detailItem.subtotal, locale)}
                </span>
              </div>
              {detailItem.discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>{t('posDiscount')}</span>
                  <span className="font-mono tabular-nums">
                    -{formatVnd(detailItem.discount, locale)}
                  </span>
                </div>
              )}
              {(detailItem.vatRate ?? 0) > 0 && (
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>
                    {t('quotationVatAmountLabel')} ({detailItem.vatRate}%)
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatVnd(
                      Math.round(
                        (Math.max(0, detailItem.subtotal - detailItem.discount) *
                          (detailItem.vatRate ?? 0)) /
                          100
                      ),
                      locale
                    )}
                  </span>
                </div>
              )}
              {detailItem.shippingFee > 0 && (
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>{t('quotationFieldShippingFee')}</span>
                  <span className="font-mono tabular-nums">
                    {formatVnd(detailItem.shippingFee, locale)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--tm-hairline)] pt-2 text-sm font-medium text-slate-900 dark:text-white">
                <span>{t('quotationColTotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(detailItem.total, locale)}
                </span>
              </div>
              <div className="flex justify-between pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>{t('quotationEstimatedCost')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(detailItem.estimatedCost ?? 0, locale)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-emerald-600 dark:text-emerald-400">
                <span>{t('quotationEstimatedProfit')}</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(detailItem.estimatedProfit ?? 0, locale)}
                </span>
              </div>
            </div>

            {detailItem.note && (
              <div className="space-y-1 text-xs">
                <p className="font-medium text-slate-600 dark:text-slate-300">
                  {t('fieldOrderNote')}
                </p>
                <p className="rounded-lg border border-[var(--tm-hairline)] p-3 text-slate-600 dark:text-slate-300">
                  {detailItem.note}
                </p>
              </div>
            )}

            {detailItem.internalNote && (
              <div className="space-y-1 text-xs">
                <p className="font-medium text-amber-600 dark:text-amber-400">
                  {t('quotationFieldInternalNote')}
                </p>
                <p className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-slate-700 dark:text-slate-200">
                  {detailItem.internalNote}
                </p>
              </div>
            )}
          </div>
        )}
      </ResponsiveSlideover>

      {/* Create / Edit Quotation Modal */}
      <ResponsiveModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('quotationEditTitle') : t('quotationCreateTitle')}
        size="xl"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFormOpen(false)}
              className="h-9 rounded-md font-normal"
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving || !draftCustomerName.trim() || draftLines.length === 0}
              onClick={() => void handleSave()}
              className="h-9 rounded-md bg-indigo-600 font-normal text-white hover:bg-indigo-500"
            >
              {t('save')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldTitle')}
              </span>
              <AppInput
                type="text"
                maxLength={180}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder={t('quotationFieldTitlePlaceholder')}
                className="mt-1.5"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldCustomerSelect')}
              </span>
              <AppSelect
                value={draftCustomerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="mt-1.5"
              >
                <option value="">{t('quotationFieldCustomerManual')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.customerCode} · {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </AppSelect>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldCustomerName')} *
              </span>
              <AppInput
                type="text"
                maxLength={160}
                value={draftCustomerName}
                onChange={(e) => setDraftCustomerName(e.target.value)}
                className="mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldPhone')}
              </span>
              <AppInput
                type="text"
                maxLength={40}
                value={draftCustomerPhone}
                onChange={(e) => setDraftCustomerPhone(e.target.value)}
                className="mt-1.5 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldEmail')}
              </span>
              <AppInput
                type="email"
                maxLength={160}
                value={draftCustomerEmail}
                onChange={(e) => setDraftCustomerEmail(e.target.value)}
                className="mt-1.5"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldStatus')}
              </span>
              <AppSelect
                value={draftStatus}
                onChange={(e) =>
                  setDraftStatus(e.target.value as Exclude<QuotationStatus, 'converted'>)
                }
                className="mt-1.5"
              >
                <option value="draft">{t('quotationStatusDraft')}</option>
                <option value="sent">{t('quotationStatusSent')}</option>
                <option value="accepted">{t('quotationStatusAccepted')}</option>
                <option value="rejected">{t('quotationStatusRejected')}</option>
                <option value="expired">{t('quotationStatusExpired')}</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldValidUntil')}
              </span>
              <AppInput
                type="date"
                value={draftValidUntil}
                onChange={(e) => setDraftValidUntil(e.target.value)}
                className="mt-1.5 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldHubUserId')}
              </span>
              <AppInput
                type="text"
                maxLength={120}
                value={draftHubUserId}
                onChange={(e) => setDraftHubUserId(e.target.value)}
                className="mt-1.5 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldOrderType')}
              </span>
              <AppSelect
                value={draftOrderType}
                onChange={(e) => setDraftOrderType(e.target.value as OrderType)}
                className="mt-1.5"
              >
                <option value="retail">{t('orderTypeRetail')}</option>
                <option value="wholesale">{t('orderTypeWholesale')}</option>
                <option value="project_tender">{t('orderTypeProjectTender')}</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldVatRate')}
              </span>
              <AppInput
                type="number"
                min={0}
                max={100}
                value={draftVatRate}
                onChange={(e) =>
                  setDraftVatRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                }
                className="mt-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldWarehouse')}
              </span>
              <AppSelect
                value={draftWarehouseId}
                onChange={(e) => setDraftWarehouseId(e.target.value)}
                className="mt-1.5"
              >
                <option value="">--</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </AppSelect>
            </label>
          </div>

          {draftOrderType === 'project_tender' && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3 sm:grid-cols-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('quotationFieldPackageCode')}
                </span>
                <AppInput
                  type="text"
                  maxLength={120}
                  value={draftPackageCode}
                  onChange={(e) => setDraftPackageCode(e.target.value)}
                  className="mt-1.5 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('quotationFieldInvestorName')}
                </span>
                <AppInput
                  type="text"
                  maxLength={180}
                  value={draftInvestorName}
                  onChange={(e) => setDraftInvestorName(e.target.value)}
                  className="mt-1.5"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('quotationFieldReceivingUnit')}
                </span>
                <AppInput
                  type="text"
                  maxLength={180}
                  value={draftReceivingUnit}
                  onChange={(e) => setDraftReceivingUnit(e.target.value)}
                  className="mt-1.5"
                />
              </label>
            </div>
          )}

          {/* Line items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('orderItemsList')}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddLine}
                className="h-7 rounded-md text-xs font-normal"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('quotationAddItemBtn')}</span>
              </Button>
            </div>

            <div className="space-y-2">
              {draftLines.map((line, idx) => {
                const matchedProd = products.find((p) => p.id === line.productId);
                const variants = matchedProd?.variants ?? [];
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2"
                  >
                    <div className="col-span-12 space-y-1.5 sm:col-span-5">
                      <AppSelect
                        value={line.productId}
                        onChange={(e) => {
                          const prod = products.find((p) => p.id === e.target.value);
                          setDraftLines((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? prod
                                  ? {
                                      ...x,
                                      productId: prod.id,
                                      sku: prod.sku,
                                      variantSku: '',
                                      productName: resolveLocalized(
                                        prod.name,
                                        locale,
                                        defaultContentLocale
                                      ),
                                      unitPrice: prod.price,
                                      costPrice: prod.costPrice ?? 0,
                                    }
                                  : { ...x, productId: '', variantSku: '' }
                                : x
                            )
                          );
                        }}
                      >
                        <option value="">-- Custom --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} · {resolveLocalized(p.name, locale, defaultContentLocale)}
                          </option>
                        ))}
                      </AppSelect>
                      {variants.length > 0 && (
                        <AppSelect
                          value={line.variantSku || ''}
                          onChange={(e) => {
                            const vSku = e.target.value;
                            const matchedVariant = variants.find((v) => v.sku === vSku);
                            setDraftLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      variantSku: vSku,
                                      unitPrice: matchedVariant
                                        ? matchedVariant.price
                                        : (matchedProd?.price ?? x.unitPrice),
                                      costPrice: matchedVariant
                                        ? (matchedVariant.costPrice ??
                                            matchedProd?.costPrice ??
                                            x.costPrice)
                                        : (matchedProd?.costPrice ?? x.costPrice),
                                    }
                                  : x
                              )
                            );
                          }}
                        >
                          <option value="">
                            {t('colVariantSku')}: {t('orderSelectVariantNone')}
                          </option>
                          {variants.map((v) => (
                            <option key={v.sku} value={v.sku}>
                              {v.label || v.sku} ({v.sku}) · {formatVnd(v.price, locale)}
                            </option>
                          ))}
                        </AppSelect>
                      )}
                    </div>

                    <div className="col-span-4 sm:col-span-2">
                      <AppInput
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) }
                                : x
                            )
                          )
                        }
                        className="font-mono tabular-nums"
                      />
                    </div>

                    <div className="col-span-6 sm:col-span-4">
                      <AppInput
                        type="number"
                        min={0}
                        value={line.unitPrice}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, unitPrice: Math.max(0, Number(e.target.value) || 0) }
                                : x
                            )
                          )
                        }
                        className="font-mono tabular-nums"
                      />
                    </div>

                    <div className="col-span-2 flex justify-end sm:col-span-1">
                      {draftLines.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="h-8 w-8 rounded-md text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('posDiscount')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftDiscount}
                onChange={(e) => setDraftDiscount(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldShippingFee')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftShippingFee}
                onChange={(e) => setDraftShippingFee(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldOrderNote')}
              </span>
              <AppTextarea
                rows={2}
                maxLength={1000}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                className="mt-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('quotationFieldInternalNote')}
              </span>
              <AppTextarea
                rows={2}
                maxLength={1000}
                value={draftInternalNote}
                onChange={(e) => setDraftInternalNote(e.target.value)}
                className="mt-1.5"
              />
            </label>
          </div>

          {/* Live Financial Summary */}
          <div
            className={cn(
              'grid grid-cols-2 gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5 text-xs',
              draftSummary.vatAmount > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
            )}
          >
            <div>
              <p className="text-slate-500 dark:text-slate-400">{t('orderSubtotal')}</p>
              <p className="mt-1 font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                {formatVnd(draftSummary.subtotal, locale)}
              </p>
            </div>
            {draftSummary.vatAmount > 0 && (
              <div>
                <p className="text-slate-500 dark:text-slate-400">
                  {t('quotationVatAmountLabel')} ({draftSummary.vatRate}%)
                </p>
                <p className="mt-1 font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {formatVnd(draftSummary.vatAmount, locale)}
                </p>
              </div>
            )}
            <div>
              <p className="text-slate-500 dark:text-slate-400">{t('quotationEstimatedCost')}</p>
              <p className="mt-1 font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                {formatVnd(draftSummary.estimatedCost, locale)}
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400">{t('quotationEstimatedProfit')}</p>
              <p
                className={cn(
                  'mt-1 font-mono font-medium tabular-nums',
                  draftSummary.estimatedProfit >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                )}
              >
                {formatVnd(draftSummary.estimatedProfit, locale)} ({draftSummary.marginPct}%)
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400">{t('quotationColTotal')}</p>
              <p className="mt-1 font-mono text-sm font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                {formatVnd(draftSummary.total, locale)}
              </p>
            </div>
          </div>
        </div>
      </ResponsiveModal>

      {/* Convert to Order Confirm Modal */}
      <ConfirmModal
        open={Boolean(convertTarget)}
        onClose={() => {
          if (!converting) setConvertTarget(null);
        }}
        onConfirm={() => void handleConfirmConvert()}
        variant="info"
        icon={ArrowRightCircle}
        title={t('quotationConvertConfirmTitle')}
        message={
          convertTarget
            ? `${convertTarget.quotationCode} · ${convertTarget.customerName} (${formatVnd(convertTarget.total, locale)}). ${t('quotationConvertConfirmDesc')}`
            : ''
        }
        confirmLabel={t('quotationConvertBtn')}
      />

      {/* Delete Confirm Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title={t('quotationDeleteConfirmTitle')}
        message={
          deleteTarget
            ? `${deleteTarget.quotationCode} · ${deleteTarget.customerName}. ${t('quotationDeleteConfirmDesc')}`
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      {/* Customizable Company Quotation Print Studio */}
      {printTarget && (
        <QuotationPrintStudioModal
          open={Boolean(printTarget)}
          onClose={() => setPrintTarget(null)}
          quotation={printTarget}
          statusLabel={getStatusMeta(printTarget.status).label}
          company={companyForm}
          showToast={showToast}
        />
      )}
    </Page>
  );
}
