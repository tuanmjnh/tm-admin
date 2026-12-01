import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getMongoConnection } from '@/server/db/mongodb';
import { resolveProviderRuntime } from '@/server/providers/runtime';
import type {
  MediaFolder,
  MediaProvider,
  MediaResourceType,
} from '@/server/models/MediaAsset';

const IS_SERVERLESS_RUNTIME = Boolean(
  process.env.VERCEL ||
    process.env.NETLIFY ||
    process.env.CF_PAGES ||
    process.env.WORKERS_CI ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
);

export const LOCAL_UPLOADS_ROOT = IS_SERVERLESS_RUNTIME
  ? path.resolve(os.tmpdir(), 'tm-admin-uploads')
  : path.resolve(process.cwd(), 'storage', 'uploads');

export const ALLOWED_MEDIA_FOLDERS: readonly MediaFolder[] = [
  'products',
  'posts',
  'branding',
  'banners',
  'documents',
  'general',
] as const;

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_MEDIA_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB (video/audio/pdf)

interface AllowedMimeSpec {
  ext: string;
  resourceType: MediaResourceType;
  maxBytes: number;
}

// Explicit allowlist: SVG and HTML/JS are intentionally excluded to prevent stored XSS.
const ALLOWED_MIME_SPECS: Record<string, AllowedMimeSpec> = {
  'image/jpeg': { ext: 'jpg', resourceType: 'image', maxBytes: MAX_IMAGE_UPLOAD_BYTES },
  'image/png': { ext: 'png', resourceType: 'image', maxBytes: MAX_IMAGE_UPLOAD_BYTES },
  'image/webp': { ext: 'webp', resourceType: 'image', maxBytes: MAX_IMAGE_UPLOAD_BYTES },
  'image/gif': { ext: 'gif', resourceType: 'image', maxBytes: MAX_IMAGE_UPLOAD_BYTES },
  'image/avif': { ext: 'avif', resourceType: 'image', maxBytes: MAX_IMAGE_UPLOAD_BYTES },
  'application/pdf': { ext: 'pdf', resourceType: 'document', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
  'video/mp4': { ext: 'mp4', resourceType: 'video', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
  'video/webm': { ext: 'webm', resourceType: 'video', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
  'audio/mpeg': { ext: 'mp3', resourceType: 'audio', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
  'audio/wav': { ext: 'wav', resourceType: 'audio', maxBytes: MAX_MEDIA_UPLOAD_BYTES },
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

export function normalizeMediaFolder(input?: string | null): MediaFolder {
  const cleaned = (input || '').trim().toLowerCase();
  if ((ALLOWED_MEDIA_FOLDERS as readonly string[]).includes(cleaned)) {
    return cleaned as MediaFolder;
  }
  return 'general';
}

export function getSafeMimeForExtension(ext: string): string | null {
  return EXT_TO_MIME[ext.toLowerCase()] ?? null;
}

/**
 * Inspects file magic bytes so spoofed extensions or disallowed active formats (SVG/HTML/JS) are rejected.
 */
export function detectVerifiedMime(
  buffer: Buffer,
  declaredMime?: string,
  filename?: string
): { mimeType: string; ext: string; resourceType: MediaResourceType; maxBytes: number } | null {
  if (!buffer || buffer.length < 4) return null;

  // Reject SVG / XML / HTML payloads regardless of declared MIME
  const headText = buffer.subarray(0, Math.min(256, buffer.length)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script')
  ) {
    return null;
  }

  let detected: string | null = null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    detected = 'image/png';
  }
  // JPEG: FF D8 FF
  else if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detected = 'image/jpeg';
  }
  // GIF: GIF87a / GIF89a
  else if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38
  ) {
    detected = 'image/gif';
  }
  // WebP: RIFF....WEBP
  else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    detected = 'image/webp';
  }
  // WAV: RIFF....WAVE
  else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    detected = 'audio/wav';
  }
  // PDF: %PDF-
  else if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    detected = 'application/pdf';
  }
  // ISO BMFF (AVIF / MP4): ....ftyp
  else if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'avif' || brand === 'avis') {
      detected = 'image/avif';
    } else {
      detected = 'video/mp4';
    }
  }
  // WebM / Matroska: 1A 45 DF A3
  else if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    detected = 'video/webm';
  }
  // MP3: ID3 or MPEG sync frame (FF FB / FF F3 / FF F2)
  else if (
    buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  ) {
    const normalizedDeclared = (declaredMime || '').toLowerCase();
    const ext = filename ? path.extname(filename).toLowerCase() : '';
    if (normalizedDeclared === 'audio/mpeg' || ext === '.mp3') {
      detected = 'audio/mpeg';
    }
  }

  if (!detected) return null;
  const spec = ALLOWED_MIME_SPECS[detected];
  if (!spec) return null;
  return {
    mimeType: detected,
    ext: spec.ext,
    resourceType: spec.resourceType,
    maxBytes: spec.maxBytes,
  };
}

