import 'server-only';
import net from 'node:net';
import mongoose, { type Connection } from 'mongoose';

interface CachedPool {
  conn: Connection | null;
  promise: Promise<Connection | null> | null;
  uri: string;
  dbName: string;
  lastFailedAt: number;
  cooldownMs: number;
  warnedUri: string;
}

const REMOTE_COOLDOWN_MS = 15_000;
const LOCAL_COOLDOWN_MS = 60_000;
const LOCAL_PROBE_TIMEOUT_MS = 400;

declare global {
  var __tmAdminMongoPool: CachedPool | undefined;
}

function getCache(): CachedPool {
  if (!globalThis.__tmAdminMongoPool) {
    globalThis.__tmAdminMongoPool = {
      conn: null,
      promise: null,
      uri: '',
      dbName: '',
      lastFailedAt: 0,
      cooldownMs: REMOTE_COOLDOWN_MS,
      warnedUri: '',
    };
  }
  return globalThis.__tmAdminMongoPool;
}

interface LoopbackTarget {
  host: string;
  port: number;
}

/**
 * Extracts a single local loopback target (127.0.0.1 / localhost / ::1) from a standard mongodb:// URI.
 * Returns null for mongodb+srv://, multi-host replica sets, or remote hosts.
 */
function parseLoopbackTarget(uri: string): LoopbackTarget | null {
  if (!uri.toLowerCase().startsWith('mongodb://')) {
    return null;
  }
  try {
    // Strip credentials and query/path to inspect the host list safely
    const withoutScheme = uri.slice('mongodb://'.length);
    const authorityEnd = withoutScheme.search(/[/?#]/);
    const authority = authorityEnd === -1 ? withoutScheme : withoutScheme.slice(0, authorityEnd);
    const atIndex = authority.lastIndexOf('@');
    const hostPart = atIndex === -1 ? authority : authority.slice(atIndex + 1);

    // Multi-host seed list: let Mongoose handle replica set discovery directly
    if (!hostPart || hostPart.includes(',')) {
      return null;
    }

    let host = hostPart;
    let port = 27017;

    if (hostPart.startsWith('[')) {
      const closeBracket = hostPart.indexOf(']');
      if (closeBracket === -1) return null;
      host = hostPart.slice(1, closeBracket);
      const rest = hostPart.slice(closeBracket + 1);
      if (rest.startsWith(':')) {
        const parsedPort = Number.parseInt(rest.slice(1), 10);
        if (!Number.isFinite(parsedPort) || parsedPort <= 0 || parsedPort > 65535) return null;
        port = parsedPort;
      }
    } else {
      const colonIndex = hostPart.lastIndexOf(':');
      if (colonIndex !== -1) {
        host = hostPart.slice(0, colonIndex);
        const parsedPort = Number.parseInt(hostPart.slice(colonIndex + 1), 10);
        if (!Number.isFinite(parsedPort) || parsedPort <= 0 || parsedPort > 65535) return null;
        port = parsedPort;
      }
    }

    const normalizedHost = host.trim().toLowerCase();
    if (normalizedHost === '127.0.0.1' || normalizedHost === 'localhost' || normalizedHost === '::1') {
      return { host: normalizedHost === 'localhost' ? '127.0.0.1' : normalizedHost, port };
    }
    return null;
  } catch {
    return null;
  }
}

function probeTcpReachable(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const socket = net.createConnection({ host, port });

    const finish = (reachable: boolean) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(reachable);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'unknown';
  return raw.replace(/mongodb(\+srv)?:\/\/\S+/gi, '[REDACTED_URI]');
}

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

/**
 * Fail-fast singleton MongoDB connection pool cached on globalThis.
 * Reads MONGODB_URI and MONGODB_DB_NAME exclusively on the server.
 */
export async function getMongoConnection(): Promise<Connection | null> {
  const uri = process.env.MONGODB_URI?.trim() ?? '';
  const dbName = process.env.MONGODB_DB_NAME?.trim() ?? '';

  if (!uri) {
    return null;
  }

  const cache = getCache();

  // If env values changed, reset failure state and close any previous pool cleanly
  if (cache.uri !== uri || cache.dbName !== dbName) {
    if (cache.conn) {
      try {
        await cache.conn.close();
      } catch {
        // Ignore close error during pool swap
      }
    }
    cache.conn = null;
    cache.promise = null;
    cache.lastFailedAt = 0;
    cache.warnedUri = '';
  }

  if (cache.conn && cache.conn.readyState === 1) {
    return cache.conn;
  }

  if (cache.promise) {
    return cache.promise;
  }

  if (cache.lastFailedAt && Date.now() - cache.lastFailedAt < cache.cooldownMs) {
    return null;
  }

  cache.uri = uri;
  cache.dbName = dbName;

  cache.promise = (async () => {
    const loopback = parseLoopbackTarget(uri);
    if (loopback) {
      const reachable = await probeTcpReachable(
        loopback.host,
        loopback.port,
        LOCAL_PROBE_TIMEOUT_MS
      );
      if (!reachable) {
        cache.conn = null;
        cache.cooldownMs = LOCAL_COOLDOWN_MS;
        cache.lastFailedAt = Date.now();
        if (cache.warnedUri !== uri) {
          cache.warnedUri = uri;
          console.warn(
            `[mongodb] Local MongoDB at ${loopback.host}:${loopback.port} is unreachable; running in offline fallback mode until a MongoDB server is available.`
          );
        }
        return null;
      }
    }

    let conn: Connection | null = null;
    try {
      conn = mongoose.createConnection(uri, {
        dbName: dbName || undefined,
        maxPoolSize: 10,
        bufferCommands: false,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 20000,
      });

      await conn.asPromise();

      conn.on('error', () => {
        cache.conn = null;
        cache.promise = null;
      });
      conn.on('disconnected', () => {
        cache.conn = null;
        cache.promise = null;
      });

      cache.conn = conn;
      cache.lastFailedAt = 0;
      cache.cooldownMs = REMOTE_COOLDOWN_MS;
      cache.warnedUri = '';
      return conn;
    } catch (err) {
      if (conn) {
        await conn.close().catch(() => {});
      }
      if (cache.warnedUri !== uri) {
        cache.warnedUri = uri;
        console.warn('[mongodb] Connection unavailable:', sanitizeErrorMessage(err));
      }
      cache.conn = null;
      cache.cooldownMs = loopback ? LOCAL_COOLDOWN_MS : REMOTE_COOLDOWN_MS;
      cache.lastFailedAt = Date.now();
      return null;
    } finally {
      cache.promise = null;
    }
  })();

  return cache.promise;
}
