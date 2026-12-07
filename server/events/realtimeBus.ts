import { hasModuleAction } from '@/lib/adminRbac';
import {
  getRedisInstanceId,
  isRedisConfigured,
  publishRedisChannel,
  subscribeRedisChannel,
} from '@/server/cache/redisClient';
import type { PermissionMatrix } from '@/server/policies/permissions';

export type RealtimeTopic = 'orders' | 'stock' | 'notifications' | 'inquiries' | 'jobs';

export type RealtimeEventType =
  | 'notification.created'
  | 'notification.read_all'
  | 'order.created'
  | 'order.updated'
  | 'stock.updated'
  | 'stock.out_of_stock'
  | 'inquiry.created'
  | 'job.progress';

export interface NotificationEventPayload {
  id: string;
  title: string;
  message: string;
  category: 'order' | 'inventory' | 'finance' | 'system';
  severity: 'info' | 'warning' | 'success';
  read: boolean;
  actor: string;
  createdAt: string;
}

export interface OrderCreatedEventPayload {
  id: string;
  orderCode: string;
  customerName: string;
  channel: 'pos' | 'website' | 'wholesale';
  total: number;
  paymentStatus: string;
  status: string;
  createdAt: string;
}

export interface OrderUpdatedEventPayload {
  id: string;
  orderCode: string;
  status: string;
  paymentStatus: string;
  stockRestoredCount: number;
}

export interface StockUpdatedEventPayload {
  productId: string;
  sku: string;
  productName: string;
  quantityDelta: number;
  balanceAfter: number;
  outOfStock: boolean;
  movementType: 'import' | 'export' | 'transfer' | 'adjust';
  referenceCode: string;
}

export interface StockOutOfStockEventPayload {
  productId: string;
  sku: string;
  productName: string;
  balanceAfter: number;
  referenceCode: string;
}

export interface InquiryCreatedEventPayload {
  ticketCode: string;
  type: string;
  customerName: string;
  subject: string;
  source: string;
  createdAt: string;
}

