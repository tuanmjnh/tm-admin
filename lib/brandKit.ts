export interface TenantBrandMeta {
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  themeColor: string;
  gradientFrom: string;
  gradientTo: string;
  monogram: string;
}

export interface TenantBrandAssets {
  logo: string;
  appleTouchIcon: string;
  pwa192: string;
  pwa384: string;
  pwa512: string;
  pwaMaskable192: string;
  pwaMaskable512: string;
}

export interface TenantBrandingDTO {
  tenantCode: string;
  isFallbackTenant: boolean;
  brand: TenantBrandMeta;
  assets: TenantBrandAssets;
}

export const DEFAULT_BRAND_META: TenantBrandMeta = {
  name: 'TM-Admin',
  shortName: 'TM-Admin',
  tagline: 'Quản trị doanh nghiệp & nội dung tập trung',
  description:
    'Hệ thống quản trị doanh nghiệp, bán hàng POS, kho vận và nội dung đa ngôn ngữ tập trung.',
  primaryColor: '#4f46e5',
  accentColor: '#06b6d4',
  backgroundColor: '#0f172a',
  themeColor: '#0f172a',
  gradientFrom: '#1e1b4b',
  gradientTo: '#4f46e5',
  monogram: 'TM',
};

export const DEFAULT_BRAND_ASSETS: TenantBrandAssets = {
  logo: '/tenants/default/logo.svg',
  appleTouchIcon: '/tenants/default/apple-touch-icon.png',
  pwa192: '/tenants/default/pwa-192.png',
  pwa384: '/tenants/default/pwa-384.png',
  pwa512: '/tenants/default/pwa-512.png',
  pwaMaskable192: '/tenants/default/pwa-maskable-192.png',
  pwaMaskable512: '/tenants/default/pwa-maskable-512.png',
};
