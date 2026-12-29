#!/usr/bin/env node
/**
 * Uploads the 5 generated 3D GLB assets from public/assets/models/ to your
 * connected S3-compatible storage (Supabase Storage / Cloudflare R2 / AWS S3),
 * or local storage (`--local`), registers them in `media_assets`, and attaches
 * `model3d` to the matching sample products in MongoDB (idempotent).
 *
 * Usage:
 *   MONGODB_URI="mongodb+srv://..." node scripts/attach-sample-3d-models.mjs
 *   node scripts/attach-sample-3d-models.mjs --s3        # require S3/R2/Supabase
 *   node scripts/attach-sample-3d-models.mjs --local     # force local disk storage
 *   node scripts/attach-sample-3d-models.mjs --dry-run   # preview without writing
 *
 * Note: To regenerate the .glb files themselves, run:
 *   node scripts/generate-sample-3d-models.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { assertSafeEndpointUrl, assertSafeObjectKey } from '@tuanmjnh/tm-storage';
import { createS3CompatibleStorageAdapter } from '@tuanmjnh/tm-storage/s3';

const PUBLIC_MODELS_DIR = path.resolve(process.cwd(), 'public', 'assets', 'models');
const STORAGE_PRODUCTS_DIR = path.resolve(process.cwd(), 'storage', 'uploads', 'products');
const MIN_DEDICATED_PROVIDER_KEY_LENGTH = 16;

const args = new Set(process.argv.slice(2));
const forceS3 = args.has('--s3');
const forceLocal = args.has('--local');
const dryRun = args.has('--dry-run');

if (forceS3 && forceLocal) {
  console.error('Cannot combine --s3 and --local flags.');
  process.exit(1);
}

const TARGETS = [
  { sku: 'TECH-SP-001', file: 'nova-x1-pro.glb', label: 'Nova X1 Pro 3D Model' },
  { sku: 'AUDIO-002', file: 'anc-headphones-pro.glb', label: 'ANC Headphones Pro 3D Model' },
  { sku: 'DISP-010', file: 'monitor-27-4k-ips.glb', label: 'Monitor 27" 4K IPS 3D Model' },
  { sku: 'HOME-DK-011', file: 'oak-desk-140cm.glb', label: 'Oak Desk 140cm 3D Model' },
  { sku: 'HOME-LP-012', file: 'led-desk-lamp.glb', label: 'LED Desk Lamp 3D Model' },
];

for (const envFile of ['.env', '.env.local']) {
  try {
    const content = await fs.readFile(path.resolve(process.cwd(), envFile), 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (envFile === '.env.local' || !process.env[m[1]]) process.env[m[1]] = val;
    }
  } catch {
    // ignore missing env file
  }
}

function mapToPlainObject(value) {
  if (!value) return {};
  if (value instanceof Map) return Object.fromEntries(value.entries());
  if (typeof value === 'object') return { ...value };
  return {};
}

function deriveV2Key(material) {
  return crypto.createHash('sha256').update(`tm-admin:provider-secret:v2:${material}`).digest();
}

function deriveV1Key(material) {
  return crypto.createHash('sha256').update(material).digest();
}

function aesGcmDecrypt(parts, key) {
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

function decryptProviderSecret(payload) {
  if (!payload || typeof payload !== 'string') return '';
  const parts = payload.split(':');
  if (parts.length !== 4) return '';
  const version = parts[0];

  const dedicated = (process.env.TM_PROVIDER_SECRET_KEY || '').trim();
  const previous = (process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS || '').trim();
  const validDedicated = dedicated.length >= MIN_DEDICATED_PROVIDER_KEY_LENGTH ? dedicated : '';
  const validPrevious = previous.length >= MIN_DEDICATED_PROVIDER_KEY_LENGTH ? previous : '';

  const candidateKeys = [];
  if (version === 'v2') {
    if (validDedicated) candidateKeys.push(deriveV2Key(validDedicated));
    if (validPrevious) candidateKeys.push(deriveV2Key(validPrevious));
  } else if (version === 'v1') {
    const primaryFallback =
      (process.env.TM_PROVIDER_SECRET_KEY || '').trim() ||
      (process.env.AUTH_SESSION_SECRET || '').trim() ||
      (process.env.TM_ADMIN_SERVICE_KEY || '').trim() ||
      (process.env.MONGODB_URI || '').trim() ||
      (process.env.NODE_ENV !== 'production' ? `tm-admin-dev-keystore:${process.cwd()}` : '');
    if (primaryFallback.length >= 8) candidateKeys.push(deriveV1Key(primaryFallback));
    if (validPrevious) candidateKeys.push(deriveV1Key(validPrevious));
    for (const fallback of [
      (process.env.AUTH_SESSION_SECRET || '').trim(),
      (process.env.TM_ADMIN_SERVICE_KEY || '').trim(),
      (process.env.MONGODB_URI || '').trim(),
      process.env.NODE_ENV !== 'production' ? `tm-admin-dev-keystore:${process.cwd()}` : '',
    ]) {
      if (fallback.length >= 8) candidateKeys.push(deriveV1Key(fallback));
    }
  } else {
    return '';
  }

  for (const key of candidateKeys) {
    const out = aesGcmDecrypt(parts, key);
    if (out !== null) return out;
  }
  return '';
}

async function resolveS3FromDbOrEnv(db) {
  const providerCol = db.collection('provider_configs');
  const candidates = ['infra:cloudflare_r2', 'infra:s3'];

  for (const key of candidates) {
    const doc = await providerCol.findOne({ key, enabled: true });
    if (!doc) continue;

    const cfg = mapToPlainObject(doc.config);
    const enc = mapToPlainObject(doc.encryptedSecrets);
    const isR2 = key === 'infra:cloudflare_r2';

    const accountId = String(cfg.accountId || '').trim();
    const rawEndpoint = isR2
      ? accountId && /^[a-zA-Z0-9_-]{8,64}$/.test(accountId)
        ? `https://${accountId}.r2.cloudflarestorage.com`
        : ''
      : String(cfg.endpoint || '').trim().replace(/\/+$/, '');
    const region = String(cfg.region || (isR2 ? 'auto' : 'us-east-1')).trim();
    const bucket = String(cfg.bucket || '').trim();
    const publicBaseUrl = String(cfg.publicBaseUrl || '').trim().replace(/\/+$/, '');

    const accessKeyId =
      decryptProviderSecret(enc.accessKeyId).trim() ||
      String(process.env[isR2 ? 'R2_ACCESS_KEY_ID' : 'S3_ACCESS_KEY_ID'] || '').trim();
    const secretAccessKey =
      decryptProviderSecret(enc.secretAccessKey).trim() ||
      String(process.env[isR2 ? 'R2_SECRET_ACCESS_KEY' : 'S3_SECRET_ACCESS_KEY'] || '').trim();

    if (!rawEndpoint || !bucket) continue;
    if (!accessKeyId || !secretAccessKey) {
      throw new Error(
        `Provider "${key}" is enabled in MongoDB, but its access keys could not be decrypted. ` +
          `Provide TM_PROVIDER_SECRET_KEY (or AUTH_SESSION_SECRET) matching the server, or set ` +
          `${isR2 ? 'R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY' : 'S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY'}.`
      );
    }

    const checked = assertSafeEndpointUrl(rawEndpoint, { allowPrivate: false });
    if (checked.protocol !== 'https:') {
      throw new Error(`Provider "${key}" endpoint must use HTTPS.`);
    }

    return {
      key,
      label: isR2 ? 'Cloudflare R2' : 'S3 / Compatible',
      endpoint: rawEndpoint,
      region,
      bucket,
      publicBaseUrl,
      accessKeyId,
      secretAccessKey,
      pathStyle: true,
    };
  }

  // Fallback: direct env-only S3 config
  const envEndpoint = String(process.env.S3_ENDPOINT || '').trim().replace(/\/+$/, '');
  const envBucket = String(process.env.S3_BUCKET || '').trim();
  const envKey = String(process.env.S3_ACCESS_KEY_ID || '').trim();
  const envSecret = String(process.env.S3_SECRET_ACCESS_KEY || '').trim();
  if (envEndpoint && envBucket && envKey && envSecret) {
    assertSafeEndpointUrl(envEndpoint, { allowPrivate: false });
    return {
      key: 'env:s3',
      label: 'S3 / Compatible (env)',
      endpoint: envEndpoint,
      region: String(process.env.S3_REGION || 'auto').trim(),
      bucket: envBucket,
      publicBaseUrl: String(process.env.S3_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, ''),
      accessKeyId: envKey,
      secretAccessKey: envSecret,
      pathStyle: true,
    };
  }

  return null;
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Missing MONGODB_URI. Provide it via .env.local or env var.');
  process.exit(1);
}

const dbName = process.env.MONGODB_DB_NAME?.trim() || undefined;
const authSource = process.env.MONGODB_AUTH_SOURCE?.trim() || undefined;

await mongoose.connect(uri, {
  ...(dbName ? { dbName } : {}),
  ...(authSource ? { authSource } : {}),
  serverSelectionTimeoutMS: 10000,
});
const db = mongoose.connection.db;
const productsCol = db.collection('products');
const mediaCol = db.collection('media_assets');

try {
  const s3Cfg = forceLocal ? null : await resolveS3FromDbOrEnv(db);
  if (forceS3 && !s3Cfg) {
    console.error(
      'No enabled S3 / Cloudflare R2 provider found in `provider_configs` (or S3_* env vars).'
    );
    process.exit(1);
  }

  const useS3 = Boolean(s3Cfg);
  const s3Adapter = useS3
    ? createS3CompatibleStorageAdapter({
        id: s3Cfg.key,
        endpoint: s3Cfg.endpoint,
        region: s3Cfg.region,
        bucket: s3Cfg.bucket,
        accessKeyId: s3Cfg.accessKeyId,
        secretAccessKey: s3Cfg.secretAccessKey,
        pathStyle: s3Cfg.pathStyle,
        allowPrivateEndpoint: false,
        timeoutMs: 25_000,
      })
    : null;

  if (useS3) {
    console.log(
      `Storage target: ${s3Cfg.label} (bucket=${s3Cfg.bucket}, region=${s3Cfg.region})` +
        (dryRun ? ' [DRY RUN]' : '')
    );
    if (!s3Cfg.publicBaseUrl) {
      console.warn(
        'WARN: publicBaseUrl is empty. For Supabase Storage, set Public CDN URL to ' +
          'https://<project-ref>.supabase.co/storage/v1/object/public/<bucket> in Provider Settings.'
      );
    }
  } else {
    console.log(`Storage target: local (${STORAGE_PRODUCTS_DIR})` + (dryRun ? ' [DRY RUN]' : ''));
    if (!dryRun) {
      await fs.mkdir(STORAGE_PRODUCTS_DIR, { recursive: true });
    }
  }

  for (const t of TARGETS) {
    const src = path.join(PUBLIC_MODELS_DIR, t.file);
    const buf = await fs.readFile(src);
    const checksum = crypto.createHash('sha256').update(buf).digest('hex');

    const prod = await productsCol.findOne({ sku: t.sku, isDeleted: { $ne: true } });
    if (!prod) {
      console.log(`SKIP ${t.sku}: product not found`);
      continue;
    }

    const posterUrl =
      prod.thumbnail || (Array.isArray(prod.gallery) ? prod.gallery[0] : '') || '';
    if (!posterUrl) {
      console.log(`SKIP ${t.sku}: product has no thumbnail/posterUrl`);
      continue;
    }

    const objectKey = assertSafeObjectKey(
      useS3 ? `products/models/${t.file}` : `products/${t.file}`
    );
    const legacyLocalUrl = `/api/media/file/products/${t.file}`;
    const targetUrl = useS3
      ? s3Cfg.publicBaseUrl
        ? `${s3Cfg.publicBaseUrl}/${objectKey}`
        : `${s3Cfg.endpoint}/${encodeURIComponent(s3Cfg.bucket)}/${objectKey}`
      : legacyLocalUrl;

    let originHost = useS3 ? 's3' : 'local';
    if (useS3) {
      try {
        originHost = new URL(targetUrl).hostname;
      } catch {
        originHost = 's3';
      }
    }

    if (dryRun) {
      console.log(
        `DRY-RUN ${t.sku} -> ${targetUrl} (${(buf.length / 1024).toFixed(1)} KB, provider=${useS3 ? 's3' : 'local'})`
      );
      continue;
    }

    if (useS3) {
      await s3Adapter.upload({
        key: objectKey,
        body: new Uint8Array(buf),
        contentType: 'model/gltf-binary',
        cacheControl: 'public, max-age=31536000, immutable',
      });
    } else {
      const dst = path.join(STORAGE_PRODUCTS_DIR, t.file);
      await fs.writeFile(dst, buf);
    }

    const provider = useS3 ? 's3' : 'local';
    const existingMedia = await mediaCol.findOne({
      $or: [{ url: targetUrl }, { storageKey: objectKey }, { url: legacyLocalUrl }],
    });

    let assetId;
    if (existingMedia) {
      assetId = existingMedia._id.toString();
      await mediaCol.updateOne(
        { _id: existingMedia._id },
        {
          $set: {
            name: t.label,
            originalName: t.file,
            url: targetUrl,
            storageKey: objectKey,
            provider,
            originHost,
            folder: 'products',
            resourceType: 'model3d',
            mimeType: 'model/gltf-binary',
            extension: 'glb',
            sizeBytes: buf.length,
            sizeKb: Math.max(1, Math.round(buf.length / 1024)),
            checksum,
            status: 'ready',
            isDeleted: false,
            updatedAt: new Date(),
          },
        }
      );
    } else {
      const insertRes = await mediaCol.insertOne({
        name: t.label,
        originalName: t.file,
        url: targetUrl,
        storageKey: objectKey,
        provider,
        originHost,
        folder: 'products',
        resourceType: 'model3d',
        mimeType: 'model/gltf-binary',
        extension: 'glb',
        sizeBytes: buf.length,
        sizeKb: Math.max(1, Math.round(buf.length / 1024)),
        width: 0,
        height: 0,
        checksum,
        alt: { vi: t.label, en: t.label },
        status: 'ready',
        isDeleted: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      assetId = insertRes.insertedId.toString();
    }

    await productsCol.updateOne(
      { _id: prod._id },
      {
        $set: {
          model3d: {
            url: targetUrl,
            format: 'glb',
            posterUrl,
            assetId,
            autoRotate: true,
            cameraControls: true,
            autoPlayAnimation: false,
            fileSizeBytes: buf.length,
            checksum,
          },
          updatedAt: new Date(),
        },
      }
    );

    console.log(
      `ATTACHED [${provider}] ${t.sku} -> ${targetUrl} (${(buf.length / 1024).toFixed(1)} KB, assetId=${assetId})`
    );
  }
} finally {
  await mongoose.disconnect();
}
