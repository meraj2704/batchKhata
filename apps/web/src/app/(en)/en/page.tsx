import type { Metadata } from 'next';
import { Landing } from '@/components/site/landing';
export const metadata: Metadata = { alternates: { canonical: '/en', languages: { bn: '/', en: '/en' } } };
export default function Page() { return <Landing lang="en" />; }
