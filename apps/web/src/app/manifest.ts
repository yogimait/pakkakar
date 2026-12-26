import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'PakkaKar — Daily Micro-Stake Accountability',
    short_name: 'PakkaKar',
    description: 'Chat-first Indian AI accountability agent that kickstarts tasks and verifies genuine completion.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8f4ec',
    theme_color: '#155778',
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
