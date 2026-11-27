import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/tm-ui/ThemeProvider';
import { MobileBarProvider } from '@/components/tm-ui/MobileBarContext';
import { I18nProvider } from '@/components/tm-ui/I18nProvider';
import { AuthProvider } from '@/components/tm-ui/AuthProvider';
import { BrandProvider } from '@/components/tm-ui/BrandProvider';
import { OfflineIndicator } from '@/components/tm-ui/PWAInstallButton';
import { PwaServiceWorkerRegister } from '@/components/tm-ui/PwaServiceWorkerRegister';
import { Toaster } from 'sonner';
import { getTenantBranding } from '@/lib/tenantBranding.server';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

function resolveMetadataBase(): URL {
  const raw = process.env.APP_URL?.trim();
  if (raw && (raw.startsWith('http://') || raw.startsWith('https://'))) {
    try {
      return new URL(raw);
    } catch {
      // Fallback below
    }
  }
  const port = process.env.PORT?.trim() || '5003';
  return new URL(`http://localhost:${port}`);
}

export async function generateMetadata(): Promise<Metadata> {
  const { brand, assets } = getTenantBranding();
  const title = `${brand.name} — ${brand.tagline}`;

  return {
    metadataBase: resolveMetadataBase(),
    title,
    description: brand.description,
    applicationName: brand.name,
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
      icon: [
        { url: assets.pwa192, sizes: '192x192', type: 'image/png' },
        { url: assets.pwa512, sizes: '512x512', type: 'image/png' },
      ],
      shortcut: assets.pwa192,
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
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${inter.variable} ${jetbrainsMono.variable} dark`}
    >
      <body suppressHydrationWarning className="min-h-screen antialiased selection:bg-indigo-500/20">
        <BrandProvider branding={branding}>
          <ThemeProvider>
            <I18nProvider>
              <AuthProvider>
                <MobileBarProvider>{children}</MobileBarProvider>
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
