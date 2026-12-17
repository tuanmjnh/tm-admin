'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Camera,
  Check,
  CreditCard,
  Landmark,
  Layers,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { resolveLocalized } from '@/lib/i18n/messages';
import { buildThermalReceipt80mmHtml, printHtmlDocument } from '@/lib/printDocument';
import { formatMoneyWithConfig, type SystemConfigData } from '@/lib/systemConfig';
import { useLocalStorageJson } from '@/lib/useLocalStorageState';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { CopyableText } from '@/components/tm-ui/CopyButton';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { PageAction } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import {
  computeVoucherDiscount,
  type CategoryItem,
  type CustomerItem,
  type FinanceTxItem,
  type OrderItem,
  type ProductItem,
  type ProductVariantItem,
  type PromotionItem,
  type WarehouseItem,
  type WarehouseProductBalanceItem,
} from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

const LOYALTY_EARN_VND_PER_POINT = 50_000;
const LOYALTY_REDEEM_VND_PER_POINT = 500;

interface CartLine {
  lineKey: string;
  productId: string;
  sku: string;
  variantSku?: string;
  variantLabel?: string;
  name: string;
  unitPrice: number;
  maxStock: number;
  quantity: number;
}

type PosPaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'split';

interface HeldOrderEntry {
  id: string;
  label: string;
  createdAt: string;
  customerId: string;
  warehouseId?: string;
  paymentMethod: PosPaymentMethod;
  selectedPromoId: string;
  discount: number;
  redeemPoints?: number;
  cart: CartLine[];
}

const HELD_ORDERS_STORAGE_KEY = 'tm-admin-pos-held-orders-v1';
const EMPTY_HELD_ORDERS: HeldOrderEntry[] = [];

function parseStoredHeldOrders(raw: unknown): HeldOrderEntry[] {
  if (!Array.isArray(raw)) return EMPTY_HELD_ORDERS;
  return (raw as HeldOrderEntry[]).slice(0, 10).map((entry) => ({
    ...entry,
    cart: Array.isArray(entry.cart)
      ? entry.cart.map((l) => ({
          ...l,
          lineKey: l.lineKey || (l.variantSku ? `${l.productId}::${l.variantSku}` : l.productId),
        }))
      : [],
  }));
}

interface ReceiptData {
  orderCode: string;
  customerName: string;
  warehouseName?: string;
  paymentMethod: PosPaymentMethod;
  splitBreakdown?: Array<{ label: string; amount: number }>;
  items: { sku: string; name: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  loyaltyPointsEarned?: number;
  loyaltyPointsUsed?: number;
  cashReceived: number;
  changeDue: number;
  createdAt: string;
}

interface PosViewProps {
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  categories: CategoryItem[];
  customers: CustomerItem[];
  setCustomers?: React.Dispatch<React.SetStateAction<CustomerItem[]>>;
  warehouses?: WarehouseItem[];
  setOrders: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  setFinanceTxs: React.Dispatch<React.SetStateAction<FinanceTxItem[]>>;
  companyBrandName: string;
  companyAddress: string;
  companyPhone: string;
  configForm: SystemConfigData;
  promotions?: PromotionItem[];
  onRedeemPromotion?: (promo: PromotionItem) => void;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function PosView({
  products,
  setProducts,
  categories,
  customers,
  setCustomers,
  warehouses = [],
  setOrders,
  setFinanceTxs,
  companyBrandName,
  companyAddress,
  companyPhone,
  configForm,
  promotions = [],
  onRedeemPromotion,
  dbConnected,
  showToast,
}: PosViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [search, setSearch] = useState('');
  const [scanCode, setScanCode] = useState('');
  const [cameraScanOpen, setCameraScanOpen] = useState(false);
  const [cameraStatusMsg, setCameraStatusMsg] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [warehouseId, setWarehouseId] = useState<string>(() => {
    const def = warehouses.find((w) => w.isDefault && w.active !== false) ?? warehouses[0];
    return def?.id ?? '';
  });
  const [balanceItems, setBalanceItems] = useState<WarehouseProductBalanceItem[]>([]);
  const [variantPickerProduct, setVariantPickerProduct] = useState<ProductItem | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [heldOrders, setHeldOrders] = useLocalStorageJson<HeldOrderEntry[]>(
    HELD_ORDERS_STORAGE_KEY,
    EMPTY_HELD_ORDERS,
    parseStoredHeldOrders
  );
  const [customerId, setCustomerId] = useState<string>('walk-in');
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('cash');
  const [selectedPromoId, setSelectedPromoId] = useState<string>('');
  const [discount, setDiscount] = useState<number>(0);
  const [redeemPointsInput, setRedeemPointsInput] = useState<string>('');
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('');
  const [splitCashInput, setSplitCashInput] = useState<string>('');
  const [splitBankInput, setSplitBankInput] = useState<string>('');
  const [splitCardInput, setSplitCardInput] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Mobile cart slideover & receipt modal
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const loadWarehouseBalances = useCallback(async () => {
    if (!dbConnected) return;
    try {
      const res = await apiFetch('/api/inventory/balances?limit=1500');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.items)) {
        setBalanceItems(data.items as WarehouseProductBalanceItem[]);
      }
      if (!warehouseId && Array.isArray(data?.warehouses) && data.warehouses.length > 0) {
        const list = data.warehouses as Array<{ id?: string; warehouseId?: string; isDefault?: boolean }>;
        const def = list.find((w) => w.isDefault) ?? list[0];
        const nextId = def?.id || def?.warehouseId || '';
        if (nextId) setWarehouseId(nextId);
      }
    } catch {
      // Soft fallback to catalog stock
    }
  }, [dbConnected, warehouseId]);

  useEffect(() => {
    if (!warehouseId && warehouses.length > 0) {
      const def = warehouses.find((w) => w.isDefault && w.active !== false) ?? warehouses[0];
      if (def) setWarehouseId(def.id);
    }
  }, [warehouses, warehouseId]);

  useEffect(() => {
    void loadWarehouseBalances();
  }, [loadWarehouseBalances]);

  const balanceByProductId = useMemo(() => {
    const map = new Map<string, WarehouseProductBalanceItem>();
    for (const row of balanceItems) map.set(row.productId, row);
    return map;
  }, [balanceItems]);

  const activeWarehouses = useMemo(
    () => warehouses.filter((w) => w.active !== false),
    [warehouses]
  );

  const selectedWarehouse = useMemo(
    () => activeWarehouses.find((w) => w.id === warehouseId) ?? activeWarehouses[0] ?? null,
    [activeWarehouses, warehouseId]
  );

