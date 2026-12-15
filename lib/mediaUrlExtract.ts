/**
 * Pure media URL extraction helpers (client- and server-safe).
 * Safely unwraps strings, Cloudinary/legacy asset objects (`{ secure_url, url, src, path }`),
 * and arrays so legacy MongoDB records always resolve to clean string URLs.
 */

export function extractMediaUrl(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const resolved = extractMediaUrl(entry);
      if (resolved) return resolved;
    }
    return '';
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidates = [
      obj.secure_url,
      obj.secureUrl,
      obj.url,
      obj.src,
      obj.path,
      obj.fileUrl,
      obj.thumbnail,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  return '';
}

export function extractMediaGallery(raw: unknown): string[] {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of list) {
    const url = extractMediaUrl(entry);
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  }
  return out;
}
