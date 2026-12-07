import 'server-only';
import net from 'node:net';
import tls from 'node:tls';

export type RespValue = string | number | null | RespValue[];

class RespReplyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RespReplyError';
  }
}

interface ParsedUrlConfig {
  host: string;
  port: number;
  useTls: boolean;
  username: string | null;
  password: string | null;
  db: number;
}

export function encodeRespCommand(args: Array<string | number>): Buffer {
  const parts: Buffer[] = [Buffer.from(`*${args.length}\r\n`, 'utf8')];
  for (const arg of args) {
    const buf = Buffer.from(String(arg), 'utf8');
    parts.push(Buffer.from(`$${buf.length}\r\n`, 'utf8'), buf, Buffer.from('\r\n', 'utf8'));
  }
  return Buffer.concat(parts);
}

interface ParseFrameResult {
  complete: boolean;
  value?: RespValue | RespReplyError;
  nextOffset: number;
}

function readLine(buf: Buffer, offset: number): { line: string; nextOffset: number } | null {
  const idx = buf.indexOf('\r\n', offset, 'utf8');
  if (idx < 0) return null;
  return {
    line: buf.subarray(offset, idx).toString('utf8'),
    nextOffset: idx + 2,
  };
}

export function parseRespFrame(buf: Buffer, offset = 0): ParseFrameResult {
  if (offset >= buf.length) return { complete: false, nextOffset: offset };
  const prefix = String.fromCharCode(buf[offset]);
  const header = readLine(buf, offset + 1);
  if (!header) return { complete: false, nextOffset: offset };

  if (prefix === '+') {
    return { complete: true, value: header.line, nextOffset: header.nextOffset };
  }
  if (prefix === '-') {
    return { complete: true, value: new RespReplyError(header.line), nextOffset: header.nextOffset };
  }
  if (prefix === ':') {
    const num = Number.parseInt(header.line, 10);
    return { complete: true, value: Number.isFinite(num) ? num : 0, nextOffset: header.nextOffset };
  }
  if (prefix === '$') {
    const len = Number.parseInt(header.line, 10);
    if (len < 0) {
      return { complete: true, value: null, nextOffset: header.nextOffset };
    }
    const end = header.nextOffset + len;
    if (buf.length < end + 2) {
      return { complete: false, nextOffset: offset };
    }
    const str = buf.subarray(header.nextOffset, end).toString('utf8');
    return { complete: true, value: str, nextOffset: end + 2 };
  }
  if (prefix === '*') {
    const count = Number.parseInt(header.line, 10);
    if (count < 0) {
      return { complete: true, value: null, nextOffset: header.nextOffset };
    }
    const items: RespValue[] = [];
    let cursor = header.nextOffset;
    for (let i = 0; i < count; i++) {
      const child = parseRespFrame(buf, cursor);
      if (!child.complete) {
        return { complete: false, nextOffset: offset };
      }
      if (child.value instanceof RespReplyError) {
        return { complete: true, value: child.value, nextOffset: child.nextOffset };
      }
      items.push(child.value as RespValue);
      cursor = child.nextOffset;
    }
    return { complete: true, value: items, nextOffset: cursor };
  }

  return {
    complete: true,
    value: new RespReplyError(`Unsupported RESP prefix "${prefix}"`),
    nextOffset: header.nextOffset,
  };
}

function parseRedisUrl(rawUrl: string | undefined): ParsedUrlConfig | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
      return null;
    }
    const dbSegment = parsed.pathname.replace(/^\//, '').trim();
    const dbNum = dbSegment ? Number.parseInt(dbSegment, 10) : 0;
    return {
      host: parsed.hostname || '127.0.0.1',
      port: parsed.port ? Number.parseInt(parsed.port, 10) || 6379 : 6379,
      useTls: parsed.protocol === 'rediss:',
      username: parsed.username ? decodeURIComponent(parsed.username) : null,
      password: parsed.password ? decodeURIComponent(parsed.password) : null,
      db: Number.isFinite(dbNum) && dbNum >= 0 ? dbNum : 0,
    };
  } catch {
    return null;
  }
}