  const getProductStock = useCallback(
    (product: ProductItem, variant?: ProductVariantItem): number => {
      if (warehouseId) {
        const entry = balanceByProductId.get(product.id);
        if (variant) {
          const vSku = variant.sku.trim().toUpperCase();
          const vWh = entry?.byVariantWarehouse?.[vSku];
          if (vWh && typeof vWh[warehouseId] === 'number') {
            return vWh[warehouseId];
          }
          return variant.stock;
        }
        if (entry?.byWarehouse && typeof entry.byWarehouse[warehouseId] === 'number') {
          return entry.byWarehouse[warehouseId];
        }
      }
      return variant ? variant.stock : product.stock;
    },
    [balanceByProductId, warehouseId]
  );

  const productCategories = useMemo(
    () => categories.filter((c) => c.type === 'product' && c.active),
    [categories]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (!q) return true;
      const names = Object.values(p.name).some((v) => v.toLowerCase().includes(q));
      const variantHit = (p.variants ?? []).some(
        (v) =>
          v.sku.toLowerCase().includes(q) ||
          v.label.toLowerCase().includes(q) ||
          (v.barcode ?? '').toLowerCase().includes(q)
      );
      return (
        names ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        variantHit
      );
    });
  }, [products, search, categoryFilter]);

  const addToCart = useCallback(
    (product: ProductItem, variant?: ProductVariantItem) => {
      const variants = product.variants ?? [];
      if (!variant && variants.length > 0) {
        setVariantPickerProduct(product);
        return;
      }
      const availStock = getProductStock(product, variant);
      if (availStock <= 0) {
        showToast(t('toastInsufficientStock'));
        return;
      }
      const baseName = resolveLocalized(product.name, locale, defaultContentLocale);
      const lineKey = variant ? `${product.id}::${variant.sku.toUpperCase()}` : product.id;
      const displayName = variant?.label ? `${baseName} (${variant.label})` : baseName;
      const unitPrice = variant ? variant.price : product.price;
      const sku = variant ? variant.sku : product.sku;

      setCart((prev) => {
        const existing = prev.find((l) => l.lineKey === lineKey);
        if (existing) {
          if (existing.quantity >= availStock) {
            showToast(t('toastInsufficientStock'));
            return prev;
          }
          return prev.map((l) =>
            l.lineKey === lineKey ? { ...l, quantity: l.quantity + 1, maxStock: availStock } : l
          );
        }
        return [
          ...prev,
          {
            lineKey,
            productId: product.id,
            sku,
            variantSku: variant?.sku.toUpperCase(),
            variantLabel: variant?.label,
            name: displayName,
            unitPrice,
            maxStock: availStock,
            quantity: 1,
          },
        ];
      });
    },
    [defaultContentLocale, getProductStock, locale, showToast, t]
  );

  const handleBarcodeLookup = useCallback(
    (rawCode: string): boolean => {
      const code = rawCode.trim().toLowerCase();
      if (!code) return false;

      // 1. Check exact match on product variant SKU or variant barcode first
      for (const p of products) {
        const matchedVariant = (p.variants ?? []).find(
          (v) =>
            v.sku.trim().toLowerCase() === code ||
            (v.barcode ?? '').trim().toLowerCase() === code
        );
        if (matchedVariant) {
          addToCart(p, matchedVariant);
          showToast(`${t('posScanAdded')}: ${matchedVariant.sku}`);
          setScanCode('');
          return true;
        }
      }

      // 2. Check exact match on parent SKU, barcode, or localized product name
      const exactProduct =
        products.find(
          (p) =>
            p.sku.trim().toLowerCase() === code ||
            (p.barcode ?? '').trim().toLowerCase() === code
        ) ??
        products.find((p) =>
          Object.values(p.name).some((v) => v.trim().toLowerCase() === code)
        );
      if (!exactProduct) {
        showToast(`${t('posScanNotFound')}: ${rawCode.trim()}`);
        return false;
      }
      addToCart(exactProduct);
      showToast(`${t('posScanAdded')}: ${exactProduct.sku}`);
      setScanCode('');
      return true;
    },
    [addToCart, products, showToast, t]
  );

  useEffect(() => {
    if (!cameraScanOpen) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => {
      detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
    };
    const detectorCtor = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
    ).BarcodeDetector;

    const startCamera = async () => {
      if (!detectorCtor) {
        setCameraStatusMsg(t('posCameraUnsupported'));
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatusMsg(t('posCameraPermissionDenied'));
        return;
      }
      setCameraStatusMsg(t('posCameraStarting'));
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraStatusMsg(null);
        const detector = new detectorCtor({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a'],
        });
        let lastHitAt = 0;
        const tick = async () => {
          if (cancelled) return;
          const videoEl = videoRef.current;
          if (videoEl && videoEl.readyState >= 2 && Date.now() - lastHitAt > 900) {
            try {
              const found = await detector.detect(videoEl);
              const rawValue = found.find((f) => f.rawValue)?.rawValue;
              if (rawValue) {
                lastHitAt = Date.now();
                const ok = handleBarcodeLookup(rawValue);
                if (ok) {
                  setCameraScanOpen(false);
                  return;
                }
              }
            } catch {
              // Ignore per-frame detector errors
            }
          }
          rafId = window.requestAnimationFrame(() => {
            void tick();
          });
        };
        rafId = window.requestAnimationFrame(() => {
          void tick();
        });
      } catch {
        if (!cancelled) {
          setCameraStatusMsg(t('posCameraPermissionDenied'));
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((tr) => tr.stop());
    };
  }, [cameraScanOpen, handleBarcodeLookup, t]);

  const updateCartQty = (lineKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.lineKey !== lineKey) return line;
          const next = line.quantity + delta;
          if (next <= 0) return null;
          if (next > line.maxStock) {
            showToast(t('toastInsufficientStock'));
            return line;
          }
          return { ...line, quantity: next };
        })
        .filter((l): l is CartLine => l !== null)
    );
  };

  const removeLine = (lineKey: string) => {
    setCart((prev) => prev.filter((l) => l.lineKey !== lineKey));
  };

  const clearCart = () => {
    setCart([]);
    setSelectedPromoId('');
    setDiscount(0);
    setRedeemPointsInput('');
    setCashReceivedInput('');
    setSplitCashInput('');
    setSplitBankInput('');
    setSplitCardInput('');
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0),
    [cart]
  );

  const posPromotions = useMemo(
    () =>
      promotions.filter(
        (p) =>
          p.status === 'active' &&
          (p.channel === 'all' || p.channel === 'pos') &&
          (p.maxUses === 0 || p.usedCount < p.maxUses)
      ),
    [promotions]
  );

  const selectedPromo = useMemo(
    () => posPromotions.find((p) => p.id === selectedPromoId) ?? null,
    [posPromotions, selectedPromoId]
  );

  const promoDiscount = useMemo(
    () => (selectedPromo ? computeVoucherDiscount(selectedPromo, subtotal) : 0),
    [selectedPromo, subtotal]
  );

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId]
  );

  const baseDiscount = selectedPromo ? promoDiscount : discount;
  const clampedBaseDiscount = Math.max(0, Math.min(subtotal, Math.round(baseDiscount)));
  const maxRedeemablePoints = useMemo(() => {
    if (!selectedCustomer) return 0;
    const avail = Math.max(0, Math.round(selectedCustomer.loyaltyPoints ?? 0));
    const maxBySub = Math.floor(
      Math.max(0, subtotal - clampedBaseDiscount) / LOYALTY_REDEEM_VND_PER_POINT
    );
    return Math.min(avail, maxBySub);
  }, [selectedCustomer, subtotal, clampedBaseDiscount]);

  const clampedRedeemPoints = useMemo(() => {
    const raw = Math.max(0, Math.round(Number(redeemPointsInput) || 0));
    return Math.min(raw, maxRedeemablePoints);
  }, [redeemPointsInput, maxRedeemablePoints]);

  const loyaltyDiscount = clampedRedeemPoints * LOYALTY_REDEEM_VND_PER_POINT;
  const clampedDiscount = Math.max(0, Math.min(subtotal, clampedBaseDiscount + loyaltyDiscount));
  const taxableBase = Math.max(0, subtotal - clampedDiscount);

  const taxAmount = useMemo(() => {
    if (!configForm.finance.taxEnabled || configForm.finance.taxRate <= 0) return 0;
    const rate = configForm.finance.taxRate;
    if (configForm.finance.taxInclusive) {
      return Math.round((taxableBase * rate) / (100 + rate));
    }
    return Math.round((taxableBase * rate) / 100);
  }, [taxableBase, configForm.finance.taxEnabled, configForm.finance.taxRate, configForm.finance.taxInclusive]);

  const grandTotal = configForm.finance.taxInclusive ? taxableBase : taxableBase + taxAmount;
  const estimatedPointsEarned = selectedCustomer
    ? Math.floor(grandTotal / LOYALTY_EARN_VND_PER_POINT)
    : 0;
  const totalItemsCount = useMemo(() => cart.reduce((sum, l) => sum + l.quantity, 0), [cart]);

  const cashReceived = cashReceivedInput ? Number(cashReceivedInput) || 0 : grandTotal;
  const splitCash = Math.max(0, Math.round(Number(splitCashInput) || 0));
  const splitBank = Math.max(0, Math.round(Number(splitBankInput) || 0));
  const splitCard = Math.max(0, Math.round(Number(splitCardInput) || 0));
  const splitPaidTotal = splitCash + splitBank + splitCard;
  const splitRemaining = Math.max(0, grandTotal - splitPaidTotal);
  const changeDue =
    paymentMethod === 'cash'
      ? Math.max(0, cashReceived - grandTotal)
      : paymentMethod === 'split'
        ? Math.max(0, splitPaidTotal - grandTotal)
        : 0;

  const handleHoldCurrentOrder = () => {
    if (cart.length === 0) return;
    if (heldOrders.length >= 10) {
      showToast(t('posHeldLimitReached'));
      return;
    }
    const customerLabel = selectedCustomer ? selectedCustomer.name : t('posWalkInCustomer');
    const timeLabel = new Date().toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const entry: HeldOrderEntry = {
      id: `hold-${Date.now()}`,
      label: `${customerLabel} (${timeLabel})`,
      createdAt: timeLabel,
      customerId,
      warehouseId,
      paymentMethod,
      selectedPromoId,
      discount,
      redeemPoints: clampedRedeemPoints,
      cart,
    };
    setHeldOrders((prev) => [entry, ...prev].slice(0, 10));
    clearCart();
    setCustomerId('walk-in');
    showToast(t('posToastOrderHeld'));
  };

  const handleResumeHeldOrder = (entry: HeldOrderEntry) => {
    setHeldOrders((prev) => {
      const remaining = prev.filter((item) => item.id !== entry.id);
      if (cart.length === 0) return remaining;
      const customerLabel = selectedCustomer ? selectedCustomer.name : t('posWalkInCustomer');
      const timeLabel = new Date().toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return [
        {
          id: `hold-${Date.now()}`,
          label: `${customerLabel} (${timeLabel})`,
          createdAt: timeLabel,
          customerId,
          warehouseId,
          paymentMethod,
          selectedPromoId,
          discount,
          redeemPoints: clampedRedeemPoints,
          cart,
        },
        ...remaining,
      ].slice(0, 10);
    });
    setCart(entry.cart);
    setCustomerId(entry.customerId || 'walk-in');
    if (entry.warehouseId) setWarehouseId(entry.warehouseId);
    setPaymentMethod(entry.paymentMethod || 'cash');
    setSelectedPromoId(entry.selectedPromoId || '');
    setDiscount(entry.discount || 0);
    setRedeemPointsInput(entry.redeemPoints ? String(entry.redeemPoints) : '');
    showToast(t('posToastHeldResumed'));
  };

  const handleDiscardHeldOrder = (id: string) => {
    setHeldOrders((prev) => prev.filter((item) => item.id !== id));
    showToast(t('posToastHeldDiscarded'));
  };

  const paymentSummaryLabel = useCallback(
    (method: PosPaymentMethod): string => {
      if (method === 'cash') return t('payMethodCash');
      if (method === 'bank_transfer') return t('payMethodBank');
      if (method === 'card') return t('payMethodCard');
      return t('payMethodSplit');
    },
    [t]
  );

  const handleCompleteSale = async () => {
    if (cart.length === 0 || submitting) return;
    if (paymentMethod === 'split' && splitPaidTotal < grandTotal) {
      showToast(
        `${t('posSplitInsufficient')} (${formatMoneyWithConfig(splitRemaining, configForm)})`
      );
      return;
    }
    setSubmitting(true);

    const customerName = selectedCustomer ? selectedCustomer.name : t('posWalkInCustomer');
    const customerPhone = selectedCustomer?.phone ?? '';
    const prefix = configForm.finance.orderPrefix || 'DH-';
    const fallbackCode = `${prefix}${String(Date.now()).slice(-6)}`;

    const splitBreakdown =
      paymentMethod === 'split'
        ? [
            { method: 'cash' as const, label: t('posSplitCash'), amount: Math.max(0, splitCash - changeDue) },
            { method: 'bank_transfer' as const, label: t('posSplitBank'), amount: splitBank },
            { method: 'card' as const, label: t('posSplitCard'), amount: splitCard },
          ].filter((leg) => leg.amount > 0)
        : undefined;

    const paymentNote =
      paymentMethod === 'split' && splitBreakdown
        ? `split (${splitBreakdown.map((l) => `${l.label}: ${formatMoneyWithConfig(l.amount, configForm)}`).join(', ')})`
        : paymentMethod;

    let createdOrder: OrderItem | null = null;

    if (dbConnected) {
      try {
        const idempotencyKey =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `pos-${crypto.randomUUID()}`
            : `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const res = await apiFetch('/api/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({
            customerId: selectedCustomer?.id ?? '',
            customerName,
            customerPhone,
            customerEmail: selectedCustomer?.email ?? '',
            channel: 'pos',
            warehouseId: selectedWarehouse?.id ?? warehouseId ?? '',
            warehouseName: selectedWarehouse?.name ?? '',
            discount: clampedBaseDiscount,
            redeemPoints: clampedRedeemPoints,
            note: selectedPromo
              ? `POS · ${paymentNote} · ${selectedPromo.code}`
              : `POS · ${paymentNote}`,
            items: cart.map((l) => ({
              productId: l.productId,
              sku: l.sku,
              ...(l.variantSku ? { variantSku: l.variantSku } : {}),
              productName: l.name,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
            })),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            createdOrder = data.item;
            // Mark POS order completed & paid immediately
            const patchRes = await apiFetch(`/api/orders/${encodeURIComponent(data.item.id)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'completed', paymentStatus: 'paid' }),
            });
            if (patchRes.ok) {
              const patched = await patchRes.json();
              if (patched?.item) createdOrder = patched.item;
            }
          }
        }
      } catch {
        // Fall through to local creation
      }
    }

    const finalOrder: OrderItem = createdOrder ?? {
      id: `ord-${Date.now()}`,
      orderCode: fallbackCode,
      customerId: selectedCustomer?.id ?? '',
      customerName,
      customerPhone,
      customerEmail: selectedCustomer?.email ?? '',
      channel: 'pos',
      warehouseId: selectedWarehouse?.id ?? warehouseId ?? '',
      warehouseName: selectedWarehouse?.name ?? '',
      items: cart.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        ...(l.variantSku ? { variantSku: l.variantSku } : {}),
        productName: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.unitPrice * l.quantity,
      })),
      subtotal,
      discount: clampedDiscount,
      loyaltyPointsUsed: clampedRedeemPoints,
      loyaltyPointsEarned: estimatedPointsEarned,
      total: grandTotal,
      status: 'completed',
      paymentStatus: 'paid',
      note: selectedPromo
        ? `POS · ${paymentNote} · ${selectedPromo.code}`
        : `POS · ${paymentNote}`,
      createdAt: '25/11/2026',
    };

    setOrders((prev) => [finalOrder, ...prev]);
    if (selectedPromo && promoDiscount > 0) {
      onRedeemPromotion?.(selectedPromo);
    }

    // Update local customer loyalty points & spend summary immediately
    if (selectedCustomer && setCustomers) {
      const earned = finalOrder.loyaltyPointsEarned ?? estimatedPointsEarned;
      const used = finalOrder.loyaltyPointsUsed ?? clampedRedeemPoints;
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === selectedCustomer.id
            ? {
                ...c,
                totalOrders: (c.totalOrders ?? 0) + 1,
                totalSpent: (c.totalSpent ?? 0) + finalOrder.total,
                loyaltyPoints: Math.max(0, (c.loyaltyPoints ?? 0) - used + earned),
              }
            : c
        )
      );
    }

    // Deduct stock locally (parent + matching variant) and refresh multi-warehouse balances
    setProducts((prev) =>
      prev.map((p) => {
        const matchedLines = cart.filter((l) => l.productId === p.id);
        if (matchedLines.length === 0) return p;
        const totalQty = matchedLines.reduce((s, l) => s + l.quantity, 0);
        const nextStock = Math.max(0, p.stock - totalQty);
        const nextVariants = (p.variants ?? []).map((v) => {
          const vQty = matchedLines
            .filter((l) => l.variantSku && l.variantSku.toUpperCase() === v.sku.toUpperCase())
            .reduce((s, l) => s + l.quantity, 0);
          return vQty > 0 ? { ...v, stock: Math.max(0, v.stock - vQty) } : v;
        });
        return {
          ...p,
          stock: nextStock,
          ...(nextVariants.length > 0 ? { variants: nextVariants } : {}),
          status: nextStock === 0 ? 'out_of_stock' : p.status,
        };
      })
    );
    void loadWarehouseBalances();

    // Record corresponding finance income transaction(s)
    const finPrefix = configForm.finance.financePrefix || 'TC-';
    const financeLegs =
      splitBreakdown && splitBreakdown.length > 0
        ? splitBreakdown.map((l) => ({ method: l.method, amount: l.amount, note: `POS · ${l.label}` }))
        : [
            {
              method: paymentMethod === 'split' ? ('cash' as const) : paymentMethod,
              amount: Math.max(1, grandTotal),
              note: 'POS',
            },
          ];

    const createdTxs: FinanceTxItem[] = [];
    for (const leg of financeLegs) {
      let createdTx: FinanceTxItem | null = null;
      if (dbConnected) {
        try {
          const finRes = await apiFetch('/api/finance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'income',
              category: t('posRetailCategory'),
              amount: Math.max(1, Math.round(leg.amount)),
              paymentMethod: leg.method,
              referenceCode: finalOrder.orderCode,
              counterparty: customerName,
              status: 'completed',
              note: leg.note,
            }),
          });
          if (finRes.ok) {
            const finData = await finRes.json();
            if (finData?.item) createdTx = finData.item;
          }
        } catch {
          // Ignore network error
        }
      }
      createdTxs.push(
        createdTx ?? {
          id: `tx-${Date.now()}-${leg.method}`,
          txCode: `${finPrefix}${String(Date.now()).slice(-6)}`,
          type: 'income',
          category: t('posRetailCategory'),
          amount: Math.round(leg.amount),
          paymentMethod: leg.method,
          referenceCode: finalOrder.orderCode,
          counterparty: customerName,
          status: 'completed',
          note: leg.note,
          txDate: '25/11/2026',
        }
      );
    }
    setFinanceTxs((prev) => [...createdTxs, ...prev]);

    setReceipt({
      orderCode: finalOrder.orderCode,
      customerName,
      warehouseName: selectedWarehouse?.name ?? undefined,
      paymentMethod,
      splitBreakdown: splitBreakdown?.map(({ label, amount }) => ({ label, amount })),
      items: cart.map((l) => ({
        sku: l.sku,
        name: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.unitPrice * l.quantity,
      })),
      subtotal,
      discount: clampedDiscount,
      tax: taxAmount,
      total: grandTotal,
      loyaltyPointsUsed: finalOrder.loyaltyPointsUsed ?? clampedRedeemPoints,
      loyaltyPointsEarned: finalOrder.loyaltyPointsEarned ?? estimatedPointsEarned,
      cashReceived: paymentMethod === 'split' ? splitCash : cashReceived,
      changeDue,
      createdAt: finalOrder.createdAt,
    });

    clearCart();
    setMobileCartOpen(false);
    setSubmitting(false);
    showToast(t('toastPosCompleted'));
  };

  const handlePrintThermal80mm = () => {
    if (!receipt) return;
    const html = buildThermalReceipt80mmHtml({
      brandName: companyBrandName,
      companyAddress,
      companyPhone,
      orderCode: receipt.orderCode,
      createdAt: receipt.createdAt,
      customerName: receipt.customerName,
      paymentSummary: paymentSummaryLabel(receipt.paymentMethod),
      items: receipt.items,
      subtotal: receipt.subtotal,
      discount: receipt.discount,
      tax: receipt.tax,
      total: receipt.total,
      cashReceived: receipt.cashReceived > 0 ? receipt.cashReceived : undefined,
      changeDue: receipt.changeDue > 0 ? receipt.changeDue : undefined,
      splitBreakdown: receipt.splitBreakdown,
      locale: locale === 'vi' ? 'vi' : 'en',
      labels: {
        receiptHeading: t('posReceiptTitle'),
        customer: t('posSelectCustomer'),
        payment: t('posReceiptPaymentSummary'),
        subtotal: t('orderSubtotal'),
        discount: t('posDiscount'),
        tax: t('posTaxLabel'),
        total: t('finPreviewGrandTotal'),
        cashReceived: t('posCashReceived'),
        changeDue: t('posChangeDue'),
        thankYou: t('posReceiptThankYou'),
      },
    });
    const ok = printHtmlDocument(html);
    if (!ok) {
      showToast(t('docPrintError'));
    }
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'pos-checkout',
        label:
          totalItemsCount > 0
            ? `${t('posOpenCart')} (${totalItemsCount})`
            : t('posCartTitle'),
        icon: ShoppingCart,
        primary: true,
        disabled: totalItemsCount === 0,
        onSelect: () => setMobileCartOpen(true),
      },
      {
        id: 'pos-hold',
        label: t('posHoldOrderBtn'),
        icon: PauseCircle,
        tone: 'neutral',
        disabled: totalItemsCount === 0,
        onSelect: handleHoldCurrentOrder,
      },
      {
        id: 'pos-clear',
        label: t('posClearCart'),
        icon: RotateCcw,
        tone: 'neutral',
        disabled: totalItemsCount === 0,
        onSelect: clearCart,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, totalItemsCount, heldOrders.length]
  );

  const cartPanelContent = (
    <div className="flex flex-col gap-4">
      {/* Cart Lines */}
      {cart.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          {t('posCartEmpty')}
        </div>
      ) : (
        <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
          {cart.map((line) => (
            <div key={line.lineKey} className="flex items-center justify-between gap-2.5 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                  {line.name}
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {line.variantSku ? `${line.variantSku} · ` : ''}
                  {formatMoneyWithConfig(line.unitPrice, configForm)} × {line.quantity}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateCartQty(line.lineKey, -1)}
                  aria-label="Decrease"
                  className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <Minus className="h-3.5 w-3.5 shrink-0" />
                </button>
                <span className="w-7 text-center font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {line.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => updateCartQty(line.lineKey, 1)}
                  aria-label="Increase"
                  className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => removeLine(line.lineKey)}
                  aria-label={t('actionDelete')}
                  className="ml-0.5 flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Customer & Payment Method */}
      <div className="grid grid-cols-1 gap-3">
        <label className="block">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t('posSelectCustomer')}
          </span>
          <AppSelect
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setRedeemPointsInput('');
            }}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100"
          >
            <option value="walk-in">{t('posWalkInCustomer')}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `(${c.phone})` : ''}
              </option>
            ))}
          </AppSelect>
        </label>

        {selectedCustomer && (
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {t('fieldLoyaltyPoints')}:
                </span>
                <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {(selectedCustomer.loyaltyPoints ?? 0).toLocaleString(
                    locale === 'vi' ? 'vi-VN' : 'en-US'
                  )}{' '}
                  {t('posLoyaltyPointsUnit')}
                </span>
              </div>
              {maxRedeemablePoints > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRedeemPointsInput(String(maxRedeemablePoints))}
                  className="h-7 rounded-md text-[11px] font-normal"
                >
                  {t('posLoyaltyMaxBtn')} ({maxRedeemablePoints})
                </Button>
              )}
            </div>
            {(selectedCustomer.loyaltyPoints ?? 0) > 0 && (
              <div className="mt-2 flex items-center gap-2">
                <span className="shrink-0 text-[11px] text-slate-600 dark:text-slate-300">
                  {t('posLoyaltyUsePoints')}:
                </span>
                <AppInput
                  type="number"
                  min={0}
                  max={maxRedeemablePoints}
                  value={redeemPointsInput}
                  onChange={(e) => setRedeemPointsInput(e.target.value)}
                  placeholder="0"
                  className="h-8 w-28 font-mono text-xs tabular-nums"
                />
                {loyaltyDiscount > 0 && (
                  <span className="font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    -{formatMoneyWithConfig(loyaltyDiscount, configForm)}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div>
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t('posPaymentMethod')}
          </span>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(
              [
                ['cash', t('payMethodCash'), Banknote],
                ['bank_transfer', t('payMethodBank'), Landmark],
                ['card', t('payMethodCard'), CreditCard],
                ['split', t('payMethodSplit'), Layers],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = paymentMethod === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPaymentMethod(key)}
                  className={cn(
                    'flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors',
                    active
                      ? 'border-indigo-500 bg-indigo-500/12 text-indigo-700 dark:text-indigo-200'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.04]'
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {paymentMethod === 'split' && (
          <div className="space-y-2 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.04] p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {t('payMethodSplit')}
              </span>
              <span
                className={cn(
                  'font-mono font-medium tabular-nums',
                  splitRemaining > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                )}
              >
                {splitRemaining > 0
                  ? `${t('posSplitRemaining')}: ${formatMoneyWithConfig(splitRemaining, configForm)}`
                  : `${t('posChangeDue')}: ${formatMoneyWithConfig(changeDue, configForm)}`}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{t('posSplitCash')}</span>
                  {splitRemaining > 0 && (
                    <button
                      type="button"
                      onClick={() => setSplitCashInput(String(splitCash + splitRemaining))}
                      className="text-[10px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {t('posSplitFillRemaining')}
                    </button>
                  )}
                </div>
                <AppInput
                  type="number"
                  min={0}
                  value={splitCashInput}
                  onChange={(e) => setSplitCashInput(e.target.value)}
                  placeholder="0"
                  className="mt-1 h-9 w-full font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{t('posSplitBank')}</span>
                  {splitRemaining > 0 && (
                    <button
                      type="button"
                      onClick={() => setSplitBankInput(String(splitBank + splitRemaining))}
                      className="text-[10px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {t('posSplitFillRemaining')}
                    </button>
                  )}
                </div>
                <AppInput
                  type="number"
                  min={0}
                  value={splitBankInput}
                  onChange={(e) => setSplitBankInput(e.target.value)}
                  placeholder="0"
                  className="mt-1 h-9 w-full font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{t('posSplitCard')}</span>
                  {splitRemaining > 0 && (
                    <button
                      type="button"
                      onClick={() => setSplitCardInput(String(splitCard + splitRemaining))}
                      className="text-[10px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {t('posSplitFillRemaining')}
                    </button>
                  )}
                </div>
                <AppInput
                  type="number"
                  min={0}
                  value={splitCardInput}
                  onChange={(e) => setSplitCardInput(e.target.value)}
                  placeholder="0"
                  className="mt-1 h-9 w-full font-mono text-xs tabular-nums"
                />
              </div>
            </div>
          </div>
        )}

        {posPromotions.length > 0 && (
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('promoApplyLabel')}
            </span>
            <AppSelect
              value={selectedPromoId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedPromoId(nextId);
                if (nextId) setDiscount(0);
              }}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100"
            >
              <option value="">{t('promoSelectPlaceholder')}</option>
              {posPromotions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </AppSelect>
            {selectedPromo && subtotal < selectedPromo.minOrderValue && (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                {t('promoNotEligible')} ({formatMoneyWithConfig(selectedPromo.minOrderValue, configForm)})
              </p>
            )}
          </label>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('posDiscount')} ({configForm.finance.baseCurrency})
            </span>
            <AppInput
              type="number"
              min={0}
              disabled={Boolean(selectedPromo)}
              value={selectedPromo ? promoDiscount : discount || ''}
              onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
              placeholder="0"
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-65 dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100"
            />
          </label>
          {paymentMethod === 'cash' && (
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('posCashReceived')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={cashReceivedInput}
                onChange={(e) => setCashReceivedInput(e.target.value)}
                placeholder={String(grandTotal)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100"
              />
            </label>
          )}
        </div>
      </div>

      {/* Totals Breakdown */}
      <div className="space-y-1.5 border-t border-slate-200/70 pt-3 text-xs dark:border-white/[0.06]">
        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
          <span>{t('orderSubtotal')}</span>
          <span className="font-mono tabular-nums">
            {formatMoneyWithConfig(subtotal, configForm)}
          </span>
        </div>
        {clampedDiscount > 0 && (
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span>{t('posDiscount')}</span>
            <span className="font-mono tabular-nums">
              -{formatMoneyWithConfig(clampedDiscount, configForm)}
            </span>
          </div>
        )}
        {configForm.finance.taxEnabled && (
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>
              {t('posTaxLabel')} ({configForm.finance.taxRate}%
              {configForm.finance.taxInclusive ? ` · ${t('posTaxIncludedHint')}` : ''})
            </span>
            <span className="font-mono tabular-nums">
              {formatMoneyWithConfig(taxAmount, configForm)}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-200/70 pt-2 text-sm font-semibold text-slate-900 dark:border-white/[0.06] dark:text-white">
          <span>{t('finPreviewGrandTotal')}</span>
          <span className="font-mono text-base tabular-nums text-indigo-600 dark:text-indigo-400">
            {formatMoneyWithConfig(grandTotal, configForm)}
          </span>
        </div>
        {selectedCustomer && estimatedPointsEarned > 0 && (
          <div className="flex items-center justify-between text-[11px] text-amber-600 dark:text-amber-400">
            <span>{t('posLoyaltyEarnedPreview')}</span>
            <span className="font-mono font-medium tabular-nums">
              +{estimatedPointsEarned} {t('posLoyaltyPointsUnit')}
            </span>
          </div>
        )}
        {((paymentMethod === 'cash' && changeDue > 0) ||
          (paymentMethod === 'split' && changeDue > 0)) && (
          <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
            <span>{t('posChangeDue')}</span>
            <span className="font-mono font-medium tabular-nums">
              {formatMoneyWithConfig(changeDue, configForm)}
            </span>
          </div>
        )}
      </div>

      {/* Hold & Checkout Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={cart.length === 0 || submitting}
          onClick={handleHoldCurrentOrder}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
        >
          <PauseCircle className="h-4 w-4 shrink-0" />
          <span>{t('posHoldOrderBtn')}</span>
        </button>
        <button
          type="button"
          disabled={
            cart.length === 0 ||
            submitting ||
            (paymentMethod === 'split' && splitPaidTotal < grandTotal)
          }
          onClick={() => void handleCompleteSale()}
          className="btn-glass-primary min-h-[44px] flex-1 gap-2 px-4 text-sm disabled:opacity-45"
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{t('posCheckoutBtn')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <Page
      title={t('posTitle')}
      subtitle={t('posSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('posSearchPlaceholder')}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          {activeWarehouses.length > 0 && (
            <AppSelect
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              aria-label={t('posWarehouseLabel')}
              className="h-8 w-[176px] rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
            >
              {activeWarehouses.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.code} · {wh.name}
                </option>
              ))}
            </AppSelect>
          )}
          <AppSelect
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label={t('posCategoryFilter')}
            className="h-8 w-[168px] rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
          >
            <option value="all">{t('posAllCategories')}</option>
            {productCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {resolveLocalized(cat.name, locale, defaultContentLocale)}
              </option>
            ))}
          </AppSelect>
        </div>
      }
    >
      <BentoGrid>
        {/* Left Catalog Grid */}
        <BentoCard span={7} spanSm={6} blur flush>
          {/* Barcode Scan + Held Orders Touch Bar */}
          <div className="space-y-2.5 border-b border-slate-200/70 p-3.5 dark:border-white/[0.06]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleBarcodeLookup(scanCode);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <AppInput
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                placeholder={t('posScanPlaceholder')}
                startAdornment={<ScanBarcode className="h-4 w-4" />}
                wrapperClassName="min-w-[180px] flex-1"
                className="h-10 w-full font-mono text-xs"
                aria-label={t('posScanPlaceholder')}
              />
              <button
                type="submit"
                disabled={!scanCode.trim()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <ScanBarcode className="h-3.5 w-3.5 shrink-0" />
                <span>{t('posScanBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => setCameraScanOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-3 text-xs font-medium text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
              >
                <Camera className="h-3.5 w-3.5 shrink-0" />
                <span>{t('posCameraScanBtn')}</span>
              </button>
            </form>

            {heldOrders.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t('posHeldOrdersTitle')} ({heldOrders.length}):
                </span>
                {heldOrders.map((held) => {
                  const heldCount = held.cart.reduce((s, l) => s + l.quantity, 0);
                  const heldTotal = held.cart.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
                  return (
                    <div
                      key={held.id}
                      className="inline-flex items-center overflow-hidden rounded-lg border border-amber-500/35 bg-amber-500/10 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleResumeHeldOrder(held)}
                        className="flex min-h-[34px] items-center gap-1.5 px-2.5 py-1 text-left font-medium text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
                      >
                        <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                        <span className="max-w-[140px] truncate">{held.label}</span>
                        <span className="font-mono text-[11px] tabular-nums opacity-80">
                          · {heldCount} {t('posHeldItemSuffix')} · {formatMoneyWithConfig(heldTotal, configForm)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDiscardHeldOrder(held.id)}
                        aria-label={t('posDiscardHeldAria')}
                        className="flex min-h-[34px] items-center px-2 text-amber-700/80 hover:bg-amber-500/20 hover:text-rose-600 dark:text-amber-300 dark:hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
            {filteredProducts.map((product) => {
              const variants = product.variants ?? [];
              const inCartQty = cart
                .filter((l) => l.productId === product.id)
                .reduce((s, l) => s + l.quantity, 0);
              const availStock =
                variants.length > 0
                  ? variants.reduce((s, v) => s + getProductStock(product, v), 0)
                  : getProductStock(product);
              const outOfStock = availStock <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product)}
                  className={cn(
                    'group relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors',
                    inCartQty > 0
                      ? 'border-indigo-500/70 bg-indigo-500/[0.06]'
                      : 'border-slate-200/80 bg-white/80 hover:border-indigo-500/40 dark:border-white/[0.08] dark:bg-white/[0.02] dark:hover:border-indigo-400/40',
                    outOfStock && 'cursor-not-allowed opacity-50'
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-400">{product.sku}</span>
                      <div className="flex items-center gap-1.5">
                        {variants.length > 0 && (
                          <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-300">
                            {variants.length} {t('posVariantCountHint')}
                          </span>
                        )}
                        {inCartQty > 0 && (
                          <span className="font-mono text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                            ×{inCartQty}
                          </span>
                        )}
                      </div>
                    </div>
                    <h3 className="mt-1 line-clamp-2 text-[13px] font-medium text-slate-900 dark:text-slate-100">
                      {resolveLocalized(product.name, locale, defaultContentLocale)}
                    </h3>
                  </div>

                  <div className="mt-3 flex items-end justify-between border-t border-slate-200/60 pt-2.5 dark:border-white/[0.06]">
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyWithConfig(product.price, configForm)}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-[11px] tabular-nums',
                        outOfStock
                          ? 'text-rose-500'
                          : availStock <= product.lowStockThreshold
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {outOfStock ? t('posOutOfStock') : `${t('posStockLeft')}: ${availStock}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </BentoCard>

        {/* Right Sticky Desktop Register (>= 1024px only; mobile & portrait tablet use sticky bar + Slideover) */}
        <BentoCard
          span={5}
          spanSm={6}
          solid
          className="hidden lg:flex lg:flex-col"
          title={t('posCartTitle')}
          subtitle={
            totalItemsCount > 0
              ? `${totalItemsCount} ${t('posItemsUnit')}`
              : companyBrandName
          }
          action={
            cart.length > 0 ? (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
              >
                {t('posClearCart')}
              </button>
            ) : undefined
          }
        >
          {cartPanelContent}
        </BentoCard>
      </BentoGrid>

      {/* Sticky Mobile / Portrait Tablet Cart Bar (< 1024px) */}
      <div className="sticky bottom-2 z-20 mt-3 lg:hidden">
        <div className="tm-chrome-glass flex items-center justify-between gap-3 rounded-xl border border-[var(--tm-hairline-strong)] px-3.5 py-2.5 shadow-lg">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {totalItemsCount > 0
                ? `${totalItemsCount} ${t('posItemsUnit')}`
                : t('posCartTitle')}
            </p>
            <p className="truncate font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
              {formatMoneyWithConfig(grandTotal, configForm)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="btn-glass-primary min-h-[40px] shrink-0 gap-1.5 px-4 text-xs"
          >
            <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
            <span>
              {totalItemsCount > 0 ? `${t('posOpenCart')} (${totalItemsCount})` : t('posCartTitle')}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Cart Slideover */}
      <ResponsiveSlideover
        open={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        title={t('posCartTitle')}
        description={`${totalItemsCount} ${t('posItemsUnit')}`}
        size="md"
      >
        {cartPanelContent}
      </ResponsiveSlideover>

      {/* Camera Barcode Scanner Modal */}
      <ResponsiveModal
        open={cameraScanOpen}
        onClose={() => setCameraScanOpen(false)}
        title={t('posCameraModalTitle')}
        description={t('posCameraModalDesc')}
        size="sm"
      >
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-white/10">
            <video ref={videoRef} className="aspect-video w-full object-cover" muted playsInline />
            {cameraStatusMsg && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 p-4 text-center text-xs text-slate-200">
                {cameraStatusMsg}
              </div>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (handleBarcodeLookup(scanCode)) {
                setCameraScanOpen(false);
              }
            }}
            className="flex items-center gap-2"
          >
            <AppInput
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder={t('posScanPlaceholder')}
              startAdornment={<ScanBarcode className="h-4 w-4" />}
              wrapperClassName="flex-1"
              className="h-10 w-full font-mono text-xs"
            />
            <button type="submit" className="btn-glass-primary min-h-[40px] px-4 text-xs">
              {t('posScanBtn')}
            </button>
          </form>
        </div>
      </ResponsiveModal>

      {/* Sales Receipt Modal (80mm Thermal Layout) */}
      <ResponsiveModal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title={t('posReceiptTitle')}
        description={t('posReceiptSubtitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={handlePrintThermal80mm}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>{t('posPrintThermal80mm')}</span>
            </button>
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="btn-glass-primary min-h-[40px] gap-1.5 px-4"
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{t('posNewSale')}</span>
            </button>
          </>
        }
      >
        {receipt && (
          <div className="mx-auto w-full max-w-[320px] space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 font-mono text-xs text-slate-900 shadow-xs dark:border-white/15 dark:bg-[#0d111a] dark:text-slate-100">
            <div className="border-b border-dashed border-slate-300 pb-3 text-center dark:border-white/15">
              <p className="font-display text-sm font-semibold uppercase tracking-wide text-slate-900 dark:text-white">
                {companyBrandName}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {companyAddress}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {companyPhone}
              </p>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <CopyableText
                value={receipt.orderCode}
                displayValue={`#${receipt.orderCode}`}
                label={t('colOrderCode')}
                textClassName="font-semibold text-slate-900 dark:text-white"
              />
              <span className="tabular-nums">{receipt.createdAt}</span>
            </div>
            <div className="space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              <div>
                {t('posSelectCustomer')}:{' '}
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {receipt.customerName}
                </span>
              </div>
              <div>
                {t('posReceiptPaymentSummary')}:{' '}
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {paymentSummaryLabel(receipt.paymentMethod)}
                </span>
              </div>
            </div>

            <div className="divide-y divide-slate-200/70 border-y border-dashed border-slate-300 py-2 dark:divide-white/[0.06] dark:border-white/15">
              {receipt.items.map((it) => (
                <div key={it.sku} className="flex items-start justify-between gap-2 py-1.5">
                  <div className="min-w-0">
                    <p className="font-sans font-medium text-slate-900 dark:text-slate-100">{it.name}</p>
                    <p className="text-[11px] tabular-nums text-slate-500">
                      {it.quantity} × {formatMoneyWithConfig(it.unitPrice, configForm)}
                    </p>
                  </div>
                  <span className="shrink-0 tabular-nums text-slate-900 dark:text-slate-100">
                    {formatMoneyWithConfig(it.lineTotal, configForm)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-slate-500">
                <span>{t('orderSubtotal')}</span>
                <span className="tabular-nums">
                  {formatMoneyWithConfig(receipt.subtotal, configForm)}
                </span>
              </div>
              {receipt.discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>{t('posDiscount')}</span>
                  <span className="tabular-nums">
                    -{formatMoneyWithConfig(receipt.discount, configForm)}
                  </span>
                </div>
              )}
              {receipt.tax > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>{t('posTaxLabel')}</span>
                  <span className="tabular-nums">
                    {formatMoneyWithConfig(receipt.tax, configForm)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                <span>{t('finPreviewGrandTotal')}</span>
                <span className="tabular-nums">
                  {formatMoneyWithConfig(receipt.total, configForm)}
                </span>
              </div>
              {receipt.splitBreakdown && receipt.splitBreakdown.length > 0 && (
                <div className="space-y-0.5 border-t border-dotted border-slate-200 pt-1 text-[11px] text-slate-600 dark:border-white/10 dark:text-slate-300">
                  {receipt.splitBreakdown.map((leg) => (
                    <div key={leg.label} className="flex justify-between">
                      <span>• {leg.label}</span>
                      <span className="tabular-nums">{formatMoneyWithConfig(leg.amount, configForm)}</span>
                    </div>
                  ))}
                </div>
              )}
              {(receipt.paymentMethod === 'cash' || (receipt.paymentMethod === 'split' && receipt.cashReceived > 0)) && (
                <>
                  <div className="flex justify-between text-slate-500">
                    <span>{t('posCashReceived')}</span>
                    <span className="tabular-nums">
                      {formatMoneyWithConfig(receipt.cashReceived, configForm)}
                    </span>
                  </div>
                  {receipt.changeDue > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>{t('posChangeDue')}</span>
                      <span className="tabular-nums">
                        {formatMoneyWithConfig(receipt.changeDue, configForm)}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
            <p className="border-t border-dashed border-slate-300 pt-2 text-center text-[10px] text-slate-500 dark:border-white/15">
              {t('posReceiptThankYou')}
            </p>
          </div>
        )}
      </ResponsiveModal>

      {/* Variant Picker Modal for Variable Products */}
      <ResponsiveModal
        open={Boolean(variantPickerProduct)}
        onClose={() => setVariantPickerProduct(null)}
        title={t('posSelectVariantTitle')}
        description={
          variantPickerProduct
            ? `${variantPickerProduct.sku} · ${resolveLocalized(variantPickerProduct.name, locale, defaultContentLocale)}`
            : undefined
        }
        size="sm"
      >
        {variantPickerProduct && (
          <div className="space-y-2">
            {(variantPickerProduct.variants ?? []).map((v) => {
              const vStock = getProductStock(variantPickerProduct, v);
              const disabled = vStock <= 0;
              return (
                <button
                  key={v.sku}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    addToCart(variantPickerProduct, v);
                    setVariantPickerProduct(null);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3 text-left transition-colors',
                    disabled
                      ? 'cursor-not-allowed opacity-50'
                      : 'hover:border-indigo-500/50 hover:bg-indigo-500/[0.05]'
                  )}
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      {v.sku}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                      {v.label ||
                        v.attributes.map((a) => `${a.k}: ${a.v}`).join(' · ') ||
                        v.sku}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyWithConfig(v.price, configForm)}
                    </p>
                    <p
                      className={cn(
                        'mt-0.5 font-mono text-[11px] tabular-nums',
                        disabled ? 'text-rose-500' : 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {disabled ? t('posOutOfStock') : `${t('posStockLeft')}: ${vStock}`}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </ResponsiveModal>
    </Page>
  );
}
