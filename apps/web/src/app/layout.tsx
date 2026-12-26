import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PakkaKar — Anti-Procrastination Accountability',
  description: 'Set daily goals, lock micro-stakes, kickstart avoided tasks, and verify real progress.',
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
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#f8f4ec',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased selection:bg-[#155778] selection:text-white">
        {children}
      </body>
    </html>
  );
}
