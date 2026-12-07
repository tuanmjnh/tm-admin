import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import {
  canUserReceiveRealtimeEvent,
  getRealtimeSubscriberCount,
  getRecentRealtimeEventsSince,
  subscribeRealtimeEvents,
  type RealtimeEnvelope,
  type RealtimeTopic,
} from '@/server/events/realtimeBus';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { resolveUserPermissions } from '@/server/policies/permissions';
import { enforceRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_TOPICS = new Set<RealtimeTopic>([
  'orders',
  'stock',
  'notifications',
  'inquiries',
  'jobs',
]);

const HEARTBEAT_INTERVAL_MS = 25_000;

function formatSseEnvelope(envelope: RealtimeEnvelope): string {
  return `id: ${envelope.seq}\nevent: ${envelope.type}\ndata: ${JSON.stringify(envelope)}\n\n`;
}

function parseTopics(raw: string | null): Set<RealtimeTopic> | null {
  if (!raw || !raw.trim()) return null;
  const parsed = new Set<RealtimeTopic>();
  for (const part of raw.split(',')) {
    const token = part.trim().toLowerCase() as RealtimeTopic;
    if (ALLOWED_TOPICS.has(token)) {
      parsed.add(token);
    }
  }
  return parsed.size > 0 ? parsed : null;
}

/**
 * GET /api/events
 * Server-Sent Events (SSE) stream pushing realtime admin notifications,
 * new/updated orders, POS/warehouse stock updates (including out-of-stock alerts),
 * and customer inquiries, strictly scoped by authenticated workspace RBAC permissions.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);

  const limited = await enforceRateLimitAsync(req, 'admin:events-sse', 30, 60_000, requestId);
  if (limited) return limited;

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role === 'customer' || auth.user.role === 'supplier') {
    return NextResponse.json(
      { error: 'Workspace access required for realtime stream' },
      { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const permissions = await resolveUserPermissions(auth.user);
  const topics = parseTopics(req.nextUrl.searchParams.get('topics'));
  const rawLastId =
    req.headers.get('last-event-id') ?? req.nextUrl.searchParams.get('lastEventId');
  const parsedLastId = rawLastId ? Number.parseInt(rawLastId, 10) : NaN;
  const lastEventId = Number.isFinite(parsedLastId) && parsedLastId > 0 ? parsedLastId : 0;

  const encoder = new TextEncoder();
  let cleanupRef: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let unsubscribe: (() => void) | null = null;
      let heartbeat: ReturnType<typeof setInterval> | null = null;

      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (heartbeat) {
          clearInterval(heartbeat);
          heartbeat = null;
        }
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };
      cleanupRef = cleanup;

      const sendRaw = (frame: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(frame));
        } catch {
          cleanup();
        }
      };

      // Subscribe before replaying to avoid missing events emitted mid-handshake
      unsubscribe = subscribeRealtimeEvents((envelope) => {
        if (canUserReceiveRealtimeEvent(envelope, auth.user, permissions, topics)) {
          sendRaw(formatSseEnvelope(envelope));
        }
      });

      const connectedPayload = {
        requestId,
        role: auth.user.role,
        activeSubscribers: getRealtimeSubscriberCount(),
        serverTime: new Date().toISOString(),
      };
      sendRaw(`event: connected\ndata: ${JSON.stringify(connectedPayload)}\n\n`);

      if (lastEventId > 0) {
        const missed = getRecentRealtimeEventsSince(lastEventId);
        for (const envelope of missed) {
          if (canUserReceiveRealtimeEvent(envelope, auth.user, permissions, topics)) {
            sendRaw(formatSseEnvelope(envelope));
          }
        }
      }

      heartbeat = setInterval(() => {
        sendRaw(`: ping ${Date.now()}\n\n`);
      }, HEARTBEAT_INTERVAL_MS);
      if (typeof heartbeat === 'object' && heartbeat && 'unref' in heartbeat) {
        (heartbeat as { unref: () => void }).unref();
      }

      if (req.signal) {
        if (req.signal.aborted) {
          cleanup();
        } else {
          req.signal.addEventListener('abort', cleanup, { once: true });
        }
      }

      logServerEvent('info', 'sse.connected', requestId, {
        role: auth.user.role,
        activeSubscribers: getRealtimeSubscriberCount(),
      });
    },
    cancel() {
      cleanupRef?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Request-Id': requestId,
    },
  });
}
