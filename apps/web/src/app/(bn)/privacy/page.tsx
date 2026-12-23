import type { Metadata } from 'next';
import { Legal } from '@/components/site/legal';
export const metadata: Metadata = { title: 'গোপনীয়তা নীতি' };
export default function Page() { return <Legal lang="bn" kind="privacy" />; }
