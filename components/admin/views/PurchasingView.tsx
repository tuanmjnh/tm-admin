'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileJson,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import {
  formatVnd,
  type ProductItem,
  type PurchaseOrderItem,
  type SupplierItem,
} from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

interface PurchasingViewProps {
  purchaseOrders: PurchaseOrderItem[];
  setPurchaseOrders: React.Dispatch<React.SetStateAction<PurchaseOrderItem[]>>;
  suppliers: SupplierItem[];
  setSuppliers: React.Dispatch<React.SetStateAction<SupplierItem[]>>;
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function PurchasingView({
  purchaseOrders,
  setPurchaseOrders,
  suppliers,
  setSuppliers,
  products,
  setProducts,
  dbConnected,
  showToast,
}: PurchasingViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [subTab, setSubTab] = useState<'po' | 'suppliers'>('po');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  // PO detail & create
  const [detailPO, setDetailPO] = useState<PurchaseOrderItem | null>(null);
  const [createPOOpen, setCreatePOOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poNote, setPoNote] = useState('');
  const [poLines, setPoLines] = useState<
    Array<{ productId: string; quantity: number; unitCost: number }>
  >([]);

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

  const poStatusMeta: Record<PurchaseOrderItem['status'], { text: string; color: string }> = {
    draft: { text: t('poStatusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    ordered: { text: t('poStatusOrdered'), color: 'text-amber-600 dark:text-amber-400' },
    received: { text: t('poStatusReceived'), color: 'text-emerald-600 dark:text-emerald-400' },
    cancelled: { text: t('poStatusCancelled'), color: 'text-slate-400' },
  };
  const getPoStatusMeta = (st: unknown) =>
    poStatusMeta[st as PurchaseOrderItem['status']] ?? poStatusMeta.draft;

  const openCreatePO = () => {
    const firstProd = products[0];
    setPoSupplierId(suppliers[0]?.id ?? '');
    setPoNote('');
    setPoLines(
      firstProd
        ? [{ productId: firstProd.id, quantity: 10, unitCost: Math.round(firstProd.price * 0.65) }]
        : []
    );
    setCreatePOOpen(true);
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

    const payload = {
      supplierId: matchedSup.id,
      supplierName: matchedSup.name,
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

    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/purchasing/${encodeURIComponent(po.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'received' }),
        });
        if (!res.ok) return;
      } catch {
        // Fall through locally
      }
    }

    setPurchaseOrders((prev) =>
      prev.map((item) =>
        item.id === po.id ? { ...item, status: 'received', receivedAt: '25/11/2026' } : item
      )
    );
    if (detailPO?.id === po.id) {
      setDetailPO({ ...po, status: 'received', receivedAt: '25/11/2026' });
    }

    // Increment product stock locally to reflect goods receipt
    setProducts((prev) =>
      prev.map((p) => {
        const addedQty = po.items
          .filter((l) => l.productId === p.id)
          .reduce((sum, l) => sum + l.quantity, 0);
        if (!addedQty) return p;
        const nextStock = p.stock + addedQty;
        return {
          ...p,
          stock: nextStock,
          status: nextStock > 0 && p.status === 'out_of_stock' ? 'active' : p.status,
          updatedAt: '25/11/2026',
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
    const q = search.trim().toLowerCase();
    if (!q) return purchaseOrders;
    return purchaseOrders.filter(
      (po) =>
        po.poCode.toLowerCase().includes(q) || po.supplierName.toLowerCase().includes(q)
    );
  }, [purchaseOrders, search]);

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
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-32',
      render: (item) => (
        <span className={cn('text-xs font-medium', getPoStatusMeta(item.status).color)}>
          {getPoStatusMeta(item.status).text}
        </span>
      ),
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
            ? `${filteredPOs.length} / ${purchaseOrders.length}`
            : `${filteredSuppliers.length} / ${suppliers.length}`}{' '}
          {t('recordsCount')}
        </span>
      }
    >
      {subTab === 'po' ? (
        <GridList
          items={filteredPOs}
          columns={poColumns}
          viewMode={viewMode}
          onRowClick={(item) => setDetailPO(item)}
          rowActions={(item) => {
            const acts: PageAction[] = [
              {
                id: 'view',
                label: t('poDetailTitle'),
                icon: Eye,
                onSelect: () => setDetailPO(item),
              },
            ];
            if (item.status === 'ordered' || item.status === 'draft') {
              acts.push({
                id: 'receive',
                label: t('poReceiveAction'),
                icon: CheckCircle2,
                onSelect: () => void handleReceivePO(item),
              });
              acts.push({
                id: 'cancel',
                label: t('poCancelAction'),
                icon: XCircle,
                tone: 'danger',
                onSelect: () => void handleCancelPO(item),
              });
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
                  <div className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {item.poCode}
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.supplierName}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {item.createdAt}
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
          detailPO &&
          (detailPO.status === 'ordered' || detailPO.status === 'draft') && (
            <>
              <button
                type="button"
                onClick={() => void handleCancelPO(detailPO)}
                className="min-h-[40px] rounded-md border border-slate-200 px-3.5 text-xs font-normal text-red-600 hover:bg-red-50 dark:border-white/10 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                {t('poCancelAction')}
              </button>
              <button
                type="button"
                onClick={() => void handleReceivePO(detailPO)}
                className="min-h-[40px] rounded-md bg-emerald-600 px-4 text-xs font-normal text-white hover:bg-emerald-500"
              >
                {t('poReceiveAction')}
              </button>
            </>
          )
        }
      >
        {detailPO && (
          <div className="space-y-4">
            <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
              {detailPO.items.map((line, i) => (
                <div
                  key={`${line.sku}-${i}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {line.productName}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {line.quantity} × {formatVnd(line.unitCost, locale)}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {formatVnd(line.lineTotal, locale)}
                  </span>
                </div>
              ))}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
    </Page>
  );
}
