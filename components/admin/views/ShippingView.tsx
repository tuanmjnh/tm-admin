'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  ChevronDown,
  Copy,
  Edit3,
  Eye,
  Filter,
  MoreHorizontal,
  Package,
  Plus,
  RefreshCw,
  Route,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import { InHouseDispatchPanel } from './InHouseDispatchPanel';
import { cn } from '@/lib/utils';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { matchesSearch } from '@/lib/search';
import { SHIPPING_CARRIER_PRESETS } from '@/lib/shippingCarriers';
import { CopyableText } from '@/components/tm-ui/CopyButton';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput, AppPasswordInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import {
  formatVnd,
  type OrderItem,
  type ShipmentItem,
  type ShipmentLineItem,
  type ShipmentStatus,
  type ShippingCarrierItem,
  type ShippingFeeQuoteItem,
  type StaffItem,
} from '../types';

interface ShippingViewProps {
  orders: OrderItem[];
  staff?: StaffItem[];
  showToast: (msg: string) => void;
}

type ShippingSubTab = 'inhouse' | 'shipments' | 'calculator' | 'carriers';

const INPUT_CLASS =
  'mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100';

export function ShippingView({ orders, staff = [], showToast }: ShippingViewProps) {
  const { locale, t } = useI18n();
  const [subTab, setSubTab] = useState<ShippingSubTab>('inhouse');
  const [loading, setLoading] = useState(true);
  const [carriers, setCarriers] = useState<ShippingCarrierItem[]>([]);
  const [shipments, setShipments] = useState<ShipmentItem[]>([]);

  // Shipments list state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ShipmentStatus>('all');
  const [carrierFilter, setCarrierFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailShipment, setDetailShipment] = useState<ShipmentItem | null>(null);
  const [deleteShipmentTarget, setDeleteShipmentTarget] = useState<ShipmentItem | null>(null);

  // Create shipment slideover
  const [shipmentFormOpen, setShipmentFormOpen] = useState(false);
  const [draftOrderId, setDraftOrderId] = useState('');
  const [draftOrderCode, setDraftOrderCode] = useState('');
  const [draftCarrierCode, setDraftCarrierCode] = useState('');
  const [draftTracking, setDraftTracking] = useState('');
  const [draftCustName, setDraftCustName] = useState('');
  const [draftCustPhone, setDraftCustPhone] = useState('');
  const [draftAddress, setDraftAddress] = useState('');
  const [draftWeight, setDraftWeight] = useState<number>(1000);
  const [draftCod, setDraftCod] = useState<number>(0);
  const [draftFee, setDraftFee] = useState<number>(30000);
  const [draftPayer, setDraftPayer] = useState<'shop' | 'customer'>('shop');
  const [draftShipNote, setDraftShipNote] = useState('');
  const [draftParcelItems, setDraftParcelItems] = useState<
    Array<ShipmentLineItem & { checked: boolean; maxQty: number }>
  >([]);

  // Status update inside detail slideover
  const [nextStatus, setNextStatus] = useState<ShipmentStatus>('delivering');
  const [eventLocation, setEventLocation] = useState('');
  const [eventDesc, setEventDesc] = useState('');

  // Carrier form modal
  const [carrierFormOpen, setCarrierFormOpen] = useState(false);
  const [editingCarrier, setEditingCarrier] = useState<ShippingCarrierItem | null>(null);
  const [deleteCarrierTarget, setDeleteCarrierTarget] = useState<ShippingCarrierItem | null>(null);
  const [cCode, setCCode] = useState('');
  const [cTitle, setCTitle] = useState('');
  const [cEnv, setCEnv] = useState<'sandbox' | 'production'>('sandbox');
  const [cActive, setCActive] = useState(true);
  const [cDefault, setCDefault] = useState(false);
  const [cBaseFee, setCBaseFee] = useState<number>(30000);
  const [cPerKgFee, setCPerKgFee] = useState<number>(5000);
  const [cCodPct, setCCodPct] = useState<number>(1);
  const [cFreeShip, setCFreeShip] = useState<number>(0);
  const [cDaysMin, setCDaysMin] = useState<number>(1);
  const [cDaysMax, setCDaysMax] = useState<number>(3);
  const [cAutoComplete, setCAutoComplete] = useState(true);
  const [cAccessToken, setCAccessToken] = useState('');
  const [cWebhookSecret, setCWebhookSecret] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Rate calculator state
  const [calcWeight, setCalcWeight] = useState<number>(1000);
  const [calcOrderVal, setCalcOrderVal] = useState<number>(500000);
  const [calcCod, setCalcCod] = useState<number>(500000);
  const [calcZone, setCalcZone] = useState<'inner_city' | 'provincial' | 'remote'>('inner_city');
  const [calcTier, setCalcTier] = useState<'standard' | 'express'>('standard');
  const [calcQuotes, setCalcQuotes] = useState<ShippingFeeQuoteItem[]>([]);
  const [calcLoading, setCalcLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes] = await Promise.all([
        apiFetch('/api/shipping/carriers'),
        apiFetch('/api/shipping/shipments'),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setCarriers(Array.isArray(cData.items) ? cData.items : []);
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setShipments(Array.isArray(sData.items) ? sData.items : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [cRes, sRes] = await Promise.all([
          apiFetch('/api/shipping/carriers'),
          apiFetch('/api/shipping/shipments'),
        ]);
        if (cancelled) return;
        if (cRes.ok) {
          const cData = await cRes.json();
          setCarriers(Array.isArray(cData.items) ? cData.items : []);
        }
        if (sRes.ok) {
          const sData = await sRes.json();
          setShipments(Array.isArray(sData.items) ? sData.items : []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const statusMeta: Record<ShipmentStatus, { text: string; color: string }> = {
    draft: { text: t('shippingStatusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    ready_to_pick: { text: t('shippingStatusReady'), color: 'text-amber-600 dark:text-amber-400' },
    picking: { text: t('shippingStatusPicking'), color: 'text-indigo-600 dark:text-indigo-400' },
    picked: { text: t('shippingStatusPicked'), color: 'text-indigo-600 dark:text-indigo-400' },
    delivering: { text: t('shippingStatusDelivering'), color: 'text-sky-600 dark:text-sky-400' },
    delivered: { text: t('shippingStatusDelivered'), color: 'text-emerald-600 dark:text-emerald-400' },
    delivery_failed: { text: t('shippingStatusFailed'), color: 'text-rose-600 dark:text-rose-400' },
    returning: { text: t('shippingStatusReturning'), color: 'text-amber-600 dark:text-amber-400' },
    returned: { text: t('shippingStatusReturned'), color: 'text-slate-500 dark:text-slate-400' },
    cancelled: { text: t('shippingStatusCancelled'), color: 'text-slate-400' },
  };

  const filteredShipments = useMemo(() => {
    return shipments.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (carrierFilter !== 'all' && item.carrierCode !== carrierFilter) return false;
      return matchesSearch(
        search,
        item.code,
        item.orderCode,
        item.trackingNumber,
        item.customerName,
        item.customerPhone,
        item.carrierName
      );
    });
  }, [shipments, search, statusFilter, carrierFilter]);

  const kpis = useMemo(() => {
    const inTransit = shipments.filter((s) =>
      ['ready_to_pick', 'picking', 'picked', 'delivering'].includes(s.status)
    ).length;
    const delivered = shipments.filter((s) => s.status === 'delivered').length;
    const codTotal = shipments
      .filter((s) => s.status !== 'cancelled' && s.status !== 'returned')
      .reduce((sum, s) => sum + (s.codAmount || 0), 0);
    return { total: shipments.length, inTransit, delivered, codTotal };
  }, [shipments]);

  const openCreateShipment = () => {
    const defaultCarrier =
      carriers.find((c) => c.isDefault && c.isActive) ?? carriers.find((c) => c.isActive);
    setDraftOrderId('');
    setDraftOrderCode('');
    setDraftCarrierCode(defaultCarrier?.code ?? 'internal');
    setDraftTracking('');
    setDraftCustName('');
    setDraftCustPhone('');
    setDraftAddress('');
    setDraftWeight(1000);
    setDraftCod(0);
    setDraftFee(defaultCarrier?.rateCard.baseFee ?? 30000);
    setDraftPayer(defaultCarrier?.settings.payer ?? 'shop');
    setDraftShipNote('');
    setDraftParcelItems([]);
    setShipmentFormOpen(true);
  };

  const handleSelectOrder = (orderId: string) => {
    setDraftOrderId(orderId);
    const found = orders.find((o) => o.id === orderId);
    if (found) {
      setDraftOrderCode(found.orderCode);
      setDraftCustName(found.customerName);
      setDraftCustPhone(found.customerPhone);
      const unpaid = Math.max(
        0,
        found.total - (found.paidAmount ?? (found.paymentStatus === 'paid' ? found.total : 0))
      );
      setDraftCod(unpaid);
      setDraftParcelItems(
        found.items.map((l) => ({
          productId: l.productId,
          sku: l.sku,
          variantSku: l.variantSku ?? '',
          productName: l.productName,
          quantity: l.quantity,
          maxQty: l.quantity,
          checked: false,
        }))
      );
    } else {
      setDraftParcelItems([]);
    }
  };

  const handleSaveShipment = async () => {
    if (!draftOrderCode.trim() || !draftCarrierCode.trim() || !draftCustName.trim()) return;
    const carrierObj = carriers.find((c) => c.code === draftCarrierCode);
    const selectedItems = draftParcelItems
      .filter((row) => row.checked && row.quantity > 0)
      .map((row) => ({
        productId: row.productId,
        sku: row.sku,
        variantSku: row.variantSku ?? '',
        productName: row.productName,
        quantity: Math.min(Math.max(1, Math.round(row.quantity)), Math.max(1, row.maxQty)),
      }));
    const res = await apiFetch('/api/shipping/shipments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: draftOrderId,
        orderCode: draftOrderCode.trim().toUpperCase(),
        carrierCode: draftCarrierCode.trim().toLowerCase(),
        carrierName: carrierObj?.title ?? draftCarrierCode.toUpperCase(),
        trackingNumber: draftTracking.trim(),
        customerName: draftCustName.trim(),
        customerPhone: draftCustPhone.trim(),
        shippingAddress: draftAddress.trim(),
        weight: Math.max(1, Number(draftWeight) || 500),
        codAmount: Math.max(0, Number(draftCod) || 0),
        shippingFee: Math.max(0, Number(draftFee) || 0),
        payer: draftPayer,
        note: draftShipNote.trim(),
        ...(selectedItems.length > 0 ? { items: selectedItems } : {}),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.item) {
        setShipments((prev) => [data.item, ...prev]);
      }
      setShipmentFormOpen(false);
      showToast(t('toastSavedShipment'));
    }
  };

  const handleUpdateShipmentStatus = async () => {
    if (!detailShipment) return;
    const res = await apiFetch(`/api/shipping/shipments/${detailShipment.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: nextStatus,
        location: eventLocation.trim(),
        description: eventDesc.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.item) {
        setShipments((prev) => prev.map((s) => (s.id === data.item.id ? data.item : s)));
        setDetailShipment(data.item);
        setEventLocation('');
        setEventDesc('');
        showToast(t('toastSavedShipment'));
      }
    }
  };

  const handleDeleteShipment = async () => {
    if (!deleteShipmentTarget) return;
    const res = await apiFetch(`/api/shipping/shipments/${deleteShipmentTarget.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setShipments((prev) => prev.filter((s) => s.id !== deleteShipmentTarget.id));
      if (detailShipment?.id === deleteShipmentTarget.id) setDetailShipment(null);
      setDeleteShipmentTarget(null);
      showToast(t('toastDeletedShipment'));
    }
  };

  const openCreateCarrier = () => {
    setEditingCarrier(null);
    setCCode('');
    setCTitle('');
    setCEnv('sandbox');
    setCActive(true);
    setCDefault(carriers.length === 0);
    setCBaseFee(30000);
    setCPerKgFee(5000);
    setCCodPct(1);
    setCFreeShip(0);
    setCDaysMin(1);
    setCDaysMax(3);
    setCAutoComplete(true);
    setCAccessToken('');
    setCWebhookSecret('');
    setCarrierFormOpen(true);
  };

  const openEditCarrier = (item: ShippingCarrierItem) => {
    setEditingCarrier(item);
    setCCode(item.code);
    setCTitle(item.title);
    setCEnv(item.environment);
    setCActive(item.isActive);
    setCDefault(item.isDefault);
    setCBaseFee(item.rateCard.baseFee);
    setCPerKgFee(item.rateCard.perKgFee);
    setCCodPct(item.rateCard.codFeePercent);
    setCFreeShip(item.rateCard.freeShipThreshold);
    setCDaysMin(item.rateCard.estimatedDaysMin);
    setCDaysMax(item.rateCard.estimatedDaysMax);
    setCAutoComplete(item.settings.autoCompleteOrderOnDelivered);
    setCAccessToken('');
    setCWebhookSecret('');
    setCarrierFormOpen(true);
  };

  const handleSaveCarrier = async () => {
    if (!cTitle.trim() || (!editingCarrier && !cCode.trim())) return;
    const creds: Record<string, string> = {};
    if (cAccessToken.trim()) creds.accessToken = cAccessToken.trim();
    if (cWebhookSecret.trim()) creds.webhookSecret = cWebhookSecret.trim();

    const payload = {
      ...(editingCarrier ? {} : { code: cCode.trim().toLowerCase() }),
      title: cTitle.trim(),
      environment: cEnv,
      isActive: cActive,
      isDefault: cDefault,
      rateCard: {
        baseFee: Math.max(0, Number(cBaseFee) || 0),
        perKgFee: Math.max(0, Number(cPerKgFee) || 0),
        codFeePercent: Math.max(0, Number(cCodPct) || 0),
        freeShipThreshold: Math.max(0, Number(cFreeShip) || 0),
        estimatedDaysMin: Math.max(1, Number(cDaysMin) || 1),
        estimatedDaysMax: Math.max(1, Number(cDaysMax) || 3),
      },
      settings: {
        defaultServiceCode: 'STANDARD',
        payer: 'shop' as const,
        autoCompleteOrderOnDelivered: cAutoComplete,
        defaultNote: '',
      },
      ...(Object.keys(creds).length > 0 ? { credentials: creds } : {}),
    };

    const res = await apiFetch(
      editingCarrier ? `/api/shipping/carriers/${editingCarrier.id}` : '/api/shipping/carriers',
      {
        method: editingCarrier ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    if (res.ok) {
      await loadData();
      setCarrierFormOpen(false);
      showToast(t('toastSavedCarrier'));
    }
  };

  const handleDeleteCarrier = async () => {
    if (!deleteCarrierTarget) return;
    const res = await apiFetch(`/api/shipping/carriers/${deleteCarrierTarget.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setCarriers((prev) => prev.filter((c) => c.id !== deleteCarrierTarget.id));
      setDeleteCarrierTarget(null);
      showToast(t('toastDeletedCarrier'));
    }
  };

  const handleCalculateRates = async () => {
    setCalcLoading(true);
    try {
      const res = await apiFetch('/api/shipping/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weightGrams: Math.max(1, Number(calcWeight) || 500),
          orderValue: Math.max(0, Number(calcOrderVal) || 0),
          codAmount: Math.max(0, Number(calcCod) || 0),
          zone: calcZone,
          serviceTier: calcTier,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCalcQuotes(Array.isArray(data.quotes) ? data.quotes : []);
      }
    } finally {
      setCalcLoading(false);
    }
  };

  const handleCopyWebhook = async (carrier: ShippingCarrierItem) => {
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${carrier.webhookUrlPath}`
        : carrier.webhookUrlPath;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(carrier.id);
      showToast(t('toastCopiedWebhook'));
      setTimeout(() => setCopiedId((prev) => (prev === carrier.id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const pageActions: PageAction[] =
    subTab === 'inhouse'
      ? []
      : [
          subTab === 'carriers'
            ? {
                id: 'create-carrier',
                label: t('shippingCreateCarrier'),
                icon: Plus,
                primary: true,
                onSelect: openCreateCarrier,
              }
            : {
                id: 'create-shipment',
                label: t('shippingCreateShipment'),
                icon: Plus,
                primary: true,
                onSelect: openCreateShipment,
              },
          {
            id: 'refresh-shipping',
            label: t('actionRefresh'),
            icon: RefreshCw,
            onSelect: () => void loadData(),
          },
        ];

  const shipmentColumns: GridColumn<ShipmentItem>[] = [
    {
      key: 'code',
      label: t('shippingColCode'),
      render: (item) => (
        <div className="min-w-0">
          <CopyableText
            value={item.code}
            label={t('shippingColCode')}
            revealOnHover
            textClassName="text-xs font-medium text-slate-900 dark:text-slate-100"
          />
          <div className="mt-0.5">
            <CopyableText
              value={item.trackingNumber}
              label={t('shippingFieldTracking')}
              revealOnHover
              textClassName="text-[11px] text-slate-500 dark:text-slate-400"
            />
          </div>
        </div>
      ),
    },
    {
      key: 'orderCode',
      label: t('shippingColOrder'),
      render: (item) => (
        <CopyableText
          value={item.orderCode}
          label={t('shippingColOrder')}
          revealOnHover
          textClassName="text-xs text-indigo-600 dark:text-indigo-400"
        />
      ),
    },
    {
      key: 'carrierName',
      label: t('shippingColCarrier'),
      render: (item) => (
        <span className="text-xs text-slate-700 dark:text-slate-300">{item.carrierName}</span>
      ),
    },
    {
      key: 'customerName',
      label: t('shippingColRecipient'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.customerName}
          </div>
          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {item.customerPhone || item.shippingAddress || '—'}
          </div>
        </div>
      ),
    },
    {
      key: 'codAmount',
      label: t('shippingColCodFee'),
      align: 'right',
      render: (item) => (
        <div className="text-right font-mono text-xs tabular-nums">
          <div className="text-slate-900 dark:text-slate-100">
            {formatVnd(item.codAmount, locale)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {formatVnd(item.shippingFee, locale)}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: t('shippingColStatus'),
      render: (item) => (
        <span className={cn('text-xs font-medium', statusMeta[item.status].color)}>
          {statusMeta[item.status].text}
        </span>
      ),
    },
  ];

  const statusFilterActions: PageAction[] = [
    { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
    ...(Object.keys(statusMeta) as ShipmentStatus[]).map((st) => ({
      id: st,
      label: statusMeta[st].text,
      onSelect: () => setStatusFilter(st),
    })),
  ];

  const carrierFilterActions: PageAction[] = [
    { id: 'all', label: t('filterAll'), onSelect: () => setCarrierFilter('all') },
    ...carriers.map((c) => ({
      id: c.code,
      label: c.title,
      onSelect: () => setCarrierFilter(c.code),
    })),
  ];

  return (
    <Page
      title={t('shippingTitle')}
      subtitle={t('shippingDesc')}
      actions={pageActions}
      search={subTab === 'shipments' ? search : undefined}
      onSearchChange={subTab === 'shipments' ? setSearch : undefined}
      viewMode={subTab === 'shipments' ? viewMode : undefined}
      onViewModeChange={subTab === 'shipments' ? setViewMode : undefined}
      filters={
        subTab === 'shipments' ? (
          <div className="flex items-center gap-2">
            <DropdownMenu
              actions={statusFilterActions}
              align="left"
              sheetTitle={t('colStatus')}
              widthClass="w-48"
              trigger={({ toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    {statusFilter === 'all' ? t('filterAll') : statusMeta[statusFilter].text}
                  </span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </button>
              )}
            />
            {carriers.length > 0 && (
              <DropdownMenu
                actions={carrierFilterActions}
                align="left"
                sheetTitle={t('shippingTabCarriers')}
                widthClass="w-48"
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    <Package className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {carrierFilter === 'all'
                        ? t('shippingTabCarriers')
                        : carriers.find((c) => c.code === carrierFilter)?.title ?? carrierFilter}
                    </span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </button>
                )}
              />
            )}
          </div>
        ) : undefined
      }
      footerLeft={
        subTab === 'shipments' ? (
          <span className="font-mono tabular-nums">
            {filteredShipments.length} / {shipments.length} {t('recordsCount')}
          </span>
        ) : undefined
      }
      fill={subTab === 'shipments'}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--tm-hairline)] pb-2">
          {(
            [
              { key: 'inhouse', label: t('shippingTabInHouse'), icon: Route },
              { key: 'shipments', label: t('shippingTabShipments'), icon: Truck },
              { key: 'calculator', label: t('shippingTabCalculator'), icon: Calculator },
              { key: 'carriers', label: t('shippingTabCarriers'), icon: ShieldCheck },
            ] as const
          ).map((tabItem) => {
            const Icon = tabItem.icon;
            const active = subTab === tabItem.key;
            return (
              <Button
                key={tabItem.key}
                type="button"
                size="sm"
                variant={active ? 'default' : 'ghost'}
                onClick={() => setSubTab(tabItem.key)}
                className="gap-1.5"
              >
                <Icon className="h-3.5 w-3.5" />
                {tabItem.label}
              </Button>
            );
          })}
        </div>

        {subTab === 'inhouse' && (
          <InHouseDispatchPanel orders={orders} staff={staff} showToast={showToast} />
        )}

        {subTab !== 'inhouse' && (
          <BentoGrid className="shrink-0">
            <BentoCard span={3} spanSm={3} blur>
              <div className="pt-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('shippingKpiTotal')}</p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
                  {kpis.total}
                </p>
              </div>
            </BentoCard>
            <BentoCard span={3} spanSm={3} blur>
              <div className="pt-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('shippingKpiInTransit')}
                </p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-sky-600 dark:text-sky-400">
                  {kpis.inTransit}
                </p>
              </div>
            </BentoCard>
            <BentoCard span={3} spanSm={3} blur>
              <div className="pt-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('shippingKpiDelivered')}
                </p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                  {kpis.delivered}
                </p>
              </div>
            </BentoCard>
            <BentoCard span={3} spanSm={3} blur>
              <div className="pt-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('shippingKpiCod')}</p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(kpis.codTotal, locale)}
                </p>
              </div>
            </BentoCard>
          </BentoGrid>
        )}

        {subTab === 'shipments' && (
          <GridList
            items={filteredShipments}
            columns={shipmentColumns}
            viewMode={viewMode}
            loading={loading}
            scrollable
            emptyDescription={t('shippingEmptyShipments')}
            onRowClick={(item) => {
              setDetailShipment(item);
              setNextStatus(item.status);
              setEventLocation('');
              setEventDesc('');
            }}
            rowActions={(item) => [
              {
                id: 'timeline',
                label: t('shippingTimelineTitle'),
                icon: Eye,
                onSelect: () => {
                  setDetailShipment(item);
                  setNextStatus(item.status);
                  setEventLocation('');
                  setEventDesc('');
                },
              },
              {
                id: 'delete',
                label: t('deleteConfirmBtn'),
                icon: Trash2,
                tone: 'danger',
                onSelect: () => setDeleteShipmentTarget(item),
              },
            ]}
            renderCard={(item, actionsMenu) => (
              <article className="glass-panel flex h-full flex-col justify-between p-4">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailShipment(item);
                      setNextStatus(item.status);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                      {item.code}
                    </div>
                    <div className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                      {item.orderCode}
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-700 dark:text-slate-300">
                      {item.customerName}
                    </div>
                  </button>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                  <span className={cn('font-medium', statusMeta[item.status].color)}>
                    {statusMeta[item.status].text}
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatVnd(item.codAmount, locale)}
                  </span>
                </div>
              </article>
            )}
          />
        )}

        {subTab === 'calculator' && (
          <BentoGrid>
            <BentoCard span={6} spanSm={6} title={t('shippingTabCalculator')} bodyClassName="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t('shippingFieldWeight')}
                  </span>
                  <AppInput
                    type="number"
                    min={1}
                    value={calcWeight}
                    onChange={(e) => setCalcWeight(Number(e.target.value) || 0)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t('shippingCalcOrderVal')}
                  </span>
                  <AppInput
                    type="number"
                    min={0}
                    value={calcOrderVal}
                    onChange={(e) => setCalcOrderVal(Number(e.target.value) || 0)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t('shippingFieldCod')}
                  </span>
                  <AppInput
                    type="number"
                    min={0}
                    value={calcCod}
                    onChange={(e) => setCalcCod(Number(e.target.value) || 0)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t('shippingCalcZone')}
                  </span>
                  <AppSelect
                    value={calcZone}
                    onValueChange={(v) => setCalcZone(v as 'inner_city' | 'provincial' | 'remote')}
                    className={INPUT_CLASS}
                  >
                    <option value="inner_city">{t('shippingCalcZoneInner')}</option>
                    <option value="provincial">{t('shippingCalcZoneProvincial')}</option>
                    <option value="remote">{t('shippingCalcZoneRemote')}</option>
                  </AppSelect>
                </label>
                <label className="block">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {t('shippingCalcTier')}
                  </span>
                  <AppSelect
                    value={calcTier}
                    onValueChange={(v) => setCalcTier(v as 'standard' | 'express')}
                    className={INPUT_CLASS}
                  >
                    <option value="standard">{t('shippingCalcTierStandard')}</option>
                    <option value="express">{t('shippingCalcTierExpress')}</option>
                  </AppSelect>
                </label>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleCalculateRates()}
                disabled={calcLoading}
                className="gap-1.5"
              >
                <Calculator className="h-3.5 w-3.5" />
                {t('shippingCalcBtn')}
              </Button>
            </BentoCard>

            <BentoCard span={6} spanSm={6} title={t('shippingTabCarriers')} bodyClassName="space-y-3">
              {calcQuotes.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('shippingCalcEmpty')}
                </p>
              ) : (
                <div className="space-y-2">
                  {calcQuotes.map((q) => (
                    <div
                      key={q.carrierId}
                      className="flex items-center justify-between rounded-md border border-[var(--tm-hairline)] p-3"
                    >
                      <div>
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {q.carrierTitle}{' '}
                          <span className="font-mono text-[11px] uppercase text-slate-500">
                            ({q.carrierCode})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {q.estimatedDaysMin}–{q.estimatedDaysMax}d ·{' '}
                          {q.freeShipApplied
                            ? t('shippingCalcFreeShip')
                            : `${t('shippingFieldFee')}: ${formatVnd(q.freightFee, locale)}`}{' '}
                          · COD: {formatVnd(q.codFee, locale)}
                        </div>
                      </div>
                      <div className="font-mono text-sm font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                        {formatVnd(q.totalFee, locale)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </BentoCard>
          </BentoGrid>
        )}

        {subTab === 'carriers' && (
          <BentoGrid>
            {carriers.length === 0 ? (
              <BentoCard span={12} spanSm={6}>
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                  <Truck className="h-6 w-6 text-slate-400" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('shippingEmptyCarriers')}
                  </p>
                  <Button type="button" size="sm" onClick={openCreateCarrier}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    {t('shippingCreateCarrier')}
                  </Button>
                </div>
              </BentoCard>
            ) : (
              carriers.map((c) => (
                <BentoCard key={c.id} span={6} spanSm={6} bodyClassName="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {c.title}
                        </h3>
                        <span className="font-mono text-[11px] uppercase text-slate-500">
                          {c.code}
                        </span>
                        {c.isDefault && (
                          <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-600 dark:text-indigo-400">
                            {t('shippingCarrierDefault')}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {c.environment.toUpperCase()} ·{' '}
                        {c.isConnected
                          ? t('shippingCarrierConnected')
                          : t('shippingCarrierNotConnected')}{' '}
                        · {c.isActive ? t('invWarehouseActive') : t('invWarehousePaused')}
                      </div>
                    </div>
                    <DropdownMenu
                      align="right"
                      sheetTitle={c.title}
                      actions={[
                        {
                          id: 'edit',
                          label: t('actionEdit'),
                          icon: Edit3,
                          onSelect: () => openEditCarrier(c),
                        },
                        {
                          id: 'delete',
                          label: t('deleteConfirmBtn'),
                          icon: Trash2,
                          tone: 'danger',
                          onSelect: () => setDeleteCarrierTarget(c),
                        },
                      ]}
                      trigger={({ toggle }) => (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={toggle}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-md border border-[var(--tm-hairline)] p-2.5 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-500">{t('shippingCarrierBaseFee')}</div>
                      <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatVnd(c.rateCard.baseFee, locale)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">{t('shippingCarrierPerKg')}</div>
                      <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatVnd(c.rateCard.perKgFee, locale)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">{t('shippingCarrierCodPct')}</div>
                      <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {c.rateCard.codFeePercent}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">
                        {t('shippingCarrierFreeShip')}
                      </div>
                      <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {c.rateCard.freeShipThreshold > 0
                          ? formatVnd(c.rateCard.freeShipThreshold, locale)
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-md bg-[var(--tm-surface-subtle)] px-2.5 py-2 text-[11px]">
                    <span className="truncate font-mono text-slate-600 dark:text-slate-300">
                      {c.webhookUrlPath}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={() => void handleCopyWebhook(c)}
                      title={t('shippingCarrierWebhookUrl')}
                    >
                      {copiedId === c.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </BentoCard>
              ))
            )}
          </BentoGrid>
        )}
      </div>

      {/* Create Shipment Slideover */}
      <ResponsiveSlideover
        open={shipmentFormOpen}
        onClose={() => setShipmentFormOpen(false)}
        title={t('shippingCreateShipment')}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShipmentFormOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button type="button" size="sm" onClick={() => void handleSaveShipment()}>
              {t('save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {orders.length > 0 && (
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingColOrder')}
              </span>
              <AppSelect
                value={draftOrderId}
                onValueChange={handleSelectOrder}
                className={INPUT_CLASS}
              >
                <option value="">—</option>
                {orders.slice(0, 60).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} · {o.customerName}
                  </option>
                ))}
              </AppSelect>
            </label>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingFieldOrderCode')}
              </span>
              <AppInput
                value={draftOrderCode}
                onChange={(e) => setDraftOrderCode(e.target.value)}
                maxLength={64}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingFieldCarrier')}
              </span>
              <AppSelect
                value={draftCarrierCode}
                onValueChange={setDraftCarrierCode}
                className={INPUT_CLASS}
              >
                {carriers.length > 0 ? (
                  <>
                    {!carriers.some((c) => c.code === 'internal') && (
                      <option value="internal">
                        {locale === 'vi'
                          ? 'Tự giao hàng / Đội xe nội bộ (INTERNAL)'
                          : 'Self-delivery / Internal Fleet (INTERNAL)'}
                      </option>
                    )}
                    {carriers.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.title} ({c.code.toUpperCase()})
                      </option>
                    ))}
                  </>
                ) : (
                  SHIPPING_CARRIER_PRESETS.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.title} ({p.code.toUpperCase()})
                    </option>
                  ))
                )}
              </AppSelect>
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('shippingFieldTracking')}
            </span>
            <AppInput
              value={draftTracking}
              onChange={(e) => setDraftTracking(e.target.value)}
              maxLength={120}
              className={INPUT_CLASS}
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('fieldCustomerName')}
              </span>
              <AppInput
                value={draftCustName}
                onChange={(e) => setDraftCustName(e.target.value)}
                maxLength={180}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">{t('fieldPhone')}</span>
              <AppInput
                value={draftCustPhone}
                onChange={(e) => setDraftCustPhone(e.target.value)}
                maxLength={40}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">{t('fieldAddress')}</span>
            <AppInput
              value={draftAddress}
              onChange={(e) => setDraftAddress(e.target.value)}
              maxLength={400}
              className={INPUT_CLASS}
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingFieldWeight')}
              </span>
              <AppInput
                type="number"
                min={1}
                value={draftWeight}
                onChange={(e) => setDraftWeight(Number(e.target.value) || 500)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingFieldCod')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftCod}
                onChange={(e) => setDraftCod(Number(e.target.value) || 0)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingFieldFee')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftFee}
                onChange={(e) => setDraftFee(Number(e.target.value) || 0)}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('shippingFieldPayer')}
            </span>
            <AppSelect
              value={draftPayer}
              onValueChange={(v) => setDraftPayer(v as 'shop' | 'customer')}
              className={INPUT_CLASS}
            >
              <option value="shop">{t('shippingPayerShop')}</option>
              <option value="customer">{t('shippingPayerCustomer')}</option>
            </AppSelect>
          </label>
          {draftParcelItems.length > 0 && (
            <div className="space-y-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {t('shipmentParcelItemsTitle')}
                </span>
                {draftParcelItems.some((r) => r.checked) && (
                  <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                    {t('shipmentParcelItemsCount').replace(
                      '{count}',
                      String(draftParcelItems.filter((r) => r.checked).length)
                    )}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {t('shipmentParcelItemsHint')}
              </p>
              <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                {draftParcelItems.map((row, idx) => (
                  <div
                    key={`${row.productId || row.sku}-${row.variantSku || ''}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded bg-white/80 px-2 py-1.5 text-[11px] dark:bg-black/20"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={row.checked}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setDraftParcelItems((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, checked } : r))
                          );
                        }}
                        className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
                      />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {row.productName}
                      </span>
                      {row.variantSku && (
                        <span className="rounded bg-indigo-500/10 px-1 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                          {row.variantSku}
                        </span>
                      )}
                    </label>
                    <div className="flex shrink-0 items-center gap-1 font-mono tabular-nums">
                      <AppInput
                        type="number"
                        min={1}
                        max={row.maxQty}
                        disabled={!row.checked}
                        value={row.quantity}
                        onChange={(e) => {
                          const quantity = Math.min(
                            row.maxQty,
                            Math.max(1, Math.round(Number(e.target.value) || 1))
                          );
                          setDraftParcelItems((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, quantity } : r))
                          );
                        }}
                        className="h-6 w-14 px-1.5 text-right text-[11px]"
                      />
                      <span className="text-[10px] text-slate-500">/ {row.maxQty}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('fieldOrderNote')}
            </span>
            <AppTextarea
              value={draftShipNote}
              onChange={(e) => setDraftShipNote(e.target.value)}
              maxLength={600}
              rows={2}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      {/* Shipment Detail & Tracking Timeline Slideover */}
      <ResponsiveSlideover
        open={Boolean(detailShipment)}
        onClose={() => setDetailShipment(null)}
        title={detailShipment ? `${detailShipment.code} · ${detailShipment.orderCode}` : ''}
      >
        {detailShipment && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-md border border-[var(--tm-hairline)] p-3 text-xs">
              <div>
                <div className="text-[11px] text-slate-500">{t('shippingColCarrier')}</div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  {detailShipment.carrierName}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('shippingFieldTracking')}</div>
                <CopyableText
                  value={detailShipment.trackingNumber}
                  label={t('shippingFieldTracking')}
                  textClassName="text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('shippingFieldCod')}</div>
                <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(detailShipment.codAmount, locale)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('shippingFieldFee')}</div>
                <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(detailShipment.shippingFee, locale)}
                </div>
              </div>
            </div>

            {detailShipment.items && detailShipment.items.length > 0 && (
              <div className="rounded-md border border-[var(--tm-hairline)] text-xs">
                <div className="border-b border-[var(--tm-hairline)] px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                  {t('shipmentParcelItemsCount').replace(
                    '{count}',
                    String(detailShipment.items.length)
                  )}
                </div>
                <div className="divide-y divide-[var(--tm-hairline)]">
                  {detailShipment.items.map((item, idx) => (
                    <div
                      key={`${item.productId || item.sku}-${item.variantSku || ''}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {item.productName}
                        </span>
                        {item.variantSku && (
                          <span className="ml-1.5 rounded bg-indigo-500/10 px-1 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                            {item.variantSku}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        ×{item.quantity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5 rounded-md border border-[var(--tm-hairline)] p-3">
              <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {t('shippingUpdateStatus')}
              </h3>
              <label className="block">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {t('shippingColStatus')}
                </span>
                <AppSelect
                  value={nextStatus}
                  onValueChange={(v) => setNextStatus(v as ShipmentStatus)}
                  className={INPUT_CLASS}
                >
                  {(Object.keys(statusMeta) as ShipmentStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {statusMeta[st].text}
                    </option>
                  ))}
                </AppSelect>
              </label>
              <label className="block">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {t('shippingFieldLocation')}
                </span>
                <AppInput
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  maxLength={240}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {t('shippingFieldEventDesc')}
                </span>
                <AppInput
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  maxLength={500}
                  className={INPUT_CLASS}
                />
              </label>
              <Button type="button" size="sm" onClick={() => void handleUpdateShipmentStatus()}>
                {t('save')}
              </Button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {t('shippingTimelineTitle')}
              </h3>
              <div className="space-y-2">
                {[...detailShipment.trackingLogs].reverse().map((log, idx) => (
                  <div
                    key={`${log.timestamp}-${idx}`}
                    className="rounded-md border border-[var(--tm-hairline)] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn('font-medium', statusMeta[log.status]?.color)}>
                        {statusMeta[log.status]?.text ?? log.status}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">{log.timeLabel}</span>
                    </div>
                    {log.location && (
                      <div className="mt-0.5 text-[11px] text-slate-500">{log.location}</div>
                    )}
                    {log.description && (
                      <div className="mt-0.5 text-slate-700 dark:text-slate-300">
                        {log.description}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </ResponsiveSlideover>

      {/* Create / Edit Carrier Modal */}
      <ResponsiveModal
        open={carrierFormOpen}
        onClose={() => setCarrierFormOpen(false)}
        title={editingCarrier ? t('shippingEditCarrier') : t('shippingCreateCarrier')}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCarrierFormOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button type="button" size="sm" onClick={() => void handleSaveCarrier()}>
              {t('save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {!editingCarrier && (
            <div className="space-y-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5">
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {t('shippingCarrierPresetsLabel')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SHIPPING_CARRIER_PRESETS.map((preset) => (
                  <Button
                    key={preset.code}
                    type="button"
                    size="sm"
                    variant={cCode === preset.code ? 'default' : 'outline'}
                    className="h-7 px-2 text-[11px] font-normal"
                    onClick={() => {
                      setCCode(preset.code);
                      setCTitle(preset.title);
                      setCBaseFee(preset.rateCard.baseFee);
                      setCPerKgFee(preset.rateCard.perKgFee);
                      setCCodPct(preset.rateCard.codFeePercent);
                      setCFreeShip(preset.rateCard.freeShipThreshold);
                      setCDaysMin(preset.rateCard.estimatedDaysMin);
                      setCDaysMax(preset.rateCard.estimatedDaysMax);
                      setCAutoComplete(preset.settings.autoCompleteOrderOnDelivered);
                    }}
                  >
                    {preset.shortLabel}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierCode')}
              </span>
              <AppInput
                value={cCode}
                onChange={(e) => setCCode(e.target.value)}
                disabled={Boolean(editingCarrier)}
                maxLength={40}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierTitle')}
              </span>
              <AppInput
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                maxLength={160}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierEnv')}
              </span>
              <AppSelect
                value={cEnv}
                onValueChange={(v) => setCEnv(v as 'sandbox' | 'production')}
                className={INPUT_CLASS}
              >
                <option value="sandbox">Sandbox</option>
                <option value="production">Production</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierFreeShip')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={cFreeShip}
                onChange={(e) => setCFreeShip(Number(e.target.value) || 0)}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierBaseFee')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={cBaseFee}
                onChange={(e) => setCBaseFee(Number(e.target.value) || 0)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierPerKg')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={cPerKgFee}
                onChange={(e) => setCPerKgFee(Number(e.target.value) || 0)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierCodPct')}
              </span>
              <AppInput
                type="number"
                min={0}
                step="0.1"
                value={cCodPct}
                onChange={(e) => setCCodPct(Number(e.target.value) || 0)}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierDaysMin')}
              </span>
              <AppInput
                type="number"
                min={1}
                value={cDaysMin}
                onChange={(e) => setCDaysMin(Number(e.target.value) || 1)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {t('shippingCarrierDaysMax')}
              </span>
              <AppInput
                type="number"
                min={1}
                value={cDaysMax}
                onChange={(e) => setCDaysMax(Number(e.target.value) || 3)}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('shippingCarrierToken')}
            </span>
            <AppPasswordInput
              value={cAccessToken}
              onChange={(e) => setCAccessToken(e.target.value)}
              placeholder={editingCarrier?.credentialsMeta.accessTokenMasked || '••••••••'}
              className={INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('shippingCarrierWebhookSecret')}
            </span>
            <AppPasswordInput
              value={cWebhookSecret}
              onChange={(e) => setCWebhookSecret(e.target.value)}
              placeholder={editingCarrier?.credentialsMeta.webhookSecretMasked || '••••••••'}
              className={INPUT_CLASS}
            />
          </label>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cActive}
                onChange={(e) => setCActive(e.target.checked)}
              />
              {t('invWarehouseActive')}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cDefault}
                onChange={(e) => setCDefault(e.target.checked)}
              />
              {t('shippingCarrierDefault')}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={cAutoComplete}
                onChange={(e) => setCAutoComplete(e.target.checked)}
              />
              {t('shippingCarrierAutoComplete')}
            </label>
          </div>
        </div>
      </ResponsiveModal>

      <ConfirmModal
        open={Boolean(deleteShipmentTarget)}
        onClose={() => setDeleteShipmentTarget(null)}
        onConfirm={() => void handleDeleteShipment()}
        title={t('shippingDeleteShipmentTitle')}
        message={t('shippingDeleteShipmentDesc')}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      <ConfirmModal
        open={Boolean(deleteCarrierTarget)}
        onClose={() => setDeleteCarrierTarget(null)}
        onConfirm={() => void handleDeleteCarrier()}
        title={t('shippingDeleteCarrierTitle')}
        message={t('shippingDeleteCarrierDesc')}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
