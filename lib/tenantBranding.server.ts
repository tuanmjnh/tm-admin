import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_BRAND_META,
  type TenantBrandMeta,
  type TenantBrandingDTO,
} from '@/lib/brandKit';

const TENANT_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TENANTS_BASE_DIR = path.resolve(process.cwd(), 'public', 'tenants');
const LOGO_CANDIDATE_FILES = ['logo.svg', 'logo.png', 'logo.webp', 'logo.jpg', 'logo.jpeg'];

export type ResolvedTenantBranding = TenantBrandingDTO;

export interface TenantFavicons {
  faviconSvg?: string;
  faviconIco?: string;
}

/**
 * Validates TM_TENANT_CODE / TENANT_ID against the allowlist pattern and rejects traversal inputs.
 */
export function resolveTenantCode(raw?: string): { tenantCode: string; valid: boolean } {
  const trimmed = (raw ?? process.env.TM_TENANT_CODE ?? process.env.TENANT_ID ?? 'default')
    .trim()
    .toLowerCase();
  if (!trimmed || trimmed.length > 48 || !TENANT_CODE_PATTERN.test(trimmed)) {
    return { tenantCode: 'default', valid: false };
  }
  return { tenantCode: trimmed, valid: true };
}

function resolveTenantFolder(
  tenantCode: string,
  baseDir: string = TENANTS_BASE_DIR
): { effectiveTenant: string; tenantDirExists: boolean } {
  const stripped = tenantCode.replace(/-(admin|cms|website|web)$/, '');
  const candidates = stripped && stripped !== tenantCode ? [tenantCode, stripped] : [tenantCode];

  for (const candidate of candidates) {
    if (!TENANT_CODE_PATTERN.test(candidate)) continue;
    const candidateFolder = path.resolve(baseDir, candidate);
    if (!candidateFolder.startsWith(baseDir + path.sep)) continue;
    try {
      if (fs.existsSync(candidateFolder) && fs.statSync(candidateFolder).isDirectory()) {
        return { effectiveTenant: candidate, tenantDirExists: true };
      }
    } catch {
      // Ignore stat error and continue
    }
  }

  return { effectiveTenant: 'default', tenantDirExists: tenantCode === 'default' };
}

function safeTenantAssetExists(
  tenantCode: string,
  filename: string,
  baseDir: string = TENANTS_BASE_DIR
): boolean {
  if (!TENANT_CODE_PATTERN.test(tenantCode)) return false;
  if (!/^[a-z0-9._-]+$/i.test(filename) || filename.includes('..')) return false;

  const tenantDir = path.resolve(baseDir, tenantCode);
  if (!tenantDir.startsWith(baseDir + path.sep)) return false;

  const resolvedFile = path.resolve(tenantDir, filename);
  if (!resolvedFile.startsWith(tenantDir + path.sep)) return false;

  try {
    return fs.existsSync(resolvedFile) && fs.statSync(resolvedFile).isFile();
  } catch {
    return false;
  }
}

function resolveSingleAsset(
  tenantCode: string,
  tenantFilename: string,
  rootFallbackUrl: string,
  baseDir: string = TENANTS_BASE_DIR
): string {
  if (tenantCode !== 'default' && safeTenantAssetExists(tenantCode, tenantFilename, baseDir)) {
    return `/tenants/${tenantCode}/${tenantFilename}`;
  }
  if (safeTenantAssetExists('default', tenantFilename, baseDir)) {
    return `/tenants/default/${tenantFilename}`;
  }
  return rootFallbackUrl;
}

/**
 * Resolves tenant primary logo strictly prioritizing `logo.svg` first,
 * falling back to `logo.png` (then `.webp`/`.jpg`/`.jpeg`), then default tenant's `logo.svg` -> `logo.png`.
 */
function resolveLogoAsset(tenantCode: string, baseDir: string = TENANTS_BASE_DIR): string {
  if (tenantCode !== 'default') {
    for (const filename of LOGO_CANDIDATE_FILES) {
      if (safeTenantAssetExists(tenantCode, filename, baseDir)) {
        return `/tenants/${tenantCode}/${filename}`;
      }
    }
  }
  for (const filename of LOGO_CANDIDATE_FILES) {
    if (safeTenantAssetExists('default', filename, baseDir)) {
      return `/tenants/default/${filename}`;
    }
  }
  return '/tenants/default/logo.svg';
}

