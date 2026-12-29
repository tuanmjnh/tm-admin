/**
 * Size-aware responsive image URL & srcSet helper (client-safe).
 *
 * - Supports named semantic presets so grids/tables never download multi-megabyte originals,
 *   while fullscreen slideshows request a dedicated high-resolution variant (`lightbox` / `original`).
 * - Adapts automatically per provider:
 *   1. Cloudinary (`res.cloudinary.com/.../upload/...`): native `f_auto,q_auto,c_limit,w_...` transforms.
 *   2. Query-based CDNs (Unsplash, Pexels, Picsum): width/quality parameters.
 *   3. Local raster routes (`/api/media/file/...`, `/assets/...`): Next.js `/_next/image` with exact
 *      allowed width snapping matching `next.config.ts`.
 *   4. Unknown external hosts, SVG/GIF, `data:`, `blob:`: returned safely as-is.
 */

export type ImagePreset =
  | 'xs'
  | 'thumb'
  | 'card'
  | 'preview'
  | 'hero'
  | 'lightbox'
  | 'original';

export interface ImagePresetConfig {
  /** Target logical width in CSS/device pixels */
  width: number;
  /** Default JPEG/WebP/AVIF quality (1-100) */
  quality: number;
  /** Default responsive `sizes` attribute hint */
  sizes: string;
  /** Candidate widths for `srcSet` generation */
  srcSetWidths: readonly number[];
}

/**
 * Exact allowed widths configured in `next.config.ts` (`imageSizes` + `deviceSizes`).
 * Next.js `/_next/image` rejects widths outside this list with HTTP 400.
 */
export const ALLOWED_NEXT_IMAGE_WIDTHS = [
  32, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048,
] as const;

export const IMAGE_PRESETS: Record<ImagePreset, ImagePresetConfig> = {
  xs: {
    width: 64,
    quality: 72,
    sizes: '64px',
    srcSetWidths: [64, 128],
  },
  thumb: {
    width: 128,
    quality: 75,
    sizes: '(max-width: 640px) 96px, 128px',
    srcSetWidths: [96, 128, 256],
  },
  card: {
    width: 384,
    quality: 78,
    sizes: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 320px',
    srcSetWidths: [256, 384, 640],
  },
  preview: {
    width: 750,
    quality: 82,
    sizes: '(max-width: 768px) 100vw, 640px',
    srcSetWidths: [384, 640, 828, 1080],
  },
  hero: {
    width: 1200,
    quality: 84,
    sizes: '(max-width: 768px) 100vw, 1200px',
    srcSetWidths: [640, 828, 1200, 1920],
  },
  lightbox: {
    width: 1920,
    quality: 90,
    sizes: '100vw',
    srcSetWidths: [1080, 1200, 1920, 2048],
  },
  original: {
    width: 0,
    quality: 100,
    sizes: '100vw',
    srcSetWidths: [],
  },
};

export interface ImageTransformOptions {
  preset?: ImagePreset;
  /** Override width in px (snapped to allowed Next.js widths for local assets) */
  width?: number;
  /** Optional target height in px (only applied when `fit === 'cover'` on Cloudinary) */
  height?: number;
  /** Override quality (1-100) */
  quality?: number;
  /** Fit mode for provider transforms (default: 'contain' / c_limit) */
  fit?: 'contain' | 'cover';
  /** Skip `/_next/image` proxy and return raw/provider URL directly */
  unoptimized?: boolean;
}

export interface LightboxImageItem {
  id?: string;
  /** Primary image URL (may be thumbnail or full URL) */
  src: string;
  /** Optional explicit high-res / original URL for fullscreen lightbox */
  fullSrc?: string;
  /** Optional low-res placeholder URL for instant blur-up inside lightbox */
  thumbSrc?: string;
  alt?: string;
  title?: string;
  caption?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  mimeType?: string;
  provider?: string;
}

const NON_OPTIMIZABLE_EXTENSIONS = /\.(svg|gif|ico|cur)(\?.*)?$/i;

/**
 * Reject dangerous schemes (`javascript:`, `vbscript:`, `data:text/html`, etc.).
 */
