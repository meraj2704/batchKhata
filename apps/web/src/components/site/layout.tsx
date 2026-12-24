import '@fontsource-variable/figtree';
import '@fontsource-variable/noto-sans-bengali';
import type { Metadata, Viewport } from 'next';
import type { Lang } from '@batchkhata/shared/client';
import { site } from '@/lib/site';
import '../../app/globals.css';

export const siteViewport: Viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1 };
export function siteMetadata(lang: Lang): Metadata {
  const bn = lang === 'bn';
  const title = bn ? 'BatchKhata: কার বেতন বাকি, এক মিনিটেই জানুন' : 'BatchKhata: see every unpaid fee in one minute';
  const description = bn ? 'কোচিং সেন্টারের ফি, হাজিরা ও পরীক্ষার ফল এক জায়গায়, আপনার ফোনে। ৩০ দিন ফ্রি।' : 'Fees, attendance and exam results for coaching centres in Bangladesh, on your phone. 30 days free.';
  return {
    metadataBase: new URL(site.url), title: { default: title, template: '%s | BatchKhata' }, description, icons: { icon: '/icon.svg', apple: '/icon-192.png' },
    openGraph: { title, description, type: 'website', siteName: 'BatchKhata', locale: bn ? 'bn_BD' : 'en_US', images: [{ url: '/og.png', width: 1200, height: 630 }] }, twitter: { card: 'summary_large_image' },
  };
}
export const SiteLayout = ({ lang, children }: { lang: Lang; children: React.ReactNode }) => <html lang={lang}><body className="bg-card font-site [word-spacing:normal]">{children}</body></html>;
