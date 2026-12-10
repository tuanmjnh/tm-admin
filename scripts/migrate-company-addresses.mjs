#!/usr/bin/env node
/**
 * Idempotent migration for `companies.addresses[]` from legacy `companies.address`
 * (scalar string, localized object, or legacy array).
 *
 * SAFETY:
 * - Dry-run by default (`--dry-run`). Does NOT mutate MongoDB unless `--apply` is explicitly passed.
 * - Always preserves legacy `address` field for backward compatibility.
 * - Never persists raw `<iframe>` HTML into `mapEmbed` (validates HTTPS Google Maps embed URLs only).
 *
 * Usage:
 *   node scripts/migrate-company-addresses.mjs            # dry-run (default)
 *   node scripts/migrate-company-addresses.mjs --dry-run  # dry-run
 *   node scripts/migrate-company-addresses.mjs --apply    # apply migration
 */

import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

const TRUSTED_GOOGLE_MAPS_HOSTS = new Set([
  'www.google.com',
  'maps.google.com',
  'google.com',
  'www.google.com.vn',
  'maps.google.com.vn',
]);

function loadDotEnvIfNeeded() {
  if (process.env.MONGODB_URI) return;
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const k = trimmed.slice(0, eq).trim();
      let v = trimmed.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

function sanitizeMapEmbedUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (/<iframe\b/i.test(trimmed)) {
    const match = trimmed.match(/<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    candidate = (match?.[1] ?? match?.[2] ?? '').trim().replace(/&amp;/g, '&');
  }
  if (!candidate || /[<>]/.test(candidate)) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!TRUSTED_GOOGLE_MAPS_HOSTS.has(host)) return null;
    const pathname = parsed.pathname.toLowerCase();
    const okPath =
      pathname.startsWith('/maps/embed') ||
      ((pathname === '/maps' || pathname.startsWith('/maps/')) &&
        parsed.searchParams.get('output')?.toLowerCase() === 'embed');
    return okPath ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function toLocalizedRecord(val) {
  if (!val) return {};
  if (typeof val === 'string') {
    const t = val.trim();
    return t ? { vi: t } : {};
  }
  if (typeof val === 'object' && !Array.isArray(val)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (typeof v === 'string' && v.trim()) out[k] = v.trim();
    }
    return out;
  }
  return {};
}

