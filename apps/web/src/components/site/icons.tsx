import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The landing page's own icon set: a solid gradient shape behind, a frosted sheet in front. One light source, one stroke width. */
const TONES = {
  blue: ['#6f9bff', '#2b3fd0', '#bccdff', '#2b46cf'],
  teal: ['#35d6cf', '#0b7a99', '#a9e6e6', '#0a6d89'],
  green: ['#63e2a4', '#118259', '#b2ebcd', '#0f704c'],
  amber: ['#ffcb62', '#ee8413', '#ffdc9f', '#9a5200'],
  indigo: ['#9d93ff', '#5642d6', '#cbc4ff', '#4b37c6'],
} as const;
type Tone = keyof typeof TONES;
type Parts = { back: string; front: string; ink: string; edge: string };

const ART = {
  dues: ['blue', ({ back, front, ink, edge }: Parts) => <><rect x="7" y="6" width="36" height="46" rx="9" fill={back} /><path d="M16 6v46" stroke="#fff" strokeOpacity=".45" /><rect x="21" y="19" width="37" height="39" rx="9" fill={front} stroke={edge} /><path d="M30 30h19M30 39h19M30 48h10" stroke={ink} /></>],
  attendance: ['green', ({ back, front, ink, edge }: Parts) => <><rect x="7" y="10" width="42" height="41" rx="10" fill={back} /><path d="M18 5v9M38 5v9" stroke={back} /><path d="M15 23h26" stroke="#fff" strokeOpacity=".7" /><circle cx="42" cy="42" r="16" fill={front} stroke={edge} /><path d="m35 42.500 5 5 9-10" stroke={ink} /></>],
  rank: ['amber', ({ back, front, ink, edge }: Parts) => <><circle cx="32" cy="22" r="17" fill={back} /><path d="m32 11 2.900 5.900 6.500.9-4.700 4.600 1.100 6.500-5.800-3.100-5.800 3.100 1.100-6.500-4.700-4.600 6.500-.9z" fill="#fff" /><path d="M6 53v-7a5 5 0 0 1 5-5h11v-3a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v9h11a5 5 0 0 1 5 5v1a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z" fill={front} stroke={edge} /><path d="M32 41v8" stroke={ink} /></>],
  cash: ['teal', ({ back, front, ink, edge }: Parts) => <><rect x="5" y="10" width="44" height="30" rx="9" fill={back} /><path d="M14 19h9" stroke="#fff" strokeOpacity=".7" /><rect x="15" y="25" width="44" height="30" rx="9" fill={front} stroke={edge} /><circle cx="37" cy="40" r="6.500" stroke={ink} /><path d="M23.500 40h.1M50.500 40h.1" stroke={ink} strokeWidth="4" /></>],
  sms: ['indigo', ({ back, front, ink, edge }: Parts) => <><path d="M15 7h22a10 10 0 0 1 10 10v11a10 10 0 0 1-10 10H22l-9 8v-8.300A10 10 0 0 1 5 28V17A10 10 0 0 1 15 7z" fill={back} /><path d="M29 23h20a10 10 0 0 1 10 10v9a10 10 0 0 1-8 9.800V59l-8-7H29a10 10 0 0 1-10-10v-9a10 10 0 0 1 10-10z" fill={front} stroke={edge} /><path d="M30 38h.1M39 38h.1M48 38h.1" stroke={ink} strokeWidth="4.600" /></>],
  sheet: ['green', ({ back, front, ink, edge }: Parts) => <><rect x="8" y="5" width="36" height="44" rx="9" fill={back} /><path d="M17 15h13" stroke="#fff" strokeOpacity=".7" /><rect x="17" y="21" width="41" height="37" rx="9" fill={front} stroke={edge} /><path d="M18 33h39M31 33v24M31 45h26" stroke={ink} strokeWidth="2.600" /></>],
  offline: ['blue', ({ back, front, ink, edge }: Parts) => <><path d="M19 43a13 13 0 0 1-1.500-25.900A16 16 0 0 1 48 20.500 11.500 11.500 0 0 1 46 43z" fill={back} /><rect x="26" y="25" width="25" height="35" rx="7" fill={front} stroke={edge} /><path d="m32.500 42 4.500 4.500 8-9" stroke={ink} /></>],
  roles: ['teal', ({ back, front, ink, edge }: Parts) => <><path d="M27 4 45 10.500a4 4 0 0 1 2.600 3.800V27c0 12-8.300 20-19.300 24.300a4 4 0 0 1-2.800 0C14.700 47 6.400 39 6.400 27V14.300A4 4 0 0 1 9 10.500z" fill={back} /><rect x="25" y="25" width="34" height="34" rx="10" fill={front} stroke={edge} /><circle cx="42" cy="37" r="4.500" stroke={ink} /><path d="M33.500 52a8.500 8.500 0 0 1 17 0" stroke={ink} /></>],
  history: ['amber', ({ back, front, ink, edge }: Parts) => <><circle cx="25" cy="25" r="20" fill={back} /><path d="M25 14v11h-8" stroke="#fff" /><rect x="25" y="27" width="34" height="32" rx="9" fill={front} stroke={edge} /><path d="M34 38h16M34 48h9" stroke={ink} /></>],
  receipt: ['indigo', ({ back, front, ink, edge }: Parts) => <><rect x="6" y="6" width="37" height="42" rx="9" fill={back} /><path d="M20 21a6 6 0 0 1 6-6h26a6 6 0 0 1 6 6v38l-6.300-4.500-6.400 4.500-6.300-4.500-6.400 4.500-6.300-4.500L20 59z" fill={front} stroke={edge} /><path d="M29 27h20M29 36h20M29 45h9" stroke={ink} /></>],
  students: ['blue', ({ back, front, ink, edge }: Parts) => <><circle cx="23" cy="16" r="10.500" fill={back} /><path d="M4 46a19 19 0 0 1 38 0 4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill={back} /><circle cx="43" cy="43" r="16" fill={front} stroke={edge} /><path d="M43 35.500v15M35.500 43h15" stroke={ink} /></>],
  invite: ['teal', ({ back, front, ink, edge }: Parts) => <><rect x="6" y="6" width="38" height="38" rx="11" fill={back} /><path d="M15 17h14M15 25h8" stroke="#fff" strokeOpacity=".7" /><path d="M56.500 21.500 20.800 33.600c-2.100.7-2.200 3.600-.2 4.500l14.200 6.300 6.300 14.200c.9 2 3.800 1.900 4.500-.2l12.100-35.700c.3-.8-.4-1.500-1.200-1.200z" fill={front} stroke={edge} /><path d="m35 44.200 8.500-8.500" stroke={ink} /></>],
} satisfies Record<string, [Tone, (p: Parts) => ReactNode]>;
export type Art = keyof typeof ART;

export function ArtIcon({ name, className }: { name: Art; className?: string }) {
  const id = useId();
  const [tone, draw] = ART[name];
  const [a, b, sheet, ink] = TONES[tone];
  return (
    <svg viewBox="0 0 64 64" fill="none" strokeWidth="3.400" strokeLinecap="round" strokeLinejoin="round" className={cn('size-14 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id={`${id}b`} x1="8" y1="4" x2="46" y2="52" gradientUnits="userSpaceOnUse"><stop stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <linearGradient id={`${id}f`} x1="22" y1="20" x2="56" y2="60" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" stopOpacity=".96" /><stop offset="1" stopColor={sheet} stopOpacity=".95" /></linearGradient>
      </defs>
      {draw({ back: `url(#${id}b)`, front: `url(#${id}f)`, ink, edge: sheet })}
    </svg>
  );
}
