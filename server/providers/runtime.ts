import 'server-only';
import crypto from 'node:crypto';
import {
  getFallbackModelsForProvider,
  PROVIDER_CATALOG,
  type ProviderAdminDTO,
  type ProviderDefinition,
  type ProviderGroup,
  type ProviderModelItem,
  type SecretFieldStatus,
} from '@/lib/providerCatalog';
import {
  getMongoConnection,
  getMongoDiagnostics,
  type MongoDiagnosticReason,
} from '@/server/db/mongodb';
import { getProviderConfigModel } from '@/server/models/ProviderConfig';

interface FallbackProviderDoc {
  enabled: boolean;
  config: Record<string, string>;
  encryptedSecrets: Record<string, string>;
  models: ProviderModelItem[];
  modelsSyncedAt: Date | null;
  updatedAt: Date;
}

const globalForProviderFallback = globalThis as unknown as {
  __tmProviderFallbackStore?: Map<string, FallbackProviderDoc>;
};

function getFallbackProviderStore(): Map<string, FallbackProviderDoc> {
  if (!globalForProviderFallback.__tmProviderFallbackStore) {
    globalForProviderFallback.__tmProviderFallbackStore = new Map();
  }
  return globalForProviderFallback.__tmProviderFallbackStore;
}

export function sanitizeProviderModels(input: unknown): ProviderModelItem[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: ProviderModelItem[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, 180) : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const cleaned: ProviderModelItem = { id };
    if (typeof item.name === 'string' && item.name.trim()) {
      cleaned.name = item.name.trim().slice(0, 180);
    }
    if (typeof item.ownedBy === 'string' && item.ownedBy.trim()) {
      cleaned.ownedBy = item.ownedBy.trim().slice(0, 120);
    }
    if (typeof item.description === 'string' && item.description.trim()) {
      cleaned.description = item.description.trim().slice(0, 320);
    }
    if (
      typeof item.contextWindow === 'number' &&
      Number.isFinite(item.contextWindow) &&
      item.contextWindow > 0
    ) {
      cleaned.contextWindow = Math.round(item.contextWindow);
    }
    out.push(cleaned);
    if (out.length >= 500) break;
  }
  return out;
}

const globalForProviderKey = globalThis as unknown as {
  __tmProviderEphemeralKey?: Buffer;
};

const MIN_DEDICATED_PROVIDER_KEY_LENGTH = 16;

function deriveV2KeyFromMaterial(material: string): Buffer {
  return crypto
    .createHash('sha256')
    .update(`tm-admin:provider-secret:v2:${material}`)
    .digest();
}

function deriveV1KeyFromMaterial(material: string): Buffer {
  return crypto.createHash('sha256').update(material).digest();
}

function getDedicatedProviderKeyMaterial(): string {
  const key = process.env.TM_PROVIDER_SECRET_KEY?.trim() || '';
  return key.length >= MIN_DEDICATED_PROVIDER_KEY_LENGTH ? key : '';
}

function getPreviousProviderKeyMaterial(): string {
  const key = process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS?.trim() || '';
  return key.length >= MIN_DEDICATED_PROVIDER_KEY_LENGTH ? key : '';
}

function deriveLegacyV1EncryptionKey(): Buffer {
  const material =
    process.env.TM_PROVIDER_SECRET_KEY?.trim() ||
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.TM_ADMIN_SERVICE_KEY?.trim() ||
    process.env.MONGODB_URI?.trim() ||
    (process.env.NODE_ENV !== 'production' ? `tm-admin-dev-keystore:${process.cwd()}` : '');
  if (material && material.length >= 8) {
    return deriveV1KeyFromMaterial(material);
  }
  if (!globalForProviderKey.__tmProviderEphemeralKey) {
    globalForProviderKey.__tmProviderEphemeralKey = crypto.randomBytes(32);
  }
  return globalForProviderKey.__tmProviderEphemeralKey;
}

