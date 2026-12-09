import 'server-only';
import net from 'node:net';
import mongoose, { type Connection } from 'mongoose';
import {
  createMongoConnectionManager,
  redactMongoUriCredentials,
  type MongoConnectionManager,
} from '@tuanmjnh/tm-mongo';

const POOL_NAME = 'tm-admin';
const REMOTE_COOLDOWN_MS = 15_000;
const LOCAL_COOLDOWN_MS = 60_000;
const LOCAL_PROBE_TIMEOUT_MS = 400;

export type MongoDiagnosticReason =
  | 'unconfigured'
  | 'loopback_unreachable'
  | 'auth_failed'
  | 'timeout_or_network'
  | 'invalid_uri'
  | 'unknown';

interface LocalProbeState {
  uri: string;
  lastFailedAt: number;
  warnedUri: string;
  lastReason: MongoDiagnosticReason | null;
}

declare global {
  var __tmAdminMongoManager: MongoConnectionManager<Connection> | undefined;
  var __tmAdminMongoProbeState: LocalProbeState | undefined;
}

function getProbeState(): LocalProbeState {
  if (!globalThis.__tmAdminMongoProbeState) {
    globalThis.__tmAdminMongoProbeState = {
      uri: '',
      lastFailedAt: 0,
      warnedUri: '',
      lastReason: null,
    };
  }
  return globalThis.__tmAdminMongoProbeState;
}

