import type { Metadata, Viewport } from 'next';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import { THEME_PREPAINT_SCRIPT } from '@/lib/themes';
import './globals.css';

export const metadata: Metadata = {
  title: 'PakkaKar — Passbook Ledger Accountability',
  description: 'Set daily goals, lock simulated micro-stakes, kickstart avoided tasks, and verify real progress.',
  applicationName: 'PakkaKar',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'PakkaKar',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f8f5ef',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-mood="passbook" data-brightness="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_PREPAINT_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased selection:bg-[var(--accent-primary)] selection:text-[var(--on-accent)]">
        {children}
      </body>
    </html>
  );
}
