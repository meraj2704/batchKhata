import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return { name: 'BatchKhata', short_name: 'BatchKhata', description: 'কোচিং সেন্টারের ফি, হাজিরা ও ফলাফল', start_url: '/app', scope: '/', display: 'standalone', background_color: '#f5f6fa', theme_color: '#ffffff', lang: 'bn',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
}
