'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  Plus,
  Printer,
  RefreshCw,
  Star,
  Trash2,
  Users,
  Warehouse,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveInventoryCapabilities } from '@/lib/inventoryPolicy';
import type { InventoryPolicyConfig } from '@/lib/systemConfig';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import {
  PrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/tm-ui/PrintableDocumentModal';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RowActions } from '@/components/tm-ui/RowActions';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '../useSearchAutocomplete';
import type {
  ProductItem,
  StaffItem,
  StockMovementItem,
  WarehouseItem,
  WarehouseProductBalanceItem,
  WarehouseSummaryItem,
} from '../types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { StockVoucherWorkspace } from './inventory/StockVoucherWorkspace';

interface InventoryViewProps {
  warehouses: WarehouseItem[];
  setWarehouses: React.Dispatch<React.SetStateAction<WarehouseItem[]>>;
  movements: StockMovementItem[];
  setMovements: React.Dispatch<React.SetStateAction<StockMovementItem[]>>;
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  inventoryPolicy?: InventoryPolicyConfig;
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onRecordAudit?: (
    action: string,
    summary: string,
    targetCode?: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
}

export function InventoryView({
  warehouses,
  setWarehouses,
  movements,
  setMovements: setParentMovements,
  products,
  setProducts,
  inventoryPolicy,
  dbConnected,
  showToast,
  onRecordAudit,
}: InventoryViewProps) {
  const { locale, t } = useI18n();
  const { isRoot, isAdminOrRoot, can } = useAuth();
  const invCaps = useMemo(
    () =>
      resolveInventoryCapabilities({
        policy: inventoryPolicy,
        isAdmin: isAdminOrRoot,
        canInventoryView: can('inventory', 'view'),
        canInventoryCreate: can('inventory', 'create'),
        canInventoryEdit: can('inventory', 'edit'),
        canInventoryDelete: can('inventory', 'delete'),
        canProductEdit: can('products', 'edit'),
      }),
    [inventoryPolicy, isAdminOrRoot, can]
  );
  const [activeSubTab, setActiveSubTab] = useState<'ledger' | 'balances' | 'warehouses'>('ledger');
  const effectiveSubTab =
    !invCaps.isMultiWarehouse && activeSubTab === 'warehouses' ? 'ledger' : activeSubTab;
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
  } = useDeferredSearch('');
  const [typeFilter, setTypeFilter] = useState<'all' | StockMovementItem['type']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailMovement, setDetailMovement] = useState<StockMovementItem | null>(null);
  const [printMovement, setPrintMovement] = useState<StockMovementItem | null>(null);

  // Multi-warehouse balances state
  const [balanceSummaries, setBalanceSummaries] = useState<WarehouseSummaryItem[]>([]);
  const [balanceItems, setBalanceItems] = useState<WarehouseProductBalanceItem[]>([]);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [balanceWarehouseFilter, setBalanceWarehouseFilter] = useState<string>('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showVariantRows, setShowVariantRows] = useState(true);

  const fetchBalances = useCallback(async () => {
    setLoadingBalances(true);
    try {
      const res = await apiFetch('/api/inventory/balances', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.summaries)) setBalanceSummaries(data.summaries);
        if (Array.isArray(data?.items)) setBalanceItems(data.items);
      }
    } catch {
      // Keep previous balances on transient network error
    } finally {
      setLoadingBalances(false);
    }
  }, []);

  useEffect(() => {
    if (activeSubTab !== 'balances' || !dbConnected) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch('/api/inventory/balances', { cache: 'no-store' });
        if (!cancelled && res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.summaries)) setBalanceSummaries(data.summaries);
          if (Array.isArray(data?.items)) setBalanceItems(data.items);
        }
      } catch {
        // Keep previous balances on transient network error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeSubTab, dbConnected]);

  // Full-page Multi-Line Stock Voucher Workspace
  const [voucherPrefill, setVoucherPrefill] = useState<{
    type?: StockMovementItem['type'];
    productId?: string;
    variantSku?: string;
    warehouseId?: string;
  } | null>(null);

  // Staff directory for Warehouse Staff Assignment
  const [staffDirectory, setStaffDirectory] = useState<StaffItem[]>([]);
  const [staffLoaded, setStaffLoaded] = useState(false);

  // Warehouse Create/Edit Slideover
  const [whOpen, setWhOpen] = useState(false);
  const [editingWh, setEditingWh] = useState<WarehouseItem | null>(null);
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whType, setWhType] = useState<WarehouseItem['branchType']>('branch');
  const [whManager, setWhManager] = useState('');
  const [whPhone, setWhPhone] = useState('');
  const [whAddress, setWhAddress] = useState('');
  const [whStaffIds, setWhStaffIds] = useState<string[]>([]);
  const [whActive, setWhActive] = useState(true);
  const [whDefault, setWhDefault] = useState(false);
  const [deleteWhTarget, setDeleteWhTarget] = useState<WarehouseItem | null>(null);

  useEffect(() => {
    if (!dbConnected || staffLoaded || (activeSubTab !== 'warehouses' && !whOpen)) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch('/api/staff?limit=100', { cache: 'no-store' });
        if (!cancelled && res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.items)) {
            setStaffDirectory(data.items as StaffItem[]);
          }
        }
      } catch {
        // Optional staff directory load
      } finally {
        if (!cancelled) setStaffLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dbConnected, staffLoaded, activeSubTab, whOpen]);

  const typeMeta: Record<StockMovementItem['type'], { text: string; color: string }> = {
    import: { text: t('invTypeImport'), color: 'text-emerald-600 dark:text-emerald-400' },
    export: { text: t('invTypeExport'), color: 'text-rose-600 dark:text-rose-400' },
    transfer: { text: t('invTypeTransfer'), color: 'text-indigo-600 dark:text-indigo-400' },
    adjust: { text: t('invTypeAdjust'), color: 'text-amber-600 dark:text-amber-400' },
  };

  const branchTypeLabel: Record<WarehouseItem['branchType'], string> = {
    main: t('invBranchMain'),
    branch: t('invBranchBranch'),
    retail: t('invBranchRetail'),
  };

  const totalUnits = useMemo(
    () => products.reduce((sum, p) => sum + p.stock, 0),
    [products]
  );

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= p.lowStockThreshold).length,
    [products]
  );

  const activeWarehousesCount = useMemo(
    () => warehouses.filter((w) => w.active).length,
    [warehouses]
  );

  const movementFilters = useMemo(() => ({ type: typeFilter }), [typeFilter]);
  const paginatedMovements = useServerPaginatedResource<StockMovementItem>({
    endpoint: '/api/inventory/movements',
    enabled: dbConnected && activeSubTab === 'ledger',
    fallbackItems: movements,
    defaultLimit: 50,
    query: submittedSearch,
    debounceMs: 0,
    filters: movementFilters,
    accumulate: true,
  });

  const movementAutocomplete = useSearchAutocomplete<StockMovementItem>({
    endpoint: '/api/inventory/movements',
    enabled: dbConnected && activeSubTab === 'ledger',
    query: search,
    submittedQuery: submittedSearch,
    filters: movementFilters,
    limit: 8,
  });

  const { setItems: setPaginatedMovementItems } = paginatedMovements;
  const setMovements: React.Dispatch<React.SetStateAction<StockMovementItem[]>> = useCallback(
    (updater) => {
      setParentMovements(updater);
      setPaginatedMovementItems(updater);
    },
    [setParentMovements, setPaginatedMovementItems]
  );

  const filteredMovements = useMemo(() => {
    if (dbConnected) return paginatedMovements.items;
    return movements.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      return matchesSearch(
        search,
        m.movementCode,
        m.productSku,
        m.variantSku,
        m.productName,
        m.warehouseName,
        m.referenceCode
      );
    });
  }, [dbConnected, paginatedMovements.items, movements, search, typeFilter]);

  const openNewMovement = (prefill?: {
    type?: StockMovementItem['type'];
    productId?: string;
    variantSku?: string;
    warehouseId?: string;
  }) => {
    setVoucherPrefill(prefill ?? {});
  };

  const handleVoucherSaved = (result: {
    voucherCode: string;
    type: StockMovementItem['type'];
    items: StockMovementItem[];
    productUpdates: Array<{ productId: string; stock: number }>;
  }) => {
    if (result.items.length > 0) {
      setMovements((prev) => [...result.items, ...prev]);
    }
    if (result.productUpdates.length > 0) {
      const nextById = new Map(result.productUpdates.map((u) => [u.productId, u.stock]));
      setProducts((prev) =>
        prev.map((p) => {
          const nextStock = nextById.get(p.id);
          if (nextStock === undefined) return p;
          return {
            ...p,
            stock: nextStock,
            status:
              nextStock === 0
                ? 'out_of_stock'
                : p.status === 'out_of_stock'
                  ? 'active'
                  : p.status,
          };
        })
      );
    }
    onRecordAudit?.(
      typeMeta[result.type].text,
      `${result.voucherCode} · ${result.items.length} ${t('recordsCount')}`,
      result.voucherCode,
      result.type === 'adjust' ? 'warning' : 'info'
    );
    showToast(t('toastSavedMovement'));
    setVoucherPrefill(null);
    if (activeSubTab === 'balances') {
      void fetchBalances();
    }
  };

  const openCreateWh = () => {
    setEditingWh(null);
    setWhCode('');
    setWhName('');
    setWhType('branch');
    setWhManager('');
    setWhPhone('');
    setWhAddress('');
    setWhStaffIds([]);
    setWhActive(true);
    setWhDefault(false);
    setWhOpen(true);
  };

  const openEditWh = (wh: WarehouseItem) => {
    setEditingWh(wh);
    setWhCode(wh.code);
    setWhName(wh.name);
    setWhType(wh.branchType);
    setWhManager(wh.manager);
    setWhPhone(wh.phone);
    setWhAddress(wh.address);
    setWhStaffIds(wh.staffIds ?? []);
    setWhActive(wh.active);
    setWhDefault(wh.isDefault);
    setWhOpen(true);
  };

  const handleSaveWarehouse = async () => {
    const code = whCode.trim().toUpperCase();
    const name = whName.trim();
    if (!code || !name) return;

    const staffNameMap = new Map(staffDirectory.map((s) => [s.id, s.fullName]));
    const prevNameMap = new Map(
      (editingWh?.staffIds ?? []).map((id, i) => [id, editingWh?.staffNames?.[i] ?? id])
    );
    const resolvedStaffNames = whStaffIds.map(
      (id) => staffNameMap.get(id) ?? prevNameMap.get(id) ?? id
    );

    const payload = {
      code,
      name,
      branchType: whType,
      manager: whManager.trim(),
      phone: whPhone.trim(),
      address: whAddress.trim(),
      staffIds: whStaffIds,
      staffNames: resolvedStaffNames,
      active: whActive,
      isDefault: whDefault,
    };

    if (editingWh) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/warehouses/${encodeURIComponent(editingWh.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setWarehouses((prev) =>
                prev.map((w) => {
                  if (w.id === editingWh.id) return data.item;
                  return payload.isDefault ? { ...w, isDefault: false } : w;
                })
              );
              onRecordAudit?.(t('invWarehouseEditTitle'), `${code} · ${name}`, code);
              showToast(t('toastSavedWarehouse'));
              setWhOpen(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      setWarehouses((prev) =>
        prev.map((w) => {
          if (w.id === editingWh.id) return { ...w, ...payload };
          return payload.isDefault ? { ...w, isDefault: false } : w;
        })
      );
      onRecordAudit?.(t('invWarehouseEditTitle'), `${code} · ${name}`, code);
      showToast(t('toastSavedWarehouse'));
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/warehouses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setWarehouses((prev) => [
                ...(payload.isDefault ? prev.map((w) => ({ ...w, isDefault: false })) : prev),
                data.item,
              ]);
              onRecordAudit?.(t('invWarehouseCreateTitle'), `${code} · ${name}`, code);
              showToast(t('toastSavedWarehouse'));
              setWhOpen(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      const created: WarehouseItem = {
        id: `wh-${Date.now()}`,
        ...payload,
      };
      setWarehouses((prev) => [
        ...(payload.isDefault ? prev.map((w) => ({ ...w, isDefault: false })) : prev),
        created,
      ]);
      onRecordAudit?.(t('invWarehouseCreateTitle'), `${code} · ${name}`, code);
      showToast(t('toastSavedWarehouse'));
    }
    setWhOpen(false);
  };

  const handleSetDefaultWh = async (wh: WarehouseItem) => {
    setWarehouses((prev) => prev.map((w) => ({ ...w, isDefault: w.id === wh.id })));
    if (dbConnected) {
      try {
        await apiFetch(`/api/warehouses/${encodeURIComponent(wh.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isDefault: true }),
        });
      } catch {
        // Ignore network error
      }
    }
    showToast(t('toastSavedWarehouse'));
  };

  const handleExportCsv = () => {
    downloadCsv(
      'tm-admin-stock-ledger.csv',
      [
        t('invColCode'),
        t('invColType'),
        t('invColProduct'),
        'SKU',
        t('invColVariantSku'),
        t('invColWarehouse'),
        t('invColDelta'),
        t('invColBalance'),
        t('invFieldRef'),
        t('invColTime'),
      ],
      filteredMovements.map((m) => [
        m.movementCode,
        typeMeta[m.type].text,
        m.productName,
        m.productSku,
        m.variantSku || '',
        m.toWarehouseName ? `${m.warehouseName} → ${m.toWarehouseName}` : m.warehouseName,
        m.type === 'transfer' ? m.quantityDelta : m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta,
        m.balanceAfter,
        m.referenceCode,
        m.createdAt,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleExportJson = () => {
    downloadJson('tm-admin-inventory.json', {
      exportedAt: new Date().toISOString(),
      warehouses,
      movementsCount: filteredMovements.length,
      movements: filteredMovements,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      ...(invCaps.canCreateVouchers
        ? [
            {
              id: 'new-movement',
              label: t('invActionNewMovement'),
              icon: ArrowLeftRight,
              primary: true,
              onSelect: () => openNewMovement(),
            },
          ]
        : []),
      ...(invCaps.isMultiWarehouse && invCaps.canManageWarehouses
        ? [
            {
              id: 'add-warehouse',
              label: t('invActionAddWarehouse'),
              icon: Plus,
              primary: true,
              tone: 'neutral' as const,
              onSelect: openCreateWh,
            },
          ]
        : []),
      {
        id: 'export-ledger',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: handleExportCsv,
      },
      {
        id: 'export-ledger-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: handleExportJson,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      locale,
      products,
      warehouses,
      filteredMovements,
      invCaps.canCreateVouchers,
      invCaps.isMultiWarehouse,
      invCaps.canManageWarehouses,
    ]
  );

  const typeFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('invTypeAll'), onSelect: () => setTypeFilter('all') },
      { id: 'import', label: t('invTypeImport'), onSelect: () => setTypeFilter('import') },
      { id: 'export', label: t('invTypeExport'), onSelect: () => setTypeFilter('export') },
      ...(invCaps.isMultiWarehouse
        ? [
            {
              id: 'transfer',
              label: t('invTypeTransfer'),
              onSelect: () => setTypeFilter('transfer'),
            },
          ]
        : []),
      { id: 'adjust', label: t('invTypeAdjust'), onSelect: () => setTypeFilter('adjust') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, invCaps.isMultiWarehouse]
  );

  const columns: GridColumn<StockMovementItem>[] = [
    {
      key: 'code',
      label: t('invColCode'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
          {item.movementCode}
        </span>
      ),
    },
    {
      key: 'type',
      label: t('invColType'),
      widthClass: 'w-32',
      render: (item) => (
        <span className={cn('text-xs font-medium', typeMeta[item.type].color)}>
          {typeMeta[item.type].text}
        </span>
      ),
    },
    {
      key: 'product',
      label: t('invColProduct'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.productName}
          </div>
          {(item.productSku || item.variantSku) && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {item.productSku && <span>{item.productSku}</span>}
              {item.variantSku && (
                <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-600 dark:text-indigo-300">
                  {item.variantSku}
                </span>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'warehouse',
      label: t('invColWarehouse'),
      render: (item) => (
        <div className="min-w-0 text-xs text-slate-600 dark:text-slate-300">
          <div className="truncate">{item.warehouseName}</div>
          {item.toWarehouseName && (
            <div className="truncate text-[11px] text-indigo-600 dark:text-indigo-400">
              → {item.toWarehouseName}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'delta',
      label: t('invColDelta'),
      align: 'right',
      widthClass: 'w-24',
      render: (item) => (
        <span
          className={cn(
            'font-mono text-xs font-semibold tabular-nums',
            item.type === 'transfer'
              ? 'text-indigo-600 dark:text-indigo-400'
              : item.quantityDelta >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
          )}
        >
          {item.type === 'transfer'
            ? item.quantityDelta
            : item.quantityDelta > 0
              ? `+${item.quantityDelta}`
              : item.quantityDelta}
        </span>
      ),
    },
    {
      key: 'balance',
      label: t('invColBalance'),
      align: 'right',
      widthClass: 'w-24',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
          {item.balanceAfter}
        </span>
      ),
    },
    {
      key: 'time',
      label: t('invColTime'),
      align: 'right',
      widthClass: 'w-36',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {item.createdAt}
        </span>
      ),
    },
  ];

  const productVariantLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      for (const v of p.variants ?? []) {
        map.set(`${p.id}::${v.sku.toUpperCase()}`, v.label);
      }
    }
    return map;
  }, [products]);

  const filteredBalances = useMemo(() => {
    return balanceItems.filter((b) => {
      if (search.trim()) {
        const varKeys = b.byVariantWarehouse ? Object.keys(b.byVariantWarehouse) : [];
        if (!matchesSearch(search, b.sku, b.productName, ...varKeys)) return false;
      }
      if (balanceWarehouseFilter !== 'all') {
        const whQty = b.byWarehouse[balanceWarehouseFilter] ?? 0;
        if (lowStockOnly) {
          if (whQty > b.lowStockThreshold) return false;
        } else if (whQty <= 0) {
          return false;
        }
      } else if (lowStockOnly && b.totalStock > b.lowStockThreshold) {
        return false;
      }
      return true;
    });
  }, [balanceItems, search, balanceWarehouseFilter, lowStockOnly]);

  type BalanceGridRow = WarehouseProductBalanceItem & {
    id: string;
    isVariantRow?: boolean;
    variantSku?: string;
    variantLabel?: string;
    variantCount?: number;
  };

  const balanceGridItems: BalanceGridRow[] = useMemo(() => {
    const rows: BalanceGridRow[] = [];
    for (const b of filteredBalances) {
      const variantEntries = b.byVariantWarehouse ? Object.entries(b.byVariantWarehouse) : [];
      rows.push({
        ...b,
        id: b.productId,
        variantCount: variantEntries.length,
      });
      if (showVariantRows && variantEntries.length > 0) {
        for (const [vSku, vWhMap] of variantEntries) {
          if (balanceWarehouseFilter !== 'all' && !lowStockOnly && (vWhMap[balanceWarehouseFilter] ?? 0) <= 0) {
            continue;
          }
          const vTotal = Object.values(vWhMap).reduce((sum, n) => sum + (n || 0), 0);
          rows.push({
            ...b,
            id: `${b.productId}::${vSku}`,
            isVariantRow: true,
            variantSku: vSku,
            variantLabel: productVariantLabelByKey.get(`${b.productId}::${vSku}`) ?? vSku,
            totalStock: vTotal,
            byWarehouse: vWhMap,
          });
        }
      }
    }
    return rows;
  }, [filteredBalances, showVariantRows, balanceWarehouseFilter, lowStockOnly, productVariantLabelByKey]);

  const visibleBalanceWarehouses = useMemo(
    () =>
      balanceWarehouseFilter === 'all'
        ? warehouses.slice(0, 4)
        : warehouses.filter((w) => w.id === balanceWarehouseFilter),
    [warehouses, balanceWarehouseFilter]
  );

  const balanceColumns: GridColumn<BalanceGridRow>[] = useMemo(() => {
    const baseCols: GridColumn<BalanceGridRow>[] = [
      {
        key: 'product',
        label: t('invColProduct'),
        render: (item) =>
          item.isVariantRow ? (
            <div className="min-w-0 pl-4">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">↳</span>
                <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                  {item.variantSku}
                </span>
                <span className="truncate text-xs text-slate-700 dark:text-slate-300">
                  {item.variantLabel}
                </span>
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                  {item.productName}
                </span>
                {(item.variantCount ?? 0) > 0 && (
                  <span className="shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-white/10 dark:text-slate-300">
                    {item.variantCount} {t('invVariantsBadge')}
                  </span>
                )}
              </div>
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {item.sku}
              </div>
            </div>
          ),
      },
      ...visibleBalanceWarehouses.map(
        (wh): GridColumn<BalanceGridRow> => ({
          key: `wh-${wh.id}`,
          label: wh.code,
          align: 'right',
          widthClass: 'w-24',
          render: (item) => {
            const qty = item.byWarehouse[wh.id] ?? 0;
            return (
              <span
                className={cn(
                  'font-mono text-xs tabular-nums',
                  qty > 0
                    ? item.isVariantRow
                      ? 'text-slate-700 dark:text-slate-300'
                      : 'text-slate-900 dark:text-slate-100'
                    : 'text-slate-400 dark:text-slate-600'
                )}
              >
                {qty}
              </span>
            );
          },
        })
      ),
      {
        key: 'totalStock',
        label: t('invColTotalStock'),
        align: 'right',
        widthClass: 'w-24',
        render: (item) => (
          <span
            className={cn(
              'font-mono text-xs font-medium tabular-nums',
              item.isVariantRow
                ? 'text-indigo-600 dark:text-indigo-400'
                : item.totalStock <= item.lowStockThreshold
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
            )}
          >
            {item.totalStock}
          </span>
        ),
      },
    ];
    return baseCols;
  }, [visibleBalanceWarehouses, t]);

  const activeTypeLabel =
    typeFilter === 'all' ? t('invTypeAll') : typeMeta[typeFilter].text;

  if (voucherPrefill && invCaps.canCreateVouchers) {
    return (
      <StockVoucherWorkspace
        products={products}
        warehouses={warehouses}
        dbConnected={dbConnected}
        initialType={voucherPrefill.type}
        initialProductId={voucherPrefill.productId}
        initialVariantSku={voucherPrefill.variantSku}
        initialWarehouseId={voucherPrefill.warehouseId}
        onBack={() => setVoucherPrefill(null)}
        onSaved={handleVoucherSaved}
        showToast={showToast}
      />
    );
  }

  return (
    <Page
      title={t('invTitle')}
      subtitle={t('invSubtitle')}
      actions={pageActions}
      search={effectiveSubTab !== 'warehouses' ? search : undefined}
      onSearchChange={effectiveSubTab !== 'warehouses' ? setSearch : undefined}
      onSearchSubmit={effectiveSubTab !== 'warehouses' ? submitSearch : undefined}
      searchActiveQuery={effectiveSubTab !== 'warehouses' ? submittedSearch : undefined}
      searchLoading={
        activeSubTab === 'ledger'
          ? dbConnected && movementAutocomplete.loading
          : activeSubTab === 'balances'
            ? loadingBalances
            : false
      }
      searchSuggestions={
        activeSubTab === 'ledger'
          ? (dbConnected ? movementAutocomplete.items : filteredMovements).slice(0, 8).map((m) => ({
              id: m.id,
              label: m.movementCode,
              sublabel: [m.productName, m.productSku].filter(Boolean).join(' · '),
              value: m.movementCode,
              meta: m.referenceCode || undefined,
            }))
          : activeSubTab === 'balances'
            ? filteredBalances.slice(0, 8).map((b) => ({
                id: b.sku,
                label: b.productName,
                sublabel: b.sku,
                value: b.sku,
                meta: String(b.totalStock),
              }))
            : undefined
      }
      searchPlaceholder={t('invSearchPlaceholder')}
      viewMode={effectiveSubTab !== 'warehouses' ? viewMode : undefined}
      onViewModeChange={effectiveSubTab !== 'warehouses' ? setViewMode : undefined}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200/90 bg-white/80 p-0.5 dark:border-white/10 dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setActiveSubTab('ledger')}
              className={cn(
                'h-8 rounded-md px-3 text-xs font-normal transition-colors whitespace-nowrap',
                activeSubTab === 'ledger'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              )}
            >
              {t('invTabLedger')}
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('balances')}
              className={cn(
                'h-8 rounded-md px-3 text-xs font-normal transition-colors whitespace-nowrap',
                activeSubTab === 'balances'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              )}
            >
              {t('invTabBalances')}
            </button>
            {invCaps.isMultiWarehouse && (
              <button
                type="button"
                onClick={() => setActiveSubTab('warehouses')}
                className={cn(
                  'h-8 rounded-md px-3 text-xs font-normal transition-colors whitespace-nowrap',
                  effectiveSubTab === 'warehouses'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                )}
              >
                {t('invTabWarehouses')} ({warehouses.length})
              </button>
            )}
          </div>

          {activeSubTab === 'balances' && (
            <>
              <AppSelect
                value={balanceWarehouseFilter}
                onChange={(e) => setBalanceWarehouseFilter(e.target.value)}
                className="h-8 w-44 text-xs"
              >
                <option value="all">{t('invBalancesAllWarehouses')}</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </AppSelect>
              <button
                type="button"
                onClick={() => setLowStockOnly((prev) => !prev)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-normal transition-colors whitespace-nowrap',
                  lowStockOnly
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200/90 bg-white/85 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10'
                )}
              >
                {t('invBalancesLowStockFilter')}
              </button>
              <button
                type="button"
                onClick={() => setShowVariantRows((prev) => !prev)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-normal transition-colors whitespace-nowrap',
                  showVariantRows
                    ? 'border-indigo-500/50 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200/90 bg-white/85 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10'
                )}
              >
                {t('invBalancesShowVariants')}
              </button>
              <button
                type="button"
                onClick={() => void fetchBalances()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-2.5 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', loadingBalances && 'animate-spin')} />
                <span>{t('actionRefresh')}</span>
              </button>
            </>
          )}

          {activeSubTab === 'ledger' && (
            <DropdownMenu
              actions={typeFilterActions}
              align="left"
              sheetTitle={t('invColType')}
              widthClass="w-48"
              trigger={({ toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
                >
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <span>{activeTypeLabel}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </button>
              )}
            />
          )}
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {activeSubTab === 'ledger'
            ? `${paginatedMovements.total} ${t('recordsCount')}`
            : activeSubTab === 'balances'
              ? `${filteredBalances.length} / ${balanceItems.length} SKU`
              : `${warehouses.length} ${t('invTabWarehouses').toLowerCase()}`}
        </span>
      }
      loading={activeSubTab === 'ledger' ? paginatedMovements.loading : loadingBalances}
      fill={activeSubTab === 'ledger'}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {/* Bento KPI Summary */}
        <BentoGrid className="shrink-0">
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('invKpiWarehouses')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {activeWarehousesCount}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('invKpiTotalUnits')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {totalUnits.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('invKpiMovements')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {movements.length}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('invKpiLowStock')}
            </p>
            <p
              className={cn(
                'font-display mt-2 text-2xl font-semibold tabular-nums',
                lowStockCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              {lowStockCount}
            </p>
          </BentoCard>
        </BentoGrid>

        {/* Sub-tab 1: Stock Ledger */}
        {activeSubTab === 'ledger' && (
          <GridList
            items={filteredMovements}
            columns={columns}
            viewMode={viewMode}
            loading={paginatedMovements.loading && filteredMovements.length === 0}
            scrollable
            hasMore={dbConnected && paginatedMovements.hasMore}
            loadingMore={paginatedMovements.loadingMore}
            onLoadMore={paginatedMovements.loadMore}
            onRowClick={(item) => setDetailMovement(item)}
            rowActions={(item) => [
              {
                id: 'view',
                label: t('invViewDetails'),
                icon: Eye,
                onSelect: () => setDetailMovement(item),
              },
              {
                id: 'print',
                label: t('invPrintVoucherAction'),
                icon: Printer,
                onSelect: () => setPrintMovement(item),
              },
            ]}
            renderCard={(item, actionsMenu) => (
              <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailMovement(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.movementCode}
                      </span>
                      <span className={cn('text-xs font-medium', typeMeta[item.type].color)}>
                        {typeMeta[item.type].text}
                      </span>
                    </div>
                    <h3 className="mt-1 line-clamp-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.productName}
                    </h3>
                    {(item.productSku || item.variantSku) && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {item.productSku}
                        {item.variantSku ? ` · ${item.variantSku}` : ''}
                      </p>
                    )}
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.warehouseName}
                      {item.toWarehouseName ? ` → ${item.toWarehouseName}` : ''}
                    </p>
                  </button>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {item.createdAt}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {item.type === 'transfer'
                      ? `${item.quantityDelta}`
                      : item.quantityDelta > 0
                        ? `+${item.quantityDelta}`
                        : item.quantityDelta}{' '}
                    · {t('invColBalance')}: {item.balanceAfter}
                  </span>
                </div>
              </article>
            )}
          />
        )}

        {/* Sub-tab 2: Per-Warehouse Stock Balances */}
        {activeSubTab === 'balances' && (
          <div className="space-y-4">
            {balanceSummaries.length > 0 && (
              <BentoGrid>
                {balanceSummaries.map((sum) => {
                  const selected = balanceWarehouseFilter === sum.warehouseId;
                  return (
                    <BentoCard key={sum.warehouseId} span={4} spanSm={3}>
                      <button
                        type="button"
                        onClick={() =>
                          setBalanceWarehouseFilter((prev) =>
                            prev === sum.warehouseId ? 'all' : sum.warehouseId
                          )
                        }
                        className={cn(
                          'w-full text-left transition-opacity',
                          balanceWarehouseFilter !== 'all' && !selected && 'opacity-65 hover:opacity-100'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
                            {sum.warehouseCode}
                          </span>
                          {sum.isDefault && (
                            <StatusBadge label={t('invWarehouseDefault')} tone="warning" />
                          )}
                        </div>
                        <h3 className="mt-1 truncate text-xs font-medium text-slate-900 dark:text-white">
                          {sum.warehouseName}
                        </h3>
                        <div className="mt-3 flex items-end justify-between border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                          <div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {t('invBalancesSummaryUnits')}
                            </p>
                            <p className="font-mono text-lg font-medium tabular-nums text-slate-900 dark:text-white">
                              {sum.totalUnits.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
                            </p>
                          </div>
                          <div className="text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            <div>
                              {sum.skuCount} {t('invBalancesSummarySkus')}
                            </div>
                            {sum.lowStockCount > 0 && (
                              <div className="text-amber-600 dark:text-amber-400">
                                {sum.lowStockCount} {t('invBalancesSummaryLow')}
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    </BentoCard>
                  );
                })}
              </BentoGrid>
            )}

            <GridList
              items={balanceGridItems}
              columns={balanceColumns}
              viewMode={viewMode}
              loading={loadingBalances}
              emptyTitle={t('invBalancesEmpty')}
              rowActions={(item) =>
                invCaps.isMultiWarehouse && invCaps.canCreateVouchers
                  ? [
                      {
                        id: 'transfer',
                        label: t('invTransferQuickAction'),
                        icon: ArrowLeftRight,
                        onSelect: () =>
                          openNewMovement({
                            type: 'transfer',
                            productId: item.productId,
                            variantSku: item.variantSku,
                            warehouseId:
                              balanceWarehouseFilter !== 'all'
                                ? balanceWarehouseFilter
                                : undefined,
                          }),
                      },
                    ]
                  : []
              }
              renderCard={(item, actionsMenu) => (
                <article
                  className={cn(
                    'glass-panel flex h-full flex-col justify-between p-4 sm:p-5',
                    item.isVariantRow && 'border-indigo-500/25 bg-indigo-500/[0.03]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {item.isVariantRow ? `${item.sku} → ${item.variantSku}` : item.sku}
                      </div>
                      <h3 className="mt-0.5 truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {item.isVariantRow ? `${item.productName} (${item.variantLabel})` : item.productName}
                      </h3>
                    </div>
                    <div className="shrink-0">{actionsMenu}</div>
                  </div>
                  <div className="mt-3 space-y-1 border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                    {warehouses.map((wh) => (
                      <div key={wh.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-500 dark:text-slate-400">
                          {wh.code} · {wh.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {item.byWarehouse[wh.id] ?? 0}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-[var(--tm-hairline)] pt-1.5 font-medium">
                      <span className="text-slate-600 dark:text-slate-300">
                        {t('invColTotalStock')}
                      </span>
                      <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                        {item.totalStock}
                      </span>
                    </div>
                  </div>
                </article>
              )}
            />
          </div>
        )}

        {/* Sub-tab 3: Warehouses Directory */}
        {effectiveSubTab === 'warehouses' && invCaps.isMultiWarehouse && (
          <BentoGrid>
            {warehouses.map((wh) => {
              const whActions: PageAction[] = [
                ...(invCaps.canManageWarehouses
                  ? [
                      {
                        id: 'edit',
                        label: t('actionEdit'),
                        icon: Edit3,
                        onSelect: () => openEditWh(wh),
                      },
                      {
                        id: 'default',
                        label: t('invWarehouseDefault'),
                        icon: Star,
                        disabled: wh.isDefault,
                        onSelect: () => void handleSetDefaultWh(wh),
                      },
                    ]
                  : []),
                ...(invCaps.canDeleteWarehouses && isRoot
                  ? [
                      {
                        id: 'delete',
                        label: t('actionDelete'),
                        icon: Trash2,
                        tone: 'danger' as const,
                        disabled: wh.isDefault,
                        onSelect: () => setDeleteWhTarget(wh),
                      },
                    ]
                  : []),
              ];

              return (
                <BentoCard key={wh.id} span={4} spanSm={3} solid>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                        {wh.branchType === 'retail' ? (
                          <Building2 className="h-4 w-4" />
                        ) : (
                          <Warehouse className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                            {wh.code}
                          </span>
                          {wh.isDefault && (
                            <StatusBadge label={t('invWarehouseDefault')} tone="warning" />
                          )}
                        </div>
                        <h3 className="font-display mt-0.5 truncate text-sm font-medium text-slate-900 dark:text-white">
                          {wh.name}
                        </h3>
                      </div>
                    </div>
                    <RowActions
                      actions={whActions}
                      label={t('recordActions')}
                      sheetTitle={wh.name}
                    />
                  </div>

                  <div className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-3 text-xs text-slate-600 dark:border-white/[0.06] dark:text-slate-300">
                    <p className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">{t('invFieldWhType')}</span>
                      <span className="font-medium">{branchTypeLabel[wh.branchType]}</span>
                    </p>
                    <p className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">{t('invFieldWhManager')}</span>
                      <span>{wh.manager || '—'}</span>
                    </p>
                    <p className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">{t('invFieldWhPhone')}</span>
                      <span className="font-mono tabular-nums">{wh.phone || '—'}</span>
                    </p>
                    <p className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">{t('invFieldWhStaff')}</span>
                      <span className="inline-flex items-center gap-1 truncate font-medium text-slate-700 dark:text-slate-200">
                        <Users className="h-3 w-3 shrink-0 text-slate-400" />
                        {(wh.staffNames?.length ?? 0) > 0
                          ? wh.staffNames!.length <= 2
                            ? wh.staffNames!.join(', ')
                            : `${wh.staffNames!.slice(0, 2).join(', ')} +${wh.staffNames!.length - 2}`
                          : '—'}
                      </span>
                    </p>
                    <p className="pt-1 text-slate-500 dark:text-slate-400">{wh.address || '—'}</p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                    <StatusBadge
                      label={wh.active ? t('invWarehouseActive') : t('invWarehousePaused')}
                      tone={wh.active ? 'success' : 'neutral'}
                      dot
                    />
                    <button
                      type="button"
                      onClick={() => openEditWh(wh)}
                      className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {t('actionEdit')}
                    </button>
                  </div>
                </BentoCard>
              );
            })}
          </BentoGrid>
        )}
      </div>

      {/* MOVEMENT DETAIL SLIDEOVER */}
      <ResponsiveSlideover
        open={Boolean(detailMovement)}
        onClose={() => setDetailMovement(null)}
        title={detailMovement?.movementCode ?? ''}
        description={
          detailMovement
            ? `${typeMeta[detailMovement.type].text} · ${detailMovement.createdAt}`
            : undefined
        }
        size="sm"
        footer={
          detailMovement && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrintMovement(detailMovement)}
                className="h-9 rounded-md font-normal"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t('invPrintVoucherAction')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDetailMovement(null)}
                className="h-9 rounded-md font-normal"
              >
                {t('close')}
              </Button>
            </>
          )
        }
      >
        {detailMovement && (
          <dl className="space-y-3 text-xs">
            <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2.5 dark:border-white/[0.06]">
              <dt className="text-slate-500 dark:text-slate-400">{t('invColProduct')}</dt>
              <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                {detailMovement.productName}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2.5 dark:border-white/[0.06]">
              <dt className="text-slate-500 dark:text-slate-400">SKU</dt>
              <dd className="font-mono text-slate-700 dark:text-slate-300">
                {detailMovement.productSku || '—'}
                {detailMovement.variantSku ? ` · ${detailMovement.variantSku}` : ''}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2.5 dark:border-white/[0.06]">
              <dt className="text-slate-500 dark:text-slate-400">{t('invColWarehouse')}</dt>
              <dd className="text-right text-slate-800 dark:text-slate-200">
                {detailMovement.warehouseName}
                {detailMovement.toWarehouseName ? ` → ${detailMovement.toWarehouseName}` : ''}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2.5 dark:border-white/[0.06]">
              <dt className="text-slate-500 dark:text-slate-400">{t('invColDelta')}</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {detailMovement.type === 'transfer'
                  ? detailMovement.quantityDelta
                  : detailMovement.quantityDelta > 0
                    ? `+${detailMovement.quantityDelta}`
                    : detailMovement.quantityDelta}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2.5 dark:border-white/[0.06]">
              <dt className="text-slate-500 dark:text-slate-400">{t('invColBalance')}</dt>
              <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {detailMovement.balanceAfter}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2.5 dark:border-white/[0.06]">
              <dt className="text-slate-500 dark:text-slate-400">{t('invFieldRef')}</dt>
              <dd className="font-mono text-slate-700 dark:text-slate-300">
                {detailMovement.referenceCode || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200/70 pb-2.5 dark:border-white/[0.06]">
              <dt className="text-slate-500 dark:text-slate-400">{t('auditColActor')}</dt>
              <dd className="text-slate-800 dark:text-slate-200">{detailMovement.actor}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">{t('invFieldNote')}</dt>
              <dd className="mt-1 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 text-slate-700 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-300">
                {detailMovement.note || '—'}
              </dd>
            </div>
          </dl>
        )}
      </ResponsiveSlideover>

      {/* CREATE / EDIT WAREHOUSE SLIDEOVER */}
      <ResponsiveSlideover
        open={whOpen}
        onClose={() => setWhOpen(false)}
        title={editingWh ? t('invWarehouseEditTitle') : t('invWarehouseCreateTitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setWhOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!whCode.trim() || !whName.trim()}
              onClick={() => void handleSaveWarehouse()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('invFieldWhCode')}
              </span>
              <AppInput
                type="text"
                value={whCode}
                onChange={(e) => setWhCode(e.target.value)}
                placeholder="KHO-DN"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs uppercase text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('invFieldWhType')}
              </span>
              <AppSelect
                value={whType}
                onChange={(e) => setWhType(e.target.value as WarehouseItem['branchType'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="main">{t('invBranchMain')}</option>
                <option value="branch">{t('invBranchBranch')}</option>
                <option value="retail">{t('invBranchRetail')}</option>
              </AppSelect>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('invFieldWhName')}
            </span>
            <AppInput
              type="text"
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('invFieldWhManager')}
              </span>
              <AppInput
                type="text"
                value={whManager}
                onChange={(e) => setWhManager(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('invFieldWhPhone')}
              </span>
              <AppInput
                type="text"
                value={whPhone}
                onChange={(e) => setWhPhone(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('invFieldWhAddress')}
            </span>
            <AppInput
              type="text"
              value={whAddress}
              onChange={(e) => setWhAddress(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div className="space-y-2 border-t border-slate-200/70 pt-3 dark:border-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('invFieldWhStaff')}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {whStaffIds.length} {t('invFieldWhStaffSelected')}
              </span>
            </div>
            {staffDirectory.length === 0 ? (
              <p className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                {t('invFieldWhStaffEmpty')}
              </p>
            ) : (
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2">
                {staffDirectory.map((st) => {
                  const checked = whStaffIds.includes(st.id);
                  return (
                    <label
                      key={st.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {st.fullName}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {st.position}
                          {st.department ? ` · ${st.department}` : ''}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setWhStaffIds((prev) =>
                              prev.includes(st.id) ? prev : [...prev, st.id]
                            );
                          } else {
                            setWhStaffIds((prev) => prev.filter((id) => id !== st.id));
                          }
                        }}
                        className="h-4 w-4 shrink-0 rounded accent-indigo-600"
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-slate-200/70 pt-3 dark:border-white/[0.06]">
            <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300">
              <span>{t('invWarehouseActive')}</span>
              <AppInput
                type="checkbox"
                checked={whActive}
                onChange={(e) => setWhActive(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-600"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300">
              <span>{t('invWarehouseDefault')}</span>
              <AppInput
                type="checkbox"
                checked={whDefault}
                onChange={(e) => setWhDefault(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-600"
              />
            </label>
          </div>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteWhTarget)}
        onClose={() => setDeleteWhTarget(null)}
        onConfirm={() => {
          if (!deleteWhTarget) return;
          const targetId = deleteWhTarget.id;
          setWarehouses((prev) => prev.filter((w) => w.id !== targetId));
          if (dbConnected) {
            void apiFetch(`/api/warehouses/${encodeURIComponent(targetId)}`, {
              method: 'DELETE',
            });
          }
          onRecordAudit?.(
            t('actionDelete'),
            `${deleteWhTarget.code} · ${deleteWhTarget.name}`,
            deleteWhTarget.code,
            'warning'
          );
          showToast(t('toastDeletedWarehouse'));
          setDeleteWhTarget(null);
        }}
        title={t('actionDelete')}
        message={deleteWhTarget ? `${deleteWhTarget.code} · ${deleteWhTarget.name}` : ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      <PrintableDocumentModal
        open={Boolean(printMovement)}
        onClose={() => setPrintMovement(null)}
        onPrintError={showToast}
        documentData={
          printMovement
            ? ({
                kind: 'stock_voucher',
                code: printMovement.movementCode,
                title: typeMeta[printMovement.type].text,
                issuedAt: printMovement.createdAt,
                statusText: `${typeMeta[printMovement.type].text} · ${t('invColBalance')}: ${printMovement.balanceAfter}`,
                channelText: printMovement.referenceCode || undefined,
                customerName: printMovement.toWarehouseName
                  ? `${printMovement.warehouseName} → ${printMovement.toWarehouseName}`
                  : printMovement.warehouseName,
                customerPhone: printMovement.actor ? `${t('auditColActor')}: ${printMovement.actor}` : undefined,
                items: [
                  {
                    sku: printMovement.variantSku || printMovement.productSku || undefined,
                    productName: printMovement.productName,
                    quantity: Math.abs(printMovement.quantityDelta),
                    unitPrice: 0,
                    lineTotal: 0,
                  },
                ],
                subtotal: 0,
                total: 0,
                hideMoneyColumns: true,
                note: printMovement.note || undefined,
              } satisfies PrintableDocumentData)
            : null
        }
      />
    </Page>
  );
}