function normalizeEnvString(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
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
    const withoutScheme = uri.slice('mongodb://'.length);
    const authorityEnd = withoutScheme.search(/[/?#]/);
    const authority = authorityEnd === -1 ? withoutScheme : withoutScheme.slice(0, authorityEnd);
    const atIndex = authority.lastIndexOf('@');
    const hostPart = atIndex === -1 ? authority : authority.slice(atIndex + 1);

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

function extractUriMetadata(uri: string): {
  dbNameFromUri: string;
  authSourceFromUri?: string;
  hasCredentials: boolean;
} {
  try {
    const schemeIndex = uri.indexOf('://');
    if (schemeIndex === -1) {
      return { dbNameFromUri: '', hasCredentials: false };
    }
    const rest = uri.slice(schemeIndex + 3);
    const slashIndex = rest.indexOf('/');
    const queryIndex = rest.indexOf('?');

    const authorityEnd =
      slashIndex !== -1 && (queryIndex === -1 || slashIndex < queryIndex)
        ? slashIndex
        : queryIndex !== -1
          ? queryIndex
          : rest.length;
    const authority = rest.slice(0, authorityEnd);
    const hasCredentials = authority.includes('@');

    let dbNameFromUri = '';
    if (slashIndex !== -1 && (queryIndex === -1 || slashIndex < queryIndex)) {
      const rawPath = rest.slice(slashIndex + 1, queryIndex === -1 ? rest.length : queryIndex);
      dbNameFromUri = decodeURIComponent(rawPath.split('/')[0] ?? '').trim();
    }

    let authSourceFromUri: string | undefined;
    if (queryIndex !== -1) {
      const params = new URLSearchParams(rest.slice(queryIndex + 1));
      const rawAuthSource = params.get('authSource')?.trim();
      if (rawAuthSource) {
        authSourceFromUri = rawAuthSource;
      }
    }

    return { dbNameFromUri, authSourceFromUri, hasCredentials };
  } catch {
    return { dbNameFromUri: '', hasCredentials: false };
  }
}

function probeTcpReachable(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let socket: net.Socket;
    try {
      socket = net.createConnection({ host, port });
    } catch {
      resolve(false);
      return;
    }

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

function sanitizeLogMessage(message: string): string {
  return redactMongoUriCredentials(message)
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, '[REDACTED_URI]')
    .replace(/\/\/[^@\s]+@/g, '//[REDACTED]@');
}

function classifyMongoError(message: string): MongoDiagnosticReason {
  if (/auth(entication)?\s+failed|bad auth|unauthorized|not authorized|sasl/i.test(message)) {
    return 'auth_failed';
  }
  if (/invalid scheme|expected connection string|invalid connection string|cannot parse/i.test(message)) {
    return 'invalid_uri';
  }
  if (/timed out|server selection|etimedout|econnrefused|enotfound|querysrv|eai_again|whitelist|ip address|network/i.test(message)) {
    return 'timeout_or_network';
  }
  return 'unknown';
}

function getMongoManager(): MongoConnectionManager<Connection> {
  if (!globalThis.__tmAdminMongoManager) {
    globalThis.__tmAdminMongoManager = createMongoConnectionManager<Connection>({
      cooldownMs: REMOTE_COOLDOWN_MS,
      createConnection: (targetUri, connectOptions) => {
        const meta = extractUriMetadata(targetUri);
        const envAuthSource = normalizeEnvString(process.env.MONGODB_AUTH_SOURCE) || undefined;
        const resolvedAuthSource = meta.authSourceFromUri ?? envAuthSource;
        const opts: mongoose.ConnectOptions = {
          ...connectOptions,
          dbName: connectOptions.dbName || undefined,
        };
        if (resolvedAuthSource) {
          opts.authSource = resolvedAuthSource;
        } else {
          delete opts.authSource;
        }
        return mongoose.createConnection(targetUri, opts);
      },
      log: (level, message) => {
        const safe = sanitizeLogMessage(message);
        const probeState = getProbeState();
        if (level === 'warn') {
          probeState.lastReason = classifyMongoError(safe);
          console.warn(safe);
        } else {
          if (/connected/i.test(safe)) {
            probeState.lastReason = null;
          }
          console.info(safe);
        }
      },
    });
  }
  return globalThis.__tmAdminMongoManager;
}

export function isMongoConfigured(): boolean {
  return Boolean(normalizeEnvString(process.env.MONGODB_URI));
}

export function getMongoDiagnostics(): {
  configured: boolean;
  reason: MongoDiagnosticReason | null;
} {
  const configured = isMongoConfigured();
  if (!configured) {
    return { configured: false, reason: 'unconfigured' };
  }
  return {
    configured: true,
    reason: getProbeState().lastReason,
  };
}

/**
 * Fail-fast singleton MongoDB connection pool backed by @tuanmjnh/tm-mongo
 * with Mongoose injected on the server.
 */
export async function getMongoConnection(): Promise<Connection | null> {
  const uri = normalizeEnvString(process.env.MONGODB_URI);
  const envDbName = normalizeEnvString(process.env.MONGODB_DB_NAME);

  if (!uri) {
    getProbeState().lastReason = 'unconfigured';
    return null;
  }

  const probeState = getProbeState();
  if (probeState.uri !== uri) {
    probeState.uri = uri;
    probeState.lastFailedAt = 0;
    probeState.warnedUri = '';
    probeState.lastReason = null;
  }

  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) {
    probeState.lastReason = 'invalid_uri';
    if (probeState.warnedUri !== uri) {
      probeState.warnedUri = uri;
      console.warn(`[Mongo:${POOL_NAME}] Invalid MONGODB_URI scheme; expected mongodb:// or mongodb+srv://.`);
    }
    return null;
  }

  const loopback = parseLoopbackTarget(uri);
  if (loopback) {
    if (probeState.lastFailedAt && Date.now() - probeState.lastFailedAt < LOCAL_COOLDOWN_MS) {
      probeState.lastReason = 'loopback_unreachable';
      return null;
    }
    const reachable = await probeTcpReachable(
      loopback.host,
      loopback.port,
      LOCAL_PROBE_TIMEOUT_MS
    );
    if (!reachable) {
      probeState.lastFailedAt = Date.now();
      probeState.lastReason = 'loopback_unreachable';
      if (probeState.warnedUri !== uri) {
        probeState.warnedUri = uri;
        console.warn(
          `[Mongo:${POOL_NAME}] Local MongoDB at ${loopback.host}:${loopback.port} is unreachable; operating in offline fallback mode.`
        );
      }
      return null;
    }
    probeState.lastFailedAt = 0;
  }

  const meta = extractUriMetadata(uri);
  const resolvedDbName = envDbName || meta.dbNameFromUri;
  const manager = getMongoManager();

  const isServerless = Boolean(
    process.env.VERCEL ||
      process.env.NETLIFY ||
      process.env.CF_PAGES ||
      process.env.WORKERS_CI ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );

  const conn = await manager.get(uri, resolvedDbName, POOL_NAME, {
    maxPoolSize: isServerless ? 3 : 10,
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 20_000,
    connectTimeoutMS: 10_000,
    authSource: meta.authSourceFromUri,
  });

  if (conn) {
    probeState.lastReason = null;
  } else if (!probeState.lastReason) {
    probeState.lastReason = 'unknown';
  }

  return conn;
}

export async function closeMongoConnection(): Promise<void> {
  if (globalThis.__tmAdminMongoManager) {
    await globalThis.__tmAdminMongoManager.close(POOL_NAME);
  }
}
