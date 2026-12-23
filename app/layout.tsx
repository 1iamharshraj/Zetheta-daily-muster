import type { Metadata, Viewport } from 'next';
import './v1.css';
import './extra.css';
import { cookies } from 'next/headers';
import { ToastProvider } from '@/components/ui';
import { THEME_COOKIE } from '@/lib/theme';
import { Snow } from '@/components/Celebrate';
import { getSettings, today as getToday } from '@/lib/data';
import { activeFestival } from '@/lib/festival';

/** The festival look HR switched on (Settings → Festival look). Never blocks the page if the database is slow or down. */
async function festival() {
  try { const [s, k] = await Promise.all([getSettings(), getToday()]); return activeFestival(s.festival, k)?.id ?? null; } catch { return null; }
}

export const metadata: Metadata = {
  title: 'Zetheta Daily Muster',
  description: 'Attendance, daily work and HR records for the Zetheta team.',
  icons: { icon: [{ url: '/logo.svg', type: 'image/svg+xml' }, { url: '/logo.png', type: 'image/png' }], apple: '/icon-192.png' },
  manifest: '/manifest.webmanifest',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#175F7F' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [jar, fest] = await Promise.all([cookies(), festival()]);
  const theme = jar.get(THEME_COOKIE)?.value;
  return (
    <html lang="en" data-theme={theme === 'light' || theme === 'dark' ? theme : undefined} data-fest={fest || undefined} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jost:wght@400;500;600;700&display=swap" />
      </head>
      <body>
        <div className="bgfx" aria-hidden="true"><i /><i /><i /></div>
        {fest === 'christmas' && <Snow />}
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
