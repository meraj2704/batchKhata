import { SiteLayout, siteMetadata, siteViewport } from '@/components/site/layout';
export const metadata = siteMetadata('en');
export const viewport = siteViewport;
export default function Layout({ children }: { children: React.ReactNode }) { return <SiteLayout lang="en">{children}</SiteLayout>; }
