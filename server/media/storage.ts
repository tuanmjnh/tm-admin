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
import {
  validateGlbBuffer,
  validateGltfJsonBuffer,
  validateUsdzBuffer,
} from '@/server/media/model3dValidation';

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
const RAW_MODEL3D_CAP = Number(process.env.TM_MAX_MODEL3D_UPLOAD_BYTES);
export const MAX_MODEL3D_UPLOAD_BYTES =
  Number.isFinite(RAW_MODEL3D_CAP) && RAW_MODEL3D_CAP >= 5 * 1024 * 1024 && RAW_MODEL3D_CAP <= 150 * 1024 * 1024
    ? Math.floor(RAW_MODEL3D_CAP)
    : 50 * 1024 * 1024; // 50 MB default for 3D models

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
  'model/gltf-binary': { ext: 'glb', resourceType: 'model3d', maxBytes: MAX_MODEL3D_UPLOAD_BYTES },
  'model/gltf+json': { ext: 'gltf', resourceType: 'model3d', maxBytes: MAX_MODEL3D_UPLOAD_BYTES },
  'model/vnd.usdz+zip': { ext: 'usdz', resourceType: 'model3d', maxBytes: MAX_MODEL3D_UPLOAD_BYTES },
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
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.usdz': 'model/vnd.usdz+zip',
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
  // GLB (Binary glTF 2.0): magic "glTF" (0x46546C67)
  else if (buffer.length >= 20 && buffer.readUInt32LE(0) === 0x46546c67) {
    const glbCheck = validateGlbBuffer(buffer);
    if (glbCheck.ok) {
      detected = 'model/gltf-binary';
    }
  }
  // USDZ (Apple AR Quick Look ZIP container): magic "PK\x03\x04"
  else if (buffer.length >= 30 && buffer.readUInt32LE(0) === 0x04034b50) {
    const normalizedDeclared = (declaredMime || '').toLowerCase();
    const ext = filename ? path.extname(filename).toLowerCase() : '';
    if (normalizedDeclared === 'model/vnd.usdz+zip' || ext === '.usdz') {
      const usdzCheck = validateUsdzBuffer(buffer);
      if (usdzCheck.ok) {
        detected = 'model/vnd.usdz+zip';
      }
    }
  }
  // glTF JSON 2.0: JSON object starting with "{" + declared .gltf / model/gltf+json
  else if (headText.startsWith('{')) {
    const normalizedDeclared = (declaredMime || '').toLowerCase();
    const ext = filename ? path.extname(filename).toLowerCase() : '';
    if (
      normalizedDeclared === 'model/gltf+json' ||
      ext === '.gltf'
    ) {
      const gltfCheck = validateGltfJsonBuffer(buffer);
      if (gltfCheck.ok) {
        detected = 'model/gltf+json';
      }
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
    ext === '.glb' || ext === '.gltf' || ext === '.usdz'
      ? 'model3d'
      : ext === '.mp4' || ext === '.webm'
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
  sizeBytes: number;
  extension: string;
  format: string;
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
    throw new Error(
      'Định dạng tệp không hợp lệ hoặc không được hỗ trợ (hỗ trợ JPG, PNG, WebP, GIF, AVIF, PDF, MP4, WebM, MP3, WAV, GLB, GLTF, USDZ)'
    );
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
    sizeBytes: params.buffer.length,
    extension: verified.ext,
    format: verified.ext,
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

/* ------------------------------------------------------------------ */
/* DIRECT STORAGE BROWSING (no library sync)                          */
/* ------------------------------------------------------------------ */

export interface RemoteStorageObject {
  provider: 'local' | 'cloudinary' | 's3';
  key: string;
  url: string;
  name: string;
  folder: MediaFolder;
  resourceType: MediaResourceType;
  mimeType: string;
  sizeKb: number;
  width: number;
  height: number;
  originHost: string;
  createdAt?: string;
}

export interface RemoteStoragePage {
  objects: RemoteStorageObject[];
  nextCursor?: string;
  hasMore: boolean;
}

export function mapMediaFolderFromKey(rawKey: string): MediaFolder {
  const lower = rawKey.toLowerCase();
  if (lower.includes('product') || lower.includes('san-pham')) return 'products';
  if (
    lower.includes('post') ||
    lower.includes('blog') ||
    lower.includes('news') ||
    lower.includes('content') ||
    lower.includes('bai-viet')
  ) {
    return 'posts';
  }
  if (lower.includes('brand') || lower.includes('logo')) return 'branding';
  if (lower.includes('banner')) return 'banners';
  if (lower.includes('document') || lower.includes('pdf') || lower.includes('tai-lieu')) {
    return 'documents';
  }
  return 'general';
}

function resourceTypeFromMime(mimeType: string): MediaResourceType {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType === 'application/pdf') return 'document';
  if (mimeType.includes('gltf') || mimeType.includes('usdz')) return 'model3d';
  return 'other';
}

function encodeOffsetCursor(offset: number): string {
  return Buffer.from(`o:${offset}`).toString('base64url');
}

function decodeOffsetCursor(cursor?: string): number {
  if (!cursor) return 0;
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const match = /^o:(\d+)$/.exec(raw);
    return match ? Number(match[1]) : 0;
  } catch {
    return 0;
  }
}

