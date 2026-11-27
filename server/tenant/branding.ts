import 'server-only';
import fs from 'node:fs';
import path from 'node:path';

const TENANT_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TENANTS_BASE_DIR = path.resolve(process.cwd(), 'public', 'tenants');

export interface ResolvedTenantBranding {
  tenantCode: string;
  isFallbackTenant: boolean;
  assets: {
    logo: string;
    appleTouchIcon: string;
    pwa192: string;
    pwa512: string;
    pwaMaskable512: string;
  };
}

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

  return fs.existsSync(resolvedFile);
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

/**
 * Resolves tenant branding assets per-file:
 * tenant file (if present) -> default tenant file -> root built-in fallback.
 */
export function getTenantBranding(rawTenantCode?: string): ResolvedTenantBranding {
  const { tenantCode, valid } = resolveTenantCode(rawTenantCode);
  const tenantFolder = path.resolve(TENANTS_BASE_DIR, tenantCode);
  const tenantDirExists =
    tenantFolder.startsWith(TENANTS_BASE_DIR + path.sep) && fs.existsSync(tenantFolder);

  const effectiveTenant = tenantDirExists ? tenantCode : 'default';

  return {
    tenantCode: effectiveTenant,
    isFallbackTenant: !valid || !tenantDirExists,
    assets: {
      logo: resolveSingleAsset(effectiveTenant, 'logo.svg', '/icon.svg'),
      appleTouchIcon: resolveSingleAsset(
        effectiveTenant,
        'apple-touch-icon.png',
        '/apple-touch-icon.png'
      ),
      pwa192: resolveSingleAsset(effectiveTenant, 'pwa-192.png', '/pwa-192x192.png'),
      pwa512: resolveSingleAsset(effectiveTenant, 'pwa-512.png', '/pwa-512x512.png'),
      pwaMaskable512: '/pwa-maskable-512x512.png',
    },
  };
}
