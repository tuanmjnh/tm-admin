'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { matchesSearch } from '@/lib/search';
import { SHIPPING_CARRIER_PRESETS } from '@/lib/shippingCarriers';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  Edit3,
  Eye,
  Filter,
  ImagePlus,
  MapPin,
  MoreHorizontal,
  Package,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Route,
  Search,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import {
  PrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/tm-ui/PrintableDocumentModal';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { ViewModeToggle } from '@/components/tm-ui/ViewModeToggle';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import type {
  DeliveryDispatchItem,
  DeliveryDispatchStatus,
  DeliveryTimeSlot,
  DeliveryTripItem,
  DeliveryTripStatus,
  MediaAssetItem,
  OrderItem,
  OrderLineAllocationItem,
  StaffItem,
} from '../types';
import { formatVnd } from '../types';

export interface InHouseDispatchPanelProps {
  orders: OrderItem[];
  staff: StaffItem[];
  showToast: (msg: string) => void;
}

type InternalSubTab = 'stops' | 'trips' | 'schedule';

interface DraftDispatchLine {
  productId: string;
  sku: string;
  variantSku: string;
  productName: string;
  spec: string;
  uom: string;
  quantity: number;
  deliveredQuantity?: number;
}

const EMPTY_LINE: DraftDispatchLine = {
  productId: '',
  sku: '',
  variantSku: '',
  productName: '',
  spec: '',
  uom: 'cái',
  quantity: 1,
};

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function InHouseDispatchPanel({ orders, staff, showToast }: InHouseDispatchPanelProps) {
  const { locale, t } = useI18n();
  const [innerTab, setInnerTab] = useState<InternalSubTab>('stops');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [dispatches, setDispatches] = useState<DeliveryDispatchItem[]>([]);
  const [trips, setTrips] = useState<DeliveryTripItem[]>([]);

  // Filters & view state for Stops
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryDispatchStatus>('all');
  const [tripFilter, setTripFilter] = useState<string>('all'); // 'all' | 'unassigned' | tripId
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  // Stop Detail & Handover Slideover
  const [detailDispatch, setDetailDispatch] = useState<DeliveryDispatchItem | null>(null);
  const [nextStatus, setNextStatus] = useState<DeliveryDispatchStatus>('delivered');
  const [handoverDeliveredQtys, setHandoverDeliveredQtys] = useState<number[]>([]);
  const [logLocation, setLogLocation] = useState('');
  const [logDescription, setLogDescription] = useState('');
  const [proofPickerOpen, setProofPickerOpen] = useState(false);
  const [savingProof, setSavingProof] = useState(false);

  // Printable handover slip
  const [printDoc, setPrintDoc] = useState<PrintableDocumentData | null>(null);

  // Delete targets
  const [deleteStopTarget, setDeleteStopTarget] = useState<DeliveryDispatchItem | null>(null);
  const [deleteTripTarget, setDeleteTripTarget] = useState<DeliveryTripItem | null>(null);

  // Create / Edit Stop Slideover
  const [stopFormOpen, setStopFormOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<DeliveryDispatchItem | null>(null);
  const [draftOrderId, setDraftOrderId] = useState('');
  const [draftOrderCode, setDraftOrderCode] = useState('');
  const [draftPackageCode, setDraftPackageCode] = useState('');
  const [draftInvestorName, setDraftInvestorName] = useState('');
  const [draftArea, setDraftArea] = useState('');
  const [draftDestinationName, setDraftDestinationName] = useState('');
  const [draftDeliveryAddress, setDraftDeliveryAddress] = useState('');
  const [draftRecipientName, setDraftRecipientName] = useState('');
  const [draftRecipientPhone, setDraftRecipientPhone] = useState('');
  const [draftInstallationNote, setDraftInstallationNote] = useState('');
  const [draftScheduledDate, setDraftScheduledDate] = useState('');
  const [draftTimeSlot, setDraftTimeSlot] = useState<DeliveryTimeSlot>('all_day');
  const [draftTripId, setDraftTripId] = useState('');
  const [draftDriverStaffId, setDraftDriverStaffId] = useState('');
  const [draftDriverName, setDraftDriverName] = useState('');
  const [draftDriverPhone, setDraftDriverPhone] = useState('');
  const [draftInstallersText, setDraftInstallersText] = useState('');
  const [draftVehicleLabel, setDraftVehicleLabel] = useState('');
  const [draftDeliveryMode, setDraftDeliveryMode] = useState<'internal' | 'hired_vehicle' | 'carrier'>('internal');
  const [draftCarrierCode, setDraftCarrierCode] = useState('ghn');
  const [draftCarrierName, setDraftCarrierName] = useState('');
  const [draftTrackingNumber, setDraftTrackingNumber] = useState('');
  const [draftShippingFee, setDraftShippingFee] = useState('0');
  const [draftFeePayer, setDraftFeePayer] = useState<'shop' | 'customer'>('shop');
  const [draftFeeNote, setDraftFeeNote] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [draftLines, setDraftLines] = useState<DraftDispatchLine[]>([{ ...EMPTY_LINE }]);
  const [orderAllocations, setOrderAllocations] = useState<OrderLineAllocationItem[]>([]);
  const [loadingAllocation, setLoadingAllocation] = useState(false);
  const [allocSearch, setAllocSearch] = useState('');
  const [allocRemainingOnly, setAllocRemainingOnly] = useState(true);
  const [allocPickMap, setAllocPickMap] = useState<Record<string, number>>({});

  // Create / Edit Trip Slideover
  const [tripFormOpen, setTripFormOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<DeliveryTripItem | null>(null);
  const [tTitle, setTTitle] = useState('');
  const [tDate, setTDate] = useState(todayIsoDate());
  const [tSlot, setTSlot] = useState<DeliveryTimeSlot>('morning');
  const [tArea, setTArea] = useState('');
  const [tDriverStaffId, setTDriverStaffId] = useState('');
  const [tDriverName, setTDriverName] = useState('');
  const [tDriverPhone, setTDriverPhone] = useState('');
  const [tInstallerStaffIds, setTInstallerStaffIds] = useState<string[]>([]);
  const [tVehicleLabel, setTVehicleLabel] = useState('');
  const [tStatus, setTStatus] = useState<DeliveryTripStatus>('planned');
  const [tNote, setTNote] = useState('');
  const [tDispatchIds, setTDispatchIds] = useState<string[]>([]);

  const activeStaff = useMemo(
    () => staff.filter((s) => s.status !== 'inactive'),
    [staff]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, tRes] = await Promise.all([
        apiFetch('/api/shipping/dispatches?limit=200'),
        apiFetch('/api/shipping/trips?limit=100'),
      ]);
      if (dRes.ok) {
        const dData = await dRes.json();
        setDispatches(Array.isArray(dData.items) ? dData.items : []);
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        setTrips(Array.isArray(tData.items) ? tData.items : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const fetchOrderAllocation = useCallback(async (orderId: string) => {
    if (!orderId) {
      setOrderAllocations([]);
      return;
    }
    setLoadingAllocation(true);
    try {
      const res = await apiFetch(
        `/api/shipping/dispatches?orderId=${encodeURIComponent(orderId)}&limit=1`
      );
      if (res.ok) {
        const data = await res.json();
        setOrderAllocations(Array.isArray(data.orderAllocation) ? data.orderAllocation : []);
      }
    } finally {
      setLoadingAllocation(false);
    }
  }, []);

  const dispatchStatusMeta: Record<DeliveryDispatchStatus, { text: string; badge: string }> = {
    unscheduled: {
      text: t('dispatchStatusUnscheduled'),
      badge: 'bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300',
    },
    scheduled: {
      text: t('dispatchStatusScheduled'),
      badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
    },
    in_transit: {
      text: t('dispatchStatusInTransit'),
      badge: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    },
    delivered: {
      text: t('dispatchStatusDelivered'),
      badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    rescheduled: {
      text: t('dispatchStatusRescheduled'),
      badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    },
    accepted: {
      text: t('dispatchStatusAccepted'),
      badge: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
    },
    cancelled: {
      text: t('dispatchStatusCancelled'),
      badge: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
    },
  };

  const tripStatusMeta: Record<DeliveryTripStatus, { text: string; badge: string }> = {
    planned: {
      text: t('dispatchTripPlanned'),
      badge: 'bg-slate-100 text-slate-700 dark:bg-white/[0.06] dark:text-slate-300',
    },
    dispatched: {
      text: t('dispatchTripDispatched'),
      badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
    },
    in_progress: {
      text: t('dispatchTripInProgress'),
      badge: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    },
    completed: {
      text: t('dispatchTripCompleted'),
      badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    cancelled: {
      text: t('dispatchTripCancelled'),
      badge: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
    },
  };

  const timeSlotLabel: Record<DeliveryTimeSlot, string> = {
    all_day: t('dispatchSlotAllDay'),
    morning: t('dispatchSlotMorning'),
    afternoon: t('dispatchSlotAfternoon'),
    evening: t('dispatchSlotEvening'),
  };

  const distinctAreas = useMemo(() => {
    const set = new Set<string>();
    for (const d of dispatches) {
      if (d.area.trim()) set.add(d.area.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [dispatches]);

  const kpis = useMemo(() => {
    const active = dispatches.filter((d) => d.status !== 'cancelled');
    const unscheduled = active.filter(
      (d) => d.status === 'unscheduled' || d.status === 'rescheduled'
    ).length;
    const inTransit = active.filter((d) => d.status === 'in_transit').length;
    const completed = active.filter(
      (d) => d.status === 'delivered' || d.status === 'accepted'
    ).length;
    return {
      total: active.length,
      unscheduled,
      inTransit,
      completed,
    };
  }, [dispatches]);

  const debouncedSearch = useDebouncedValue(search, 300);

  const filteredDispatches = useMemo(() => {
    return dispatches.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (tripFilter === 'unassigned' && item.tripId) return false;
      if (tripFilter !== 'all' && tripFilter !== 'unassigned' && item.tripId !== tripFilter) {
        return false;
      }
      if (areaFilter !== 'all' && item.area.trim() !== areaFilter) return false;
      return matchesSearch(
        debouncedSearch,
        item.dispatchCode,
        item.orderCode,
        item.packageCode,
        item.investorName,
        item.destinationName,
        item.area,
        item.recipientName,
        item.recipientPhone,
        item.driverName,
        item.tripCode,
        item.carrierName,
        item.trackingNumber,
        item.feeNote,
        ...item.items.map((l) => l.productName)
      );
    });
  }, [dispatches, debouncedSearch, statusFilter, tripFilter, areaFilter]);

  const scheduleGroups = useMemo(() => {
    const map = new Map<
      string,
      { date: string; trips: DeliveryTripItem[]; stops: DeliveryDispatchItem[] }
    >();
    const ensure = (dateKey: string) => {
      let bucket = map.get(dateKey);
      if (!bucket) {
        bucket = { date: dateKey, trips: [], stops: [] };
        map.set(dateKey, bucket);
      }
      return bucket;
    };

    for (const tr of trips) {
      if (tr.status === 'cancelled') continue;
      ensure(tr.scheduledDate || '').trips.push(tr);
    }
    for (const d of dispatches) {
      if (d.status === 'cancelled') continue;
      ensure(d.scheduledDate || '').stops.push(d);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return a.date.localeCompare(b.date);
    });
  }, [trips, dispatches]);

  const buildHandoverPrintDoc = (item: DeliveryDispatchItem): PrintableDocumentData => {
    const metaLines: string[] = [];
    if (item.packageCode) metaLines.push(`${t('dispatchFieldPackageCode')}: ${item.packageCode}`);
    if (item.investorName) metaLines.push(`${t('dispatchFieldInvestor')}: ${item.investorName}`);
    if (item.area) metaLines.push(`${t('dispatchFieldArea')}: ${item.area}`);
    if (item.deliveryAddress) {
      metaLines.push(`${t('dispatchFieldAddress')}: ${item.deliveryAddress}`);
    }
    if (item.installationNote) {
      metaLines.push(`${t('dispatchFieldInstallNote')}: ${item.installationNote}`);
    }
    if (item.driverName || item.vehicleLabel) {
      const crewParts = [
        item.driverName ? `${item.driverName}${item.driverPhone ? ` (${item.driverPhone})` : ''}` : '',
        item.installerNames.length > 0 ? item.installerNames.join(', ') : '',
        item.vehicleLabel,
      ].filter(Boolean);
      metaLines.push(`${t('dispatchColScheduleCrew')}: ${crewParts.join(' · ')}`);
    }
    if (item.note) metaLines.push(item.note);

    return {
      kind: 'delivery_handover',
      code: item.dispatchCode,
      title: item.destinationName,
      issuedAt: item.scheduledDate || item.createdAt,
      statusText: dispatchStatusMeta[item.status].text,
      channelText: [item.orderCode, item.tripCode].filter(Boolean).join(' / ') || undefined,
      customerName: `${item.destinationName}${item.recipientName ? ` — ${item.recipientName}` : ''}`,
      customerPhone: item.recipientPhone || undefined,
      items: item.items.map((line) => ({
        sku: [line.variantSku || line.sku, !line.variantSku && !line.sku ? line.uom : '']
          .filter(Boolean)
          .join(' ') || undefined,
        productName: line.spec ? `${line.productName} (${line.spec})` : line.productName,
        quantity: line.quantity,
        unitPrice: 0,
        lineTotal: 0,
      })),
      subtotal: 0,
      total: 0,
      hideMoneyColumns: true,
      note: metaLines.join('\n'),
    };
  };

  const buildTripManifestPrintDoc = (
    trip: DeliveryTripItem,
    tripStops: DeliveryDispatchItem[]
  ): PrintableDocumentData => {
    const manifestItems = tripStops.flatMap((st, idx) =>
      st.items.map((line) => ({
        sku: `#${idx + 1} ${st.dispatchCode}${line.variantSku || line.sku ? ` · ${line.variantSku || line.sku}` : ''}`,
        productName: `${st.destinationName}${st.recipientPhone ? ` (${st.recipientPhone})` : ''} — ${line.productName}${line.spec ? ` [${line.spec}]` : ''}`,
        quantity: line.quantity,
        unitPrice: 0,
        lineTotal: 0,
      }))
    );

    const stopSummaryLines = tripStops.map(
      (st, idx) =>
        `${idx + 1}. ${st.dispatchCode} · ${st.destinationName}${st.deliveryAddress ? ` (${st.deliveryAddress})` : ''} [${dispatchStatusMeta[st.status].text}]`
    );
    const metaLines: string[] = [
      `${t('dispatchTripStopsCount')}: ${tripStops.length} (${trip.totalUnits} ${t('dispatchUnitsLabel')})`,
      trip.installerNames.length > 0
        ? `${t('dispatchFieldInstallers')}: ${trip.installerNames.join(', ')}`
        : '',
      ...stopSummaryLines,
      trip.note,
    ].filter(Boolean);

    return {
      kind: 'delivery_handover',
      code: trip.tripCode,
      title: `${t('dispatchTripManifestHeading')} — ${trip.title}`,
      issuedAt: trip.scheduledDate,
      statusText: tripStatusMeta[trip.status].text,
      channelText: [timeSlotLabel[trip.timeSlot], trip.area].filter(Boolean).join(' · ') || undefined,
      customerName: [trip.driverName, trip.vehicleLabel].filter(Boolean).join(' · ') || trip.title,
      customerPhone: trip.driverPhone || undefined,
      items:
        manifestItems.length > 0
          ? manifestItems
          : [
              {
                sku: trip.tripCode,
                productName: trip.title,
                quantity: trip.totalUnits || 0,
                unitPrice: 0,
                lineTotal: 0,
              },
            ],
      subtotal: 0,
      total: 0,
      hideMoneyColumns: true,
      note: metaLines.join('\n'),
    };
  };

  const openCreateStop = () => {
    setEditingStop(null);
    setDraftOrderId('');
    setDraftOrderCode('');
    setDraftPackageCode('');
    setDraftInvestorName('');
    setDraftArea('');
    setDraftDestinationName('');
    setDraftDeliveryAddress('');
    setDraftRecipientName('');
    setDraftRecipientPhone('');
    setDraftInstallationNote('');
    setDraftScheduledDate('');
    setDraftTimeSlot('all_day');
    setDraftTripId('');
    setDraftDriverStaffId('');
    setDraftDriverName('');
    setDraftDriverPhone('');
    setDraftInstallersText('');
    setDraftVehicleLabel('');
    setDraftDeliveryMode('internal');
    setDraftCarrierCode('ghn');
    setDraftCarrierName('');
    setDraftTrackingNumber('');
    setDraftShippingFee('0');
    setDraftFeePayer('shop');
    setDraftFeeNote('');
    setDraftNote('');
    setDraftLines([{ ...EMPTY_LINE }]);
    setOrderAllocations([]);
    setAllocSearch('');
    setAllocRemainingOnly(true);
    setAllocPickMap({});
    setStopFormOpen(true);
  };

  const openEditStop = (item: DeliveryDispatchItem) => {
    setEditingStop(item);
    setDraftOrderId(item.orderId);
    setDraftOrderCode(item.orderCode);
    setDraftPackageCode(item.packageCode);
    setDraftInvestorName(item.investorName);
    setDraftArea(item.area);
    setDraftDestinationName(item.destinationName);
    setDraftDeliveryAddress(item.deliveryAddress);
    setDraftRecipientName(item.recipientName);
    setDraftRecipientPhone(item.recipientPhone);
    setDraftInstallationNote(item.installationNote);
    setDraftScheduledDate(item.scheduledDate);
    setDraftTimeSlot(item.timeSlot);
    setDraftTripId(item.tripId);
    setDraftDriverStaffId(item.driverStaffId);
    setDraftDriverName(item.driverName);
    setDraftDriverPhone(item.driverPhone);
    setDraftInstallersText(item.installerNames.join(', '));
    setDraftVehicleLabel(item.vehicleLabel);
    setDraftDeliveryMode(item.deliveryMode ?? 'internal');
    setDraftCarrierCode(item.carrierCode && item.carrierCode !== 'internal' ? item.carrierCode : 'ghn');
    setDraftCarrierName(item.carrierName ?? '');
    setDraftTrackingNumber(item.trackingNumber ?? '');
    setDraftShippingFee(String(item.shippingFee ?? 0));
    setDraftFeePayer(item.feePayer ?? 'shop');
    setDraftFeeNote(item.feeNote ?? '');
    setDraftNote(item.note);
    setDraftLines(
      item.items.length > 0
        ? item.items.map((l) => ({
            productId: l.productId,
            sku: l.sku,
            variantSku: l.variantSku ?? '',
            productName: l.productName,
            spec: l.spec,
            uom: l.uom || 'cái',
            quantity: l.quantity,
            deliveredQuantity: l.deliveredQuantity ?? 0,
          }))
        : [{ ...EMPTY_LINE }]
    );
    setAllocSearch('');
    setAllocRemainingOnly(true);
    setAllocPickMap({});
    if (item.orderId) {
      void fetchOrderAllocation(item.orderId);
    } else {
      setOrderAllocations([]);
    }
    setStopFormOpen(true);
  };

  const handleSelectOrderForStop = (orderId: string) => {
    setDraftOrderId(orderId);
    const found = orders.find((o) => o.id === orderId);
    if (!found) {
      setDraftOrderCode('');
      setOrderAllocations([]);
      return;
    }
    setDraftOrderCode(found.orderCode);
    if (!draftInvestorName.trim()) setDraftInvestorName(found.customerName);
    if (!draftRecipientName.trim()) setDraftRecipientName(found.customerName);
    if (!draftRecipientPhone.trim()) setDraftRecipientPhone(found.customerPhone);
    void fetchOrderAllocation(orderId);
  };

  const handleFillRemainingFromAllocation = () => {
    const remaining = orderAllocations.filter((a) => a.remainingQty > 0);
    if (remaining.length === 0) return;
    setDraftLines(
      remaining.map((a) => ({
        productId: a.productId,
        sku: a.sku,
        variantSku: a.variantSku ?? '',
        productName: a.productName,
        spec: '',
        uom: 'cái',
        quantity: a.remainingQty,
      }))
    );
    setAllocPickMap({});
  };

  const handleApplyPickedAllocation = () => {
    const pickedEntries = orderAllocations
      .filter((a) => (allocPickMap[a.key] ?? 0) > 0)
      .map((a) => ({
        productId: a.productId,
        sku: a.sku,
        variantSku: a.variantSku ?? '',
        productName: a.productName,
        spec: '',
        uom: 'cái',
        quantity: Math.min(Math.max(1, Math.round(allocPickMap[a.key])), Math.max(1, a.remainingQty)),
      }));
    if (pickedEntries.length === 0) return;
    setDraftLines((prev) => {
      const existingMeaningful = prev.filter((l) => l.productName.trim().length > 0);
      if (existingMeaningful.length === 0) return pickedEntries;
      const merged = [...existingMeaningful];
      for (const nextLine of pickedEntries) {
        const matchIdx = merged.findIndex(
          (row) =>
            row.productId === nextLine.productId &&
            row.sku === nextLine.sku &&
            (row.variantSku || '') === (nextLine.variantSku || '')
        );
        if (matchIdx >= 0) {
          merged[matchIdx] = { ...merged[matchIdx], quantity: nextLine.quantity };
        } else {
          merged.push(nextLine);
        }
      }
      return merged;
    });
    setAllocPickMap({});
  };

  const handleSelectDriverForStop = (staffId: string) => {
    setDraftDriverStaffId(staffId);
    const found = staff.find((s) => s.id === staffId);
    if (found) {
      setDraftDriverName(found.fullName);
      setDraftDriverPhone(found.phone);
    }
  };

  const handleSelectTripForStop = (tripId: string) => {
    setDraftTripId(tripId);
    const found = trips.find((tr) => tr.id === tripId);
    if (found) {
      if (!draftScheduledDate && found.scheduledDate) setDraftScheduledDate(found.scheduledDate);
      if (found.timeSlot) setDraftTimeSlot(found.timeSlot);
      if (!draftArea.trim() && found.area) setDraftArea(found.area);
      if (!draftDriverStaffId && found.driverStaffId) setDraftDriverStaffId(found.driverStaffId);
      if (!draftDriverName.trim() && found.driverName) setDraftDriverName(found.driverName);
      if (!draftDriverPhone.trim() && found.driverPhone) setDraftDriverPhone(found.driverPhone);
      if (!draftVehicleLabel.trim() && found.vehicleLabel) setDraftVehicleLabel(found.vehicleLabel);
    }
  };

  const handleSaveStop = async () => {
    if (!draftDestinationName.trim()) {
      showToast(t('dispatchValidationDestRequired'));
      return;
    }
    const cleanItems = draftLines
      .map((l) => ({
        productId: l.productId.trim(),
        sku: l.sku.trim(),
        variantSku: (l.variantSku || '').trim(),
        productName: l.productName.trim(),
        spec: l.spec.trim(),
        uom: l.uom.trim(),
        quantity: Math.max(1, Math.round(Number(l.quantity) || 0)),
        ...(typeof l.deliveredQuantity === 'number' && l.deliveredQuantity > 0
          ? { deliveredQuantity: Math.min(Math.max(1, Math.round(Number(l.quantity) || 0)), l.deliveredQuantity) }
          : {}),
      }))
      .filter((l) => l.productName.length > 0 && l.quantity > 0);

    if (cleanItems.length === 0) {
      showToast(t('dispatchValidationItemsRequired'));
      return;
    }

    const installerNames = draftInstallersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const payload = {
        orderId: draftOrderId,
        orderCode: draftOrderCode.trim().toUpperCase(),
        packageCode: draftPackageCode.trim(),
        investorName: draftInvestorName.trim(),
        tripId: draftTripId,
        area: draftArea.trim(),
        destinationName: draftDestinationName.trim(),
        deliveryAddress: draftDeliveryAddress.trim(),
        recipientName: draftRecipientName.trim(),
        recipientPhone: draftRecipientPhone.trim(),
        installationNote: draftInstallationNote.trim(),
        items: cleanItems,
        scheduledDate: draftScheduledDate.trim(),
        timeSlot: draftTimeSlot,
        driverStaffId: draftDriverStaffId,
        driverName: draftDriverName.trim(),
        driverPhone: draftDriverPhone.trim(),
        installerNames,
        vehicleLabel: draftVehicleLabel.trim(),
        deliveryMode: draftDeliveryMode,
        carrierCode: draftDeliveryMode === 'carrier' ? draftCarrierCode : 'internal',
        carrierName:
          draftDeliveryMode === 'carrier'
            ? draftCarrierName.trim() ||
              SHIPPING_CARRIER_PRESETS.find((c) => c.code === draftCarrierCode)?.shortLabel ||
              draftCarrierCode.toUpperCase()
            : draftDeliveryMode === 'hired_vehicle'
              ? t('dispatchModeHired')
              : t('dispatchModeInternal'),
        trackingNumber: draftDeliveryMode === 'carrier' ? draftTrackingNumber.trim() : '',
        shippingFee: Math.max(0, Math.round(Number(draftShippingFee) || 0)),
        feePayer: draftFeePayer,
        feeNote: draftFeeNote.trim(),
        note: draftNote.trim(),
      };

      const url = editingStop
        ? `/api/shipping/dispatches/${editingStop.id}`
        : '/api/shipping/dispatches';
      const method = editingStop ? 'PATCH' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || t('errorGeneric'));
        return;
      }

      setStopFormOpen(false);
      showToast(t('dispatchToastSavedStop'));
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateDispatchStatus = async () => {
    if (!detailDispatch) return;
    setSaving(true);
    try {
      const isCompleting = nextStatus === 'delivered' || nextStatus === 'accepted';
      const bodyPayload: Record<string, unknown> = {
        status: nextStatus,
        logLocation: logLocation.trim(),
        logDescription: logDescription.trim(),
      };
      if (isCompleting && detailDispatch.items.length > 0) {
        bodyPayload.items = detailDispatch.items.map((line, idx) => ({
          productId: line.productId,
          sku: line.sku,
          variantSku: line.variantSku ?? '',
          productName: line.productName,
          spec: line.spec,
          uom: line.uom,
          quantity: line.quantity,
          deliveredQuantity: Math.min(
            line.quantity,
            Math.max(0, Math.round(handoverDeliveredQtys[idx] ?? line.quantity))
          ),
        }));
      }

      const res = await apiFetch(`/api/shipping/dispatches/${detailDispatch.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || t('errorGeneric'));
        return;
      }
      if (data.item) {
        const updatedItem = data.item as DeliveryDispatchItem;
        setDetailDispatch(updatedItem);
        setHandoverDeliveredQtys(
          updatedItem.items.map((l) =>
            (l.deliveredQuantity ?? 0) > 0 ? l.deliveredQuantity : l.quantity
          )
        );
        setDispatches((prev) => prev.map((d) => (d.id === updatedItem.id ? updatedItem : d)));
      }
      setLogLocation('');
      setLogDescription('');
      showToast(
        data.orderAutoCompleted
          ? t('dispatchOrderAutoCompletedToast')
          : t('dispatchToastStatusUpdated')
      );
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProofImages = async (nextImages: string[]) => {
    if (!detailDispatch) return;
    setSavingProof(true);
    try {
      const res = await apiFetch(`/api/shipping/dispatches/${detailDispatch.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proofImages: nextImages }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || t('errorGeneric'));
        return;
      }
      if (data.item) {
        setDetailDispatch(data.item);
        setDispatches((prev) => prev.map((d) => (d.id === data.item.id ? data.item : d)));
      }
      showToast(t('dispatchToastSavedStop'));
    } finally {
      setSavingProof(false);
    }
  };

  const handlePickProofMedia = (assets: MediaAssetItem[]) => {
    if (!detailDispatch || assets.length === 0) return;
    const urls = assets.map((a) => a.url).filter(Boolean);
    const merged = Array.from(new Set([...detailDispatch.proofImages, ...urls])).slice(0, 12);
    void handleSaveProofImages(merged);
  };

  const handleConfirmDeleteStop = async () => {
    if (!deleteStopTarget) return;
    const res = await apiFetch(`/api/shipping/dispatches/${deleteStopTarget.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      if (detailDispatch?.id === deleteStopTarget.id) setDetailDispatch(null);
      setDeleteStopTarget(null);
      showToast(t('dispatchToastDeletedStop'));
      await loadData();
    }
  };

  // --- Trips handlers ---
  const openCreateTrip = () => {
    setEditingTrip(null);
    setTTitle('');
    setTDate(todayIsoDate());
    setTSlot('morning');
    setTArea('');
    setTDriverStaffId('');
    setTDriverName('');
    setTDriverPhone('');
    setTInstallerStaffIds([]);
    setTVehicleLabel('');
    setTStatus('planned');
    setTNote('');
    setTDispatchIds([]);
    setTripFormOpen(true);
  };

  const openEditTrip = (trip: DeliveryTripItem) => {
    setEditingTrip(trip);
    setTTitle(trip.title);
    setTDate(trip.scheduledDate || todayIsoDate());
    setTSlot(trip.timeSlot);
    setTArea(trip.area);
    setTDriverStaffId(trip.driverStaffId);
    setTDriverName(trip.driverName);
    setTDriverPhone(trip.driverPhone);
    setTInstallerStaffIds(trip.installerStaffIds);
    setTVehicleLabel(trip.vehicleLabel);
    setTStatus(trip.status);
    setTNote(trip.note);
    setTDispatchIds(
      dispatches.filter((d) => d.tripId === trip.id).map((d) => d.id)
    );
    setTripFormOpen(true);
  };

  const handleSelectDriverForTrip = (staffId: string) => {
    setTDriverStaffId(staffId);
    const found = staff.find((s) => s.id === staffId);
    if (found) {
      setTDriverName(found.fullName);
      setTDriverPhone(found.phone);
    }
  };

  const toggleInstallerStaff = (staffId: string) => {
    setTInstallerStaffIds((prev) =>
      prev.includes(staffId) ? prev.filter((id) => id !== staffId) : [...prev, staffId]
    );
  };

  const toggleTripDispatch = (dispatchId: string) => {
    setTDispatchIds((prev) =>
      prev.includes(dispatchId) ? prev.filter((id) => id !== dispatchId) : [...prev, dispatchId]
    );
  };

  const availableStopsForTrip = useMemo(() => {
    return dispatches.filter(
      (d) =>
        d.status !== 'cancelled' &&
        (!d.tripId || (editingTrip && d.tripId === editingTrip.id))
    );
  }, [dispatches, editingTrip]);

  const handleSaveTrip = async () => {
    if (!tTitle.trim() || !tDate.trim()) {
      showToast(t('dispatchValidationTripRequired'));
      return;
    }
    const installerNames = activeStaff
      .filter((s) => tInstallerStaffIds.includes(s.id))
      .map((s) => s.fullName);

    setSaving(true);
    try {
      const payload = {
        title: tTitle.trim(),
        scheduledDate: tDate.trim(),
        timeSlot: tSlot,
        area: tArea.trim(),
        driverStaffId: tDriverStaffId,
        driverName: tDriverName.trim(),
        driverPhone: tDriverPhone.trim(),
        installerStaffIds: tInstallerStaffIds,
        installerNames,
        vehicleLabel: tVehicleLabel.trim(),
        status: tStatus,
        note: tNote.trim(),
        dispatchIds: tDispatchIds,
        syncStopsToTrip: true,
      };
      const url = editingTrip
        ? `/api/shipping/trips/${editingTrip.id}`
        : '/api/shipping/trips';
      const method = editingTrip ? 'PATCH' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || t('errorGeneric'));
        return;
      }
      setTripFormOpen(false);
      showToast(t('dispatchToastSavedTrip'));
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleQuickTripStatus = async (trip: DeliveryTripItem, status: DeliveryTripStatus) => {
    const res = await apiFetch(`/api/shipping/trips/${trip.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(t('dispatchToastSavedTrip'));
      await loadData();
    }
  };

  const handleQuickStopStatus = async (
    item: DeliveryDispatchItem,
    targetStatus: DeliveryDispatchStatus
  ) => {
    const res = await apiFetch(`/api/shipping/dispatches/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: targetStatus,
        logLocation: item.destinationName || item.area || '',
        logDescription: '',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || t('errorGeneric'));
      return;
    }
    if (data.item) {
      setDispatches((prev) => prev.map((d) => (d.id === data.item.id ? data.item : d)));
    }
    showToast(t('dispatchToastStatusUpdated'));
    await loadData();
  };

  const handleConfirmDeleteTrip = async () => {
    if (!deleteTripTarget) return;
    const res = await apiFetch(`/api/shipping/trips/${deleteTripTarget.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setDeleteTripTarget(null);
      showToast(t('dispatchToastDeletedTrip'));
      await loadData();
    }
  };

  const openInspectStop = (item: DeliveryDispatchItem) => {
    setDetailDispatch(item);
    setNextStatus(item.status === 'scheduled' ? 'in_transit' : 'delivered');
    setHandoverDeliveredQtys(
      item.items.map((l) => ((l.deliveredQuantity ?? 0) > 0 ? l.deliveredQuantity : l.quantity))
    );
    setLogLocation(item.destinationName || item.area || '');
    setLogDescription('');
  };

  const stopColumns: GridColumn<DeliveryDispatchItem>[] = [
    {
      key: 'dispatchCode',
      label: t('dispatchColCode'),
      render: (item) => (
        <div className="min-w-0">
          <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.dispatchCode}
          </div>
          <div className="truncate font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
            {item.tripCode || t('dispatchNoTrip')}
          </div>
        </div>
      ),
    },
    {
      key: 'orderCode',
      label: t('dispatchColOrderPkg'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-mono text-xs text-slate-900 dark:text-slate-100">
            {item.orderCode || item.packageCode || '—'}
          </div>
          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {item.investorName || (item.orderCode && item.packageCode ? item.packageCode : '—')}
          </div>
        </div>
      ),
    },
    {
      key: 'destinationName',
      label: t('dispatchColDestination'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.destinationName}
          </div>
          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {[item.area, item.recipientName, item.recipientPhone].filter(Boolean).join(' · ') || '—'}
          </div>
        </div>
      ),
    },
    {
      key: 'items',
      label: t('dispatchColItems'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate text-xs text-slate-800 dark:text-slate-200">
            {item.items[0]?.productName || '—'}
            {item.items.length > 1 ? ` (+${item.items.length - 1})` : ''}
          </div>
          <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {item.totalQuantity} {t('dispatchUnitsLabel')}
          </div>
        </div>
      ),
    },
    {
      key: 'scheduledDate',
      label: t('dispatchColScheduleCrew'),
      render: (item) => (
        <div className="min-w-0">
          <div className="font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
            {item.scheduledDate
              ? `${item.scheduledDate} · ${timeSlotLabel[item.timeSlot]}`
              : t('dispatchUnscheduledBucket')}
          </div>
          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {[
              item.deliveryMode === 'carrier'
                ? item.carrierName || item.carrierCode?.toUpperCase()
                : item.deliveryMode === 'hired_vehicle'
                  ? t('dispatchModeHired')
                  : t('dispatchModeInternal'),
              (item.shippingFee ?? 0) > 0
                ? formatVnd(item.shippingFee ?? 0, locale)
                : t('dispatchFreeLabel'),
              item.driverName || item.trackingNumber || item.vehicleLabel,
            ]
              .filter(Boolean)
              .join(' · ') || '—'}
          </div>
          {item.feeNote && (
            <div className="truncate text-[10px] text-slate-400 dark:text-slate-500">
              {item.feeNote}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: t('colStatus'),
      render: (item) => (
        <span
          className={cn(
            'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium',
            dispatchStatusMeta[item.status].badge
          )}
        >
          {dispatchStatusMeta[item.status].text}
        </span>
      ),
    },
  ];

  const statusFilterActions: PageAction[] = [
    { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
    ...(Object.keys(dispatchStatusMeta) as DeliveryDispatchStatus[]).map((st) => ({
      id: st,
      label: dispatchStatusMeta[st].text,
      onSelect: () => setStatusFilter(st),
    })),
  ];

  const tripFilterActions: PageAction[] = [
    { id: 'all', label: t('dispatchFilterAllTrips'), onSelect: () => setTripFilter('all') },
    {
      id: 'unassigned',
      label: t('dispatchFilterUnassigned'),
      onSelect: () => setTripFilter('unassigned'),
    },
    ...trips.map((tr) => ({
      id: tr.id,
      label: `${tr.tripCode} — ${tr.title}`,
      onSelect: () => setTripFilter(tr.id),
    })),
  ];

  const areaFilterActions: PageAction[] = [
    { id: 'all', label: t('dispatchFilterAllAreas'), onSelect: () => setAreaFilter('all') },
    ...distinctAreas.map((a) => ({
      id: a,
      label: a,
      onSelect: () => setAreaFilter(a),
    })),
  ];

  return (
    <div className="space-y-4">
      {/* KPI Bento Strip */}
      <BentoGrid>
        <BentoCard span={3} spanSm={3} blur>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('dispatchKpiTotalStops')}</p>
          <p className="mt-1 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
            {kpis.total}
          </p>
        </BentoCard>
        <BentoCard span={3} spanSm={3} blur>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('dispatchKpiUnscheduled')}
          </p>
          <p className="mt-1 font-mono text-xl font-medium tabular-nums text-amber-600 dark:text-amber-400">
            {kpis.unscheduled}
          </p>
        </BentoCard>
        <BentoCard span={3} spanSm={3} blur>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('dispatchKpiInTransit')}</p>
          <p className="mt-1 font-mono text-xl font-medium tabular-nums text-sky-600 dark:text-sky-400">
            {kpis.inTransit}
          </p>
        </BentoCard>
        <BentoCard span={3} spanSm={3} blur>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('dispatchKpiCompleted')}</p>
          <p className="mt-1 font-mono text-xl font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
            {kpis.completed}
          </p>
        </BentoCard>
      </BentoGrid>

      {/* Sub-navigation + primary actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'stops', label: t('dispatchSubTabStops'), icon: MapPin },
              { key: 'trips', label: t('dispatchSubTabTrips'), icon: Route },
              { key: 'schedule', label: t('dispatchSubTabSchedule'), icon: Calendar },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = innerTab === item.key;
            return (
              <Button
                key={item.key}
                type="button"
                size="sm"
                variant={active ? 'secondary' : 'ghost'}
                onClick={() => setInnerTab(item.key)}
                className="gap-1.5"
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={() => void loadData()}>
            <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', loading && 'animate-spin')} />
            {t('actionRefresh')}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={openCreateTrip}>
            <Route className="mr-1.5 h-3.5 w-3.5" />
            {t('dispatchCreateTrip')}
          </Button>
          <Button type="button" size="sm" onClick={openCreateStop}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            {t('dispatchCreateStop')}
          </Button>
        </div>
      </div>

      {/* INNER TAB 1: STOPS */}
      {innerTab === 'stops' && (
        <div className="space-y-3">
          {/* Toolbar: Search left, Filters + ViewMode right */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <AppInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchPlaceholder')}
              startAdornment={<Search className="h-3.5 w-3.5" />}
              wrapperClassName="min-w-[220px] flex-1 sm:max-w-sm"
              className="h-8 w-full text-xs"
            />

            <div className="flex flex-wrap items-center gap-1.5">
              <DropdownMenu
                actions={statusFilterActions}
                align="right"
                sheetTitle={t('colStatus')}
                widthClass="w-48"
                trigger={({ toggle }) => (
                  <Button type="button" size="sm" variant="outline" onClick={toggle} className="gap-1.5">
                    <Filter className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {statusFilter === 'all'
                        ? t('colStatus')
                        : dispatchStatusMeta[statusFilter].text}
                    </span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                )}
              />

              <DropdownMenu
                actions={tripFilterActions}
                align="right"
                sheetTitle={t('dispatchSubTabTrips')}
                widthClass="w-56"
                trigger={({ toggle }) => (
                  <Button type="button" size="sm" variant="outline" onClick={toggle} className="gap-1.5">
                    <Route className="h-3.5 w-3.5 text-slate-400" />
                    <span className="max-w-[140px] truncate">
                      {tripFilter === 'all'
                        ? t('dispatchFilterAllTrips')
                        : tripFilter === 'unassigned'
                          ? t('dispatchFilterUnassigned')
                          : trips.find((tr) => tr.id === tripFilter)?.tripCode ?? tripFilter}
                    </span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                )}
              />

              {distinctAreas.length > 0 && (
                <DropdownMenu
                  actions={areaFilterActions}
                  align="right"
                  sheetTitle={t('dispatchFieldArea')}
                  widthClass="w-52"
                  trigger={({ toggle }) => (
                    <Button type="button" size="sm" variant="outline" onClick={toggle} className="gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span className="max-w-[120px] truncate">
                        {areaFilter === 'all' ? t('dispatchFilterAllAreas') : areaFilter}
                      </span>
                      <ChevronDown className="h-3 w-3 opacity-60" />
                    </Button>
                  )}
                />
              )}

              <ViewModeToggle
                value={viewMode}
                onChange={setViewMode}
                labels={{ list: t('viewList'), grid: t('viewGrid') }}
              />
            </div>
          </div>

          <GridList
            items={filteredDispatches}
            columns={stopColumns}
            viewMode={viewMode}
            loading={loading}
            emptyDescription={t('dispatchEmptyStops')}
            onRowClick={openInspectStop}
            rowActions={(item) => {
              const acts: PageAction[] = [
                {
                  id: 'inspect',
                  label: t('dispatchActionView'),
                  icon: Eye,
                  onSelect: () => openInspectStop(item),
                },
              ];
              if (
                item.status === 'unscheduled' ||
                item.status === 'scheduled' ||
                item.status === 'rescheduled'
              ) {
                acts.push({
                  id: 'quick-transit',
                  label: t('dispatchQuickStartStop'),
                  icon: Play,
                  onSelect: () => void handleQuickStopStatus(item, 'in_transit'),
                });
              }
              if (
                item.status === 'scheduled' ||
                item.status === 'in_transit' ||
                item.status === 'rescheduled'
              ) {
                acts.push({
                  id: 'quick-delivered',
                  label: t('dispatchQuickDeliverStop'),
                  icon: CheckCircle2,
                  onSelect: () => void handleQuickStopStatus(item, 'delivered'),
                });
              }
              acts.push(
                {
                  id: 'print',
                  label: t('dispatchActionPrint'),
                  icon: Printer,
                  onSelect: () => setPrintDoc(buildHandoverPrintDoc(item)),
                },
                {
                  id: 'edit',
                  label: t('dispatchActionEdit'),
                  icon: Edit3,
                  onSelect: () => openEditStop(item),
                },
                {
                  id: 'delete',
                  label: t('dispatchActionDelete'),
                  icon: Trash2,
                  tone: 'danger',
                  onSelect: () => setDeleteStopTarget(item),
                }
              );
              return acts;
            }}
            renderCard={(item, actionsMenu) => (
              <article className="glass-panel flex h-full flex-col justify-between p-4">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openInspectStop(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                        {item.dispatchCode}
                      </span>
                      {item.tripCode && (
                        <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                          · {item.tripCode}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                      {item.destinationName}
                    </h3>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {[item.area, item.recipientName, item.recipientPhone]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </button>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>

                <div className="mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {item.items[0]?.productName || '—'}
                      {item.items.length > 1 ? ` (+${item.items.length - 1})` : ''}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums">
                      {item.totalQuantity} {t('dispatchUnitsLabel')}
                    </span>
                  </div>
                  {item.scheduledDate && (
                    <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {item.scheduledDate} · {timeSlotLabel[item.timeSlot]}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium',
                      dispatchStatusMeta[item.status].badge
                    )}
                  >
                    {dispatchStatusMeta[item.status].text}
                  </span>
                  <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {[
                      item.deliveryMode === 'carrier'
                        ? item.carrierName || item.carrierCode?.toUpperCase()
                        : item.deliveryMode === 'hired_vehicle'
                          ? t('dispatchModeHired')
                          : item.driverName || t('dispatchModeInternal'),
                      (item.shippingFee ?? 0) > 0
                        ? formatVnd(item.shippingFee ?? 0, locale)
                        : '0đ',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
              </article>
            )}
          />

          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {filteredDispatches.length} / {dispatches.length} {t('recordsCount')}
            </span>
          </div>
        </div>
      )}

      {/* INNER TAB 2: TRIPS */}
      {innerTab === 'trips' && (
        <div className="space-y-3">
          {trips.length === 0 ? (
            <BentoCard>
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('dispatchEmptyTrips')}
              </div>
            </BentoCard>
          ) : (
            <BentoGrid>
              {trips.map((trip) => {
                const pct =
                  trip.stopCount > 0
                    ? Math.round((trip.completedStopCount / trip.stopCount) * 100)
                    : 0;
                const tripStops = dispatches.filter((d) => d.tripId === trip.id);
                return (
                  <BentoCard key={trip.id} span={6} spanSm={12} bodyClassName="flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">
                              {trip.tripCode}
                            </span>
                            <span
                              className={cn(
                                'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium',
                                tripStatusMeta[trip.status].badge
                              )}
                            >
                              {tripStatusMeta[trip.status].text}
                            </span>
                          </div>
                          <h3 className="mt-1 text-xs font-medium text-slate-900 dark:text-slate-100">
                            {trip.title}
                          </h3>
                        </div>

                        <DropdownMenu
                          align="right"
                          sheetTitle={trip.tripCode}
                          trigger={({ toggle }) => (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={toggle}
                              aria-label={t('settingsActionsLabel')}
                              className="h-7 w-7 p-0"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          )}
                          actions={[
                            {
                              id: 'print-trip',
                              label: t('dispatchPrintTripManifestBtn'),
                              icon: Printer,
                              onSelect: () =>
                                setPrintDoc(buildTripManifestPrintDoc(trip, tripStops)),
                            },
                            {
                              id: 'edit-trip',
                              label: t('actionEdit'),
                              icon: Edit3,
                              onSelect: () => openEditTrip(trip),
                            },
                            {
                              id: 'delete-trip',
                              label: t('deleteConfirmBtn'),
                              icon: Trash2,
                              tone: 'danger',
                              onSelect: () => setDeleteTripTarget(trip),
                            },
                          ]}
                        />
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="font-mono tabular-nums">
                            {trip.scheduledDate} · {timeSlotLabel[trip.timeSlot]}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{trip.area || '—'}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">
                            {[trip.driverName, trip.vehicleLabel].filter(Boolean).join(' · ') || '—'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">
                            {trip.installerNames.length > 0 ? trip.installerNames.join(', ') : '—'}
                          </span>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {trip.completedStopCount}/{trip.stopCount} {t('dispatchStopsUnit')} ·{' '}
                            {trip.totalUnits} {t('dispatchUnitsLabel')}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">{pct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {tripStops.length > 0 && (
                        <div className="mt-3 space-y-1 border-t border-[var(--tm-hairline)] pt-2.5">
                          {tripStops.slice(0, 4).map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => openInspectStop(st)}
                              className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] transition-colors hover:bg-slate-100/80 dark:hover:bg-white/[0.05]"
                            >
                              <span className="truncate text-slate-700 dark:text-slate-200">
                                <span className="font-mono text-slate-400">{st.dispatchCode}</span>{' '}
                                {st.destinationName}
                              </span>
                              <span
                                className={cn(
                                  'shrink-0 rounded px-1.5 py-0.5 text-[10px]',
                                  dispatchStatusMeta[st.status].badge
                                )}
                              >
                                {dispatchStatusMeta[st.status].text}
                              </span>
                            </button>
                          ))}
                          {tripStops.length > 4 && (
                            <p className="px-2 text-[11px] text-slate-400">
                              +{tripStops.length - 4} {t('dispatchStopsUnit')}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-[var(--tm-hairline)] pt-2.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPrintDoc(buildTripManifestPrintDoc(trip, tripStops))}
                        className="gap-1.5"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {t('dispatchPrintTripManifestBtn')}
                      </Button>
                      {(trip.status === 'planned' || trip.status === 'dispatched') && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleQuickTripStatus(trip, 'in_progress')}
                          className="gap-1.5"
                        >
                          <Play className="h-3 w-3" />
                          {t('dispatchTripStartBtn')}
                        </Button>
                      )}
                      {trip.status === 'in_progress' && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleQuickTripStatus(trip, 'completed')}
                          className="gap-1.5"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t('dispatchTripCompleteBtn')}
                        </Button>
                      )}
                    </div>
                  </BentoCard>
                );
              })}
            </BentoGrid>
          )}
        </div>
      )}

      {/* INNER TAB 3: SCHEDULE BY DATE */}
      {innerTab === 'schedule' && (
        <div className="space-y-3">
          {scheduleGroups.length === 0 ? (
            <BentoCard>
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('dispatchEmptySchedule')}
              </div>
            </BentoCard>
          ) : (
            scheduleGroups.map((group) => (
              <BentoCard key={group.date || 'unscheduled'} bodyClassName="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--tm-hairline)] pb-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-indigo-500" />
                    <h3 className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                      {group.date || t('dispatchUnscheduledBucket')}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    <span>
                      {group.trips.length} {t('dispatchSubTabTrips').toLowerCase()}
                    </span>
                    <span>
                      {group.stops.length} {t('dispatchStopsUnit')}
                    </span>
                  </div>
                </div>

                {group.trips.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {group.trips.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => openEditTrip(tr)}
                        className="inline-flex items-center gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-muted)] px-2.5 py-1.5 text-left text-[11px] transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        <Route className="h-3.5 w-3.5 text-indigo-500" />
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {tr.tripCode}
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">{tr.title}</span>
                        <span className="text-slate-400">
                          ({timeSlotLabel[tr.timeSlot]}
                          {tr.driverName ? ` · ${tr.driverName}` : ''})
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="divide-y divide-[var(--tm-hairline)]">
                  {group.stops.map((st) => (
                    <div
                      key={st.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <button
                        type="button"
                        onClick={() => openInspectStop(st)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                            {st.dispatchCode}
                          </span>
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {st.destinationName}
                          </span>
                          {st.area && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              · {st.area}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{timeSlotLabel[st.timeSlot]}</span>
                          <span>·</span>
                          <span>
                            {st.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                          </span>
                          {st.driverName && (
                            <>
                              <span>·</span>
                              <span>{st.driverName}</span>
                            </>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium',
                            dispatchStatusMeta[st.status].badge
                          )}
                        >
                          {dispatchStatusMeta[st.status].text}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setPrintDoc(buildHandoverPrintDoc(st))}
                          title={t('dispatchActionPrint')}
                          className="h-7 w-7 p-0"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </BentoCard>
            ))
          )}
        </div>
      )}

      {/* SLIDEOVER: CREATE / EDIT STOP */}
      <ResponsiveSlideover
        open={stopFormOpen}
        onClose={() => setStopFormOpen(false)}
        title={editingStop ? t('dispatchStopModalEdit') : t('dispatchStopModalCreate')}
        description={t('dispatchStopModalDesc')}
        icon={MapPin}
        size="lg"
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setStopFormOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="button" size="sm" disabled={saving} onClick={() => void handleSaveStop()}>
              {saving ? t('postSaving') : t('save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Linked Order & Tender Metadata */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldLinkedOrder')}
              </label>
              <AppSelect
                value={draftOrderId}
                onValueChange={handleSelectOrderForStop}
                className="mt-1 w-full"
              >
                <option value="">{t('dispatchNoLinkedOrder')}</option>
                {orders
                  .filter((o) => o.status !== 'cancelled')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderCode} — {o.customerName}
                    </option>
                  ))}
              </AppSelect>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldPackageCode')}
              </label>
              <AppInput
                value={draftPackageCode}
                onChange={(e) => setDraftPackageCode(e.target.value)}
                maxLength={80}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldInvestor')}
              </label>
              <AppInput
                value={draftInvestorName}
                onChange={(e) => setDraftInvestorName(e.target.value)}
                maxLength={160}
                className="mt-1"
              />
            </div>
          </div>

          {/* Live Order Allocation Panel (with searchable multi-line picker) */}
          {draftOrderId && (
            <div className="space-y-2 rounded-lg border border-indigo-200/70 bg-indigo-50/50 p-3 dark:border-indigo-500/20 dark:bg-indigo-500/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-indigo-900 dark:text-indigo-200">
                  {t('dispatchAllocationTitle')}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {Object.values(allocPickMap).some((qty) => qty > 0) && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleApplyPickedAllocation}
                      className="h-7 text-[11px]"
                    >
                      <Plus className="mr-1 h-3 w-3" />
                      {t('dispatchAllocAddSelected').replace(
                        '{count}',
                        String(Object.values(allocPickMap).filter((q) => q > 0).length)
                      )}
                    </Button>
                  )}
                  {orderAllocations.some((a) => a.remainingQty > 0) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleFillRemainingFromAllocation}
                      className="h-7 text-[11px]"
                    >
                      <Package className="mr-1 h-3 w-3" />
                      {t('dispatchAllocationFillRemaining')}
                    </Button>
                  )}
                </div>
              </div>

              {loadingAllocation ? (
                <p className="text-[11px] text-slate-500">{t('loading')}</p>
              ) : orderAllocations.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <AppInput
                      value={allocSearch}
                      onChange={(e) => setAllocSearch(e.target.value)}
                      placeholder={t('dispatchAllocSearchPlaceholder')}
                      startAdornment={<Search className="h-3 w-3" />}
                      wrapperClassName="min-w-[180px] flex-1"
                      className="h-7 text-[11px]"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-700 select-none dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={allocRemainingOnly}
                        onChange={(e) => setAllocRemainingOnly(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
                      />
                      <span>{t('dispatchAllocRemainingOnly')}</span>
                    </label>
                  </div>
                  <p className="text-[10px] text-indigo-700/80 dark:text-indigo-300/80">
                    {t('dispatchAllocPickHint')}
                  </p>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                    {orderAllocations
                      .filter((a) => {
                        if (allocRemainingOnly && a.remainingQty <= 0) return false;
                        return matchesSearch(allocSearch, a.productName, a.sku, a.variantSku);
                      })
                      .map((a) => {
                        const pickedQty = allocPickMap[a.key] ?? 0;
                        const isChecked = pickedQty > 0;
                        const canPick = a.remainingQty > 0;
                        return (
                          <div
                            key={a.key}
                            className="flex flex-wrap items-center justify-between gap-2 rounded bg-white/85 px-2.5 py-1.5 text-[11px] dark:bg-black/25"
                          >
                            <label
                              className={cn(
                                'flex min-w-0 flex-1 items-center gap-2',
                                canPick ? 'cursor-pointer' : 'opacity-60'
                              )}
                            >
                              <input
                                type="checkbox"
                                disabled={!canPick}
                                checked={isChecked}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setAllocPickMap((prev) => {
                                    const next = { ...prev };
                                    if (checked) next[a.key] = a.remainingQty;
                                    else delete next[a.key];
                                    return next;
                                  });
                                }}
                                className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                                    {a.productName}
                                  </span>
                                  {a.variantSku && (
                                    <span className="rounded bg-indigo-500/10 px-1 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                                      {a.variantSku}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </label>
                            <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                              {isChecked && canPick && (
                                <AppInput
                                  type="number"
                                  min={1}
                                  max={a.remainingQty}
                                  value={pickedQty}
                                  onChange={(e) => {
                                    const val = Math.min(
                                      a.remainingQty,
                                      Math.max(1, Math.round(Number(e.target.value) || 1))
                                    );
                                    setAllocPickMap((prev) => ({ ...prev, [a.key]: val }));
                                  }}
                                  className="h-6 w-16 px-1.5 text-right text-[11px]"
                                />
                              )}
                              <span className="text-slate-500">
                                {t('dispatchAllocationOrdered')}: {a.orderedQty}
                              </span>
                              <span className="text-indigo-600 dark:text-indigo-400">
                                {t('dispatchAllocationAllocated')}: {a.allocatedQty}
                              </span>
                              <span
                                className={cn(
                                  'font-medium',
                                  a.remainingQty > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400'
                                )}
                              >
                                {t('dispatchAllocationRemaining')}: {a.remainingQty}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </>
              ) : null}
            </div>
          )}

          {/* Destination & Recipient */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldDestination')} *
              </label>
              <AppInput
                value={draftDestinationName}
                onChange={(e) => setDraftDestinationName(e.target.value)}
                maxLength={200}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldArea')}
              </label>
              <AppInput
                value={draftArea}
                onChange={(e) => setDraftArea(e.target.value)}
                maxLength={120}
                className="mt-1"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldAddress')}
              </label>
              <AppInput
                value={draftDeliveryAddress}
                onChange={(e) => setDraftDeliveryAddress(e.target.value)}
                maxLength={300}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldRecipient')}
              </label>
              <AppInput
                value={draftRecipientName}
                onChange={(e) => setDraftRecipientName(e.target.value)}
                maxLength={120}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldRecipientPhone')}
              </label>
              <AppInput
                value={draftRecipientPhone}
                onChange={(e) => setDraftRecipientPhone(e.target.value)}
                maxLength={40}
                className="mt-1 font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldInstallNote')}
              </label>
              <AppTextarea
                value={draftInstallationNote}
                onChange={(e) => setDraftInstallationNote(e.target.value)}
                maxLength={600}
                rows={2}
                className="mt-1"
              />
            </div>
          </div>

          {/* Items at this stop */}
          <div className="space-y-2 rounded-lg border border-[var(--tm-hairline)] p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                {t('dispatchItemsTitle')}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-[11px]"
                onClick={() => setDraftLines((prev) => [...prev, { ...EMPTY_LINE }])}
              >
                <Plus className="mr-1 h-3 w-3" />
                {t('dispatchAddItemLine')}
              </Button>
            </div>

            <div className="space-y-2">
              {draftLines.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center gap-2 rounded-md bg-[var(--tm-surface-muted)] p-2"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <AppInput
                      value={line.productName}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraftLines((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, productName: v } : row))
                        );
                      }}
                      placeholder={t('dispatchItemNamePlaceholder')}
                      maxLength={200}
                      className="h-8 text-xs"
                    />
                    {line.variantSku && (
                      <span className="mt-0.5 inline-block rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                        {line.variantSku}
                      </span>
                    )}
                  </div>
                  <div className="col-span-6 sm:col-span-3">
                    <AppInput
                      value={line.spec}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraftLines((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, spec: v } : row))
                        );
                      }}
                      placeholder={t('dispatchItemSpecPlaceholder')}
                      maxLength={200}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <AppInput
                      value={line.uom}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraftLines((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, uom: v } : row))
                        );
                      }}
                      placeholder={t('dispatchItemUomPlaceholder')}
                      maxLength={32}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <AppInput
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) => {
                        const v = Math.max(1, Number(e.target.value) || 1);
                        setDraftLines((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, quantity: v } : row))
                        );
                      }}
                      className="h-8 px-2 font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={draftLines.length <= 1}
                      onClick={() =>
                        setDraftLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="h-7 w-7 p-0 text-slate-400 hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Schedule, Trip & Crew */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldScheduleDate')}
              </label>
              <AppInput
                type="date"
                value={draftScheduledDate}
                onChange={(e) => setDraftScheduledDate(e.target.value)}
                className="mt-1 font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldTimeSlot')}
              </label>
              <AppSelect
                value={draftTimeSlot}
                onValueChange={(v) => setDraftTimeSlot(v as DeliveryTimeSlot)}
                className="mt-1 w-full"
              >
                <option value="all_day">{t('dispatchSlotAllDay')}</option>
                <option value="morning">{t('dispatchSlotMorning')}</option>
                <option value="afternoon">{t('dispatchSlotAfternoon')}</option>
                <option value="evening">{t('dispatchSlotEvening')}</option>
              </AppSelect>
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldTrip')}
              </label>
              <AppSelect
                value={draftTripId}
                onValueChange={handleSelectTripForStop}
                className="mt-1 w-full"
              >
                <option value="">{t('dispatchNoTrip')}</option>
                {trips
                  .filter((tr) => tr.status !== 'cancelled')
                  .map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.tripCode} — {tr.title} ({tr.scheduledDate})
                    </option>
                  ))}
              </AppSelect>
            </div>

            <div className="sm:col-span-2 space-y-2.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('dispatchModeLabel')}
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: 'internal', label: t('dispatchModeInternal') },
                      { key: 'hired_vehicle', label: t('dispatchModeHired') },
                      { key: 'carrier', label: t('dispatchModeCarrier') },
                    ] as const
                  ).map((opt) => (
                    <Button
                      key={opt.key}
                      type="button"
                      size="sm"
                      variant={draftDeliveryMode === opt.key ? 'default' : 'outline'}
                      onClick={() => {
                        setDraftDeliveryMode(opt.key);
                        if (opt.key === 'internal' && Number(draftShippingFee) === 0) {
                          setDraftShippingFee('0');
                        }
                      }}
                      className="h-7 rounded-md px-2.5 text-xs font-normal"
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>

              {draftDeliveryMode === 'carrier' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] text-slate-600 dark:text-slate-400">
                      {t('dispatchCarrierSelect')}
                    </label>
                    <AppSelect
                      value={draftCarrierCode}
                      onValueChange={(val) => {
                        setDraftCarrierCode(val);
                        const preset = SHIPPING_CARRIER_PRESETS.find((c) => c.code === val);
                        if (preset) {
                          setDraftCarrierName(preset.shortLabel);
                          if (Number(draftShippingFee) === 0 && preset.rateCard.baseFee > 0) {
                            setDraftShippingFee(String(preset.rateCard.baseFee));
                          }
                        }
                      }}
                      className="mt-1 w-full"
                    >
                      {SHIPPING_CARRIER_PRESETS.filter((c) => !c.isInternal).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.title}
                        </option>
                      ))}
                    </AppSelect>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600 dark:text-slate-400">
                      {t('dispatchTrackingNumber')}
                    </label>
                    <AppInput
                      value={draftTrackingNumber}
                      onChange={(e) => setDraftTrackingNumber(e.target.value)}
                      maxLength={120}
                      placeholder="VD: SPXVN0512..."
                      className="mt-1 font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-slate-600 dark:text-slate-400">
                      {t('dispatchShippingFee')}
                    </label>
                    <button
                      type="button"
                      onClick={() => setDraftShippingFee('0')}
                      className="text-[10px] text-emerald-600 hover:underline dark:text-emerald-400"
                    >
                      {t('dispatchFreeLabel')}
                    </button>
                  </div>
                  <AppInput
                    type="number"
                    min={0}
                    step={1000}
                    value={draftShippingFee}
                    onChange={(e) => setDraftShippingFee(e.target.value)}
                    className="mt-1 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600 dark:text-slate-400">
                    {t('dispatchFeePayer')}
                  </label>
                  <AppSelect
                    value={draftFeePayer}
                    onValueChange={(v) => setDraftFeePayer(v as 'shop' | 'customer')}
                    className="mt-1 w-full"
                  >
                    <option value="shop">{t('dispatchFeePayerShop')}</option>
                    <option value="customer">{t('dispatchFeePayerCustomer')}</option>
                  </AppSelect>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-600 dark:text-slate-400">
                  {t('dispatchFeeNote')}
                </label>
                <AppInput
                  value={draftFeeNote}
                  onChange={(e) => setDraftFeeNote(e.target.value)}
                  maxLength={500}
                  placeholder={t('dispatchFeeNotePlaceholder')}
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldDriver')}
              </label>
              <AppSelect
                value={draftDriverStaffId}
                onValueChange={handleSelectDriverForStop}
                className="mt-1 w-full"
              >
                <option value="">{t('dispatchDriverManual')}</option>
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} {s.position ? `(${s.position})` : ''}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldVehicle')}
              </label>
              <AppInput
                value={draftVehicleLabel}
                onChange={(e) => setDraftVehicleLabel(e.target.value)}
                maxLength={80}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldDriverName')}
              </label>
              <AppInput
                value={draftDriverName}
                onChange={(e) => setDraftDriverName(e.target.value)}
                maxLength={120}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldDriverPhone')}
              </label>
              <AppInput
                value={draftDriverPhone}
                onChange={(e) => setDraftDriverPhone(e.target.value)}
                maxLength={40}
                className="mt-1 font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldInstallers')}
              </label>
              <AppInput
                value={draftInstallersText}
                onChange={(e) => setDraftInstallersText(e.target.value)}
                maxLength={240}
                className="mt-1"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldNote')}
              </label>
              <AppTextarea
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                maxLength={800}
                rows={2}
                className="mt-1"
              />
            </div>
          </div>
        </div>
      </ResponsiveSlideover>

      {/* SLIDEOVER: INSPECT & HANDOVER DETAIL */}
      <ResponsiveSlideover
        open={Boolean(detailDispatch)}
        onClose={() => setDetailDispatch(null)}
        title={detailDispatch ? `${detailDispatch.dispatchCode} — ${detailDispatch.destinationName}` : t('dispatchDetailTitle')}
        description={
          detailDispatch
            ? [detailDispatch.orderCode, detailDispatch.packageCode, detailDispatch.tripCode]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
        icon={Truck}
        size="lg"
        headerRight={
          detailDispatch ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPrintDoc(buildHandoverPrintDoc(detailDispatch))}
              className="gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              {t('dispatchActionPrint')}
            </Button>
          ) : undefined
        }
      >
        {detailDispatch && (
          <div className="space-y-5">
            {/* Summary Grid */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-muted)] p-3 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[11px] text-slate-500">{t('dispatchColDestination')}</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {detailDispatch.destinationName}
                </p>
                {detailDispatch.area && (
                  <p className="text-[11px] text-slate-500">{detailDispatch.area}</p>
                )}
                {detailDispatch.deliveryAddress && (
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {detailDispatch.deliveryAddress}
                  </p>
                )}
              </div>

              <div>
                <p className="text-[11px] text-slate-500">{t('dispatchFieldRecipient')}</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {detailDispatch.recipientName || '—'}
                </p>
                {detailDispatch.recipientPhone && (
                  <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {detailDispatch.recipientPhone}
                  </p>
                )}
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  {detailDispatch.scheduledDate
                    ? `${detailDispatch.scheduledDate} · ${timeSlotLabel[detailDispatch.timeSlot]}`
                    : t('dispatchUnscheduledBucket')}
                </p>
              </div>

              <div className="sm:col-span-2 border-t border-[var(--tm-hairline)] pt-2">
                <p className="text-[11px] text-slate-500">{t('dispatchModeLabel')}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-800 dark:text-slate-200">
                  <span className="font-medium">
                    {detailDispatch.deliveryMode === 'carrier'
                      ? detailDispatch.carrierName || detailDispatch.carrierCode?.toUpperCase()
                      : detailDispatch.deliveryMode === 'hired_vehicle'
                        ? t('dispatchModeHired')
                        : t('dispatchModeInternal')}
                  </span>
                  {detailDispatch.trackingNumber && (
                    <span className="font-mono text-indigo-600 dark:text-indigo-400">
                      #{detailDispatch.trackingNumber}
                    </span>
                  )}
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                    {(detailDispatch.shippingFee ?? 0) > 0
                      ? formatVnd(detailDispatch.shippingFee ?? 0, locale)
                      : t('dispatchFreeLabel')}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    (
                    {detailDispatch.feePayer === 'customer'
                      ? t('dispatchFeePayerCustomer')
                      : t('dispatchFeePayerShop')}
                    )
                  </span>
                </p>
                {detailDispatch.feeNote && (
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {detailDispatch.feeNote}
                  </p>
                )}
              </div>

              {(detailDispatch.driverName ||
                detailDispatch.installerNames.length > 0 ||
                detailDispatch.vehicleLabel) && (
                <div className="sm:col-span-2 border-t border-[var(--tm-hairline)] pt-2">
                  <p className="text-[11px] text-slate-500">{t('dispatchColScheduleCrew')}</p>
                  <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {[
                      detailDispatch.driverName
                        ? `${detailDispatch.driverName}${
                            detailDispatch.driverPhone ? ` (${detailDispatch.driverPhone})` : ''
                          }`
                        : '',
                      detailDispatch.installerNames.length > 0
                        ? detailDispatch.installerNames.join(', ')
                        : '',
                      detailDispatch.vehicleLabel,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )}

              {detailDispatch.installationNote && (
                <div className="sm:col-span-2 border-t border-[var(--tm-hairline)] pt-2">
                  <p className="text-[11px] text-slate-500">{t('dispatchFieldInstallNote')}</p>
                  <p className="mt-0.5 max-h-[200px] overflow-y-auto whitespace-pre-line text-slate-800 dark:text-slate-200">
                    {detailDispatch.installationNote}
                  </p>
                </div>
              )}
            </div>

            {/* Items table */}
            <div className="rounded-lg border border-[var(--tm-hairline)]">
              <div className="border-b border-[var(--tm-hairline)] px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100">
                {t('dispatchItemsTitle')} ({detailDispatch.items.length} {t('dispatchItemsUnit')})
              </div>
              <div className="divide-y divide-[var(--tm-hairline)]">
                {detailDispatch.items.map((line, i) => {
                  const deliv = line.deliveredQuantity ?? 0;
                  const isPartial =
                    (detailDispatch.status === 'delivered' ||
                      detailDispatch.status === 'accepted') &&
                    deliv > 0 &&
                    deliv < line.quantity;
                  return (
                    <div key={i} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {line.productName}
                          </p>
                          {line.variantSku && (
                            <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                              {line.variantSku}
                            </span>
                          )}
                        </div>
                        {(line.spec || line.sku) && (
                          <p className="text-[11px] text-slate-500">
                            {[line.sku, line.spec].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        {isPartial ? (
                          <span className="font-medium text-amber-600 dark:text-amber-400">
                            {deliv}/{line.quantity} {line.uom || ''}
                          </span>
                        ) : (
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {line.quantity} {line.uom || ''}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Handover Proof Images (SmartImage + fullscreen ImageLightbox) */}
            <div className="space-y-2.5 rounded-lg border border-[var(--tm-hairline)] p-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-medium text-slate-800 dark:text-slate-100">
                  {t('dispatchProofImagesTitle')}
                </h4>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={savingProof}
                  onClick={() => setProofPickerOpen(true)}
                  className="h-7 gap-1.5 text-[11px]"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {t('dispatchAddProofImage')}
                </Button>
              </div>

              {detailDispatch.proofImages.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('dispatchNoProofImages')}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {detailDispatch.proofImages.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="group relative aspect-square overflow-hidden rounded-md border border-[var(--tm-hairline)]"
                    >
                      <SmartImage
                        src={url}
                        alt={`${detailDispatch.dispatchCode} #${idx + 1}`}
                        preset="thumb"
                        zoomable
                        lightboxItems={detailDispatch.proofImages}
                        lightboxIndex={idx}
                        containerClassName="h-full w-full"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = detailDispatch.proofImages.filter((_, i) => i !== idx);
                          void handleSaveProofImages(next);
                        }}
                        className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100"
                        aria-label={t('prodRemoveImgTitle')}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Update Status Form */}
            <div className="space-y-3 rounded-lg border border-[var(--tm-hairline)] p-3">
              <h4 className="text-xs font-medium text-slate-800 dark:text-slate-100">
                {t('dispatchUpdateStatusTitle')}
              </h4>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <AppSelect
                  value={nextStatus}
                  onValueChange={(v) => setNextStatus(v as DeliveryDispatchStatus)}
                >
                  {(Object.keys(dispatchStatusMeta) as DeliveryDispatchStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {dispatchStatusMeta[st].text}
                    </option>
                  ))}
                </AppSelect>
                <AppInput
                  value={logLocation}
                  onChange={(e) => setLogLocation(e.target.value)}
                  placeholder={t('dispatchFieldDestination')}
                  maxLength={160}
                />
              </div>
              {(nextStatus === 'delivered' || nextStatus === 'accepted') &&
                detailDispatch.items.length > 0 && (
                  <div className="space-y-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {t('dispatchHandoverActualQty')}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[10px] font-normal"
                        onClick={() =>
                          setHandoverDeliveredQtys(detailDispatch.items.map((l) => l.quantity))
                        }
                      >
                        {t('dispatchHandoverFillAll')}
                      </Button>
                    </div>
                    <div className="space-y-1.5">
                      {detailDispatch.items.map((line, idx) => {
                        const actual = Math.min(
                          line.quantity,
                          Math.max(0, Math.round(handoverDeliveredQtys[idx] ?? line.quantity))
                        );
                        const shortfall = Math.max(0, line.quantity - actual);
                        return (
                          <div
                            key={`${line.sku}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                {line.productName}
                              </span>
                              {line.variantSku && (
                                <span className="ml-1.5 rounded bg-indigo-500/10 px-1 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                                  {line.variantSku}
                                </span>
                              )}
                              {shortfall > 0 && (
                                <p className="text-[10px] text-amber-600 dark:text-amber-400">
                                  {t('dispatchHandoverShortfallHint').replace(
                                    '{qty}',
                                    String(shortfall)
                                  )}
                                </p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 font-mono tabular-nums">
                              <AppInput
                                type="number"
                                min={0}
                                max={line.quantity}
                                value={actual}
                                onChange={(e) => {
                                  const val = Math.min(
                                    line.quantity,
                                    Math.max(0, Math.round(Number(e.target.value) || 0))
                                  );
                                  setHandoverDeliveredQtys((prev) => {
                                    const next = detailDispatch.items.map(
                                      (l, i) => prev[i] ?? l.quantity
                                    );
                                    next[idx] = val;
                                    return next;
                                  });
                                }}
                                className="h-7 w-16 px-1.5 text-right text-[11px]"
                              />
                              <span className="text-slate-500">/ {line.quantity}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              <AppTextarea
                value={logDescription}
                onChange={(e) => setLogDescription(e.target.value)}
                placeholder={t('dispatchFieldNote')}
                maxLength={400}
                rows={2}
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleUpdateDispatchStatus()}
                >
                  {t('dispatchUpdateStatusBtn')}
                </Button>
              </div>
            </div>

            {/* Activity Timeline */}
            <div className="space-y-2">
              <h4 className="text-xs font-medium text-slate-800 dark:text-slate-100">
                {t('dispatchActivityTitle')}
              </h4>
              <div className="space-y-2 border-l border-[var(--tm-hairline)] pl-3">
                {[...detailDispatch.activityLogs].reverse().map((log, idx) => (
                  <div key={idx} className="text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-medium',
                          dispatchStatusMeta[log.status]?.badge
                        )}
                      >
                        {dispatchStatusMeta[log.status]?.text ?? log.status}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {log.timeLabel}
                      </span>
                      {log.actor && (
                        <span className="text-[11px] text-slate-500">· {log.actor}</span>
                      )}
                    </div>
                    {(log.location || log.description) && (
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {[log.location, log.description].filter(Boolean).join(' — ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </ResponsiveSlideover>

      {/* SLIDEOVER: CREATE / EDIT TRIP */}
      <ResponsiveSlideover
        open={tripFormOpen}
        onClose={() => setTripFormOpen(false)}
        title={editingTrip ? t('dispatchTripModalEdit') : t('dispatchTripModalCreate')}
        description={t('dispatchTripModalDesc')}
        icon={Route}
        size="lg"
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setTripFormOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="button" size="sm" disabled={saving} onClick={() => void handleSaveTrip()}>
              {saving ? t('postSaving') : t('save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchTripFieldTitle')} *
              </label>
              <AppInput
                value={tTitle}
                onChange={(e) => setTTitle(e.target.value)}
                placeholder={t('dispatchTripFieldTitlePlaceholder')}
                maxLength={160}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldScheduleDate')} *
              </label>
              <AppInput
                type="date"
                value={tDate}
                onChange={(e) => setTDate(e.target.value)}
                className="mt-1 font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldTimeSlot')}
              </label>
              <AppSelect
                value={tSlot}
                onValueChange={(v) => setTSlot(v as DeliveryTimeSlot)}
                className="mt-1 w-full"
              >
                <option value="morning">{t('dispatchSlotMorning')}</option>
                <option value="afternoon">{t('dispatchSlotAfternoon')}</option>
                <option value="evening">{t('dispatchSlotEvening')}</option>
                <option value="all_day">{t('dispatchSlotAllDay')}</option>
              </AppSelect>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldArea')}
              </label>
              <AppInput
                value={tArea}
                onChange={(e) => setTArea(e.target.value)}
                maxLength={120}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('colStatus')}
              </label>
              <AppSelect
                value={tStatus}
                onValueChange={(v) => setTStatus(v as DeliveryTripStatus)}
                className="mt-1 w-full"
              >
                {(Object.keys(tripStatusMeta) as DeliveryTripStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {tripStatusMeta[st].text}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldDriver')}
              </label>
              <AppSelect
                value={tDriverStaffId}
                onValueChange={handleSelectDriverForTrip}
                className="mt-1 w-full"
              >
                <option value="">{t('dispatchDriverManual')}</option>
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} {s.position ? `(${s.position})` : ''}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldVehicle')}
              </label>
              <AppInput
                value={tVehicleLabel}
                onChange={(e) => setTVehicleLabel(e.target.value)}
                maxLength={80}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldDriverName')}
              </label>
              <AppInput
                value={tDriverName}
                onChange={(e) => setTDriverName(e.target.value)}
                maxLength={120}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('dispatchFieldDriverPhone')}
              </label>
              <AppInput
                value={tDriverPhone}
                onChange={(e) => setTDriverPhone(e.target.value)}
                maxLength={40}
                className="mt-1 font-mono"
              />
            </div>
          </div>

          {/* Installer multi-select */}
          {activeStaff.length > 0 && (
            <div className="space-y-2 rounded-lg border border-[var(--tm-hairline)] p-3">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                {t('dispatchTripSelectInstallers')}
              </p>
              <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {activeStaff.map((s) => {
                  const checked = tInstallerStaffIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleInstallerStaff(s.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                      />
                      <span className="truncate text-slate-700 dark:text-slate-200">
                        {s.fullName}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Attach stops */}
          <div className="space-y-2 rounded-lg border border-[var(--tm-hairline)] p-3">
            <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
              {t('dispatchTripSelectStops')} ({tDispatchIds.length})
            </p>
            {availableStopsForTrip.length === 0 ? (
              <p className="text-[11px] text-slate-500">{t('dispatchTripNoAvailableStops')}</p>
            ) : (
              <div className="max-h-52 space-y-1.5 overflow-y-auto">
                {availableStopsForTrip.map((st) => {
                  const checked = tDispatchIds.includes(st.id);
                  return (
                    <label
                      key={st.id}
                      className="flex cursor-pointer items-start gap-2 rounded-md border border-[var(--tm-hairline)] px-2.5 py-2 text-xs hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTripDispatch(st.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                            <span className="font-mono text-indigo-600 dark:text-indigo-400">
                              {st.dispatchCode}
                            </span>{' '}
                            {st.destinationName}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-slate-500">
                            {st.totalQuantity} {t('dispatchUnitsLabel')}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {[st.area, st.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('dispatchFieldNote')}
            </label>
            <AppTextarea
              value={tNote}
              onChange={(e) => setTNote(e.target.value)}
              maxLength={800}
              rows={2}
              className="mt-1"
            />
          </div>
        </div>
      </ResponsiveSlideover>

      {/* MEDIA PICKER FOR PROOF PHOTOS */}
      <MediaPickerModal
        open={proofPickerOpen}
        onClose={() => setProofPickerOpen(false)}
        onSelect={handlePickProofMedia}
        multiple
        defaultFolder="documents"
        resourceTypeFilter="image"
        selectedUrls={detailDispatch?.proofImages ?? []}
        title={t('dispatchProofImagesTitle')}
      />

      {/* PRINTABLE HANDOVER SLIP */}
      <PrintableDocumentModal
        open={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        documentData={printDoc}
        onPrintError={(msg) => showToast(msg)}
      />

      {/* CONFIRM DELETE STOP */}
      <ConfirmModal
        open={Boolean(deleteStopTarget)}
        onClose={() => setDeleteStopTarget(null)}
        onConfirm={() => void handleConfirmDeleteStop()}
        title={t('dispatchDeleteStopTitle')}
        message={t('dispatchDeleteStopDesc')}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      {/* CONFIRM DELETE TRIP */}
      <ConfirmModal
        open={Boolean(deleteTripTarget)}
        onClose={() => setDeleteTripTarget(null)}
        onConfirm={() => void handleConfirmDeleteTrip()}
        title={t('dispatchDeleteTripTitle')}
        message={t('dispatchDeleteTripDesc')}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </div>
  );
}
