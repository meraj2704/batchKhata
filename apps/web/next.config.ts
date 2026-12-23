import type { NextConfig } from 'next';
import path from 'node:path';

const dev = process.env.NODE_ENV !== 'production';
const csp = ["default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self' data:" + (dev ? ' ws:' : ''), "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"].join('; ');

export default {
  output: 'standalone',
  devIndicators: false, // the badge covers the first tab on a phone
  outputFileTracingRoot: path.join(__dirname, '../..'),
  poweredByHeader: false,
  // In production Nginx sends /api to the API directly. This is for local use.
  rewrites: async () => [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:4100'}/api/:path*` }],
  headers: async () => [
    { source: '/:path*', headers: [
      { key: 'Content-Security-Policy', value: csp }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ] },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
  ],
} satisfies NextConfig;
