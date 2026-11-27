import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/tm-ui/ThemeProvider';
import { MobileBarProvider } from '@/components/tm-ui/MobileBarContext';
import { I18nProvider } from '@/components/tm-ui/I18nProvider';
import { AuthProvider } from '@/components/tm-ui/AuthProvider';
import { OfflineIndicator } from '@/components/tm-ui/PWAInstallButton';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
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

export const metadata: Metadata = {
  title: 'TM-Admin — Quản trị doanh nghiệp & nội dung',
  description:
    'Hệ thống quản trị doanh nghiệp, nội dung đa ngôn ngữ và cấu hình thương hiệu tập trung.',
  openGraph: {
    title: 'TM-Admin — Quản trị doanh nghiệp & nội dung',
    description:
      'Hệ thống quản trị doanh nghiệp, nội dung đa ngôn ngữ và cấu hình thương hiệu tập trung.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TM-Admin — Quản trị doanh nghiệp & nội dung',
    description:
      'Hệ thống quản trị doanh nghiệp, nội dung đa ngôn ngữ và cấu hình thương hiệu tập trung.',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'TM-Admin',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#0f172a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body suppressHydrationWarning className="min-h-screen antialiased selection:bg-indigo-500/20">
        <ThemeProvider>
          <I18nProvider>
            <AuthProvider>
              <MobileBarProvider>{children}</MobileBarProvider>
              <OfflineIndicator />
            </AuthProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
