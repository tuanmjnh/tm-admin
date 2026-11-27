import 'server-only';
import mongoose, { type Connection } from 'mongoose';

interface CachedPool {
  conn: Connection | null;
  promise: Promise<Connection | null> | null;
  uri: string;
  dbName: string;
  lastFailedAt: number;
}

const COOLDOWN_MS = 15_000;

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
    };
  }
  return globalThis.__tmAdminMongoPool;
}

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

/**
 * Fail-fast singleton MongoDB Atlas connection pool cached on globalThis.
 * Reads MONGODB_URI and MONGODB_DB_NAME exclusively on the server.
 */
export async function getMongoConnection(): Promise<Connection | null> {
  const uri = process.env.MONGODB_URI?.trim() ?? '';
  const dbName = process.env.MONGODB_DB_NAME?.trim() ?? '';

  if (!uri) {
    return null;
  }

  const cache = getCache();

  // If env values changed, close the previous pool cleanly
  if (cache.conn && (cache.uri !== uri || cache.dbName !== dbName)) {
    try {
      await cache.conn.close();
    } catch {
      // Ignore close error during pool swap
    }
    cache.conn = null;
    cache.promise = null;
  }

  if (cache.conn && cache.conn.readyState === 1) {
    return cache.conn;
  }

  if (cache.promise) {
    return cache.promise;
  }

  if (cache.lastFailedAt && Date.now() - cache.lastFailedAt < COOLDOWN_MS) {
    return null;
  }

  cache.uri = uri;
  cache.dbName = dbName;

  cache.promise = (async () => {
    try {
      const conn = mongoose.createConnection(uri, {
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
      return conn;
    } catch (err) {
      console.error('[mongodb] Connection failed:', err instanceof Error ? err.message : 'unknown');
      cache.conn = null;
      cache.lastFailedAt = Date.now();
      return null;
    } finally {
      cache.promise = null;
    }
  })();

  return cache.promise;
}