/**
 * Pure-Node image dimension reader for PNG, GIF, JPEG, and WebP (no native binaries needed).
 */
export function extractImageDimensions(
  buffer: Buffer,
  mimeType: string
): { width: number; height: number } {
  try {
    if (mimeType === 'image/png' && buffer.length >= 24) {
      return {
        width: buffer.readUInt32BE(16),
        height: buffer.readUInt32BE(20),
      };
    }
    if (mimeType === 'image/gif' && buffer.length >= 10) {
      return {
        width: buffer.readUInt16LE(6),
        height: buffer.readUInt16LE(8),
      };
    }
    if (mimeType === 'image/webp' && buffer.length >= 30) {
      const chunk = buffer.subarray(12, 16).toString('ascii');
      if (chunk === 'VP8X') {
        const width = 1 + buffer.readUIntLE(24, 3);
        const height = 1 + buffer.readUIntLE(27, 3);
        return { width, height };
      }
      if (chunk === 'VP8 ' && buffer.length >= 30) {
        return {
          width: buffer.readUInt16LE(26) & 0x3fff,
          height: buffer.readUInt16LE(28) & 0x3fff,
        };
      }
      if (chunk === 'VP8L' && buffer.length >= 25) {
        const bits = buffer.readUInt32LE(21);
        return {
          width: (bits & 0x3fff) + 1,
          height: ((bits >> 14) & 0x3fff) + 1,
        };
      }
    }
    if (mimeType === 'image/jpeg') {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = buffer[offset + 1];
        if (
          marker === 0xc0 ||
          marker === 0xc1 ||
          marker === 0xc2 ||
          marker === 0xc3 ||
          marker === 0xc5 ||
          marker === 0xc9
        ) {
          return {
            height: buffer.readUInt16BE(offset + 5),
            width: buffer.readUInt16BE(offset + 7),
          };
        }
        const length = buffer.readUInt16BE(offset + 2);
        if (length < 2) break;
        offset += 2 + length;
      }
    }
  } catch {
    // Fallback to 0x0 on malformed headers
  }
  return { width: 0, height: 0 };
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::'
  ) {
    return true;
  }
  // IPv4 literal checks
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  // IPv6 private / link-local ranges
  if (host.includes(':')) {
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:169.254.') ||
      host.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }
  return false;
}

export interface ValidatedExternalUrl {
  url: string;
  originHost: string;
  inferredName: string;
  inferredMime: string;
  resourceType: MediaResourceType;
  provider: MediaProvider;
}

