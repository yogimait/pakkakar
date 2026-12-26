import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'PakkaKar — Passbook Ledger Accountability',
    short_name: 'PakkaKar',
    description: 'Chat-first Indian AI accountability passbook that kickstarts tasks and verifies genuine completion.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f3ea',
    theme_color: '#243d73',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
