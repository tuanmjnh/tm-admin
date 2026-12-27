'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileJson,
  Loader2,
  PackagePlus,
  Plus,
  Printer,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { CopyableText } from '@/components/tm-ui/CopyButton';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { useServerPaginatedResource } from '@/components/admin/useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '@/components/admin/useSearchAutocomplete';
import { Page } from '@/components/tm-ui/Page';
import {
  PrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/tm-ui/PrintableDocumentModal';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import {
  formatVnd,
  type OrderItem,
  type ProductItem,
  type PurchaseOrderItem,
  type PurchaseOrderReceiptBatchItem,
  type SupplierItem,
  type WarehouseItem,
} from '../types';
import { AppInput } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { PurchaseOrderFormWorkspace } from './purchasing/PurchaseOrderFormWorkspace';
import { PurchaseOrderReceiveModal } from './purchasing/PurchaseOrderReceiveModal';
import { SupplierDebtPaymentModal } from './purchasing/SupplierDebtPaymentModal';

interface PurchasingViewProps {
  purchaseOrders: PurchaseOrderItem[];
  setPurchaseOrders: React.Dispatch<React.SetStateAction<PurchaseOrderItem[]>>;
  suppliers: SupplierItem[];
  setSuppliers: React.Dispatch<React.SetStateAction<SupplierItem[]>>;
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  warehouses?: WarehouseItem[];
  orders?: OrderItem[];
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function PurchasingView({
  purchaseOrders,
  setPurchaseOrders: setParentPurchaseOrders,
  suppliers,
  setSuppliers,
  products,
  setProducts,
  warehouses = [],
  orders = [],
  dbConnected,
  showToast,
}: PurchasingViewProps) {
  const { locale, t } = useI18n();
  const [subTab, setSubTab] = useState<'po' | 'suppliers'>('po');
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
  } = useDeferredSearch('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const paginatedPOs = useServerPaginatedResource<PurchaseOrderItem>({
    endpoint: '/api/purchasing',
    enabled: dbConnected && subTab === 'po',
    fallbackItems: purchaseOrders,
    query: submittedSearch,
    debounceMs: 0,
    defaultLimit: 50,
    accumulate: true,
  });

  const poAutocomplete = useSearchAutocomplete<PurchaseOrderItem>({
    endpoint: '/api/purchasing',
    enabled: dbConnected && subTab === 'po',
    query: search,
    submittedQuery: submittedSearch,
    limit: 8,
  });

  const setPaginatedPOItems = paginatedPOs.setItems;
  const setPurchaseOrders = useCallback<React.Dispatch<React.SetStateAction<PurchaseOrderItem[]>>>(
    (updater) => {
      setParentPurchaseOrders(updater);
      setPaginatedPOItems(updater);
    },
    [setParentPurchaseOrders, setPaginatedPOItems]
  );

  // PO detail, print & full-page create workspace
  const [detailPO, setDetailPO] = useState<PurchaseOrderItem | null>(null);
  const [detailBatches, setDetailBatches] = useState<PurchaseOrderReceiptBatchItem[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [printPO, setPrintPO] = useState<PurchaseOrderItem | null>(null);
  const [createPOOpen, setCreatePOOpen] = useState(false);

  const loadPoBatches = useCallback(
    async (poId: string) => {
      if (!dbConnected || !poId) {
        setDetailBatches([]);
        return;
      }
      setLoadingBatches(true);
      try {
        const res = await apiFetch(`/api/purchasing/${encodeURIComponent(poId)}`);
        if (!res.ok) {
          setDetailBatches([]);
          return;
        }
        const data = await res.json().catch(() => null);
        if (Array.isArray(data?.receiptBatches)) {
          setDetailBatches(data.receiptBatches as PurchaseOrderReceiptBatchItem[]);
        } else {
          setDetailBatches([]);
        }
      } catch {
        setDetailBatches([]);
      } finally {
        setLoadingBatches(false);
      }
    },
    [dbConnected]
  );

  const detailPoId = detailPO?.id ?? '';
  useEffect(() => {
    if (!detailPoId) {
      setDetailBatches([]);
      return;
    }
    void loadPoBatches(detailPoId);
  }, [detailPoId, loadPoBatches]);

  // Goods receipt modal (with barcode scan + diff/reject)
  const [receivePO, setReceivePO] = useState<PurchaseOrderItem | null>(null);

  // Supplier debt settlement modal
  const [paySupplierTarget, setPaySupplierTarget] = useState<{
    supplier: SupplierItem;
    referenceCode?: string;
  } | null>(null);

  // Supplier create/edit/delete
  const [supplierFormOpen, setSupplierFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(null);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supTax, setSupTax] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supDebt, setSupDebt] = useState<number>(0);
  const [deleteSupplierTarget, setDeleteSupplierTarget] = useState<SupplierItem | null>(null);
  const [cancelPoTarget, setCancelPoTarget] = useState<PurchaseOrderItem | null>(null);

  const poStatusMeta: Record<PurchaseOrderItem['status'], { text: string; color: string }> = {
    draft: { text: t('poStatusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    ordered: { text: t('poStatusOrdered'), color: 'text-amber-600 dark:text-amber-400' },
    partial: { text: t('poStatusPartial'), color: 'text-indigo-600 dark:text-indigo-400' },
    received: { text: t('poStatusReceived'), color: 'text-emerald-600 dark:text-emerald-400' },
    cancelled: { text: t('poStatusCancelled'), color: 'text-slate-400' },
  };
  const getPoStatusMeta = (st: unknown) =>
    poStatusMeta[st as PurchaseOrderItem['status']] ?? poStatusMeta.draft;

  const getPoProgress = (po: PurchaseOrderItem) => {
    const ordered = po.items.reduce((s, l) => s + l.quantity, 0);
    const received = po.items.reduce(
      (s, l) => s + (po.status === 'received' ? l.quantity : (l.receivedQuantity ?? 0)),
      0
    );
    return { received, ordered };
  };

  const openCreatePO = () => {
    setCreatePOOpen(true);
  };

  const openPartialReceive = (po: PurchaseOrderItem) => {
    setReceivePO(po);
  };

  const handlePoReceived = ({
    updatedPo,
    addedByProduct,
    batchCost,
  }: {
    updatedPo: PurchaseOrderItem;
    addedByProduct: Map<string, number>;
    batchCost: number;
  }) => {
    setPurchaseOrders((prev) => prev.map((p) => (p.id === updatedPo.id ? updatedPo : p)));
    if (detailPO?.id === updatedPo.id) {
      setDetailPO(updatedPo);
      void loadPoBatches(updatedPo.id);
    }

    if (addedByProduct.size > 0) {
      setProducts((prev) =>
        prev.map((p) => {
          const add = addedByProduct.get(p.id);
          if (!add) return p;
          const nextStock = p.stock + add;
          return {
            ...p,
            stock: nextStock,
            status: nextStock > 0 && p.status === 'out_of_stock' ? 'active' : p.status,
          };
        })
      );
    }
    if (batchCost > 0 && updatedPo.supplierId) {
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === updatedPo.supplierId ? { ...s, debtBalance: s.debtBalance + batchCost } : s
        )
      );
    }
    showToast(t('toastPartialReceivedPO'));
    setReceivePO(null);
  };

  const handlePoCreated = (created: PurchaseOrderItem) => {
    setPurchaseOrders((prev) => [created, ...prev]);
    if (created.status === 'received') {
      const addedByProduct = new Map<string, number>();
      for (const l of created.items) {
        if (l.productId && l.quantity > 0) {
          addedByProduct.set(l.productId, (addedByProduct.get(l.productId) ?? 0) + l.quantity);
        }
      }
      if (addedByProduct.size > 0) {
        setProducts((prev) =>
          prev.map((p) => {
            const add = addedByProduct.get(p.id);
            if (!add) return p;
            const nextStock = p.stock + add;
            return {
              ...p,
              stock: nextStock,
              status: nextStock > 0 && p.status === 'out_of_stock' ? 'active' : p.status,
            };
          })
        );
      }
      if (created.total > 0 && created.supplierId) {
        setSuppliers((prev) =>
          prev.map((s) =>
            s.id === created.supplierId ? { ...s, debtBalance: s.debtBalance + created.total } : s
          )
        );
      }
    }
    showToast(t('toastCreatedPO'));
    setCreatePOOpen(false);
  };

  const handleSupplierDebtSettled = ({
    supplierId,
    remainingDebt,
  }: {
    supplierId: string;
    remainingDebt: number;
    paidAmount: number;
  }) => {
    setSuppliers((prev) =>
      prev.map((s) => (s.id === supplierId ? { ...s, debtBalance: remainingDebt } : s))
    );
    showToast(t('toastSupplierDebtPaid'));
    setPaySupplierTarget(null);
  };

  const openCreateSupplier = () => {
    setEditingSupplier(null);
    setSupName('');
    setSupContact('');
    setSupPhone('');
    setSupEmail('');
    setSupTax('');
    setSupAddress('');
    setSupDebt(0);
    setSupplierFormOpen(true);
  };

  const openEditSupplier = (s: SupplierItem) => {
    setEditingSupplier(s);
    setSupName(s.name);
    setSupContact(s.contactName);
    setSupPhone(s.phone);
    setSupEmail(s.email);
    setSupTax(s.taxCode);
    setSupAddress(s.address);
    setSupDebt(s.debtBalance);
    setSupplierFormOpen(true);
  };

  const handleReceivePO = async (po: PurchaseOrderItem) => {
    if (po.status === 'received' || po.status === 'cancelled') return;

    let serverItem: PurchaseOrderItem | null = null;
    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/purchasing/${encodeURIComponent(po.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'received' }),
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (data?.item) serverItem = data.item as PurchaseOrderItem;
      } catch {
        // Fall through locally
      }
    }

    const updatedPo: PurchaseOrderItem = serverItem ?? {
      ...po,
      status: 'received',
      receivedAt: new Date().toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US'),
      items: po.items.map((l) => ({
        ...l,
        receivedQuantity: Math.max(0, l.quantity - (l.rejectedQuantity ?? 0)),
      })),
    };

    setPurchaseOrders((prev) =>
      prev.map((item) => (item.id === po.id ? updatedPo : item))
    );
    if (detailPO?.id === po.id) {
      setDetailPO(updatedPo);
      void loadPoBatches(updatedPo.id);
    }

    // Increment product stock only for the unreceived remainder (excluding rejected)
    setProducts((prev) =>
      prev.map((p) => {
        const addedQty = po.items
          .filter((l) => l.productId === p.id)
          .reduce(
            (sum, l) =>
              sum + Math.max(0, l.quantity - (l.receivedQuantity ?? 0) - (l.rejectedQuantity ?? 0)),
            0
          );
        if (!addedQty) return p;
        const nextStock = p.stock + addedQty;
        return {
          ...p,
          stock: nextStock,
          status: nextStock > 0 && p.status === 'out_of_stock' ? 'active' : p.status,
        };
      })
    );

    showToast(t('toastReceivedPO'));
  };

  const handleCancelPO = async (po: PurchaseOrderItem) => {
    if (po.status === 'received' || po.status === 'cancelled') return;
    setPurchaseOrders((prev) =>
      prev.map((item) => (item.id === po.id ? { ...item, status: 'cancelled' } : item))
    );
    if (detailPO?.id === po.id) setDetailPO({ ...po, status: 'cancelled' });
    if (dbConnected) {
      void apiFetch(`/api/purchasing/${encodeURIComponent(po.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      });
    }
    showToast(t('toastUpdatedPO'));
  };

  const handleSaveSupplier = async () => {
    if (!supName.trim()) return;
    const payload = {
      name: supName.trim(),
      contactName: supContact.trim(),
      phone: supPhone.trim(),
      email: supEmail.trim(),
      taxCode: supTax.trim(),
      address: supAddress.trim(),
      debtBalance: Math.round(supDebt),
      note: '',
      active: true,
    };

    if (editingSupplier) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/suppliers/${encodeURIComponent(editingSupplier.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setSuppliers((prev) =>
                prev.map((s) => (s.id === editingSupplier.id ? data.item : s))
              );
              showToast(t('toastSavedSupplier'));
              setSupplierFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setSuppliers((prev) =>
        prev.map((s) => (s.id === editingSupplier.id ? { ...s, ...payload } : s))
      );
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/suppliers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setSuppliers((prev) => [data.item, ...prev]);
              showToast(t('toastSavedSupplier'));
              setSupplierFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setSuppliers((prev) => [
        {
          id: `sup-${Date.now()}`,
          supplierCode: `NCC-${String(Math.floor(100 + Math.random() * 900))}`,
          ...payload,
        },
        ...prev,
      ]);
    }
    showToast(t('toastSavedSupplier'));
    setSupplierFormOpen(false);
  };

  const filteredPOs = useMemo(() => {
    if (dbConnected && subTab === 'po') return paginatedPOs.items;
    if (!search.trim()) return purchaseOrders;
    return purchaseOrders.filter((po) =>
      matchesSearch(search, po.poCode, po.supplierName, po.linkedOrderCode, po.packageCode)
    );
  }, [dbConnected, subTab, paginatedPOs.items, purchaseOrders, search]);

  const filteredSuppliers = useMemo(() => {
    if (!search.trim()) return suppliers;
    return suppliers.filter((s) => matchesSearch(search, s.name, s.supplierCode, s.phone));
  }, [suppliers, search]);

  const pageActions: PageAction[] = useMemo(
    () =>
      subTab === 'po'
        ? [
            {
              id: 'create-po',
              label: t('actionCreatePO'),
              icon: Plus,
              primary: true,
              onSelect: openCreatePO,
            },
            {
              id: 'export-po-csv',
              label: t('actionExportCsv'),
              icon: Download,
              onSelect: () => {
                downloadCsv(
                  'tm-admin-purchase-orders.csv',
                  [
                    t('colPOCode'),
                    t('colSupplier'),
                    t('colPOCost'),
                    t('colStatus'),
                    t('colUpdated'),
                  ],
                  filteredPOs.map((po) => [
                    po.poCode,
                    po.supplierName,
                    po.total,
                    po.status,
                    po.createdAt,
                  ])
                );
                showToast(t('toastCsvDownloaded'));
              },
            },
            {
              id: 'export-po-json',
              label: t('actionExportJson'),
              icon: FileJson,
              onSelect: () => {
                downloadJson('tm-admin-purchase-orders.json', {
                  exportedAt: new Date().toISOString(),
                  total: filteredPOs.length,
                  items: filteredPOs,
                });
                showToast(t('toastJsonDownloaded'));
              },
            },
          ]
        : [
            {
              id: 'create-supplier',
              label: t('actionCreateSupplier'),
              icon: Plus,
              primary: true,
              onSelect: openCreateSupplier,
            },
            {
              id: 'export-suppliers-csv',
              label: t('actionExportCsv'),
              icon: Download,
              onSelect: () => {
                downloadCsv(
                  'tm-admin-suppliers.csv',
                  [
                    t('colCustomerCode'),
                    t('colSupplier'),
                    t('colContact'),
                    t('fieldPhone'),
                    t('fieldEmail'),
                    t('colDebt'),
                  ],
                  filteredSuppliers.map((s) => [
                    s.supplierCode,
                    s.name,
                    s.contactName,
                    s.phone,
                    s.email,
                    s.debtBalance,
                  ])
                );
                showToast(t('toastCsvDownloaded'));
              },
            },
            {
              id: 'export-suppliers-json',
              label: t('actionExportJson'),
              icon: FileJson,
              onSelect: () => {
                downloadJson('tm-admin-suppliers.json', {
                  exportedAt: new Date().toISOString(),
                  total: filteredSuppliers.length,
                  items: filteredSuppliers,
                });
                showToast(t('toastJsonDownloaded'));
              },
            },
          ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, subTab, products, suppliers, filteredPOs, filteredSuppliers]
  );

  const poColumns: GridColumn<PurchaseOrderItem>[] = [
    {
      key: 'poCode',
      label: t('colPOCode'),
      widthClass: 'w-36',
      render: (item) => (
        <div>
          <CopyableText
            value={item.poCode}
            label={t('colPOCode')}
            revealOnHover
            textClassName="text-xs font-semibold text-slate-900 dark:text-slate-100"
          />
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {item.createdAt}
          </div>
        </div>
      ),
    },
    {
      key: 'supplier',
      label: t('colSupplier'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.supplierName}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {item.items.length} {t('colProduct').toLowerCase()}
            {item.expectedDeliveryDate ? ` · ETA ${item.expectedDeliveryDate}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'linkedOrder',
      label: t('poColLinkedOrder'),
      widthClass: 'w-40',
      render: (item) =>
        item.linkedOrderCode || item.packageCode ? (
          <div className="min-w-0">
            {item.linkedOrderCode && (
              <CopyableText
                value={item.linkedOrderCode}
                label={t('colOrderCode')}
                revealOnHover
                textClassName="text-xs font-medium text-indigo-600 dark:text-indigo-400"
              />
            )}
            {item.packageCode && (
              <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {item.packageCode}
              </div>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-36',
      render: (item) => {
        const prog = getPoProgress(item);
        return (
          <div className="flex flex-col">
            <span className={cn('text-xs font-medium', getPoStatusMeta(item.status).color)}>
              {getPoStatusMeta(item.status).text}
            </span>
            {prog.ordered > 0 && (
              <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                {t('poReceivedProgress')}: {prog.received}/{prog.ordered}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'total',
      label: t('colPOCost'),
      align: 'right',
      widthClass: 'w-36',
      render: (item) => (
        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          {formatVnd(item.total, locale)}
        </span>
      ),
    },
  ];

  const supplierColumns: GridColumn<SupplierItem>[] = [
    {
      key: 'name',
      label: t('colSupplier'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.name}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <CopyableText
              value={item.supplierCode}
              label={t('colSupplier')}
              revealOnHover
              textClassName="text-[11px]"
            />
            {item.taxCode && (
              <>
                <span aria-hidden="true">·</span>
                <CopyableText
                  value={item.taxCode}
                  label={t('fieldTaxCode')}
                  revealOnHover
                  textClassName="text-[11px]"
                />
              </>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      label: t('colContact'),
      widthClass: 'w-44',
      render: (item) => (
        <div className="text-xs">
          <div className="text-slate-800 dark:text-slate-200">{item.contactName || '—'}</div>
          {item.phone && (
            <CopyableText
              value={item.phone}
              label={t('fieldPhone')}
              revealOnHover
              textClassName="text-[11px] text-slate-500 dark:text-slate-400"
            />
          )}
        </div>
      ),
    },
    {
      key: 'debtBalance',
      label: t('colDebt'),
      align: 'right',
      widthClass: 'w-36',
      render: (item) => (
        <span
          className={cn(
            'text-xs font-semibold',
            item.debtBalance > 0
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-slate-600 dark:text-slate-300'
          )}
        >
          {formatVnd(item.debtBalance, locale)}
        </span>
      ),
    },
  ];

  if (createPOOpen) {
    return (
      <PurchaseOrderFormWorkspace
        suppliers={suppliers}
        products={products}
        warehouses={warehouses}
        orders={orders}
        dbConnected={dbConnected}
        onBack={() => setCreatePOOpen(false)}
        onCreated={handlePoCreated}
      />
    );
  }

  return (
    <Page
      title={t('purchasingTitle')}
      subtitle={t('purchasingSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected && subTab === 'po' ? poAutocomplete.loading : false}
      searchSuggestions={
        subTab === 'po'
          ? (dbConnected ? poAutocomplete.items : filteredPOs).slice(0, 8).map((po) => ({
              id: po.id,
              label: po.poCode,
              sublabel: [po.supplierName, po.linkedOrderCode].filter(Boolean).join(' · '),
              value: po.poCode,
            }))
          : filteredSuppliers.slice(0, 8).map((s) => ({
              id: s.id,
              label: s.name,
              sublabel: [s.supplierCode, s.phone].filter(Boolean).join(' · '),
              value: s.name,
            }))
      }
      searchPlaceholder={
        subTab === 'po' ? t('purchasingSearchPlaceholder') : t('suppliersSearchPlaceholder')
      }
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <div
          className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 dark:border-white/10 dark:bg-white/[0.04]"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'po'}
            onClick={() => setSubTab('po')}
            className={cn(
              'h-7 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap',
              subTab === 'po'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            )}
          >
            {t('tabPurchaseOrders')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'suppliers'}
            onClick={() => setSubTab('suppliers')}
            className={cn(
              'h-7 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap',
              subTab === 'suppliers'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            )}
          >
            {t('tabSuppliers')}
          </button>
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {subTab === 'po'
            ? `${filteredPOs.length} / ${dbConnected ? paginatedPOs.total : purchaseOrders.length}`
            : `${filteredSuppliers.length} / ${suppliers.length}`}{' '}
          {t('recordsCount')}
        </span>
      }
      fill
    >
      {subTab === 'po' ? (
        <GridList
          items={filteredPOs}
          columns={poColumns}
          viewMode={viewMode}
          loading={paginatedPOs.loading && filteredPOs.length === 0}
          scrollable
          hasMore={dbConnected && paginatedPOs.hasMore}
          loadingMore={paginatedPOs.loadingMore}
          onLoadMore={paginatedPOs.loadMore}
          onRowClick={(item) => setDetailPO(item)}
          rowActions={(item) => {
            const acts: PageAction[] = [
              {
                id: 'view',
                label: t('poDetailTitle'),
                icon: Eye,
                onSelect: () => setDetailPO(item),
              },
              {
                id: 'print',
                label: t('poPrintAction'),
                icon: Printer,
                onSelect: () => setPrintPO(item),
              },
            ];
            if (item.status === 'ordered' || item.status === 'draft' || item.status === 'partial') {
              acts.push({
                id: 'receive-partial',
                label: t('poReceivePartialAction'),
                icon: PackagePlus,
                onSelect: () => openPartialReceive(item),
              });
              acts.push({
                id: 'receive',
                label: t('poReceiveAction'),
                icon: CheckCircle2,
                onSelect: () => void handleReceivePO(item),
              });
              if (item.status !== 'partial') {
                acts.push({
                  id: 'cancel',
                  label: t('poCancelAction'),
                  icon: XCircle,
                  tone: 'danger',
                  onSelect: () => setCancelPoTarget(item),
                });
              }
            }
            return acts;
          }}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setDetailPO(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {item.poCode}
                    </span>
                    {item.linkedOrderCode && (
                      <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                        {item.linkedOrderCode}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.supplierName}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {item.createdAt}
                    {item.packageCode ? ` · ${item.packageCode}` : ''}
                  </p>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                <span className={cn('font-medium', getPoStatusMeta(item.status).color)}>
                  {getPoStatusMeta(item.status).text}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(item.total, locale)}
                </span>
              </div>
            </article>
          )}
        />
      ) : (
        <GridList
          items={filteredSuppliers}
          columns={supplierColumns}
          viewMode={viewMode}
          scrollable
          onRowClick={openEditSupplier}
          rowActions={(item) => {
            const acts: PageAction[] = [
              {
                id: 'edit',
                label: t('actionEdit'),
                icon: Edit3,
                onSelect: () => openEditSupplier(item),
              },
            ];
            if (item.debtBalance > 0) {
              acts.push({
                id: 'settle-debt',
                label: t('poSupplierPayAction'),
                icon: Wallet,
                onSelect: () => setPaySupplierTarget({ supplier: item }),
              });
            }
            acts.push({
              id: 'delete',
              label: t('deleteConfirmBtn'),
              icon: Trash2,
              tone: 'danger',
              onSelect: () => setDeleteSupplierTarget(item),
            });
            return acts;
          }}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEditSupplier(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {item.supplierCode}
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {item.contactName} {item.phone ? `· ${item.phone}` : ''}
                  </p>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                <span className="text-slate-500 dark:text-slate-400">{t('colDebt')}</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(item.debtBalance, locale)}
                </span>
              </div>
            </article>
          )}
        />
      )}

      {/* PO Detail Slideover */}
      <ResponsiveSlideover
        open={Boolean(detailPO)}
        onClose={() => setDetailPO(null)}
        title={detailPO ? `${t('poDetailTitle')} ${detailPO.poCode}` : ''}
        description={
          detailPO
            ? `${detailPO.supplierName} · ${getPoStatusMeta(detailPO.status).text}`
            : undefined
        }
        size="md"
        footer={
          detailPO && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrintPO(detailPO)}
                className="h-9 rounded-md font-normal"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t('poPrintAction')}</span>
              </Button>
              {(detailPO.status === 'ordered' ||
                detailPO.status === 'draft' ||
                detailPO.status === 'partial') && (
                <>
                  {detailPO.status !== 'partial' && (
                    <button
                      type="button"
                      onClick={() => void handleCancelPO(detailPO)}
                      className="min-h-[36px] rounded-md border border-slate-200 px-3.5 text-xs font-normal text-red-600 hover:bg-red-50 dark:border-white/10 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      {t('poCancelAction')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openPartialReceive(detailPO)}
                    className="min-h-[36px] rounded-md border border-indigo-500/40 bg-indigo-500/10 px-3.5 text-xs font-normal text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-300"
                  >
                    {t('poReceivePartialAction')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReceivePO(detailPO)}
                    className="min-h-[36px] rounded-md bg-emerald-600 px-4 text-xs font-normal text-white hover:bg-emerald-500"
                  >
                    {t('poReceiveAction')}
                  </button>
                </>
              )}
            </>
          )
        }
      >
        {detailPO && (
          <div className="space-y-4">
            {(detailPO.warehouseName ||
              detailPO.linkedOrderCode ||
              detailPO.packageCode ||
              detailPO.expectedDeliveryDate) && (
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3.5 py-2.5 text-xs sm:grid-cols-2">
                {detailPO.warehouseName && (
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('poFieldWarehouse')}:{' '}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {detailPO.warehouseName}
                    </span>
                  </div>
                )}
                {detailPO.linkedOrderCode && (
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('poColLinkedOrder')}:{' '}
                    </span>
                    <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                      {detailPO.linkedOrderCode}
                    </span>
                  </div>
                )}
                {detailPO.packageCode && (
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('poFieldPackageCode')}:{' '}
                    </span>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                      {detailPO.packageCode}
                    </span>
                  </div>
                )}
                {detailPO.expectedDeliveryDate && (
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('poFieldExpectedDelivery')}:{' '}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {detailPO.expectedDeliveryDate}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
              {detailPO.items.map((line, i) => {
                const rcv =
                  detailPO.status === 'received' && !(line.rejectedQuantity ?? 0)
                    ? line.quantity
                    : (line.receivedQuantity ?? 0);
                const rej = line.rejectedQuantity ?? 0;
                return (
                  <div
                    key={`${line.sku}-${i}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {line.productName}
                        </p>
                        {line.variantSku && (
                          <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                            {line.variantSku}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {line.quantity} × {formatVnd(line.unitCost, locale)} ·{' '}
                        <span
                          className={cn(
                            rcv >= line.quantity
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : rcv > 0
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-500 dark:text-slate-400'
                          )}
                        >
                          {t('poReceivedProgress')}: {rcv}/{line.quantity}
                        </span>
                        {rej > 0 && (
                          <span className="ml-2 text-rose-600 dark:text-rose-400">
                            · {t('poFieldRejectQty')}: {rej}
                          </span>
                        )}
                      </p>
                      {line.rejectNote && (
                        <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400">
                          {line.rejectNote}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVnd(line.lineTotal, locale)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-white/10 dark:bg-white/[0.025]">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('colPOCost')}
              </span>
              <span className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatVnd(detailPO.total, locale)}
              </span>
            </div>

            {/* Supplier Debt Settlement Box */}
            {(() => {
              const matchedSup = suppliers.find((s) => s.id === detailPO.supplierId);
              if (!matchedSup || matchedSup.debtBalance <= 0) return null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                      {t('poSupplierCurrentDebt')} ({matchedSup.name})
                    </div>
                    <div className="font-mono text-sm font-medium tabular-nums text-amber-800 dark:text-amber-200">
                      {formatVnd(matchedSup.debtBalance, locale)}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      setPaySupplierTarget({
                        supplier: matchedSup,
                        referenceCode: detailPO.poCode,
                      })
                    }
                    className="h-8 gap-1.5 rounded-md font-normal"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>{t('poSupplierPayAction')}</span>
                  </Button>
                </div>
              );
            })()}

            {/* Receipt Batch History */}
            <div className="space-y-2 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                  <Clock className="h-3.5 w-3.5 text-indigo-500" />
                  <span>
                    {t('poBatchHistoryTitle')} ({detailBatches.length})
                  </span>
                </div>
                {loadingBatches && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
              </div>

              {loadingBatches && detailBatches.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('poBatchHistoryLoading')}
                </p>
              ) : detailBatches.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('poBatchHistoryEmpty')}
                </p>
              ) : (
                <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)] bg-white dark:bg-[#0d1017]">
                  {detailBatches.map((batch, idx) => (
                    <div key={`${batch.batchKey}-${idx}`} className="space-y-1.5 px-3 py-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                            {t('poBatchLabel')} #{detailBatches.length - idx}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {batch.createdAt || '—'}
                          </span>
                          {batch.warehouseName && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-white/10 dark:text-slate-300">
                              {batch.warehouseName}
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                          {t('poBatchItemsCount')
                            .replace('{count}', String(batch.lines.length))
                            .replace('{qty}', String(batch.totalQty))}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {batch.lines.map((bi, biIdx) => (
                          <span key={`${bi.movementCode}-${biIdx}`} className="font-mono">
                            {bi.productName || bi.sku}:{' '}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              +{bi.quantity}
                            </strong>
                          </span>
                        ))}
                      </div>
                      {(batch.actor || batch.note) && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {batch.actor ? `${t('poBatchByLabel')}: ${batch.actor}` : ''}
                          {batch.actor && batch.note ? ' · ' : ''}
                          {batch.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detailPO.note && (
              <p className="text-xs text-slate-500 dark:text-slate-400">{detailPO.note}</p>
            )}
          </div>
        )}
      </ResponsiveSlideover>

      {/* Goods Receipt Modal (with Barcode Scan + Diff/Reject) */}
      <PurchaseOrderReceiveModal
        po={receivePO}
        products={products}
        warehouses={warehouses}
        onClose={() => setReceivePO(null)}
        onReceived={handlePoReceived}
      />

      {/* Supplier Debt Settlement Modal */}
      <SupplierDebtPaymentModal
        supplier={paySupplierTarget?.supplier ?? null}
        referenceCode={paySupplierTarget?.referenceCode}
        dbConnected={dbConnected}
        onClose={() => setPaySupplierTarget(null)}
        onSettled={handleSupplierDebtSettled}
      />

      {/* Supplier Slideover */}
      <ResponsiveSlideover
        open={supplierFormOpen}
        onClose={() => setSupplierFormOpen(false)}
        title={editingSupplier ? t('editSupplierTitle') : t('createSupplierTitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSupplierFormOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!supName.trim()}
              onClick={() => void handleSaveSupplier()}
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
              {t('fieldSupplier')}
            </span>
            <AppInput
              type="text"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldContactName')}
              </span>
              <AppInput
                type="text"
                value={supContact}
                onChange={(e) => setSupContact(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldPhone')}
              </span>
              <AppInput
                type="text"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldTaxCode')}
              </span>
              <AppInput
                type="text"
                value={supTax}
                onChange={(e) => setSupTax(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldDebtBalance')}
              </span>
              <AppInput
                type="number"
                value={supDebt}
                onChange={(e) => setSupDebt(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldEmail')}
            </span>
            <AppInput
              type="email"
              value={supEmail}
              onChange={(e) => setSupEmail(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldAddress')}
            </span>
            <AppInput
              type="text"
              value={supAddress}
              onChange={(e) => setSupAddress(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(cancelPoTarget)}
        onClose={() => setCancelPoTarget(null)}
        onConfirm={() => {
          if (!cancelPoTarget) return;
          const target = cancelPoTarget;
          setCancelPoTarget(null);
          void handleCancelPO(target);
        }}
        variant="warning"
        icon={XCircle}
        title={t('poCancelAction')}
        message={
          cancelPoTarget
            ? `${cancelPoTarget.poCode} · ${cancelPoTarget.supplierName} (${formatVnd(cancelPoTarget.total, locale)})`
            : ''
        }
        confirmLabel={t('poCancelAction')}
      />

      <ConfirmModal
        open={Boolean(deleteSupplierTarget)}
        onClose={() => setDeleteSupplierTarget(null)}
        onConfirm={() => {
          if (!deleteSupplierTarget) return;
          const id = deleteSupplierTarget.id;
          setSuppliers((prev) => prev.filter((s) => s.id !== id));
          if (dbConnected) {
            void apiFetch(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          showToast(t('toastDeletedSupplier'));
          setDeleteSupplierTarget(null);
        }}
        title={t('deleteSupplierConfirmTitle')}
        message={deleteSupplierTarget?.name ?? ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      <PrintableDocumentModal
        open={Boolean(printPO)}
        onClose={() => setPrintPO(null)}
        onPrintError={showToast}
        documentData={
          printPO
            ? (() => {
                const matchedSup = suppliers.find((s) => s.id === printPO.supplierId);
                return {
                  kind: 'purchase_order',
                  code: printPO.poCode,
                  title: printPO.warehouseName || undefined,
                  issuedAt: printPO.createdAt,
                  statusText: getPoStatusMeta(printPO.status).text,
                  channelText: printPO.warehouseName || undefined,
                  customerName: printPO.supplierName,
                  customerPhone: matchedSup?.phone || undefined,
                  customerEmail: matchedSup?.email || undefined,
                  items: printPO.items.map((l) => ({
                    sku: l.variantSku || l.sku,
                    productName: l.productName,
                    quantity: l.quantity,
                    unitPrice: l.unitCost,
                    lineTotal: l.lineTotal,
                  })),
                  subtotal: printPO.total,
                  total: printPO.total,
                  note: printPO.note || undefined,
                } satisfies PrintableDocumentData;
              })()
            : null
        }
      />
    </Page>
  );
}