interface PendingCommand {
  resolve: (value: RespValue) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface RedisAdapterState {
  instanceId: string;
  configKey: string | null;
  cmdSocket: net.Socket | null;
  cmdConnecting: Promise<net.Socket | null> | null;
  cmdQueue: PendingCommand[];
  cmdBuffer: Buffer;
  lastErrorAt: number;
  subSocket: net.Socket | null;
  subConnecting: boolean;
  subBuffer: Buffer;
  subHandlers: Map<string, Set<(message: string) => void>>;
  subReconnectTimer: ReturnType<typeof setTimeout> | null;
}

declare global {
  var __tmRedisAdapterState: RedisAdapterState | undefined;
}

function getState(): RedisAdapterState {
  if (!global.__tmRedisAdapterState) {
    global.__tmRedisAdapterState = {
      instanceId: `node-${process.pid}-${Math.random().toString(36).slice(2, 8)}`,
      configKey: null,
      cmdSocket: null,
      cmdConnecting: null,
      cmdQueue: [],
      cmdBuffer: Buffer.alloc(0),
      lastErrorAt: 0,
      subSocket: null,
      subConnecting: false,
      subBuffer: Buffer.alloc(0),
      subHandlers: new Map(),
      subReconnectTimer: null,
    };
  }
  return global.__tmRedisAdapterState;
}

export function getRedisInstanceId(): string {
  return getState().instanceId;
}

export function isRedisConfigured(): boolean {
  return Boolean(parseRedisUrl(process.env.REDIS_URL));
}

export function getRedisDiagnostics(): {
  configured: boolean;
  connected: boolean;
  subscriberActive: boolean;
  instanceId: string;
} {
  const state = getState();
  return {
    configured: isRedisConfigured(),
    connected: Boolean(state.cmdSocket && !state.cmdSocket.destroyed),
    subscriberActive: Boolean(state.subSocket && !state.subSocket.destroyed),
    instanceId: state.instanceId,
  };
}

function openTcpSocket(cfg: ParsedUrlConfig): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = cfg.useTls
      ? tls.connect({ host: cfg.host, port: cfg.port, rejectUnauthorized: true })
      : net.createConnection({ host: cfg.host, port: cfg.port });

    socket.setNoDelay(true);
    const timeout = setTimeout(() => {
      socket.destroy(new Error('Redis TCP connect timeout'));
      reject(new Error('Redis TCP connect timeout'));
    }, 1500);
    if (typeof timeout.unref === 'function') timeout.unref();

    const onReady = () => {
      clearTimeout(timeout);
      socket.off('error', onErr);
      resolve(socket);
    };
    const onErr = (err: Error) => {
      clearTimeout(timeout);
      socket.destroy();
      reject(err);
    };
    socket.once(cfg.useTls ? 'secureConnect' : 'connect', onReady);
    socket.once('error', onErr);
  });
}

function rejectPendingQueue(state: RedisAdapterState, reason: string) {
  while (state.cmdQueue.length > 0) {
    const item = state.cmdQueue.shift()!;
    clearTimeout(item.timer);
    item.reject(new Error(reason));
  }
}

function sendRawAndWait(socket: net.Socket, state: RedisAdapterState, args: Array<string | number>, timeoutMs = 1500): Promise<RespValue> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const idx = state.cmdQueue.findIndex((q) => q.resolve === resolve);
      if (idx >= 0) state.cmdQueue.splice(idx, 1);
      reject(new Error('Redis command timeout'));
    }, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();

    state.cmdQueue.push({ resolve, reject, timer });
    try {
      socket.write(encodeRespCommand(args));
    } catch (err) {
      state.cmdQueue.pop();
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error('Redis write failed'));
    }
  });
}