interface LocalFileEntry {
  key: string;
  size: number;
  mtime: Date;
}

async function collectLocalFiles(
  dir: string,
  rel: string,
  depth: number,
  out: LocalFileEntry[]
): Promise<void> {
  if (depth > 12) return;
  let entries: Array<{ name: string; isDirectory(): boolean; isFile(): boolean; isSymbolicLink(): boolean }>;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true, encoding: 'utf8' });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
    const relPath = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      await collectLocalFiles(path.join(dir, entry.name), relPath, depth + 1, out);
      continue;
    }
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!getSafeMimeForExtension(ext)) continue;
    try {
      const stat = await fs.stat(path.join(dir, entry.name));
      out.push({ key: relPath, size: stat.size, mtime: stat.mtime });
    } catch {
      // Unreadable file — skip it
    }
  }
}

export async function listLocalUploads(params?: {
  cursor?: string;
  limit?: number;
  query?: string;
}): Promise<RemoteStoragePage> {
  const limit = Math.min(Math.max(Math.floor(params?.limit ?? 20), 1), 60);
  const offset = decodeOffsetCursor(params?.cursor);
  const all: LocalFileEntry[] = [];
  await collectLocalFiles(LOCAL_UPLOADS_ROOT, '', 0, all);
  all.sort((a, b) => b.mtime.getTime() - a.mtime.getTime() || a.key.localeCompare(b.key));

  const q = (params?.query || '').trim().toLowerCase();
  const filtered = q ? all.filter((entry) => entry.key.toLowerCase().includes(q)) : all;
  const page = filtered.slice(offset, offset + limit);
  const nextOffset = offset + page.length;
  const hasMore = nextOffset < filtered.length;

  const objects: RemoteStorageObject[] = page.map((entry) => {
    const ext = path.extname(entry.key).toLowerCase();
    const mimeType = getSafeMimeForExtension(ext) ?? 'application/octet-stream';
    return {
      provider: 'local',
      key: entry.key,
      url: `/api/media/file/${entry.key}`,
      name: path.basename(entry.key),
      folder: mapMediaFolderFromKey(entry.key),
      resourceType: resourceTypeFromMime(mimeType),
      mimeType,
      sizeKb: Math.max(1, Math.round(entry.size / 1024)),
      width: 0,
      height: 0,
      originHost: 'local',
      createdAt: entry.mtime.toISOString(),
    };
  });

  return {
    objects,
    nextCursor: hasMore ? encodeOffsetCursor(nextOffset) : undefined,
    hasMore,
  };
}

