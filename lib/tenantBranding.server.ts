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

export type ResolvedTenantBranding = TenantBrandingDTO;

/**
 * Validates TM_TENANT_CODE against the allowlist pattern and rejects traversal inputs.
 */
export function resolveTenantCode(raw?: string): { tenantCode: string; valid: boolean } {
  const trimmed = (raw ?? process.env.TM_TENANT_CODE ?? 'default').trim().toLowerCase();
  if (!trimmed || trimmed.length > 48 || !TENANT_CODE_PATTERN.test(trimmed)) {
    return { tenantCode: 'default', valid: false };
  }
  return { tenantCode: trimmed, valid: true };
}

function safeTenantAssetExists(tenantCode: string, filename: string): boolean {
  if (!TENANT_CODE_PATTERN.test(tenantCode)) return false;
  if (!/^[a-z0-9._-]+$/i.test(filename) || filename.includes('..')) return false;

  const tenantDir = path.resolve(TENANTS_BASE_DIR, tenantCode);
  if (!tenantDir.startsWith(TENANTS_BASE_DIR + path.sep)) return false;

  const resolvedFile = path.resolve(tenantDir, filename);
  if (!resolvedFile.startsWith(tenantDir + path.sep)) return false;

  try {
    return fs.existsSync(resolvedFile);
  } catch {
    return false;
  }
}

function resolveSingleAsset(
  tenantCode: string,
  tenantFilename: string,
  rootFallbackUrl: string
): string {
  if (tenantCode !== 'default' && safeTenantAssetExists(tenantCode, tenantFilename)) {
    return `/tenants/${tenantCode}/${tenantFilename}`;
  }
  if (safeTenantAssetExists('default', tenantFilename)) {
    return `/tenants/default/${tenantFilename}`;
  }
  return rootFallbackUrl;
}

function readBrandJson(tenantCode: string): Partial<TenantBrandMeta> {
  if (!safeTenantAssetExists(tenantCode, 'brand.json')) return {};
  try {
    const filePath = path.resolve(TENANTS_BASE_DIR, tenantCode, 'brand.json');
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<TenantBrandMeta>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Resolves tenant branding metadata & assets per-file:
 * tenant file (if present) -> default tenant file -> root built-in fallback.
 */
export function getTenantBranding(rawTenantCode?: string): ResolvedTenantBranding {
  const { tenantCode, valid } = resolveTenantCode(rawTenantCode);
  const tenantFolder = path.resolve(TENANTS_BASE_DIR, tenantCode);
  let tenantDirExists = false;
  if (tenantFolder.startsWith(TENANTS_BASE_DIR + path.sep)) {
    try {
      tenantDirExists = fs.existsSync(tenantFolder);
    } catch {
      tenantDirExists = false;
    }
  }

  const effectiveTenant = tenantDirExists ? tenantCode : 'default';

  const defaultMeta = readBrandJson('default');
  const tenantMeta = effectiveTenant !== 'default' ? readBrandJson(effectiveTenant) : {};

  const brand: TenantBrandMeta = {
    ...DEFAULT_BRAND_META,
    ...defaultMeta,
    ...tenantMeta,
  };

  return {
    tenantCode: effectiveTenant,
    isFallbackTenant: !valid || !tenantDirExists,
    brand,
    assets: {
      logo: resolveSingleAsset(effectiveTenant, 'logo.svg', '/tenants/default/logo.svg'),
      appleTouchIcon: resolveSingleAsset(
        effectiveTenant,
        'apple-touch-icon.png',
        '/tenants/default/apple-touch-icon.png'
      ),
      pwa192: resolveSingleAsset(effectiveTenant, 'pwa-192.png', '/tenants/default/pwa-192.png'),
      pwa384: resolveSingleAsset(effectiveTenant, 'pwa-384.png', '/tenants/default/pwa-384.png'),
      pwa512: resolveSingleAsset(effectiveTenant, 'pwa-512.png', '/tenants/default/pwa-512.png'),
      pwaMaskable192: resolveSingleAsset(
        effectiveTenant,
        'pwa-maskable-192.png',
        '/tenants/default/pwa-maskable-192.png'
      ),
      pwaMaskable512: resolveSingleAsset(
        effectiveTenant,
        'pwa-maskable-512.png',
        '/tenants/default/pwa-maskable-512.png'
      ),
    },
  };
}