async function ensureCommandSocket(): Promise<net.Socket | null> {
  const rawUrl = process.env.REDIS_URL?.trim() || '';
  const cfg = parseRedisUrl(rawUrl);
  if (!cfg) return null;

  const state = getState();
  if (state.configKey !== rawUrl) {
    resetRedisAdapterForTests();
    getState().configKey = rawUrl;
  }

  if (state.cmdSocket && !state.cmdSocket.destroyed) {
    return state.cmdSocket;
  }

  // Brief backoff after connection errors so fallback remains instant
  if (Date.now() - state.lastErrorAt < 3000) {
    return null;
  }

  if (state.cmdConnecting) {
    return state.cmdConnecting;
  }

  state.cmdConnecting = (async () => {
    try {
      const sock = await openTcpSocket(cfg);
      state.cmdSocket = sock;
      state.cmdBuffer = Buffer.alloc(0);

      sock.on('data', (chunk: Buffer) => {
        state.cmdBuffer = Buffer.concat([state.cmdBuffer, chunk]);
        while (state.cmdBuffer.length > 0) {
          const parsed = parseRespFrame(state.cmdBuffer, 0);
          if (!parsed.complete) break;
          state.cmdBuffer = state.cmdBuffer.subarray(parsed.nextOffset);
          const pending = state.cmdQueue.shift();
          if (pending) {
            clearTimeout(pending.timer);
            if (parsed.value instanceof RespReplyError) {
              pending.reject(parsed.value);
            } else {
              pending.resolve(parsed.value as RespValue);
            }
          }
        }
      });

      const onDrop = (reason: string) => {
        if (state.cmdSocket === sock) {
          state.cmdSocket = null;
          state.lastErrorAt = Date.now();
          rejectPendingQueue(state, reason);
        }
      };
      sock.once('error', (e) => onDrop(e.message));
      sock.once('close', () => onDrop('Redis socket closed'));
      if (typeof sock.unref === 'function') sock.unref();

      if (cfg.password) {
        const authArgs = cfg.username
          ? ['AUTH', cfg.username, cfg.password]
          : ['AUTH', cfg.password];
        await sendRawAndWait(sock, state, authArgs);
      }
      if (cfg.db > 0) {
        await sendRawAndWait(sock, state, ['SELECT', cfg.db]);
      }

      return sock;
    } catch {
      state.lastErrorAt = Date.now();
      state.cmdSocket = null;
      return null;
    } finally {
      state.cmdConnecting = null;
    }
  })();

  return state.cmdConnecting;
}

export async function redisCommand(...args: Array<string | number>): Promise<RespValue | undefined> {
  const sock = await ensureCommandSocket();
  if (!sock) return undefined;
  const state = getState();
  try {
    return await sendRawAndWait(sock, state, args);
  } catch {
    return undefined;
  }
}

export async function redisGet(key: string): Promise<string | null | undefined> {
  const res = await redisCommand('GET', key);
  if (res === undefined) return undefined;
  return typeof res === 'string' ? res : null;
}

export async function redisSet(
  key: string,
  value: string,
  ttlMs?: number
): Promise<boolean> {
  const args: Array<string | number> =
    ttlMs && ttlMs > 0 ? ['SET', key, value, 'PX', Math.round(ttlMs)] : ['SET', key, value];
  const res = await redisCommand(...args);
  return res === 'OK';
}

export async function redisDel(...keys: string[]): Promise<boolean> {
  if (keys.length === 0) return true;
  const res = await redisCommand('DEL', ...keys);
  return typeof res === 'number';
}

const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local cutoff = tonumber(ARGV[2])
local window = tonumber(ARGV[3])
local maxReq = tonumber(ARGV[4])
local member = ARGV[5]
redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
local count = redis.call('ZCARD', key)
if count >= maxReq then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local oldestScore = now
  if oldest[2] then oldestScore = tonumber(oldest[2]) end
  local retryAfter = math.max(1, math.ceil((oldestScore + window - now) / 1000))
  return {0, 0, retryAfter}