export async function listS3Objects(params?: {
  cursor?: string;
  limit?: number;
  prefix?: string;
}): Promise<RemoteStoragePage> {
  const cfg = await resolveS3Credentials();
  if (!cfg.configured) {
    throw new Error('Cloudflare R2 / S3 chưa được cấu hình');
  }
  const limit = Math.min(Math.max(Math.floor(params?.limit ?? 20), 1), 60);
  const adapter = await buildTmS3Adapter(cfg);
  const listed = await adapter.list({
    prefix: params?.prefix?.trim() || undefined,
    cursor: params?.cursor || undefined,
    limit,
  });

  const baseUrl = cfg.publicBaseUrl
    ? cfg.publicBaseUrl
    : `${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}`;

  const objects: RemoteStorageObject[] = listed.items
    .filter((item) => item.key && !item.key.endsWith('/'))
    .map((item) => {
      const ext = path.extname(item.key).toLowerCase();
      const guessed = getSafeMimeForExtension(ext);
      const mimeType = item.contentType || guessed || 'application/octet-stream';
      const encodedKey = item.key
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
      const url = `${baseUrl}/${encodedKey}`;
      let originHost = 's3';
      try {
        originHost = new URL(url).hostname;
      } catch {
        // Keep fallback host label
      }
      return {
        provider: 's3' as const,
        key: item.key,
        url,
        name: path.basename(item.key),
        folder: mapMediaFolderFromKey(item.key),
        resourceType: resourceTypeFromMime(mimeType),
        mimeType,
        sizeKb: Math.max(1, Math.round((item.size || 0) / 1024)),
        width: 0,
        height: 0,
        originHost,
        createdAt: item.lastModified || undefined,
      };
    });

  return {
    objects,
    nextCursor: listed.hasMore ? listed.nextCursor : undefined,
    hasMore: Boolean(listed.hasMore && listed.nextCursor),
  };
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
      : verified.resourceType === 'document' || verified.resourceType === 'model3d'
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
  const uploadedBytes = typeof data.bytes === 'number' ? data.bytes : params.buffer.length;

  return {
    name: params.originalName.trim().slice(0, 180) || `${publicIdBase}.${verified.ext}`,
    url: data.secure_url,
    provider: 'cloudinary',
    storageKey: String(data.public_id || publicIdBase),
    folder: params.folder,
    resourceType: verified.resourceType,
    mimeType: verified.mimeType,
    sizeKb: Math.max(1, Math.round(uploadedBytes / 1024)),
    sizeBytes: uploadedBytes,
    extension: verified.ext,
    format: typeof data.format === 'string' && data.format ? data.format.toLowerCase() : verified.ext,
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
  cursor?: string;
}): Promise<{
  resources: RemoteCloudinaryResource[];
  cloudName: string;
  nextCursor?: string;
}> {
  const creds = await resolveCloudinaryCredentials();
  if (!creds.configured) {
    throw new Error('Cloudinary chưa được cấu hình');
  }

  // Keep each page request small (default 20, max 60) for fast viewport loading; cursor pagination has no total ceiling.
  const maxResults = Math.min(Math.max(Math.floor(params?.maxResults ?? 20), 1), 60);
  const prefix = (params?.folderPrefix ?? creds.defaultFolder ?? '').replace(/^\/+|\/+$/g, '');
  const basicAuth = Buffer.from(`${creds.apiKey}:${creds.apiSecret}`).toString('base64');

  const query = new URLSearchParams({
    max_results: String(maxResults),
    direction: 'desc',
  });
  if (prefix) query.set('prefix', prefix);
  if (params?.cursor) query.set('next_cursor', params.cursor);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/resources/image/upload?${query.toString()}`;
  const res = await fetch(endpoint, {
    method: 'GET',
    headers: { Authorization: `Basic ${basicAuth}` },
  });
  const data = (await res.json().catch(() => ({}))) as {
    resources?: Array<Record<string, unknown>>;
    next_cursor?: string;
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
    const mappedFolder = mapMediaFolderFromKey(cloudFolder || publicId);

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

  const nextCursor =
    typeof data.next_cursor === 'string' && data.next_cursor.trim()
      ? data.next_cursor.trim()
      : undefined;

  return { resources, cloudName: creds.cloudName, nextCursor };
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
 * S3 / CLOUDFLARE R2 / MINIO DRIVER powered by `@tuanmjnh/tm-storage/s3`
 * (WebCrypto AWS SigV4 — works natively on Node.js, Vercel, Netlify & Cloudflare Workers).
 */
interface ResolvedS3Config {
  configured: boolean;
  providerKey: 'infra:cloudflare_r2' | 'infra:s3';
  providerLabel: string;
  endpoint: string;
  region: string;
  bucket: string;
  publicBaseUrl: string;
  accessKeyId: string;
  secretAccessKey: string;
  pathStyle: boolean;
}

async function resolveSingleObjectStorage(
  key: 'infra:cloudflare_r2' | 'infra:s3'
): Promise<ResolvedS3Config> {
  const { assertSafeEndpointUrl, findStoragePreset } = await import('@tuanmjnh/tm-storage');
  const runtime = await resolveProviderRuntime(key);
  const isR2 = key === 'infra:cloudflare_r2';
  const preset = findStoragePreset(isR2 ? 'cloudflare_r2' : 's3_compatible');

  const accountId = (runtime.config.accountId || '').trim();
  const rawEndpoint = isR2
    ? accountId && /^[a-zA-Z0-9_-]{8,64}$/.test(accountId)
      ? `https://${accountId}.r2.cloudflarestorage.com`
      : ''
    : (runtime.config.endpoint || '').trim().replace(/\/+$/, '');

  const region = (runtime.config.region || preset?.defaultRegion || 'auto').trim();
  const bucket = (runtime.config.bucket || '').trim();
  const publicBaseUrl = (runtime.config.publicBaseUrl || '').trim().replace(/\/+$/, '');
  const accessKeyId = (runtime.secrets.accessKeyId || '').trim();
  const secretAccessKey = (runtime.secrets.secretAccessKey || '').trim();

  let safeEndpoint = false;
  if (rawEndpoint) {
    try {
      const checked = assertSafeEndpointUrl(rawEndpoint, { allowPrivate: false });
      safeEndpoint = checked.protocol === 'https:' && !isBlockedHost(checked.hostname);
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
    providerKey: key,
    providerLabel: isR2 ? 'Cloudflare R2' : 'S3 / Compatible',
    endpoint: rawEndpoint,
    region,
    bucket,
    publicBaseUrl,
    accessKeyId,
    secretAccessKey,
    pathStyle: preset?.pathStyle ?? true,
  };
}

export async function resolveS3Credentials(
  preferredKey?: 'infra:cloudflare_r2' | 'infra:s3'
): Promise<ResolvedS3Config> {
  if (preferredKey) {
    return resolveSingleObjectStorage(preferredKey);
  }
  const r2 = await resolveSingleObjectStorage('infra:cloudflare_r2');
  if (r2.configured) return r2;
  return resolveSingleObjectStorage('infra:s3');
}

async function buildTmS3Adapter(cfg: ResolvedS3Config) {
  const { createS3CompatibleStorageAdapter } = await import('@tuanmjnh/tm-storage/s3');
  return createS3CompatibleStorageAdapter({
    id: cfg.providerKey,
    endpoint: cfg.endpoint,
    region: cfg.region,
    bucket: cfg.bucket,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    pathStyle: cfg.pathStyle,
    allowPrivateEndpoint: false,
    timeoutMs: 20_000,
  });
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
    throw new Error(
      'Cloudflare R2 / S3 chưa được cấu hình. Hãy thiết lập tại Lưu trữ & Tích hợp.'
    );
  }

  const { assertSafeObjectKey } = await import('@tuanmjnh/tm-storage');
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const slug = slugifyFilenameBase(params.originalName);
  const objectKey = assertSafeObjectKey(
    `${params.folder}/${ym}/${crypto.randomUUID().slice(0, 10)}-${slug}.${verified.ext}`
  );
  const payloadHash = crypto.createHash('sha256').update(params.buffer).digest('hex');

  const adapter = await buildTmS3Adapter(cfg);
  await adapter.upload({
    key: objectKey,
    body: new Uint8Array(params.buffer),
    contentType: verified.mimeType,
    cacheControl: 'public, max-age=31536000, immutable',
  });

  const publicUrl = cfg.publicBaseUrl
    ? `${cfg.publicBaseUrl}/${objectKey}`
    : `${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${objectKey}`;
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
    sizeBytes: params.buffer.length,
    extension: verified.ext,
    format: verified.ext,
    width: dims.width,
    height: dims.height,
    checksum: payloadHash,
    originHost,
    providerMeta: {
      storageDriver: cfg.providerKey,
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

  try {
    const { assertSafeObjectKey } = await import('@tuanmjnh/tm-storage');
    const safeKey = assertSafeObjectKey(objectKey);
    const adapter = await buildTmS3Adapter(cfg);
    await adapter.delete(safeKey);
    return true;
  } catch {
    return false;
  }
}

export async function testObjectStorageConnection(
  providerKey: 'infra:cloudflare_r2' | 'infra:s3'
): Promise<{ ok: boolean; status: number; message: string }> {
  const cfg = await resolveS3Credentials(providerKey);
  if (!cfg.configured) {
    return {
      ok: false,
      status: 400,
      message: `Missing required credentials or endpoint for ${cfg.providerLabel}`,
    };
  }
  try {
    const adapter = await buildTmS3Adapter(cfg);
    const probe = adapter.healthCheck ?? adapter.testConnection;
    if (typeof probe === 'function') {
      const diag = await probe.call(adapter);
      return {
        ok: diag.ok,
        status: 200,
        message: diag.ok
          ? `${cfg.providerLabel} bucket "${cfg.bucket}" verified (${diag.latencyMs ?? 0}ms)`
          : diag.message || `${cfg.providerLabel} check failed (${diag.status})`,
      };
    }
    await adapter.list({ limit: 1 });
    return {
      ok: true,
      status: 200,
      message: `${cfg.providerLabel} bucket "${cfg.bucket}" verified`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 200,
      message: err instanceof Error ? err.message : `Failed to verify ${cfg.providerLabel}`,
    };
  }
}

export async function testCloudinaryConnection(): Promise<{
  ok: boolean;
  status: number;
  message: string;
}> {
  const creds = await resolveCloudinaryCredentials();
  if (!creds.configured) {
    return { ok: false, status: 400, message: 'Missing Cloudinary credentials' };
  }
  try {
    const basicAuth = Buffer.from(`${creds.apiKey}:${creds.apiSecret}`).toString('base64');
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/ping`,
      {
        method: 'GET',
        headers: { Authorization: `Basic ${basicAuth}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      }
    );
    return {
      ok: res.ok,
      status: 200,
      message: res.ok
        ? `Cloudinary cloud "${creds.cloudName}" verified`
        : `Cloudinary API returned HTTP ${res.status}`,
    };
  } catch {
    return { ok: false, status: 200, message: 'Network error reaching Cloudinary API' };
  }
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
      detail: '/api/media/file/*',
    },
    {
      key: 'link',
      label: 'Link History',
      labelVi: 'Lịch sử Link URL',
      configured: true,
      canUpload: false,
      detail: 'URL ngoài & lịch sử tái sử dụng',
    },
    {
      key: 'cloudinary',
      label: 'Cloudinary',
      labelVi: 'Cloudinary CDN',
      configured: cloudinary.configured,
      canUpload: cloudinary.configured,
      detail: cloudinary.configured
        ? `Cloud: ${cloudinary.cloudName}${cloudinary.defaultFolder ? ` · ${cloudinary.defaultFolder}` : ''}`
        : 'Chưa kết nối',
      providerSettingsKey: 'infra:cloudinary',
    },
    {
      key: 's3',
      label: s3.configured ? s3.providerLabel : 'Cloudflare R2 / S3',
      labelVi: s3.configured ? s3.providerLabel : 'Cloudflare R2 / S3',
      configured: s3.configured,
      canUpload: s3.configured,
      detail: s3.configured ? `${s3.providerLabel} · ${s3.bucket}` : 'Chưa kết nối',
      providerSettingsKey: s3.configured ? s3.providerKey : 'infra:cloudflare_r2',
    },
  ];
}