function buildCanonicalAddresses(doc) {
  const rawAddr = doc.address;
  const items = [];

  if (typeof rawAddr === 'string' && rawAddr.trim()) {
    items.push({
      id: 'hq-primary',
      label: { vi: 'Trụ sở chính', en: 'Headquarters' },
      address: { vi: rawAddr.trim() },
      fullAddress: { vi: rawAddr.trim() },
      phone: typeof doc.phone === 'string' ? doc.phone.trim() : '',
      email: typeof doc.email === 'string' ? doc.email.trim() : '',
      mapEmbed: null,
      isDefault: true,
      isActive: true,
      sortOrder: 0,
    });
  } else if (Array.isArray(rawAddr)) {
    rawAddr.forEach((entry, idx) => {
      if (typeof entry === 'string' && entry.trim()) {
        items.push({
          id: `loc-${idx + 1}`,
          label:
            idx === 0
              ? { vi: 'Trụ sở chính', en: 'Headquarters' }
              : { vi: `Chi nhánh ${idx}`, en: `Branch ${idx}` },
          address: { vi: entry.trim() },
          fullAddress: { vi: entry.trim() },
          phone: '',
          email: '',
          mapEmbed: null,
          isDefault: idx === 0,
          isActive: true,
          sortOrder: idx,
        });
      } else if (entry && typeof entry === 'object') {
        const addrRec = toLocalizedRecord(entry.address);
        const fullRec = toLocalizedRecord(entry.fullAddress);
        const labelRec = toLocalizedRecord(entry.label);
        items.push({
          id:
            typeof entry.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(entry.id.trim())
              ? entry.id.trim()
              : `loc-${idx + 1}`,
          label:
            Object.keys(labelRec).length > 0
              ? labelRec
              : idx === 0
                ? { vi: 'Trụ sở chính', en: 'Headquarters' }
                : { vi: `Chi nhánh ${idx}`, en: `Branch ${idx}` },
          address: Object.keys(addrRec).length > 0 ? addrRec : fullRec,
          fullAddress: Object.keys(fullRec).length > 0 ? fullRec : addrRec,
          phone: typeof entry.phone === 'string' ? entry.phone.trim() : '',
          email: typeof entry.email === 'string' ? entry.email.trim() : '',
          mapEmbed: sanitizeMapEmbedUrl(entry.mapEmbed),
          isDefault: Boolean(entry.isDefault),
          isActive: entry.isActive !== false,
          sortOrder:
            typeof entry.sortOrder === 'number'
              ? entry.sortOrder
              : typeof entry.sort === 'number'
                ? entry.sort
                : idx,
        });
      }
    });
  } else if (rawAddr && typeof rawAddr === 'object') {
    const rec = toLocalizedRecord(rawAddr);
    if (Object.keys(rec).length > 0) {
      items.push({
        id: 'hq-primary',
        label: { vi: 'Trụ sở chính', en: 'Headquarters' },
        address: rec,
        fullAddress: rec,
        phone: typeof doc.phone === 'string' ? doc.phone.trim() : '',
        email: typeof doc.email === 'string' ? doc.email.trim() : '',
        mapEmbed: null,
        isDefault: true,
        isActive: true,
        sortOrder: 0,
      });
    }
  }

  // Enforce at most one active default
  items.sort((a, b) => a.sortOrder - b.sortOrder);
  let hasDefault = false;
  for (const item of items) {
    if (item.isDefault && item.isActive) {
      if (!hasDefault) hasDefault = true;
      else item.isDefault = false;
    } else {
      item.isDefault = false;
    }
  }
  if (!hasDefault && items.length > 0) {
    const firstActive = items.find((i) => i.isActive);
    if (firstActive) firstActive.isDefault = true;
  }

  return items.map((item, idx) => ({ ...item, sortOrder: idx }));
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const applyMode = args.has('--apply') && !args.has('--dry-run');
  loadDotEnvIfNeeded();

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[migrate-company-addresses] MONGODB_URI is not set. Aborting.');
    process.exit(1);
  }

  const conn = await mongoose.createConnection(uri).asPromise();
  try {
    const col = conn.db.collection('companies');
    const docs = await col.find({}).toArray();

    const summary = {
      mode: applyMode ? 'apply' : 'dry-run',
      scanned: docs.length,
      alreadyCanonical: 0,
      migrated: 0,
      skippedEmpty: 0,
      legacyTypes: { string: 0, array: 0, localizedObject: 0, empty: 0 },
    };

    for (const doc of docs) {
      if (Array.isArray(doc.addresses) && doc.addresses.length > 0) {
        summary.alreadyCanonical++;
        continue;
      }

      if (typeof doc.address === 'string' && doc.address.trim()) {
        summary.legacyTypes.string++;
      } else if (Array.isArray(doc.address) && doc.address.length > 0) {
        summary.legacyTypes.array++;
      } else if (doc.address && typeof doc.address === 'object' && Object.keys(doc.address).length > 0) {
        summary.legacyTypes.localizedObject++;
      } else {
        summary.legacyTypes.empty++;
        summary.skippedEmpty++;
        continue;
      }

      const addresses = buildCanonicalAddresses(doc);
      if (addresses.length === 0) {
        summary.skippedEmpty++;
        continue;
      }

      if (applyMode) {
        await col.updateOne(
          { _id: doc._id },
          { $set: { addresses, updatedAt: new Date() } }
        );
      }
      summary.migrated++;
    }

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await conn.close();
  }
}

main().catch((err) => {
  console.error('[migrate-company-addresses] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
