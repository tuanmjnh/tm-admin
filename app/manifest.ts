import type { MetadataRoute } from 'next';
import { getTenantBranding } from '@/lib/tenantBranding.server';

export const dynamic = 'force-dynamic';

export default function manifest(): MetadataRoute.Manifest {
  const { brand, assets } = getTenantBranding();

  return {
    id: '/',
    name: brand.name,
    short_name: brand.shortName,
    description: brand.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: brand.backgroundColor,
    theme_color: brand.themeColor,
    categories: ['business', 'productivity'],
    icons: [
      {
        src: assets.pwa192,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: assets.pwa384,
        sizes: '384x384',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: assets.pwa512,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: assets.pwaMaskable192,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: assets.pwaMaskable512,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Admin Workspace',
        short_name: 'Admin',
        url: '/',
        icons: [{ src: assets.pwa192, sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Customer Portal',
        short_name: 'Portal',
        url: '/portal',
        icons: [{ src: assets.pwa192, sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Supplier Portal',
        short_name: 'Supplier',
        url: '/supplier',
        icons: [{ src: assets.pwa192, sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
