#!/usr/bin/env node
/**
 * Provider Secret Key Rotation CLI (S-06).
 *
 * Re-encrypts stored `provider_configs.encryptedSecrets` from `v1:` (or previous `v2:` key via
 * `TM_PROVIDER_SECRET_KEY_PREVIOUS`) into `v2:` under `TM_PROVIDER_SECRET_KEY`.
 *
 * Usage:
 *   node scripts/rotate-provider-keys.mjs            # dry-run (default, makes zero DB writes)
 *   node scripts/rotate-provider-keys.mjs --apply    # applies v2 re-encryption in MongoDB
 */
import crypto from 'node:crypto';
import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');
const MIN_KEY_LEN = 16;

function deriveV2Key(material) {
  return crypto.createHash('sha256').update(`tm-admin:provider-secret:v2:${material}`).digest();
}

function deriveV1Key(material) {
  return crypto.createHash('sha256').update(material).digest();
}

function decryptWith(parts, key) {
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

function encryptV2(plain, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v2:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

async function main() {
  const uri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.MONGODB_DB_NAME?.trim() || undefined;
  const activeSecret = process.env.TM_PROVIDER_SECRET_KEY?.trim() || '';
  const prevSecret = process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS?.trim() || '';

  if (!uri) {
    console.error('Error: MONGODB_URI is required.');
    process.exit(1);
  }
  if (activeSecret.length < MIN_KEY_LEN) {
    console.error(`Error: TM_PROVIDER_SECRET_KEY must be at least ${MIN_KEY_LEN} characters.`);
    process.exit(1);
  }

  const activeV2Key = deriveV2Key(activeSecret);
  const prevV2Key = prevSecret.length >= MIN_KEY_LEN ? deriveV2Key(prevSecret) : null;
  const v1Candidates = [
    activeSecret,
    prevSecret,
    process.env.AUTH_SESSION_SECRET?.trim(),
    process.env.TM_ADMIN_SERVICE_KEY?.trim(),
    uri,
    process.env.NODE_ENV !== 'production' ? `tm-admin-dev-keystore:${process.cwd()}` : '',
  ]
    .filter((m) => m && m.length >= 8)
    .map(deriveV1Key);

  await mongoose.connect(uri, { ...(dbName ? { dbName } : {}), serverSelectionTimeoutMS: 10_000 });
  const col = mongoose.connection.db.collection('provider_configs');
  const docs = await col.find({}).toArray();

  let scannedFields = 0;
  let alreadyCurrent = 0;
  let rotatedFields = 0;
  let failedFields = 0;
  let updatedDocs = 0;

  for (const doc of docs) {
    const secrets = doc.encryptedSecrets && typeof doc.encryptedSecrets === 'object' ? doc.encryptedSecrets : {};
    const nextSecrets = { ...secrets };
    let docDirty = false;

    for (const [field, value] of Object.entries(secrets)) {
      if (typeof value !== 'string' || !value) continue;
      scannedFields += 1;
      const parts = value.split(':');
      if (parts.length !== 4) {
        failedFields += 1;
        console.warn(`  [SKIP] ${doc.key}.${field}: unrecognized ciphertext format`);
        continue;
      }

      if (parts[0] === 'v2' && decryptWith(parts, activeV2Key) !== null) {
        alreadyCurrent += 1;
        continue;
      }

      let plain = null;
      if (parts[0] === 'v2' && prevV2Key) {
        plain = decryptWith(parts, prevV2Key);
      } else if (parts[0] === 'v1') {
        for (const k of v1Candidates) {
          plain = decryptWith(parts, k);
          if (plain !== null) break;
        }
      }

      if (plain === null) {
        failedFields += 1;
        console.warn(`  [FAIL] ${doc.key}.${field}: could not decrypt with active or previous keys`);
        continue;
      }

      nextSecrets[field] = encryptV2(plain, activeV2Key);
      rotatedFields += 1;
      docDirty = true;
    }

    if (docDirty) {
      updatedDocs += 1;
      if (APPLY) {
        await col.updateOne(
          { _id: doc._id },
          { $set: { encryptedSecrets: nextSecrets, updatedAt: new Date() } }
        );
      }
    }
  }

  await mongoose.disconnect();

  console.log(
    JSON.stringify(
      {
        mode: APPLY ? 'apply' : 'dry_run',
        providersScanned: docs.length,
        scannedFields,
        alreadyCurrentV2: alreadyCurrent,
        rotatedToV2: rotatedFields,
        failedFields,
        updatedDocs,
      },
      null,
      2
    )
  );

  if (failedFields > 0) {
    process.exit(2);
  }
}

main().catch((err) => {
  console.error('Rotation failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