end
redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
return {1, maxReq - (count + 1), 0}
`.trim();

export async function redisSlidingWindowLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number } | null> {
  const now = Date.now();
  const cutoff = now - windowMs;
  const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;
  const res = await redisCommand(
    'EVAL',
    SLIDING_WINDOW_LUA,
    1,
    key,
    now,
    cutoff,
    windowMs,
    maxRequests,
    member
  );
  if (!Array.isArray(res) || res.length < 3) {
    return null;
  }
  return {
    allowed: Number(res[0]) === 1,
    remaining: Math.max(0, Number(res[1]) || 0),
    retryAfterSec: Math.max(0, Number(res[2]) || 0),
  };
}

async function ensureSubscriberSocket(): Promise<void> {
  const rawUrl = process.env.REDIS_URL?.trim() || '';
  const cfg = parseRedisUrl(rawUrl);
  if (!cfg) return;

  const state = getState();
  if (state.subSocket && !state.subSocket.destroyed) return;
  if (state.subConnecting) return;

  state.subConnecting = true;
  try {
    const sock = await openTcpSocket(cfg);
    state.subSocket = sock;
    state.subBuffer = Buffer.alloc(0);
    if (typeof sock.unref === 'function') sock.unref();

    // Queue handshake auth/select/subscribe commands; read loop ignores non-message replies cleanly
    if (cfg.password) {
      const authArgs = cfg.username
        ? ['AUTH', cfg.username, cfg.password]
        : ['AUTH', cfg.password];
      sock.write(encodeRespCommand(authArgs));
    }
    if (cfg.db > 0) {
      sock.write(encodeRespCommand(['SELECT', cfg.db]));
    }

    const channels = Array.from(state.subHandlers.keys());
    if (channels.length > 0) {
      sock.write(encodeRespCommand(['SUBSCRIBE', ...channels]));
    }

    sock.on('data', (chunk: Buffer) => {
      state.subBuffer = Buffer.concat([state.subBuffer, chunk]);
      while (state.subBuffer.length > 0) {
        const parsed = parseRespFrame(state.subBuffer, 0);
        if (!parsed.complete) break;
        state.subBuffer = state.subBuffer.subarray(parsed.nextOffset);
        if (
          Array.isArray(parsed.value) &&
          parsed.value.length >= 3 &&
          parsed.value[0] === 'message' &&
          typeof parsed.value[1] === 'string' &&
          typeof parsed.value[2] === 'string'
        ) {
          const handlers = state.subHandlers.get(parsed.value[1]);
          if (handlers) {
            for (const fn of Array.from(handlers)) {
              try {
                fn(parsed.value[2]);
              } catch {
                // Isolate subscriber listener errors
              }
            }
          }
        }
      }
    });

    const scheduleReconnect = () => {
      if (state.subSocket === sock) {
        state.subSocket = null;
      }
      if (state.subHandlers.size > 0 && !state.subReconnectTimer && isRedisConfigured()) {
        state.subReconnectTimer = setTimeout(() => {
          state.subReconnectTimer = null;
          void ensureSubscriberSocket();
        }, 3000);
        if (typeof state.subReconnectTimer.unref === 'function') {
          state.subReconnectTimer.unref();
        }
      }
    };

    sock.once('error', scheduleReconnect);
    sock.once('close', scheduleReconnect);
  } catch {
    state.subSocket = null;
  } finally {
    state.subConnecting = false;
  }
}

export function subscribeRedisChannel(
  channel: string,
  handler: (message: string) => void
): () => void {
  const state = getState();
  let set = state.subHandlers.get(channel);
  const isNewChannel = !set;
  if (!set) {
    set = new Set();
    state.subHandlers.set(channel, set);
  }
  set.add(handler);

  if (isRedisConfigured()) {
    if (state.subSocket && !state.subSocket.destroyed) {
      if (isNewChannel) {
        state.subSocket.write(encodeRespCommand(['SUBSCRIBE', channel]));
      }
    } else {
      void ensureSubscriberSocket();
    }
  }

  return () => {
    const handlers = state.subHandlers.get(channel);
    if (!handlers) return;
    handlers.delete(handler);
    if (handlers.size === 0) {
      state.subHandlers.delete(channel);
      if (state.subSocket && !state.subSocket.destroyed) {
        try {
          state.subSocket.write(encodeRespCommand(['UNSUBSCRIBE', channel]));
        } catch {
          // ignore
        }
      }
    }
  };
}

export async function publishRedisChannel(channel: string, message: string): Promise<boolean> {
  if (!isRedisConfigured()) return false;
  const res = await redisCommand('PUBLISH', channel, message);
  return typeof res === 'number';
}

export function resetRedisAdapterForTests(): void {
  const state = getState();
  if (state.subReconnectTimer) {
    clearTimeout(state.subReconnectTimer);
    state.subReconnectTimer = null;
  }
  rejectPendingQueue(state, 'Redis adapter reset');
  if (state.cmdSocket && !state.cmdSocket.destroyed) {
    state.cmdSocket.destroy();
  }
  if (state.subSocket && !state.subSocket.destroyed) {
    state.subSocket.destroy();
  }
  state.cmdSocket = null;
  state.cmdConnecting = null;
  state.cmdBuffer = Buffer.alloc(0);
  state.lastErrorAt = 0;
  state.subSocket = null;
  state.subConnecting = false;
  state.subBuffer = Buffer.alloc(0);
  state.subHandlers.clear();
  state.configKey = null;
}
