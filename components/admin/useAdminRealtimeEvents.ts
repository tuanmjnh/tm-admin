'use client';

import { useEffect, useRef, useState } from 'react';
import type { NotificationItem } from './types';

export type SseConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting';

export interface RealtimeStockUpdatedPayload {
  productId: string;
  sku: string;
  productName: string;
  quantityDelta: number;
  balanceAfter: number;
  outOfStock: boolean;
  movementType: 'import' | 'export' | 'transfer' | 'adjust';
  referenceCode: string;
}

export interface RealtimeStockOutPayload {
  productId: string;
  sku: string;
  productName: string;
  balanceAfter: number;
  referenceCode: string;
}

export interface RealtimeJobProgressPayload {
  id: string;
  jobCode: string;
  type:
    | 'export_orders'
    | 'export_finance'
    | 'export_inventory'
    | 'export_stock_movements'
    | 'snapshot_backup';
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  processedRows: number;
  totalRows: number;
  fileName: string;
  byteSize: number;
  error: string;
}

const JOB_PROGRESS_EVENT = 'tm:sse:job-progress';

export function subscribeJobProgressEvents(
  listener: (payload: RealtimeJobProgressPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<RealtimeJobProgressPayload>;
    if (custom.detail) {
      listener(custom.detail);
    }
  };
  window.addEventListener(JOB_PROGRESS_EVENT, handler);
  return () => window.removeEventListener(JOB_PROGRESS_EVENT, handler);
}

interface UseAdminRealtimeEventsOptions {
  enabled: boolean;
  onNotificationCreated?: (item: NotificationItem) => void;
  onNotificationsReadAll?: () => void;
  onStockUpdated?: (payload: RealtimeStockUpdatedPayload) => void;
  onStockOutOfStock?: (payload: RealtimeStockOutPayload) => void;
  onOrderEvent?: () => void;
  onInquiryCreated?: () => void;
}

export function useAdminRealtimeEvents({
  enabled,
  onNotificationCreated,
  onNotificationsReadAll,
  onStockUpdated,
  onStockOutOfStock,
  onOrderEvent,
  onInquiryCreated,
}: UseAdminRealtimeEventsOptions): SseConnectionState {
  const [state, setState] = useState<SseConnectionState>('idle');

  const handlersRef = useRef({
    onNotificationCreated,
    onNotificationsReadAll,
    onStockUpdated,
    onStockOutOfStock,
    onOrderEvent,
    onInquiryCreated,
  });

  useEffect(() => {
    handlersRef.current = {
      onNotificationCreated,
      onNotificationsReadAll,
      onStockUpdated,
      onStockOutOfStock,
      onOrderEvent,
      onInquiryCreated,
    };
  });

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }

    const source = new EventSource('/api/events', { withCredentials: true });
    let closed = false;

    const parsePayload = <T,>(raw: string): T | null => {
      try {
        const envelope = JSON.parse(raw) as { payload?: T };
        return envelope?.payload ?? null;
      } catch {
        return null;
      }
    };

    const onConnected = () => {
      if (!closed) setState('connected');
    };
    const onOpen = () => {
      if (!closed) setState('connected');
    };
    const onError = () => {
      if (!closed) setState('reconnecting');
    };

    const handleNotificationCreated = (ev: MessageEvent<string>) => {
      const payload = parsePayload<NotificationItem>(ev.data);
      if (payload) handlersRef.current.onNotificationCreated?.(payload);
    };
    const handleNotificationReadAll = () => {
      handlersRef.current.onNotificationsReadAll?.();
    };
    const handleStockUpdated = (ev: MessageEvent<string>) => {
      const payload = parsePayload<RealtimeStockUpdatedPayload>(ev.data);
      if (payload) handlersRef.current.onStockUpdated?.(payload);
    };
    const handleStockOut = (ev: MessageEvent<string>) => {
      const payload = parsePayload<RealtimeStockOutPayload>(ev.data);
      if (payload) handlersRef.current.onStockOutOfStock?.(payload);
    };
    const handleOrderChanged = () => {
      handlersRef.current.onOrderEvent?.();
    };
    const handleInquiryCreated = () => {
      handlersRef.current.onInquiryCreated?.();
    };
    const handleJobProgress = (ev: MessageEvent<string>) => {
      const payload = parsePayload<RealtimeJobProgressPayload>(ev.data);
      if (payload) {
        window.dispatchEvent(new CustomEvent(JOB_PROGRESS_EVENT, { detail: payload }));
      }
    };

    source.addEventListener('open', onOpen);
    source.addEventListener('error', onError);
    source.addEventListener('connected', onConnected);
    source.addEventListener('notification.created', handleNotificationCreated);
    source.addEventListener('notification.read_all', handleNotificationReadAll);
    source.addEventListener('stock.updated', handleStockUpdated);
    source.addEventListener('stock.out_of_stock', handleStockOut);
    source.addEventListener('order.created', handleOrderChanged);
    source.addEventListener('order.updated', handleOrderChanged);
    source.addEventListener('inquiry.created', handleInquiryCreated);
    source.addEventListener('job.progress', handleJobProgress);

    return () => {
      closed = true;
      source.close();
      setState('idle');
    };
  }, [enabled]);

  return enabled ? (state === 'idle' ? 'connecting' : state) : 'idle';
}