function aesGcmEncryptWithKey(version: 'v1' | 'v2', plain: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${version}:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function aesGcmDecryptWithKey(parts: string[], key: Buffer): string | null {
  try {
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const encrypted = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function getProviderCiphertextVersion(payload: string): 'v1' | 'v2' | 'unknown' {
  if (payload.startsWith('v2:')) return 'v2';
  if (payload.startsWith('v1:')) return 'v1';
  return 'unknown';
}

/**
 * Encrypts a provider secret using AES-256-GCM.
 * Uses versioned `v2:` domain-separated derivation when `TM_PROVIDER_SECRET_KEY` (>= 16 chars)
 * is configured, falling back to `v1:` for legacy/dev environments.
 */
export function encryptProviderSecret(plain: string): string {
  const dedicated = getDedicatedProviderKeyMaterial();
  if (dedicated) {
    return aesGcmEncryptWithKey('v2', plain, deriveV2KeyFromMaterial(dedicated));
  }
  return aesGcmEncryptWithKey('v1', plain, deriveLegacyV1EncryptionKey());
}

/**
 * Decrypts `v2:` and `v1:` provider ciphertexts, trying active and previous keys
 * (`TM_PROVIDER_SECRET_KEY_PREVIOUS`) so key rotation works without downtime (S-06).
 */
export function decryptProviderSecret(payload: string): string {
  if (!payload) return '';
  const parts = payload.split(':');
  if (parts.length !== 4) return '';
  const version = parts[0];

  const candidateKeys: Buffer[] = [];
  const dedicated = getDedicatedProviderKeyMaterial();
  const previous = getPreviousProviderKeyMaterial();

  if (version === 'v2') {
    if (dedicated) candidateKeys.push(deriveV2KeyFromMaterial(dedicated));
    if (previous) candidateKeys.push(deriveV2KeyFromMaterial(previous));
  } else if (version === 'v1') {
    candidateKeys.push(deriveLegacyV1EncryptionKey());
    if (previous) candidateKeys.push(deriveV1KeyFromMaterial(previous));
    // Also try fallback env materials individually if TM_PROVIDER_SECRET_KEY was newly added
    for (const fallback of [
      process.env.AUTH_SESSION_SECRET?.trim(),
      process.env.TM_ADMIN_SERVICE_KEY?.trim(),
      process.env.MONGODB_URI?.trim(),
      process.env.NODE_ENV !== 'production' ? `tm-admin-dev-keystore:${process.cwd()}` : '',
    ]) {
      if (fallback && fallback.length >= 8) {
        candidateKeys.push(deriveV1KeyFromMaterial(fallback));
      }
    }
  } else {
    return '';
  }

  for (const key of candidateKeys) {
    const decrypted = aesGcmDecryptWithKey(parts, key);
    if (decrypted !== null) return decrypted;
  }
  return '';
}

/**
 * Re-encrypts a `v1:` or previous-key `v2:` ciphertext under the active `TM_PROVIDER_SECRET_KEY` (`v2:`).
 * Throws if `TM_PROVIDER_SECRET_KEY` is missing or shorter than 16 characters.
 */
export function reencryptProviderCiphertext(payload: string): {
  rotated: boolean;
  payload: string;
  fromVersion: 'v1' | 'v2' | 'unknown';
  toVersion: 'v2';
} {
  const dedicated = getDedicatedProviderKeyMaterial();
  if (!dedicated) {
    throw new Error(
      `TM_PROVIDER_SECRET_KEY (>= ${MIN_DEDICATED_PROVIDER_KEY_LENGTH} chars) is required for v2 key rotation.`
    );
  }
  const fromVersion = getProviderCiphertextVersion(payload);
  const activeV2Key = deriveV2KeyFromMaterial(dedicated);

  // Already encrypted with the current active v2 key?
  if (fromVersion === 'v2') {
    const parts = payload.split(':');
    if (parts.length === 4 && aesGcmDecryptWithKey(parts, activeV2Key) !== null) {
      return { rotated: false, payload, fromVersion: 'v2', toVersion: 'v2' };
    }
  }

  const plain = decryptProviderSecret(payload);
  if (!plain) {
    throw new Error('Unable to decrypt existing ciphertext with active or previous provider keys.');
  }

  return {
    rotated: true,
    payload: aesGcmEncryptWithKey('v2', plain, activeV2Key),
    fromVersion,
    toVersion: 'v2',
  };
}

export function maskSecretValue(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function mapToPlainObject(mapLike: unknown): Record<string, string> {
  if (!mapLike) return {};
  if (mapLike instanceof Map) {
    return Object.fromEntries(Array.from(mapLike.entries()).map(([k, v]) => [String(k), String(v ?? '')]));
  }
  if (typeof mapLike === 'object') {
    return Object.fromEntries(
      Object.entries(mapLike as Record<string, unknown>).map(([k, v]) => [k, String(v ?? '')])
    );
  }
  return {};
}

function parseCloudinaryEnvUrl(): { cloudName: string; apiKey: string; apiSecret: string } {
  const raw = process.env.CLOUDINARY_URL?.trim() || '';
  const match = raw.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
  if (!match) return { cloudName: '', apiKey: '', apiSecret: '' };
  return {
    apiKey: decodeURIComponent(match[1]),
    apiSecret: decodeURIComponent(match[2]),
    cloudName: match[3].trim(),
  };
}

function getProviderEnvFallback(defKey: string, fieldKey: string, envVar?: string): string {
  const direct = envVar ? process.env[envVar]?.trim() || '' : '';
  if (direct) return direct;
  if (defKey === 'infra:cloudinary') {
    const parsed = parseCloudinaryEnvUrl();
    if (fieldKey === 'cloudName') return parsed.cloudName;
    if (fieldKey === 'apiKey') return parsed.apiKey;
    if (fieldKey === 'apiSecret') return parsed.apiSecret;
  }
  return '';
}

function buildAdminDto(
  def: ProviderDefinition,
  doc?: {
    enabled?: boolean;
    config?: unknown;
    encryptedSecrets?: unknown;
    models?: unknown;
    modelsSyncedAt?: Date | null;
    updatedAt?: Date;
  }
): ProviderAdminDTO {
  const dbConfig = mapToPlainObject(doc?.config);
  const dbEncryptedSecrets = mapToPlainObject(doc?.encryptedSecrets);

  const config: Record<string, string> = {};
  for (const field of def.configFields) {
    const dbVal = dbConfig[field.key];
    const envVal = getProviderEnvFallback(def.key, field.key, field.envVar);
    const defaultVal = field.key === 'baseUrl' && def.defaultBaseUrl ? def.defaultBaseUrl : '';
    config[field.key] = dbVal !== undefined && dbVal !== '' ? dbVal : envVal || defaultVal;
  }

  const secrets: Record<string, SecretFieldStatus> = {};
  let hasAnySecret = false;
  for (const field of def.secretFields) {
    const encrypted = dbEncryptedSecrets[field.key];
    const decrypted = encrypted ? decryptProviderSecret(encrypted) : '';
    const envVal = getProviderEnvFallback(def.key, field.key, field.envVar);

    if (decrypted) {
      hasAnySecret = true;
      secrets[field.key] = {
        configured: true,
        source: 'database',
        masked: maskSecretValue(decrypted),
        envVar: field.envVar,
      };
    } else if (envVal) {
      hasAnySecret = true;
      secrets[field.key] = {
        configured: true,
        source: 'env',
        masked: maskSecretValue(envVal),
        envVar: field.envVar,
      };
    } else {
      secrets[field.key] = {
        configured: false,
        source: 'none',
        masked: '',
        envVar: field.envVar,
      };
    }
  }

  const storedModels = sanitizeProviderModels(doc?.models);
  const models =
    storedModels.length > 0 ? storedModels : getFallbackModelsForProvider(def);

  return {
    key: def.key,
    group: def.group,
    category: def.category,
    name: def.name,
    description: def.description,
    descriptionVi: def.descriptionVi,
    badge: def.badge,
    enabled: doc?.enabled ?? hasAnySecret,
    config,
    secrets,
    models,
    modelsSyncedAt: doc?.modelsSyncedAt ? new Date(doc.modelsSyncedAt).toISOString() : null,
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export async function listProvidersForAdmin(group?: ProviderGroup): Promise<{
  connected: boolean;
  dbReason: MongoDiagnosticReason | null;
  items: ProviderAdminDTO[];
}> {
  const defs = group ? PROVIDER_CATALOG.filter((d) => d.group === group) : PROVIDER_CATALOG;
  const conn = await getMongoConnection();
  if (!conn) {
    const store = getFallbackProviderStore();
    const diag = getMongoDiagnostics();
    return {
      connected: false,
      dbReason: diag.reason ?? 'unknown',
      items: defs.map((def) => buildAdminDto(def, store.get(def.key))),
    };
  }

  const Model = getProviderConfigModel(conn);
  const docs = await Model.find({ key: { $in: defs.map((d) => d.key) } }).lean();
  const byKey = new Map(docs.map((d) => [d.key, d]));

  return {
    connected: true,
    dbReason: null,
    items: defs.map((def) => buildAdminDto(def, byKey.get(def.key))),
  };
}

export async function upsertProviderConfig(params: {
  key: string;
  enabled: boolean;
  config: Record<string, string>;
  secrets?: Record<string, string>;
  clearSecrets?: string[];
  models?: ProviderModelItem[];
  modelsSyncedAt?: string | null;
  updatedBy: string;
}): Promise<{ connected: boolean; item?: ProviderAdminDTO }> {
  const def = PROVIDER_CATALOG.find((d) => d.key === params.key);
  if (!def) {
    throw new Error(`Unknown provider key: ${params.key}`);
  }

  const conn = await getMongoConnection();
  if (!conn) {
    const store = getFallbackProviderStore();
    const existing = store.get(def.key);
    const nextSecrets: Record<string, string> = { ...(existing?.encryptedSecrets ?? {}) };
    for (const secretKey of params.clearSecrets ?? []) {
      delete nextSecrets[secretKey];
    }
    for (const field of def.secretFields) {
      const incoming = params.secrets?.[field.key]?.trim();
      if (incoming) {
        nextSecrets[field.key] = encryptProviderSecret(incoming);
      }
    }
    const nextConfig: Record<string, string> = { ...(existing?.config ?? {}) };
    for (const field of def.configFields) {
      const val = params.config?.[field.key];
      if (typeof val === 'string') {
        nextConfig[field.key] = val.trim();
      }
    }
    const nextModels =
      params.models !== undefined ? sanitizeProviderModels(params.models) : existing?.models ?? [];
    let nextModelsSyncedAt = existing?.modelsSyncedAt ?? null;
    if (params.models !== undefined) {
      if (params.modelsSyncedAt) {
        const parsedDate = new Date(params.modelsSyncedAt);
        nextModelsSyncedAt = Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
      } else if (params.modelsSyncedAt === null) {
        nextModelsSyncedAt = null;
      }
    }
    const savedDoc: FallbackProviderDoc = {
      enabled: params.enabled,
      config: nextConfig,
      encryptedSecrets: nextSecrets,
      models: nextModels,
      modelsSyncedAt: nextModelsSyncedAt,
      updatedAt: new Date(),
    };
    store.set(def.key, savedDoc);
    return {
      connected: false,
      item: buildAdminDto(def, savedDoc),
    };
  }

  const Model = getProviderConfigModel(conn);
  const existing = await Model.findOne({ key: def.key }).lean();
  const nextSecrets = mapToPlainObject(existing?.encryptedSecrets);

  for (const secretKey of params.clearSecrets ?? []) {
    delete nextSecrets[secretKey];
  }

  for (const field of def.secretFields) {
    const incoming = params.secrets?.[field.key]?.trim();
    if (incoming) {
      nextSecrets[field.key] = encryptProviderSecret(incoming);
    }
  }

  const nextConfig: Record<string, string> = {};
  for (const field of def.configFields) {
    const val = params.config?.[field.key];
    if (typeof val === 'string') {
      nextConfig[field.key] = val.trim();
    }
  }

  const updatePayload: Record<string, unknown> = {
    key: def.key,
    group: def.group,
    category: def.category,
    enabled: params.enabled,
    config: nextConfig,
    encryptedSecrets: nextSecrets,
    updatedBy: params.updatedBy,
  };

  if (params.models !== undefined) {
    updatePayload.models = sanitizeProviderModels(params.models);
    if (params.modelsSyncedAt) {
      const parsedDate = new Date(params.modelsSyncedAt);
      updatePayload.modelsSyncedAt = Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
    } else if (params.modelsSyncedAt === null) {
      updatePayload.modelsSyncedAt = null;
    }
  }

  const updated = await Model.findOneAndUpdate(
    { key: def.key },
    { $set: updatePayload },
    { upsert: true, new: true }
  ).lean();

  return {
    connected: true,
    item: buildAdminDto(def, updated ?? undefined),
  };
}

export async function saveProviderModels(params: {
  key: string;
  models: ProviderModelItem[];
  defaultModelIfEmpty?: string;
  updatedBy: string;
}): Promise<{ connected: boolean; item?: ProviderAdminDTO }> {
  const def = PROVIDER_CATALOG.find((d) => d.key === params.key);
  if (!def) {
    throw new Error(`Unknown provider key: ${params.key}`);
  }

  const conn = await getMongoConnection();
  if (!conn) {
    const store = getFallbackProviderStore();
    const existing = store.get(def.key);
    const existingConfig: Record<string, string> = { ...(existing?.config ?? {}) };
    const sanitized = sanitizeProviderModels(params.models);
    if (!existingConfig.defaultModel && params.defaultModelIfEmpty) {
      existingConfig.defaultModel = params.defaultModelIfEmpty.trim();
    }
    const savedDoc: FallbackProviderDoc = {
      enabled: existing?.enabled ?? true,
      config: existingConfig,
      encryptedSecrets: { ...(existing?.encryptedSecrets ?? {}) },
      models: sanitized,
      modelsSyncedAt: new Date(),
      updatedAt: new Date(),
    };
    store.set(def.key, savedDoc);
    return {
      connected: false,
      item: buildAdminDto(def, savedDoc),
    };
  }

  const Model = getProviderConfigModel(conn);
  const existing = await Model.findOne({ key: def.key }).lean();
  const existingConfig = mapToPlainObject(existing?.config);
  const sanitized = sanitizeProviderModels(params.models);

  if (!existingConfig.defaultModel && params.defaultModelIfEmpty) {
    existingConfig.defaultModel = params.defaultModelIfEmpty.trim();
  }

  const updated = await Model.findOneAndUpdate(
    { key: def.key },
    {
      $set: {
        key: def.key,
        group: def.group,
        category: def.category,
        config: existingConfig,
        models: sanitized,
        modelsSyncedAt: new Date(),
        updatedBy: params.updatedBy,
      },
      $setOnInsert: {
        enabled: true,
        encryptedSecrets: {},
      },
    },
    { upsert: true, new: true }
  ).lean();

  return {
    connected: true,
    item: buildAdminDto(def, updated ?? undefined),
  };
}

/**
 * Resolves live decrypted provider credentials server-side (DB override first, .env fallback).
 */
export async function resolveProviderRuntime(key: string): Promise<{
  enabled: boolean;
  config: Record<string, string>;
  secrets: Record<string, string>;
}> {
  const def = PROVIDER_CATALOG.find((d) => d.key === key);
  if (!def) {
    return { enabled: false, config: {}, secrets: {} };
  }

  const conn = await getMongoConnection();
  const Model = conn ? getProviderConfigModel(conn) : null;
  const doc = Model
    ? await Model.findOne({ key: def.key }).lean()
    : getFallbackProviderStore().get(def.key) ?? null;

  const dbConfig = mapToPlainObject(doc?.config);
  const dbEncrypted = mapToPlainObject(doc?.encryptedSecrets);

  const config: Record<string, string> = {};
  for (const field of def.configFields) {
    const dbVal = dbConfig[field.key];
    const envVal = getProviderEnvFallback(def.key, field.key, field.envVar);
    const defaultVal = field.key === 'baseUrl' && def.defaultBaseUrl ? def.defaultBaseUrl : '';
    config[field.key] = dbVal !== undefined && dbVal !== '' ? dbVal : envVal || defaultVal;
  }

  const secrets: Record<string, string> = {};
  let hasSecret = false;
  for (const field of def.secretFields) {
    const decrypted = dbEncrypted[field.key] ? decryptProviderSecret(dbEncrypted[field.key]) : '';
    const envVal = getProviderEnvFallback(def.key, field.key, field.envVar);
    const resolved = decrypted || envVal;
    if (resolved) hasSecret = true;
    secrets[field.key] = resolved;
  }

  return {
    enabled: doc ? Boolean(doc.enabled) : hasSecret,
    config,
    secrets,
  };
}
