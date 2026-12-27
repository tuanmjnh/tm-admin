import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/components/tm-ui/ThemeProvider';
import { MobileBarProvider } from '@/components/tm-ui/MobileBarContext';
import { I18nProvider } from '@/components/tm-ui/I18nProvider';
import { AuthProvider } from '@/components/tm-ui/AuthProvider';
import { BrandProvider } from '@/components/tm-ui/BrandProvider';
import { OfflineIndicator } from '@/components/tm-ui/PWAInstallButton';
import { PwaServiceWorkerRegister } from '@/components/tm-ui/PwaServiceWorkerRegister';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from 'sonner';
import { getTenantBranding, resolveTenantFavicons } from '@/lib/tenantBranding.server';

function resolveMetadataBase(): URL {
  const raw = process.env.APP_URL?.trim();
  if (raw && (raw.startsWith('http://') || raw.startsWith('https://'))) {
    try {
      return new URL(raw);
    } catch {
      // Fallback below
    }
  }
  const port = process.env.PORT?.trim() || '3000';
  return new URL(`http://localhost:${port}`);
}

export async function generateMetadata(): Promise<Metadata> {
  const branding = getTenantBranding();
  const { brand, assets, tenantCode } = branding;
  const favicons = resolveTenantFavicons(tenantCode);
  const title = `${brand.name} — ${brand.tagline}`;

  const iconList: Array<{ url: string; sizes?: string; type?: string }> = [
    ...(favicons.faviconSvg
      ? [{ url: favicons.faviconSvg, type: 'image/svg+xml' }]
      : []),
    ...(favicons.faviconIco
      ? [{ url: favicons.faviconIco, sizes: 'any', type: 'image/x-icon' }]
      : []),
    { url: assets.pwa192, sizes: '192x192', type: 'image/png' },
    { url: assets.pwa512, sizes: '512x512', type: 'image/png' },
  ];

  return {
    metadataBase: resolveMetadataBase(),
    title,
    description: brand.description,
    applicationName: brand.name,
    verification: {
      google: '8Nq27oOglhBHBBpXx4anur6US2NeSvU4avlGflYpIS8',
    },
    openGraph: {
      title,
      description: brand.description,
      type: 'website',
      images: [assets.pwa512],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: brand.description,
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: brand.shortName,
    },
    icons: {
      icon: iconList,
      shortcut: favicons.faviconIco || assets.pwa192,
      apple: [{ url: assets.appleTouchIcon, sizes: '180x180', type: 'image/png' }],
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const { brand } = getTenantBranding();
  return {
    themeColor: brand.themeColor,
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const branding = getTenantBranding();

  return (
    <html
      lang="vi"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className="dark"
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
        />
      </head>
      <body suppressHydrationWarning className="min-h-screen antialiased selection:bg-indigo-500/20">
        <BrandProvider branding={branding}>
          <ThemeProvider>
            <I18nProvider>
              <AuthProvider>
                <TooltipProvider delayDuration={250}>
                  <MobileBarProvider>{children}</MobileBarProvider>
                </TooltipProvider>
                <Toaster position="bottom-right" richColors closeButton />
                <OfflineIndicator />
                <PwaServiceWorkerRegister />
              </AuthProvider>
            </I18nProvider>
          </ThemeProvider>
        </BrandProvider>
      </body>
    </html>
  );
}
