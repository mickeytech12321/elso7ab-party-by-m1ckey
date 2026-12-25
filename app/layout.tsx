import type { Metadata, Viewport } from 'next';
import { Cairo } from 'next/font/google';
import './globals.css';
import { LangProvider } from '@/lib/i18n';
import { AuthProvider } from '@/lib/auth-context';
import { Navbar } from '@/components/shared/Navbar';
import { HandoffErrorBanner } from '@/components/auth/HandoffErrorBanner';
import { Footer } from '@/components/shared/Footer';
import { ServiceWorkerRegister } from '@/components/shared/ServiceWorkerRegister';

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '600', '700', '800', '900'],
  variable: '--font-cairo',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'الصحاب Party — Elso7ab Party by m1ckey',
  description:
    'منصة ألعاب الصحاب: أتوبيس كومبليت ورهان المعرفة. اعمل أوضة، ابعت الكود لصحابك، والعبوا سوا من أي مكان.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: { capable: true, title: 'الصحاب Party', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  themeColor: '#0A0E1A',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={cairo.variable} suppressHydrationWarning>
      <body>
        <div className="page-backdrop" aria-hidden="true" />
        <LangProvider>
          <AuthProvider>
            <Navbar />
            <div className="pt-20">
              <HandoffErrorBanner />
              {children}
            </div>
            <Footer />
            <ServiceWorkerRegister />
          </AuthProvider>
        </LangProvider>
      </body>
    </html>
  );
}