export function sanitizeImageSrc(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^blob:/i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(png|jpe?g|webp|avif|gif|bmp|svg\+xml);/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

/**
 * Snap any requested width to the smallest allowed Next.js image width >= requested
 * (or the maximum allowed width if larger).
 */
export function snapImageWidth(requested: number): number {
  const safe = Number.isFinite(requested) && requested > 0 ? Math.round(requested) : 384;
  for (const allowed of ALLOWED_NEXT_IMAGE_WIDTHS) {
    if (allowed >= safe) return allowed;
  }
  return ALLOWED_NEXT_IMAGE_WIDTHS[ALLOWED_NEXT_IMAGE_WIDTHS.length - 1];
}

export function isOptimizableRasterUrl(src: string): boolean {
  const clean = sanitizeImageSrc(src);
  if (!clean) return false;
  if (clean.startsWith('data:') || clean.startsWith('blob:')) return false;
  if (clean.startsWith('/_next/image')) return false;
  if (NON_OPTIMIZABLE_EXTENSIONS.test(clean)) return false;
  return true;
}

function isLocalMediaOrAssetPath(src: string): boolean {
  return (
    src.startsWith('/api/media/file/') ||
    src.startsWith('/assets/') ||
    src.startsWith('/icons/') ||
    src.startsWith('/images/')
  );
}

/**
 * Transform Cloudinary upload URLs safely while avoiding duplicate transformation segments.
 * Example:
 *   https://res.cloudinary.com/demo/image/upload/v1700000/folder/pic.jpg
 * -> https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_384/v1700000/folder/pic.jpg
 */
function transformCloudinaryUrl(
  url: string,
  width: number,
  options: { height?: number; quality: number; fit: 'contain' | 'cover'; isLightbox: boolean }
): string {
  const marker = '/image/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) return url;

  const prefix = url.slice(0, idx + marker.length);
  const rest = url.slice(idx + marker.length);
  if (!rest) return url;

  // Strip an existing first transformation segment if present (not a version `v1234` and contains `,` or transform prefix)
  const slashIdx = rest.indexOf('/');
  const firstSegment = slashIdx === -1 ? '' : rest.slice(0, slashIdx);
  const looksLikeTransform =
    firstSegment.length > 0 &&
    !/^v\d+$/.test(firstSegment) &&
    /(^|,)(f_|q_|w_|h_|c_|g_|dpr_|ar_)/.test(firstSegment);
  const assetTail = looksLikeTransform ? rest.slice(slashIdx + 1) : rest;

  const parts: string[] = ['f_auto'];
  parts.push(options.isLightbox ? 'q_auto:best' : `q_${Math.min(100, Math.max(40, options.quality))}`);

  if (options.fit === 'cover' && options.height && options.height > 0) {
    parts.push('c_fill', 'g_auto', `w_${width}`, `h_${Math.round(options.height)}`);
  } else {
    parts.push('c_limit', `w_${width}`);
  }

  return `${prefix}${parts.join(',')}/${assetTail}`;
}

function transformExternalCdnUrl(url: string, width: number, quality: number): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    if (host === 'images.unsplash.com') {
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fit', 'max');
      parsed.searchParams.set('w', String(width));
      parsed.searchParams.set('q', String(quality));
      return parsed.toString();
    }

    if (host === 'images.pexels.com') {
      parsed.searchParams.set('auto', 'compress');
      parsed.searchParams.set('cs', 'tinysrgb');
      parsed.searchParams.set('w', String(width));
      return parsed.toString();
    }

    if (host === 'picsum.photos') {
      // Rewrite `/id/10/1200/800` or `/seed/abc/1200/800` preserving aspect ratio
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2) {
        const last = Number(segments[segments.length - 1]);
        const prev = Number(segments[segments.length - 2]);
        if (Number.isFinite(prev) && Number.isFinite(last) && prev > 0 && last > 0) {
          const ratio = last / prev;
          const nextW = Math.min(prev, width);
          const nextH = Math.max(1, Math.round(nextW * ratio));
          segments[segments.length - 2] = String(nextW);
          segments[segments.length - 1] = String(nextH);
          parsed.pathname = `/${segments.join('/')}`;
          return parsed.toString();
        }
      }
      return url;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Resolve a size-optimized URL for any image across the application.
 */
export function getOptimizedImageUrl(
  rawSrc?: string | null,
  options: ImageTransformOptions = {}
): string {
  const src = sanitizeImageSrc(rawSrc);
  if (!src) return '';

  const preset: ImagePreset = options.preset ?? 'card';
  if (preset === 'original' || options.unoptimized) {
    return src;
  }

  if (!isOptimizableRasterUrl(src)) {
    return src;
  }

  const presetCfg = IMAGE_PRESETS[preset] ?? IMAGE_PRESETS.preview;
  const requestedWidth = options.width && options.width > 0 ? options.width : presetCfg.width;
  const quality = Math.min(100, Math.max(40, Math.round(options.quality ?? presetCfg.quality)));
  const fit = options.fit ?? 'contain';
  const isLightbox = preset === 'lightbox';

  // 1. Cloudinary native transforms (zero server CPU cost, supports AVIF/WebP automatically)
  if (/^https?:\/\/res\.cloudinary\.com\//i.test(src) && src.includes('/image/upload/')) {
    return transformCloudinaryUrl(src, Math.round(requestedWidth), {
      height: options.height,
      quality,
      fit,
      isLightbox,
    });
  }

  // 2. Known external CDNs with query-based resizing
  if (/^https?:\/\//i.test(src)) {
    const cdnUrl = transformExternalCdnUrl(src, Math.round(requestedWidth), quality);
    return cdnUrl ?? src;
  }

  // 3. Local same-origin raster images via Next.js `/_next/image` (AVIF/WebP + cached resize)
  if (isLocalMediaOrAssetPath(src)) {
    const snappedWidth = snapImageWidth(requestedWidth);
    const params = new URLSearchParams({
      url: src,
      w: String(snappedWidth),
      q: String(quality),
    });
    return `/_next/image?${params.toString()}`;
  }

  return src;
}

/**
 * Resolve the dedicated large-size URL for fullscreen slideshow viewing.
 * Uses `lightbox` (1920px, high quality) by default, or `original` when requested.
 */
export function getLightboxImageUrl(
  item: Pick<LightboxImageItem, 'src' | 'fullSrc'>,
  mode: 'hd' | 'original' = 'hd'
): string {
  const baseSrc = sanitizeImageSrc(item.fullSrc || item.src);
  if (!baseSrc) return '';
  if (mode === 'original') return baseSrc;
  return getOptimizedImageUrl(baseSrc, { preset: 'lightbox' });
}

/**
 * Build a responsive `srcSet` string when the source supports multi-width resizing.
 * Returns `undefined` for non-resizable URLs (SVGs, data URIs, unknown external hosts).
 */
export function buildImageSrcSet(
  rawSrc?: string | null,
  options: ImageTransformOptions = {}
): string | undefined {
  const src = sanitizeImageSrc(rawSrc);
  if (!src || options.unoptimized) return undefined;

  const preset: ImagePreset = options.preset ?? 'card';
  if (preset === 'original') return undefined;
  if (!isOptimizableRasterUrl(src)) return undefined;

  const canResize =
    isLocalMediaOrAssetPath(src) ||
    (/^https?:\/\/res\.cloudinary\.com\//i.test(src) && src.includes('/image/upload/')) ||
    /^https?:\/\/(images\.unsplash\.com|images\.pexels\.com|picsum\.photos)\//i.test(src);

  if (!canResize) return undefined;

  const widths = IMAGE_PRESETS[preset].srcSetWidths;
  if (widths.length === 0) return undefined;

  const entries = widths.map((w) => {
    const url = getOptimizedImageUrl(src, {
      ...options,
      preset,
      width: w,
    });
    return `${url} ${w}w`;
  });

  return entries.join(', ');
}

/**
 * Normalize single-image string or mixed gallery array into valid `LightboxImageItem[]`.
 */
export function normalizeLightboxItems(
  items: Array<string | LightboxImageItem | null | undefined>,
  fallbackAlt = ''
): LightboxImageItem[] {
  const result: LightboxImageItem[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const entry = items[i];
    if (!entry) continue;
    if (typeof entry === 'string') {
      const clean = sanitizeImageSrc(entry);
      if (!clean) continue;
      result.push({
        id: `img-${i}`,
        src: clean,
        alt: fallbackAlt,
      });
    } else {
      const clean = sanitizeImageSrc(entry.src);
      if (!clean) continue;
      result.push({
        ...entry,
        id: entry.id ?? `img-${i}`,
        src: clean,
        fullSrc: entry.fullSrc ? sanitizeImageSrc(entry.fullSrc) || clean : undefined,
        thumbSrc: entry.thumbSrc ? sanitizeImageSrc(entry.thumbSrc) || undefined : undefined,
        alt: entry.alt || entry.title || fallbackAlt,
      });
    }
  }
  return result;
}
