function parseConfiguredSiteOrigin(): string | null {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Malformed env var treated as unconfigured
  }
  return null;
}

/**
 * Returns true when `NEXT_PUBLIC_SITE_URL` is configured with a valid http(s) URL.
 */
export function isSiteUrlConfigured(): boolean {
  return parseConfiguredSiteOrigin() !== null;
}

/**
 * Returns the configured `NEXT_PUBLIC_SITE_URL` origin, or `null` if unset/invalid.
 */
export function getConfiguredSiteOrigin(): string | null {
  return parseConfiguredSiteOrigin();
}

/**
 * Builds an external storefront URL from `NEXT_PUBLIC_SITE_URL`, or `null` when unconfigured.
 */
export function buildSiteUrl(pathSegment: string): string | null {
  const origin = parseConfiguredSiteOrigin();
  if (!origin) return null;
  const cleanPath = (pathSegment ?? '').trim().replace(/^\/+/, '');
  return cleanPath ? `${origin}/${cleanPath}` : origin;
}

/**
 * Resolves the URL and display text for SEO / Google SERP previews:
 * - Uses `NEXT_PUBLIC_SITE_URL` when configured (public storefront URL).
 * - Otherwise falls back to the internal admin detail URL (`adminDetailPath`).
 */
export function resolvePreviewTarget(
  storefrontPath: string,
  adminDetailPath?: string | null,
  currentOrigin?: string | null
): {
  isConfigured: boolean;
  href: string | null;
  displayUrl: string;
} {
  const siteUrl = buildSiteUrl(storefrontPath);
  if (siteUrl) {
    return {
      isConfigured: true,
      href: siteUrl,
      displayUrl: siteUrl,
    };
  }

  const cleanAdminPath = (adminDetailPath ?? '').trim();
  if (cleanAdminPath.startsWith('/') && !cleanAdminPath.startsWith('//')) {
    const origin = (currentOrigin ?? '').trim().replace(/\/+$/, '');
    const full = origin ? `${origin}${cleanAdminPath}` : cleanAdminPath;
    return {
      isConfigured: false,
      href: cleanAdminPath,
      displayUrl: full,
    };
  }

  const fallbackPath = `/${(storefrontPath ?? '').trim().replace(/^\/+/, '')}`;
  return {
    isConfigured: false,
    href: null,
    displayUrl: fallbackPath,
  };
}
