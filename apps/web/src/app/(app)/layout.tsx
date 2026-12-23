import '@fontsource-variable/anek-bangla';
import type { Metadata, Viewport } from 'next';
import { Toaster } from '@/components/ui/sonner';
import { DataProvider } from '@/lib/data';
import { LangProvider } from '@/lib/i18n';
import '../globals.css';

export const metadata: Metadata = { title: 'BatchKhata', robots: { index: false }, appleWebApp: { capable: true, title: 'BatchKhata' }, icons: { icon: '/icon.svg', apple: '/icon-192.png' } };
export const viewport: Viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1 };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="bn"><body><LangProvider><DataProvider>{children}<Toaster position="top-center" /></DataProvider></LangProvider></body></html>;
}
