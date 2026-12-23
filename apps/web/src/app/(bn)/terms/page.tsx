import type { Metadata } from 'next';
import { Legal } from '@/components/site/legal';
export const metadata: Metadata = { title: 'শর্তাবলি' };
export default function Page() { return <Legal lang="bn" kind="terms" />; }
