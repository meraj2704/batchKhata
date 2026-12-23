import { cn } from '@/lib/utils';
/** A closed khata: red cover, cloth spine, ruled label. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn('size-8', className)} aria-hidden>
      <rect x="6" y="4" width="36" height="40" rx="4" fill="#9c1f2b" /><rect x="6" y="4" width="8" height="40" rx="3" fill="#6b121c" />
      <rect x="18" y="12" width="19" height="15" rx="1.5" fill="#fff" /><path d="M21 17h13M21 22h8" stroke="#1d3f94" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
export const Logo = ({ className, light }: { className?: string; light?: boolean }) => (
  <span className={cn('inline-flex items-center gap-2 text-lg font-bold', className)}><Mark className={cn('size-7', light && 'rounded-sm ring-1 ring-white/50')} />BatchKhata</span>
);
