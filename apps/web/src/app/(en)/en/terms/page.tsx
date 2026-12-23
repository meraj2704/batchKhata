import type { Metadata } from 'next';
import { Legal } from '@/components/site/legal';
export const metadata: Metadata = { title: 'Terms' };
export default function Page() { return <Legal lang="en" kind="terms" />; }
