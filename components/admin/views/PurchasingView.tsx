'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileJson,
  PackagePlus,
  Plus,
  Printer,
  Trash2,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { useServerPaginatedResource } from '@/components/admin/useServerPaginatedResource';
import { Page } from '@/components/tm-ui/Page';
import { ServerPaginationBar } from '@/components/tm-ui/ServerPaginationBar';
import {
  PrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/tm-ui/PrintableDocumentModal';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import {
  formatVnd,
  type OrderItem,
  type ProductItem,
  type PurchaseOrderItem,
  type SupplierItem,
  type WarehouseItem,
} from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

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
  const { locale, t, defaultContentLocale } = useI18n();
  const [subTab, setSubTab] = useState<'po' | 'suppliers'>('po');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const paginatedPOs = useServerPaginatedResource<PurchaseOrderItem>({
    endpoint: '/api/purchasing',
    enabled: dbConnected && subTab === 'po',
    fallbackItems: purchaseOrders,
    query: search,
    defaultLimit: 50,
  });

  const setPaginatedPOItems = paginatedPOs.setItems;
  const setPurchaseOrders = useCallback<React.Dispatch<React.SetStateAction<PurchaseOrderItem[]>>>(
    (updater) => {
      setParentPurchaseOrders(updater);
      setPaginatedPOItems(updater);
    },
    [setParentPurchaseOrders, setPaginatedPOItems]
  );

  // PO detail, print & create
  const [detailPO, setDetailPO] = useState<PurchaseOrderItem | null>(null);
  const [printPO, setPrintPO] = useState<PurchaseOrderItem | null>(null);
  const [createPOOpen, setCreatePOOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poWarehouseId, setPoWarehouseId] = useState('');
  const [poLinkedOrderId, setPoLinkedOrderId] = useState('');
  const [poPackageCode, setPoPackageCode] = useState('');
  const [poOrderedDate, setPoOrderedDate] = useState('');
  const [poExpectedDeliveryDate, setPoExpectedDeliveryDate] = useState('');
  const [poNote, setPoNote] = useState('');
  const [poLines, setPoLines] = useState<
    Array<{ productId: string; quantity: number; unitCost: number }>
  >([]);

  // Partial receipt modal
  const [receivePO, setReceivePO] = useState<PurchaseOrderItem | null>(null);
  const [receiveWarehouseId, setReceiveWarehouseId] = useState('');
  const [receiveQuantities, setReceiveQuantities] = useState<number[]>([]);
  const [receiveNote, setReceiveNote] = useState('');
  const [receivingBatch, setReceivingBatch] = useState(false);
  const [receiveError, setReceiveError] = useState<string | null>(null);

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
    const firstProd = products[0];
    const defaultWh = warehouses.find((w) => w.isDefault) ?? warehouses[0];
    setPoSupplierId(suppliers[0]?.id ?? '');
    setPoWarehouseId(defaultWh?.id ?? '');
    setPoLinkedOrderId('');
    setPoPackageCode('');
    setPoOrderedDate(new Date().toISOString().slice(0, 10));
    setPoExpectedDeliveryDate('');
    setPoNote('');
    setPoLines(
      firstProd
        ? [{ productId: firstProd.id, quantity: 10, unitCost: Math.round(firstProd.price * 0.65) }]
        : []
    );
    setCreatePOOpen(true);
  };

  const openPartialReceive = (po: PurchaseOrderItem) => {
    const defaultWh =
      warehouses.find((w) => w.id === po.warehouseId) ??
      warehouses.find((w) => w.isDefault) ??
      warehouses[0];
    setReceivePO(po);
    setReceiveWarehouseId(defaultWh?.id ?? '');
    setReceiveQuantities(
      po.items.map((l) => Math.max(0, l.quantity - (l.receivedQuantity ?? 0)))
    );
    setReceiveNote('');
    setReceiveError(null);
  };

  const handleConfirmPartialReceive = async () => {
    if (!receivePO || receivingBatch) return;
    const batchItems = receivePO.items
      .map((line, index) => ({
        index,
        lineIndex: index,
        productId: line.productId,
        sku: line.sku,
        receiveQty: Math.max(0, Math.round(receiveQuantities[index] ?? 0)),
      }))
      .filter((x) => x.receiveQty > 0);

    if (batchItems.length === 0) return;

    const selectedWh = warehouses.find((w) => w.id === receiveWarehouseId);
    setReceivingBatch(true);
    setReceiveError(null);
    try {
      const res = await apiFetch(`/api/purchasing/${encodeURIComponent(receivePO.id)}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warehouseId: selectedWh?.id ?? '',
          warehouseName: selectedWh?.name ?? '',
          note: receiveNote.trim(),
          items: batchItems,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.item) {
        setReceiveError(data?.error || t('portalApiError'));
        setReceivingBatch(false);
        return;
      }
      const updatedPo = data.item as PurchaseOrderItem;
      setPurchaseOrders((prev) => prev.map((p) => (p.id === updatedPo.id ? updatedPo : p)));
      if (detailPO?.id === updatedPo.id) setDetailPO(updatedPo);

      // Update product stock locally for received batch
      const addedByProduct = new Map<string, number>();
      let batchCost = 0;
      for (const b of batchItems) {
        const line = receivePO.items[b.lineIndex];
        if (!line) continue;
        batchCost += b.receiveQty * line.unitCost;
        if (line.productId) {
          addedByProduct.set(
            line.productId,
            (addedByProduct.get(line.productId) ?? 0) + b.receiveQty
          );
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
      if (batchCost > 0 && receivePO.supplierId) {
        setSuppliers((prev) =>
          prev.map((s) =>
            s.id === receivePO.supplierId ? { ...s, debtBalance: s.debtBalance + batchCost } : s
          )
        );
      }
      showToast(t('toastPartialReceivedPO'));
      setReceivePO(null);
    } catch {
      setReceiveError(t('portalApiError'));
    } finally {
      setReceivingBatch(false);
    }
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

  const resolvedPoLines = useMemo(() => {
    return poLines
      .map((l) => {
        const prod = products.find((p) => p.id === l.productId);
        if (!prod) return null;
        const qty = Math.max(1, l.quantity);
        const cost = Math.max(0, Math.round(l.unitCost));
        return {
          productId: prod.id,
          sku: prod.sku,
          productName: resolveLocalized(prod.name, locale, defaultContentLocale),
          quantity: qty,
          unitCost: cost,
          lineTotal: qty * cost,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [poLines, products, locale, defaultContentLocale]);

  const draftPoTotal = resolvedPoLines.reduce((s, l) => s + l.lineTotal, 0);

  const handleCreatePO = async () => {
    const matchedSup = suppliers.find((s) => s.id === poSupplierId);
    if (!matchedSup || resolvedPoLines.length === 0) return;

    const selectedWh = warehouses.find((w) => w.id === poWarehouseId);
    const linkedOrder = orders.find((o) => o.id === poLinkedOrderId);
    const payload = {
      supplierId: matchedSup.id,
      supplierName: matchedSup.name,
      warehouseId: selectedWh?.id ?? '',
      warehouseName: selectedWh?.name ?? '',
      linkedOrderId: linkedOrder?.id ?? '',
      linkedOrderCode: linkedOrder?.orderCode ?? '',
      packageCode: poPackageCode.trim() || linkedOrder?.packageCode || '',
      orderedDate: poOrderedDate.trim(),
      expectedDeliveryDate: poExpectedDeliveryDate.trim(),
      items: resolvedPoLines.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        productName: l.productName,
        quantity: l.quantity,
        unitCost: l.unitCost,
      })),
      status: 'ordered' as const,
      note: poNote.trim(),
    };

    if (dbConnected) {
      try {
        const res = await apiFetch('/api/purchasing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setPurchaseOrders((prev) => [data.item, ...prev]);
            showToast(t('toastCreatedPO'));
            setCreatePOOpen(false);
            return;
          }
        }
      } catch {
        // Fall back locally
      }
    }

    const created: PurchaseOrderItem = {
      id: `po-${Date.now()}`,
      poCode: `PN-2611-${String(Math.floor(1000 + Math.random() * 9000))}`,
      supplierId: matchedSup.id,
      supplierName: matchedSup.name,
      linkedOrderId: payload.linkedOrderId,
      linkedOrderCode: payload.linkedOrderCode,
      packageCode: payload.packageCode,
      orderedDate: payload.orderedDate,
      expectedDeliveryDate: payload.expectedDeliveryDate,
      items: resolvedPoLines,
      total: draftPoTotal,
      status: 'ordered',
      receivedAt: null,
      note: payload.note,
      createdAt: '25/11/2026',
    };
    setPurchaseOrders((prev) => [created, ...prev]);
    showToast(t('toastCreatedPO'));
    setCreatePOOpen(false);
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
      items: po.items.map((l) => ({ ...l, receivedQuantity: l.quantity })),
    };

    setPurchaseOrders((prev) =>
      prev.map((item) => (item.id === po.id ? updatedPo : item))
    );
    if (detailPO?.id === po.id) {
      setDetailPO(updatedPo);
    }

    // Increment product stock only for the unreceived remainder
    setProducts((prev) =>
      prev.map((p) => {
        const addedQty = po.items
          .filter((l) => l.productId === p.id)
          .reduce((sum, l) => sum + Math.max(0, l.quantity - (l.receivedQuantity ?? 0)), 0);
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
    const q = search.trim().toLowerCase();
    if (!q) return purchaseOrders;
    return purchaseOrders.filter(
      (po) =>
        po.poCode.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        (po.linkedOrderCode ?? '').toLowerCase().includes(q) ||
        (po.packageCode ?? '').toLowerCase().includes(q)
    );
  }, [dbConnected, subTab, paginatedPOs.items, purchaseOrders, search]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.supplierCode.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
    );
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
          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
            {item.poCode}
          </div>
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
              <div className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
                {item.linkedOrderCode}
              </div>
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
          <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {item.supplierCode}
            {item.taxCode ? ` · ${item.taxCode}` : ''}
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
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {item.phone}
            </div>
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

  return (
    <Page
      title={t('purchasingTitle')}
      subtitle={t('purchasingSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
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
      footerRight={
        dbConnected && subTab === 'po' ? (
          <ServerPaginationBar
            page={paginatedPOs.page}
            limit={paginatedPOs.limit}
            total={paginatedPOs.total}
            totalPages={paginatedPOs.totalPages}
            loading={paginatedPOs.loading}
            onPageChange={paginatedPOs.setPage}
            onLimitChange={paginatedPOs.setLimit}
          />
        ) : undefined
      }
    >
      {subTab === 'po' ? (
        <GridList
          items={filteredPOs}
          columns={poColumns}
          viewMode={viewMode}
          loading={dbConnected ? paginatedPOs.loading : false}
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
          onRowClick={openEditSupplier}
          rowActions={(item) => [
            {
              id: 'edit',
              label: t('actionEdit'),
              icon: Edit3,
              onSelect: () => openEditSupplier(item),
            },
            {
              id: 'delete',
              label: t('deleteConfirmBtn'),
              icon: Trash2,
              tone: 'danger',
              onSelect: () => setDeleteSupplierTarget(item),
            },
          ]}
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
                  detailPO.status === 'received' ? line.quantity : (line.receivedQuantity ?? 0);
                return (
                  <div
                    key={`${line.sku}-${i}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {line.productName}
                      </p>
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
                      </p>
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

            {detailPO.note && (
              <p className="text-xs text-slate-500 dark:text-slate-400">{detailPO.note}</p>
            )}
          </div>
        )}
      </ResponsiveSlideover>

      {/* Create PO Modal */}
      <ResponsiveModal
        open={createPOOpen}
        onClose={() => setCreatePOOpen(false)}
        title={t('createPOTitle')}
        description={t('createPODesc')}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreatePOOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!poSupplierId || resolvedPoLines.length === 0}
              onClick={() => void handleCreatePO()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('actionCreatePO')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldSupplier')}
              </span>
              <AppSelect
                value={poSupplierId}
                onChange={(e) => setPoSupplierId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </AppSelect>
            </label>
            {warehouses.length > 0 && (
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('poFieldWarehouse')}
                </span>
                <AppSelect
                  value={poWarehouseId}
                  onChange={(e) => setPoWarehouseId(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </AppSelect>
              </label>
            )}
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldOrderNote')}
              </span>
              <AppInput
                type="text"
                value={poNote}
                onChange={(e) => setPoNote(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('poFieldLinkedOrder')}
              </span>
              <div className="mt-1 flex items-center gap-1.5">
                <AppSelect
                  value={poLinkedOrderId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setPoLinkedOrderId(nextId);
                    const found = orders.find((o) => o.id === nextId);
                    if (found?.packageCode) setPoPackageCode(found.packageCode);
                  }}
                  className="h-9 flex-1 text-xs"
                >
                  <option value="">{t('poNoLinkedOrder')}</option>
                  {orders
                    .filter((o) => o.status !== 'cancelled')
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderCode}
                        {o.packageCode ? ` [${o.packageCode}]` : ''} · {o.customerName}
                      </option>
                    ))}
                </AppSelect>
                {poLinkedOrderId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const found = orders.find((o) => o.id === poLinkedOrderId);
                      if (!found || found.items.length === 0) return;
                      const mapped = found.items
                        .filter((l) => products.some((p) => p.id === l.productId))
                        .map((l) => {
                          const prod = products.find((p) => p.id === l.productId);
                          return {
                            productId: l.productId,
                            quantity: Math.max(1, l.quantity),
                            unitCost:
                              prod?.costPrice && prod.costPrice > 0
                                ? prod.costPrice
                                : Math.round(l.unitPrice * 0.7),
                          };
                        });
                      if (mapped.length > 0) setPoLines(mapped);
                    }}
                    className="h-9 shrink-0 rounded-md px-2.5 text-xs font-normal"
                  >
                    {t('poFillFromOrderBtn')}
                  </Button>
                )}
              </div>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('poFieldPackageCode')}
              </span>
              <AppInput
                type="text"
                value={poPackageCode}
                onChange={(e) => setPoPackageCode(e.target.value)}
                placeholder={t('orderFieldPackageCodePlaceholder')}
                className="mt-1 h-9 font-mono text-xs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('poFieldExpectedDelivery')}
              </span>
              <AppInput
                type="date"
                value={poExpectedDeliveryDate}
                onChange={(e) => setPoExpectedDeliveryDate(e.target.value)}
                className="mt-1 h-9 font-mono text-xs"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('orderItemsList')}
              </span>
              <button
                type="button"
                onClick={() => {
                  const p = products[0];
                  if (p) {
                    setPoLines((prev) => [
                      ...prev,
                      { productId: p.id, quantity: 10, unitCost: Math.round(p.price * 0.65) },
                    ]);
                  }
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('orderAddLine')}</span>
              </button>
            </div>

            {poLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 items-center gap-2">
                <AppSelect
                  value={line.productId}
                  onChange={(e) => {
                    const nextProd = products.find((p) => p.id === e.target.value);
                    setPoLines((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? {
                              ...x,
                              productId: e.target.value,
                              unitCost: nextProd ? Math.round(nextProd.price * 0.65) : x.unitCost,
                            }
                          : x
                      )
                    );
                  }}
                  className="col-span-6 h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {resolveLocalized(p.name, locale, defaultContentLocale)}
                    </option>
                  ))}
                </AppSelect>
                <AppInput
                  type="number"
                  min={1}
                  value={line.quantity}
                  onChange={(e) =>
                    setPoLines((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                      )
                    )
                  }
                  className="col-span-2 h-10 rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
                <AppInput
                  type="number"
                  min={0}
                  value={line.unitCost}
                  onChange={(e) =>
                    setPoLines((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, unitCost: Math.max(0, Number(e.target.value) || 0) } : x
                      )
                    )
                  }
                  className="col-span-3 h-10 rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
                <div className="col-span-1 flex justify-end">
                  {poLines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPoLines((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove line"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-white/10 dark:bg-white/[0.025]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('colPOCost')}
            </span>
            <span className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatVnd(draftPoTotal, locale)}
            </span>
          </div>
        </div>
      </ResponsiveModal>

      {/* Partial Goods Receipt Modal */}
      <ResponsiveModal
        open={Boolean(receivePO)}
        onClose={() => {
          if (!receivingBatch) setReceivePO(null);
        }}
        title={receivePO ? `${t('poReceiveModalTitle')} · ${receivePO.poCode}` : ''}
        description={receivePO?.supplierName}
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReceivePO(null)}
              className="h-9 rounded-md font-normal"
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={
                receivingBatch ||
                receiveQuantities.reduce((sum, q) => sum + Math.max(0, q), 0) <= 0
              }
              onClick={() => void handleConfirmPartialReceive()}
              className="h-9 rounded-md bg-emerald-600 font-normal text-white hover:bg-emerald-500"
            >
              {t('poConfirmReceivePartialBtn')}
            </Button>
          </>
        }
      >
        {receivePO && (
          <div className="space-y-4">
            {receiveError && (
              <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {receiveError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {warehouses.length > 0 && (
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('poFieldWarehouse')}
                  </span>
                  <AppSelect
                    value={receiveWarehouseId}
                    onChange={(e) => setReceiveWarehouseId(e.target.value)}
                    className="mt-1.5"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} · {w.name}
                      </option>
                    ))}
                  </AppSelect>
                </label>
              )}
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldOrderNote')}
                </span>
                <AppInput
                  type="text"
                  maxLength={300}
                  value={receiveNote}
                  onChange={(e) => setReceiveNote(e.target.value)}
                  className="mt-1.5"
                />
              </label>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[var(--tm-hairline)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="px-3 py-2">{t('colProduct')}</th>
                    <th className="px-3 py-2 text-right">{t('poReceivedProgress')}</th>
                    <th className="px-3 py-2 text-right">{t('poFieldRemaining')}</th>
                    <th className="px-3 py-2 text-right">{t('poFieldReceiveNow')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tm-hairline)]">
                  {receivePO.items.map((line, idx) => {
                    const already = line.receivedQuantity ?? 0;
                    const remaining = Math.max(0, line.quantity - already);
                    return (
                      <tr key={`${line.sku}-${idx}`}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {line.productName}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {line.sku}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {already}/{line.quantity}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {remaining}
                        </td>
                        <td className="w-28 px-3 py-2 text-right">
                          <AppInput
                            type="number"
                            min={0}
                            max={remaining}
                            disabled={remaining === 0}
                            value={receiveQuantities[idx] ?? 0}
                            onChange={(e) => {
                              const val = Math.min(
                                remaining,
                                Math.max(0, Math.round(Number(e.target.value) || 0))
                              );
                              setReceiveQuantities((prev) =>
                                prev.map((x, i) => (i === idx ? val : x))
                              );
                            }}
                            className="h-8 text-right font-mono tabular-nums"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </ResponsiveModal>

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
                    sku: l.sku,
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