export function validateExternalMediaUrl(rawUrl: string): ValidatedExternalUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  // Internal local-served media path
  if (trimmed.startsWith('/api/media/file/')) {
    const cleanPath = trimmed.split('?')[0];
    if (cleanPath.includes('..') || cleanPath.includes('\\')) return null;
    const base = path.basename(cleanPath) || 'local-media';
    const ext = path.extname(base).toLowerCase();
    const mime = getSafeMimeForExtension(ext) ?? 'image/jpeg';
    const resourceType = ALLOWED_MIME_SPECS[mime]?.resourceType ?? 'image';
    return {
      url: cleanPath,
      originHost: 'local',
      inferredName: base,
      inferredMime: mime,
      resourceType,
      provider: 'local',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  if (isBlockedHost(parsed.hostname)) {
    return null;
  }

  const pathname = parsed.pathname || '';
  const rawBase = decodeURIComponent(path.basename(pathname) || '').replace(/[^\w.\-\s]/g, '');
  const ext = path.extname(rawBase).toLowerCase();
  const inferredMime = getSafeMimeForExtension(ext) ?? 'image/jpeg';
  const resourceType: MediaResourceType =
    ext === '.mp4' || ext === '.webm'
      ? 'video'
      : ext === '.mp3' || ext === '.wav'
        ? 'audio'
        : ext === '.pdf'
          ? 'document'
          : 'image';

  const host = parsed.hostname.toLowerCase();
  const provider: MediaProvider = host.includes('res.cloudinary.com')
    ? 'cloudinary'
    : host.includes('.r2.dev') || host.includes('.amazonaws.com')
      ? 's3'
      : 'link';

  const inferredName = rawBase && rawBase !== '/' ? rawBase.slice(0, 140) : `${host}-asset`;

  return {
    url: parsed.toString(),
    originHost: host,
    inferredName,
    inferredMime,
    resourceType,
    provider,
  };
}

function slugifyFilenameBase(rawName: string): string {
  const withoutExt = rawName.replace(/\.[^/.]+$/, '');
  const ascii = withoutExt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return ascii || 'media';
}

export interface StoredUploadResult {
  name: string;
  url: string;
  provider: MediaProvider;
  storageKey: string;
  folder: MediaFolder;
  resourceType: MediaResourceType;
  mimeType: string;
  sizeKb: number;
  width: number;
  height: number;
  checksum: string;
  originHost: string;
  providerMeta: Record<string, unknown>;
}

/**
 * LOCAL STORAGE DRIVER
 */
export async function saveLocalUpload(params: {
  buffer: Buffer;
  originalName: string;
  declaredMime?: string;
  folder: MediaFolder;
}): Promise<StoredUploadResult> {
  const verified = detectVerifiedMime(params.buffer, params.declaredMime, params.originalName);
  if (!verified) {
    throw new Error('Định dạng tệp không được hỗ trợ (chỉ chấp nhận JPG, PNG, WebP, GIF, AVIF, PDF, MP4, WebM, MP3, WAV)');
  }
  if (params.buffer.length > verified.maxBytes) {
    throw new Error(
      `Dung lượng tệp vượt quá giới hạn (${Math.round(verified.maxBytes / (1024 * 1024))} MB)`
    );
  }

  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const slug = slugifyFilenameBase(params.originalName);
  const uniquePrefix = crypto.randomUUID().slice(0, 10);
  const fileName = `${uniquePrefix}-${slug}.${verified.ext}`;
  const relativeKey = `${params.folder}/${ym}/${fileName}`;

  const targetDir = path.resolve(LOCAL_UPLOADS_ROOT, params.folder, ym);
  if (!targetDir.startsWith(LOCAL_UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid local storage directory');
  }
  const fullPath = path.resolve(targetDir, fileName);
  if (!fullPath.startsWith(LOCAL_UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid local storage path');
  }

  try {
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(fullPath, params.buffer);
  } catch {
    throw new Error(
      'Môi trường serverless không hỗ trợ lưu tệp cục bộ bền vững. Vui lòng dùng Cloudinary hoặc S3 / Cloudflare R2 tại Lưu trữ & Tích hợp.'
    );
  }

  const checksum = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const dims =
    verified.resourceType === 'image'
      ? extractImageDimensions(params.buffer, verified.mimeType)
      : { width: 0, height: 0 };

  return {
    name: params.originalName.trim().slice(0, 180) || fileName,
    url: `/api/media/file/${relativeKey}`,
    provider: 'local',
    storageKey: relativeKey,
    folder: params.folder,
    resourceType: verified.resourceType,
    mimeType: verified.mimeType,
    sizeKb: Math.max(1, Math.round(params.buffer.length / 1024)),
    width: dims.width,
    height: dims.height,
    checksum,
    originHost: 'local',
    providerMeta: { storedAt: now.toISOString() },
  };
}

export async function resolveSafeLocalFile(
  segments: string[]
): Promise<{ absolutePath: string; mimeType: string; size: number } | null> {
  if (!Array.isArray(segments) || segments.length === 0 || segments.length > 5) {
    return null;
  }
  for (const seg of segments) {
    if (
      !seg ||
      seg === '.' ||
      seg === '..' ||
      seg.includes('/') ||
      seg.includes('\\') ||
      seg.includes('\0') ||
      !/^[a-zA-Z0-9._-]+$/.test(seg)
    ) {
      return null;
    }
  }

  const candidate = path.resolve(LOCAL_UPLOADS_ROOT, ...segments);
  if (!candidate.startsWith(LOCAL_UPLOADS_ROOT + path.sep)) {
    return null;
  }

  const ext = path.extname(candidate).toLowerCase();
  const mimeType = getSafeMimeForExtension(ext);
  if (!mimeType) return null;

  try {
    const [realRoot, realFile] = await Promise.all([
      fs.realpath(LOCAL_UPLOADS_ROOT),
      fs.realpath(candidate),
    ]);
    if (!realFile.startsWith(realRoot + path.sep)) {
      return null;
    }
    const stat = await fs.stat(realFile);
    if (!stat.isFile()) return null;
    return { absolutePath: realFile, mimeType, size: stat.size };
  } catch {
    return null;
  }
}

export async function deleteLocalUpload(storageKey: string): Promise<boolean> {
  if (!storageKey || storageKey.includes('..') || storageKey.includes('\0')) return false;
  const segments = storageKey.split('/').filter(Boolean);
  const resolved = await resolveSafeLocalFile(segments);
  if (!resolved) return false;
  try {
    await fs.unlink(resolved.absolutePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * CLOUDINARY CREDENTIAL RESOLVER (app_providers -> .env -> legacy system_configs KV)
 */
export interface ResolvedCloudinaryConfig {
  configured: boolean;
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  uploadPreset: string;
  defaultFolder: string;
  source: 'provider' | 'legacy_config' | 'none';
}

function isValidCloudinaryCloudName(name: string): boolean {
  return /^[a-zA-Z0-9_-]{1,120}$/.test(name);
}

export async function resolveCloudinaryCredentials(): Promise<ResolvedCloudinaryConfig> {
  const runtime = await resolveProviderRuntime('infra:cloudinary');
  let cloudName = (runtime.config.cloudName || '').trim();
  let uploadPreset = (runtime.config.uploadPreset || '').trim();
  let defaultFolder = (runtime.config.folder || '').trim();
  let apiKey = (runtime.secrets.apiKey || '').trim();
  let apiSecret = (runtime.secrets.apiSecret || '').trim();
  let source: ResolvedCloudinaryConfig['source'] =
    cloudName && apiKey && apiSecret ? 'provider' : 'none';

  // Fallback to legacy nuxt4-cms system_configs KV documents in shared MongoDB
  if (!cloudName || !apiKey || !apiSecret) {
    const conn = await getMongoConnection();
    if (conn) {
      try {
        const kvDocs = await conn
          .collection('system_configs')
          .find({
            key: {
              $in: [
                'cloudinary_cloud_name',
                'cloudinary_api_key',
                'cloudinary_api_secret',
                'cloudinary_upload_preset',
                'cloudinary_folder',
              ],
            },
          })
          .toArray();
        const kv = new Map<string, string>();
        for (const doc of kvDocs) {
          if (typeof doc.key === 'string' && doc.value !== undefined && doc.value !== null) {
            kv.set(doc.key, String(doc.value).trim());
          }
        }
        if (!cloudName && kv.get('cloudinary_cloud_name')) {
          cloudName = kv.get('cloudinary_cloud_name')!;
        }
        if (!apiKey && kv.get('cloudinary_api_key')) {
          apiKey = kv.get('cloudinary_api_key')!;
        }
        if (!apiSecret && kv.get('cloudinary_api_secret')) {
          apiSecret = kv.get('cloudinary_api_secret')!;
        }
        if (!uploadPreset && kv.get('cloudinary_upload_preset')) {
          uploadPreset = kv.get('cloudinary_upload_preset')!;
        }
        if (!defaultFolder && kv.get('cloudinary_folder')) {
          defaultFolder = kv.get('cloudinary_folder')!;
        }
        if (cloudName && apiKey && apiSecret && source === 'none') {
          source = 'legacy_config';
        }
      } catch {
        // Ignore legacy read errors
      }
    }
  }

  const configured = Boolean(
    isValidCloudinaryCloudName(cloudName) && apiKey && apiSecret && (runtime.enabled || source === 'legacy_config')
  );

  return {
    configured,
    cloudName: isValidCloudinaryCloudName(cloudName) ? cloudName : '',
    apiKey,
    apiSecret,
    uploadPreset,
    defaultFolder,
    source: configured ? source : 'none',
  };
}

function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== '' && params[k] !== undefined && params[k] !== null)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${sorted}${apiSecret}`).digest('hex');
}

export async function uploadToCloudinary(params: {
  buffer: Buffer;
  originalName: string;
  declaredMime?: string;
  folder: MediaFolder;
}): Promise<StoredUploadResult> {
  const verified = detectVerifiedMime(params.buffer, params.declaredMime, params.originalName);
  if (!verified) {
    throw new Error('Định dạng tệp không được hỗ trợ cho Cloudinary');
  }
  if (params.buffer.length > verified.maxBytes) {
    throw new Error(
      `Dung lượng tệp vượt quá giới hạn (${Math.round(verified.maxBytes / (1024 * 1024))} MB)`
    );
  }

  const creds = await resolveCloudinaryCredentials();
  if (!creds.configured) {
    throw new Error('Cloudinary chưa được cấu hình. Hãy thiết lập tại Cài đặt → Nhà cung cấp.');
  }

  const targetFolder = [creds.defaultFolder.replace(/^\/+|\/+$/g, ''), params.folder]
    .filter(Boolean)
    .join('/');
  const timestamp = Math.floor(Date.now() / 1000);
  const publicIdBase = `${slugifyFilenameBase(params.originalName)}-${crypto.randomUUID().slice(0, 6)}`;

  const signPayload: Record<string, string | number> = {
    folder: targetFolder,
    public_id: publicIdBase,
    timestamp,
  };
  const signature = signCloudinaryParams(signPayload, creds.apiSecret);

  const cloudResourceType =
    verified.resourceType === 'video' || verified.resourceType === 'audio'
      ? 'video'
      : verified.resourceType === 'document'
        ? 'raw'
        : 'image';

  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], { type: verified.mimeType });
  form.append('file', blob, params.originalName || `${publicIdBase}.${verified.ext}`);
  form.append('api_key', creds.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', targetFolder);
  form.append('public_id', publicIdBase);
  form.append('signature', signature);

  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${cloudResourceType}/upload`;
  const res = await fetch(uploadUrl, { method: 'POST', body: form });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok || typeof data.secure_url !== 'string') {
    const errObj = data.error as { message?: string } | undefined;
    throw new Error(errObj?.message || `Cloudinary upload failed (${res.status})`);
  }

  const checksum = crypto.createHash('sha256').update(params.buffer).digest('hex');

  return {
    name: params.originalName.trim().slice(0, 180) || `${publicIdBase}.${verified.ext}`,
    url: data.secure_url,
    provider: 'cloudinary',
    storageKey: String(data.public_id || publicIdBase),
    folder: params.folder,
    resourceType: verified.resourceType,
    mimeType: verified.mimeType,
    sizeKb: Math.max(
      1,
      Math.round(
        (typeof data.bytes === 'number' ? data.bytes : params.buffer.length) / 1024
      )
    ),
    width: typeof data.width === 'number' ? data.width : 0,
    height: typeof data.height === 'number' ? data.height : 0,
    checksum,
    originHost: 'res.cloudinary.com',
    providerMeta: {
      publicId: data.public_id,
      assetId: data.asset_id,
      version: data.version,
      format: data.format,
      cloudResourceType,
      cloudFolder: targetFolder,
    },
  };
}

export interface RemoteCloudinaryResource {
  publicId: string;
  url: string;
  name: string;
  folder: MediaFolder;
  resourceType: MediaResourceType;
  mimeType: string;
  sizeKb: number;
  width: number;
  height: number;
  createdAt?: string;
  providerMeta: Record<string, unknown>;
}

export async function listCloudinaryResources(params?: {
  folderPrefix?: string;
  maxResults?: number;
}): Promise<{ resources: RemoteCloudinaryResource[]; cloudName: string }> {
  const creds = await resolveCloudinaryCredentials();
  if (!creds.configured) {
    throw new Error('Cloudinary chưa được cấu hình');
  }

  const maxResults = Math.min(Math.max(params?.maxResults ?? 60, 1), 150);
  const prefix = (params?.folderPrefix ?? creds.defaultFolder ?? '').replace(/^\/+|\/+$/g, '');
  const basicAuth = Buffer.from(`${creds.apiKey}:${creds.apiSecret}`).toString('base64');

  const query = new URLSearchParams({
    max_results: String(maxResults),
    direction: 'desc',
  });
  if (prefix) query.set('prefix', prefix);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/resources/image/upload?${query.toString()}`;
  const res = await fetch(endpoint, {
    method: 'GET',
    headers: { Authorization: `Basic ${basicAuth}` },
  });
  const data = (await res.json().catch(() => ({}))) as {
    resources?: Array<Record<string, unknown>>;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(data.error?.message || `Cloudinary Admin API failed (${res.status})`);
  }

  const rawList = Array.isArray(data.resources) ? data.resources : [];
  const resources: RemoteCloudinaryResource[] = [];

  for (const r of rawList) {
    const secureUrl = typeof r.secure_url === 'string' ? r.secure_url : '';
    const publicId = typeof r.public_id === 'string' ? r.public_id : '';
    if (!secureUrl || !publicId) continue;

    const format = typeof r.format === 'string' ? r.format.toLowerCase() : 'jpg';
    const mimeType = getSafeMimeForExtension(`.${format}`) ?? `image/${format === 'jpg' ? 'jpeg' : format}`;
    const baseName = `${publicId.split('/').pop() || publicId}.${format}`;

    // Map Cloudinary folder to one of TM-Admin's folders when possible
    const cloudFolder =
      typeof r.asset_folder === 'string'
        ? r.asset_folder
        : typeof r.folder === 'string'
          ? r.folder
          : publicId.includes('/')
            ? publicId.split('/').slice(0, -1).join('/')
            : '';
    const lowerFolder = cloudFolder.toLowerCase();
    const mappedFolder: MediaFolder = lowerFolder.includes('product')
      ? 'products'
      : lowerFolder.includes('post') || lowerFolder.includes('blog') || lowerFolder.includes('news')
        ? 'posts'
        : lowerFolder.includes('brand') || lowerFolder.includes('logo')
          ? 'branding'
          : lowerFolder.includes('banner')
            ? 'banners'
            : 'general';

    resources.push({
      publicId,
      url: secureUrl,
      name: baseName.slice(0, 180),
      folder: mappedFolder,
      resourceType: 'image',
      mimeType,
      sizeKb: Math.max(1, Math.round((typeof r.bytes === 'number' ? r.bytes : 0) / 1024)),
      width: typeof r.width === 'number' ? r.width : 0,
      height: typeof r.height === 'number' ? r.height : 0,
      createdAt: typeof r.created_at === 'string' ? r.created_at : undefined,
      providerMeta: {
        publicId,
        assetId: r.asset_id,
        format,
        version: r.version,
        cloudFolder,
        cloudResourceType: 'image',
      },
    });
  }

  return { resources, cloudName: creds.cloudName };
}

export async function deleteFromCloudinary(
  publicId: string,
  cloudResourceType: 'image' | 'video' | 'raw' = 'image'
): Promise<boolean> {
  if (!publicId) return false;
  const creds = await resolveCloudinaryCredentials();
  if (!creds.configured) return false;

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ public_id: publicId, timestamp }, creds.apiSecret);

  const form = new URLSearchParams({
    public_id: publicId,
    api_key: creds.apiKey,
    timestamp: String(timestamp),
    signature,
  });

  const destroyUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${cloudResourceType}/destroy`;
  const res = await fetch(destroyUrl, { method: 'POST', body: form });
  return res.ok;
}

/**
 * S3 / CLOUDFLARE R2 / MINIO DRIVER (AWS Signature Version 4 in pure Node crypto)
 */
interface ResolvedS3Config {
  configured: boolean;
  endpoint: string;
  region: string;
  bucket: string;
  publicBaseUrl: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export async function resolveS3Credentials(): Promise<ResolvedS3Config> {
  const runtime = await resolveProviderRuntime('infra:s3');
  const endpoint = (runtime.config.endpoint || '').trim().replace(/\/+$/, '');
  const region = (runtime.config.region || 'auto').trim();
  const bucket = (runtime.config.bucket || '').trim();
  const publicBaseUrl = (runtime.config.publicBaseUrl || '').trim().replace(/\/+$/, '');
  const accessKeyId = (runtime.secrets.accessKeyId || '').trim();
  const secretAccessKey = (runtime.secrets.secretAccessKey || '').trim();

  let safeEndpoint = false;
  if (endpoint) {
    try {
      const u = new URL(endpoint);
      safeEndpoint = u.protocol === 'https:' && !isBlockedHost(u.hostname);
    } catch {
      safeEndpoint = false;
    }
  }

  const configured = Boolean(
    runtime.enabled &&
      safeEndpoint &&
      bucket &&
      /^[a-zA-Z0-9._-]{2,80}$/.test(bucket) &&
      accessKeyId &&
      secretAccessKey
  );

  return {
    configured,
    endpoint,
    region,
    bucket,
    publicBaseUrl,
    accessKeyId,
    secretAccessKey,
  };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function signS3Request(params: {
  method: 'PUT' | 'DELETE';
  url: URL;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  payloadHash: string;
  contentType?: string;
}): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const host = params.url.host;

  const headersMap: Record<string, string> = {
    host,
    'x-amz-content-sha256': params.payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.contentType) {
    headersMap['content-type'] = params.contentType;
  }

  const sortedKeys = Object.keys(headersMap).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersMap[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    params.method,
    params.url.pathname,
    params.url.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    params.payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    crypto.createHash('sha256').update(canonicalRequest, 'utf8').digest('hex'),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const out: Record<string, string> = {
    'x-amz-content-sha256': params.payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (params.contentType) {
    out['Content-Type'] = params.contentType;
  }
  return out;
}

export async function uploadToS3(params: {
  buffer: Buffer;
  originalName: string;
  declaredMime?: string;
  folder: MediaFolder;
}): Promise<StoredUploadResult> {
  const verified = detectVerifiedMime(params.buffer, params.declaredMime, params.originalName);
  if (!verified) {
    throw new Error('Định dạng tệp không được hỗ trợ cho S3 / R2');
  }
  if (params.buffer.length > verified.maxBytes) {
    throw new Error(
      `Dung lượng tệp vượt quá giới hạn (${Math.round(verified.maxBytes / (1024 * 1024))} MB)`
    );
  }

  const cfg = await resolveS3Credentials();
  if (!cfg.configured) {
    throw new Error('S3 / Cloudflare R2 chưa được cấu hình. Hãy thiết lập tại Cài đặt → Nhà cung cấp.');
  }

  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const slug = slugifyFilenameBase(params.originalName);
  const objectKey = `${params.folder}/${ym}/${crypto.randomUUID().slice(0, 10)}-${slug}.${verified.ext}`;
  const payloadHash = crypto.createHash('sha256').update(params.buffer).digest('hex');

  const targetUrl = new URL(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${objectKey}`);
  const headers = signS3Request({
    method: 'PUT',
    url: targetUrl,
    region: cfg.region,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    payloadHash,
    contentType: verified.mimeType,
  });

  const res = await fetch(targetUrl.toString(), {
    method: 'PUT',
    headers,
    body: new Uint8Array(params.buffer),
  });
  if (!res.ok) {
    throw new Error(`S3 / R2 upload failed (${res.status})`);
  }

  const publicUrl = cfg.publicBaseUrl
    ? `${cfg.publicBaseUrl}/${objectKey}`
    : targetUrl.toString();
  const dims =
    verified.resourceType === 'image'
      ? extractImageDimensions(params.buffer, verified.mimeType)
      : { width: 0, height: 0 };

  let originHost = 's3';
  try {
    originHost = new URL(publicUrl).hostname;
  } catch {
    // Keep fallback
  }

  return {
    name: params.originalName.trim().slice(0, 180) || path.basename(objectKey),
    url: publicUrl,
    provider: 's3',
    storageKey: objectKey,
    folder: params.folder,
    resourceType: verified.resourceType,
    mimeType: verified.mimeType,
    sizeKb: Math.max(1, Math.round(params.buffer.length / 1024)),
    width: dims.width,
    height: dims.height,
    checksum: payloadHash,
    originHost,
    providerMeta: {
      bucket: cfg.bucket,
      region: cfg.region,
      objectKey,
    },
  };
}

export async function deleteFromS3(objectKey: string): Promise<boolean> {
  if (!objectKey || objectKey.includes('..')) return false;
  const cfg = await resolveS3Credentials();
  if (!cfg.configured) return false;

  const targetUrl = new URL(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${objectKey}`);
  const emptyHash = crypto.createHash('sha256').update('').digest('hex');
  const headers = signS3Request({
    method: 'DELETE',
    url: targetUrl,
    region: cfg.region,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    payloadHash: emptyHash,
  });

  const res = await fetch(targetUrl.toString(), { method: 'DELETE', headers });
  return res.ok || res.status === 204 || res.status === 404;
}

/**
 * PUBLIC PROVIDER STATUS SUMMARY (never exposes any secret)
 */
export interface MediaProviderStatus {
  key: MediaProvider;
  label: string;
  labelVi: string;
  configured: boolean;
  canUpload: boolean;
  canSync: boolean;
  detail: string;
  providerSettingsKey?: string;
}

export async function getMediaProvidersStatus(): Promise<MediaProviderStatus[]> {
  const [cloudinary, s3] = await Promise.all([
    resolveCloudinaryCredentials(),
    resolveS3Credentials(),
  ]);

  return [
    {
      key: 'local',
      label: 'Local Storage',
      labelVi: 'Lưu trữ Local',
      configured: true,
      canUpload: true,
      canSync: false,
      detail: '/api/media/file/*',
    },
    {
      key: 'link',
      label: 'Link History',
      labelVi: 'Lịch sử Link URL',
      configured: true,
      canUpload: false,
      canSync: false,
      detail: 'URL ngoài & lịch sử tái sử dụng',
    },
    {
      key: 'cloudinary',
      label: 'Cloudinary',
      labelVi: 'Cloudinary CDN',
      configured: cloudinary.configured,
      canUpload: cloudinary.configured,
      canSync: cloudinary.configured,
      detail: cloudinary.configured
        ? `Cloud: ${cloudinary.cloudName}${cloudinary.defaultFolder ? ` · ${cloudinary.defaultFolder}` : ''}`
        : 'Chưa kết nối',
      providerSettingsKey: 'infra:cloudinary',
    },
    {
      key: 's3',
      label: 'S3 / Cloudflare R2',
      labelVi: 'S3 / Cloudflare R2',
      configured: s3.configured,
      canUpload: s3.configured,
      canSync: false,
      detail: s3.configured ? `Bucket: ${s3.bucket}` : 'Chưa kết nối',
      providerSettingsKey: 'infra:s3',
    },
  ];
}