function readBrandJson(
  tenantCode: string,
  baseDir: string = TENANTS_BASE_DIR
): Partial<TenantBrandMeta> {
  if (!safeTenantAssetExists(tenantCode, 'brand.json', baseDir)) return {};
  try {
    const filePath = path.resolve(baseDir, tenantCode, 'brand.json');
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<TenantBrandMeta>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readEnvBrandOverrides(): Partial<TenantBrandMeta> {
  const out: Partial<TenantBrandMeta> = {};
  if (process.env.TM_BRAND_NAME?.trim()) out.name = process.env.TM_BRAND_NAME.trim();
  if (process.env.TM_BRAND_SHORT_NAME?.trim()) out.shortName = process.env.TM_BRAND_SHORT_NAME.trim();
  if (process.env.TM_BRAND_TAGLINE?.trim()) out.tagline = process.env.TM_BRAND_TAGLINE.trim();
  if (process.env.TM_BRAND_DESCRIPTION?.trim()) out.description = process.env.TM_BRAND_DESCRIPTION.trim();
  if (process.env.TM_PRIMARY_COLOR?.trim()) out.primaryColor = process.env.TM_PRIMARY_COLOR.trim();
  if (process.env.TM_ACCENT_COLOR?.trim()) out.accentColor = process.env.TM_ACCENT_COLOR.trim();
  if (process.env.TM_BG_COLOR?.trim()) out.backgroundColor = process.env.TM_BG_COLOR.trim();
  if (process.env.TM_THEME_COLOR?.trim()) out.themeColor = process.env.TM_THEME_COLOR.trim();
  if (process.env.TM_GRADIENT_FROM?.trim()) out.gradientFrom = process.env.TM_GRADIENT_FROM.trim();
  if (process.env.TM_GRADIENT_TO?.trim()) out.gradientTo = process.env.TM_GRADIENT_TO.trim();
  if (process.env.TM_BRAND_MONOGRAM?.trim()) {
    out.monogram = process.env.TM_BRAND_MONOGRAM.trim().toUpperCase().slice(0, 3);
  }
  return out;
}

/**
 * Resolves favicon URLs (`favicon.svg`, `favicon.ico`) for HTML metadata without changing
 * the strict 7-key `TenantBrandAssets` API contract.
 */
export function resolveTenantFavicons(
  rawTenantCode?: string,
  baseDir: string = TENANTS_BASE_DIR
): TenantFavicons {
  const { tenantCode } = resolveTenantCode(rawTenantCode);
  const { effectiveTenant } = resolveTenantFolder(tenantCode, baseDir);

  const faviconSvg =
    effectiveTenant !== 'default' && safeTenantAssetExists(effectiveTenant, 'favicon.svg', baseDir)
      ? `/tenants/${effectiveTenant}/favicon.svg`
      : safeTenantAssetExists('default', 'favicon.svg', baseDir)
        ? '/tenants/default/favicon.svg'
        : undefined;

  const faviconIco =
    effectiveTenant !== 'default' && safeTenantAssetExists(effectiveTenant, 'favicon.ico', baseDir)
      ? `/tenants/${effectiveTenant}/favicon.ico`
      : safeTenantAssetExists('default', 'favicon.ico', baseDir)
        ? '/tenants/default/favicon.ico'
        : undefined;

  return { faviconSvg, faviconIco };
}

/**
 * Resolves tenant branding metadata & assets per-file:
 * tenant file (if present, prioritizing logo.svg -> logo.png) -> default tenant file -> built-in fallback.
 */
export function getTenantBranding(
  rawTenantCode?: string,
  baseDir: string = TENANTS_BASE_DIR
): ResolvedTenantBranding {
  const { tenantCode, valid } = resolveTenantCode(rawTenantCode);
  const { effectiveTenant, tenantDirExists } = resolveTenantFolder(tenantCode, baseDir);

  const defaultMeta = readBrandJson('default', baseDir);
  const tenantMeta = effectiveTenant !== 'default' ? readBrandJson(effectiveTenant, baseDir) : {};
  const envOverrides = readEnvBrandOverrides();

  const brand: TenantBrandMeta = {
    ...DEFAULT_BRAND_META,
    ...defaultMeta,
    ...tenantMeta,
    ...envOverrides,
  };

  return {
    tenantCode: effectiveTenant,
    isFallbackTenant: !valid || !tenantDirExists,
    brand,
    assets: {
      logo: resolveLogoAsset(effectiveTenant, baseDir),
      appleTouchIcon: resolveSingleAsset(
        effectiveTenant,
        'apple-touch-icon.png',
        '/tenants/default/apple-touch-icon.png',
        baseDir
      ),
      pwa192: resolveSingleAsset(
        effectiveTenant,
        'pwa-192.png',
        '/tenants/default/pwa-192.png',
        baseDir
      ),
      pwa384: resolveSingleAsset(
        effectiveTenant,
        'pwa-384.png',
        '/tenants/default/pwa-384.png',
        baseDir
      ),
      pwa512: resolveSingleAsset(
        effectiveTenant,
        'pwa-512.png',
        '/tenants/default/pwa-512.png',
        baseDir
      ),
      pwaMaskable192: resolveSingleAsset(
        effectiveTenant,
        'pwa-maskable-192.png',
        '/tenants/default/pwa-maskable-192.png',
        baseDir
      ),
      pwaMaskable512: resolveSingleAsset(
        effectiveTenant,
        'pwa-maskable-512.png',
        '/tenants/default/pwa-maskable-512.png',
        baseDir
      ),
    },
  };
}
