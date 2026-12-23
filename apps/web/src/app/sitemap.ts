import type { MetadataRoute } from 'next';
import { site } from '@/lib/site';
export default function sitemap(): MetadataRoute.Sitemap { return ['', '/en', '/privacy', '/en/privacy', '/terms', '/en/terms', '/signup'].map((p) => ({ url: site.url + p })); }
