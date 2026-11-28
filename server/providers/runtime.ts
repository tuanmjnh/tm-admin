import 'server-only';
import crypto from 'node:crypto';
import {
  PROVIDER_CATALOG,
  type ProviderAdminDTO,
  type ProviderDefinition,
  type ProviderGroup,
  type SecretFieldStatus,
} from '@/lib/providerCatalog';
import { getMongoConnection } from '@/server/db/mongodb';
import { getProviderConfigModel } from '@/server/models/ProviderConfig';

function deriveEncryptionKey(): Buffer {
  const material =
    process.env.TM_PROVIDER_SECRET_KEY?.trim() ||
    process.env.ADMIN_PASSCODE?.trim() ||
    process.env.TM_ADMIN_SERVICE_KEY?.trim() ||
    process.env.MONGODB_URI?.trim() ||
    'tm-admin-local-dev-keystore';
  return crypto.createHash('sha256').update(material).digest();
}

export function encryptProviderSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const key = deriveEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptProviderSecret(payload: string): string {
  if (!payload || !payload.startsWith('v1:')) return '';
  const parts = payload.split(':');
  if (parts.length !== 4) return '';
  try {
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const encrypted = Buffer.from(parts[3], 'hex');
    const key = deriveEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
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
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export async function listProvidersForAdmin(group?: ProviderGroup): Promise<{
  connected: boolean;
  items: ProviderAdminDTO[];
}> {
  const defs = group ? PROVIDER_CATALOG.filter((d) => d.group === group) : PROVIDER_CATALOG;
  const conn = await getMongoConnection();
  if (!conn) {
    return {
      connected: false,
      items: defs.map((def) => buildAdminDto(def)),
    };
  }

  const Model = getProviderConfigModel(conn);
  const docs = await Model.find({ key: { $in: defs.map((d) => d.key) } }).lean();
  const byKey = new Map(docs.map((d) => [d.key, d]));

  return {
    connected: true,
    items: defs.map((def) => buildAdminDto(def, byKey.get(def.key))),
  };
}

export async function upsertProviderConfig(params: {
  key: string;
  enabled: boolean;
  config: Record<string, string>;
  secrets?: Record<string, string>;
  clearSecrets?: string[];
  updatedBy: string;
}): Promise<{ connected: boolean; item?: ProviderAdminDTO }> {
  const def = PROVIDER_CATALOG.find((d) => d.key === params.key);
  if (!def) {
    throw new Error(`Unknown provider key: ${params.key}`);
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return { connected: false };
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

  const updated = await Model.findOneAndUpdate(
    { key: def.key },
    {
      $set: {
        key: def.key,
        group: def.group,
        category: def.category,
        enabled: params.enabled,
        config: nextConfig,
        encryptedSecrets: nextSecrets,
        updatedBy: params.updatedBy,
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
  const doc = Model ? await Model.findOne({ key: def.key }).lean() : null;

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
