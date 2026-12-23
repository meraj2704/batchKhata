'use client';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { api, errorText } from '@/lib/api';
import { useAction } from '@/lib/data';
import { useI18n } from '@/lib/i18n';
import type { SmsPreview } from '@/lib/types';
import { Busy } from './bits';

/** Opens with the exact cost, then sends. Used for reminders, notices and results. */
export function SmsSend({ path, body, label, variant = 'default', size, disabled, onSent }: { path: string; body: () => object; label: ReactNode; variant?: 'default' | 'outline'; size?: 'sm' | 'default' | 'lg'; disabled?: boolean; onSent?: () => void }) {
  const i = useI18n();
  const { t, n, taka, lang } = i;
  const [open, setOpen] = useState<object | null>(null);
  const q = useQuery({ queryKey: ['sms-preview', path, open], queryFn: () => api.post<SmsPreview>(path, { ...open, preview: true }), enabled: !!open, staleTime: 0, gcTime: 0 });
  const send = useAction(() => api.post<SmsPreview & { queued: number }>(path, open!), { onDone: (r) => { toast.success(r.testMode ? t('টেস্ট মোড: সেভ হয়েছে, পাঠানো হয়নি', 'Test mode: saved, not sent') : t(`${n(r.queued)}টি এসএমএস পাঠানো হচ্ছে`, `Sending ${r.queued} SMS`)); setOpen(null); onSent?.(); } });
  const p = q.data;
  const short = p && p.costPaisa > p.balancePaisa;
  return (
    <>
      <Button variant={variant} size={size} disabled={disabled} onClick={() => setOpen(body())}><MessageSquare />{label}</Button>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('এসএমএস পাঠাবেন?', 'Send SMS?')}</DialogTitle><DialogDescription>{p?.testMode ? t('টেস্ট মোড চালু: কোনো অভিভাবক এসএমএস পাবেন না।', 'Test mode is on: no guardian will get this SMS.') : t('পাঠানোর আগে খরচ দেখে নিন।', 'Check the cost before sending.')}</DialogDescription></DialogHeader>
          {q.error ? <p role="alert">{errorText(q.error, lang)}</p> : !p ? <p>{t('হিসাব হচ্ছে…', 'Working out the cost…')}</p> : (
            <div className="space-y-3">
              {p.sample && <p className="rounded-md bg-muted p-3 whitespace-pre-wrap">{p.sample}</p>}
              <dl className="tnum grid grid-cols-2 gap-y-1">
                <dt>{t('অভিভাবক', 'Guardians')}</dt><dd className="text-right">{n(p.recipients)}</dd>
                <dt>{t('খরচ', 'Cost')} ({n(p.parts)} SMS)</dt><dd className="text-right font-bold">{taka(p.costPaisa)}</dd>
                <dt>{t('ব্যালেন্স', 'Balance')}</dt><dd className="text-right">{taka(p.balancePaisa)}</dd>
              </dl>
              {p.alreadySent > 0 && <p className="text-sm text-muted-foreground">{t(`${n(p.alreadySent)} জনকে আগেই পাঠানো হয়েছে`, `${p.alreadySent} already sent, skipped`)}</p>}
              {p.excluded > 0 && <p className="text-sm text-muted-foreground">{t(`${n(p.excluded)} জন বাদ (বকেয়া/নম্বর নেই, বা এসএমএস বন্ধ)`, `${p.excluded} left out (nothing to send, no phone, or SMS off)`)}</p>}
              {p.sendAt && p.recipients > 0 && <p className="text-sm text-warn">{t('এখন রাত। এসএমএস যাবে ', 'It is night. SMS will go at ')}{i.time(p.sendAt)}</p>}
              {short && <p role="alert" className="text-sm text-due">{t('ব্যালেন্স কম। আগে টপ-আপ করুন।', 'Not enough balance. Top up first.')}</p>}
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setOpen(null)}>{t('না', 'Cancel')}</Button><Busy busy={send.isPending} disabled={!p?.recipients || short} onClick={() => send.mutate()}>{t('পাঠান', 'Send')}</Busy></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