export interface JobProgressEventPayload {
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

export type RealtimeEventInput =
  | { type: 'notification.created'; payload: NotificationEventPayload }
  | { type: 'notification.read_all'; payload: { timestamp: string } }
  | { type: 'order.created'; payload: OrderCreatedEventPayload }
  | { type: 'order.updated'; payload: OrderUpdatedEventPayload }
  | { type: 'stock.updated'; payload: StockUpdatedEventPayload }
  | { type: 'stock.out_of_stock'; payload: StockOutOfStockEventPayload }
  | { type: 'inquiry.created'; payload: InquiryCreatedEventPayload }
  | { type: 'job.progress'; payload: JobProgressEventPayload };

export type RealtimeEnvelope = RealtimeEventInput & {
  seq: number;
  ts: string;
};

type RealtimeListener = (event: RealtimeEnvelope) => void;

interface RealtimeBusState {
  seq: number;
  listeners: Set<RealtimeListener>;
  recent: RealtimeEnvelope[];
  redisUnsub: (() => void) | null;
}

const MAX_RECENT_EVENTS = 100;
const REALTIME_REDIS_CHANNEL = 'tm:realtime:events';

declare global {
  var __tmRealtimeBusState: RealtimeBusState | undefined;
}

function getBusState(): RealtimeBusState {
  if (!global.__tmRealtimeBusState) {
    global.__tmRealtimeBusState = {
      seq: 0,
      listeners: new Set<RealtimeListener>(),
      recent: [],
      redisUnsub: null,
    };
  }
  return global.__tmRealtimeBusState;
}

function dispatchLocalEvent(input: RealtimeEventInput): RealtimeEnvelope {
  const state = getBusState();
  state.seq += 1;
  const envelope: RealtimeEnvelope = {
    ...input,
    seq: state.seq,
    ts: new Date().toISOString(),
  } as RealtimeEnvelope;

  state.recent.push(envelope);
  if (state.recent.length > MAX_RECENT_EVENTS) {
    state.recent.splice(0, state.recent.length - MAX_RECENT_EVENTS);
  }

  for (const listener of Array.from(state.listeners)) {
    try {
      listener(envelope);
    } catch {
      // Isolate broken stream subscribers so publishers never fail
    }
  }

  return envelope;
}

export function emitRealtimeEvent(input: RealtimeEventInput): RealtimeEnvelope {
  const envelope = dispatchLocalEvent(input);
  if (isRedisConfigured()) {
    void publishRedisChannel(
      REALTIME_REDIS_CHANNEL,
      JSON.stringify({
        originInstanceId: getRedisInstanceId(),
        input,
      })
    );
  }
  return envelope;
}

export function getRecentRealtimeEventsSince(lastSeq: number): RealtimeEnvelope[] {
  if (!Number.isFinite(lastSeq) || lastSeq < 0) return [];
  const state = getBusState();
  return state.recent.filter((ev) => ev.seq > lastSeq);
}

export function subscribeRealtimeEvents(listener: RealtimeListener): () => void {
  const state = getBusState();
  state.listeners.add(listener);

  if (isRedisConfigured() && !state.redisUnsub) {
    state.redisUnsub = subscribeRedisChannel(REALTIME_REDIS_CHANNEL, (raw) => {
      try {
        const msg = JSON.parse(raw) as {
          originInstanceId?: string;
          input?: RealtimeEventInput;
        };
        if (
          !msg ||
          !msg.input ||
          msg.originInstanceId === getRedisInstanceId()
        ) {
          return;
        }
        dispatchLocalEvent(msg.input);
      } catch {
        // Ignore malformed cross-instance SSE message
      }
    });
  }

  return () => {
    state.listeners.delete(listener);
    if (state.listeners.size === 0 && state.redisUnsub) {
      state.redisUnsub();
      state.redisUnsub = null;
    }
  };
}

export function getRealtimeSubscriberCount(): number {
  return getBusState().listeners.size;
}

export function resetRealtimeBusForTests(): void {
  if (global.__tmRealtimeBusState?.redisUnsub) {
    global.__tmRealtimeBusState.redisUnsub();
  }
  global.__tmRealtimeBusState = {
    seq: 0,
    listeners: new Set<RealtimeListener>(),
    recent: [],
    redisUnsub: null,
  };
}

export function getEventTopic(type: RealtimeEventType): RealtimeTopic {
  if (type === 'order.created' || type === 'order.updated') return 'orders';
  if (type === 'stock.updated' || type === 'stock.out_of_stock') return 'stock';
  if (type === 'inquiry.created') return 'inquiries';
  if (type === 'job.progress') return 'jobs';
  return 'notifications';
}

export function canUserReceiveRealtimeEvent(
  event: RealtimeEnvelope,
  user: { role: string },
  permissions: PermissionMatrix,
  topics?: Set<RealtimeTopic> | null
): boolean {
  if (user.role === 'customer' || user.role === 'supplier') {
    return false;
  }

  const topic = getEventTopic(event.type);
  if (topics && topics.size > 0 && !topics.has(topic)) {
    return false;
  }

  if (event.type === 'job.progress' && event.payload.type === 'snapshot_backup') {
    return user.role === 'root';
  }

  if (user.role === 'root' || user.role === 'admin') {
    return true;
  }

  switch (event.type) {
    case 'order.created':
    case 'order.updated':
      return hasModuleAction(permissions, 'orders', 'view', false);
    case 'stock.updated':
    case 'stock.out_of_stock':
      return (
        hasModuleAction(permissions, 'inventory', 'view', false) ||
        hasModuleAction(permissions, 'products', 'view', false) ||
        hasModuleAction(permissions, 'pos', 'view', false)
      );
    case 'inquiry.created':
      return (
        hasModuleAction(permissions, 'content', 'view', false) ||
        hasModuleAction(permissions, 'orders', 'view', false)
      );
    case 'notification.read_all':
      return true;
    case 'notification.created': {
      const cat = event.payload.category;
      if (cat === 'order') return hasModuleAction(permissions, 'orders', 'view', false);
      if (cat === 'inventory') {
        return (
          hasModuleAction(permissions, 'inventory', 'view', false) ||
          hasModuleAction(permissions, 'products', 'view', false)
        );
      }
      if (cat === 'finance') return hasModuleAction(permissions, 'finance', 'view', false);
      return true;
    }
    case 'job.progress': {
      const jobType = event.payload.type;
      if (jobType === 'snapshot_backup') return false; // root/admin only handled above
      if (jobType === 'export_orders') return hasModuleAction(permissions, 'orders', 'view', false);
      if (jobType === 'export_finance') return hasModuleAction(permissions, 'finance', 'view', false);
      return (
        hasModuleAction(permissions, 'inventory', 'view', false) ||
        hasModuleAction(permissions, 'products', 'view', false)
      );
    }
  }
}
