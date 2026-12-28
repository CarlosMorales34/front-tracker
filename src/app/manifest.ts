import type { MetadataRoute } from 'next';

// Served as /manifest.webmanifest; Next links it from every page.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'vitalis',
    short_name: 'vitalis',
    description: 'Tu app personal de auto-seguimiento de métricas',
    lang: 'es',
    // Redirects to /login when there is no session.
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#0d0b14',
    theme_color: '#0d0b14',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      // The mark stays inside the safe area, so the same image can be masked.
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
