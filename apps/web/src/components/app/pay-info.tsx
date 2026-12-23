'use client';
import { MessageCircle, Phone } from 'lucide-react';
import { localPhone } from '@batchkhata/shared/client';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { site } from '@/lib/site';
import { Card } from './bits';
import { useCentre } from './shell';

/** Payments are taken by hand in version 1: bKash, then a message to us. */
export function PayInfo({ what }: { what: string }) {
  const { t, n } = useI18n();
  const { centre } = useCentre();
  return (
    <Card className="space-y-3"><h2 className="text-lg font-semibold">{what}</h2>
      {site.bkash && <p>{t('বিকাশে টাকা পাঠান: ', 'Send money by bKash to ')}<b className="tnum">{n(localPhone(site.bkash))}</b></p>}
      <p>{t('টাকা পাঠিয়ে সেন্টারের নাম ও ট্রানজেকশন আইডি আমাদের জানান। আমরা যোগ করে দেব।', 'Then send us your centre name and transaction ID. We will add it.')}</p>
      <div className="flex flex-wrap gap-2">{site.whatsapp && <Button asChild><a href={`https://wa.me/${site.whatsapp}?text=${encodeURIComponent(`${centre.name}: ${what}, TrxID: `)}`} target="_blank" rel="noreferrer"><MessageCircle />WhatsApp</a></Button>}{site.phone && <Button asChild variant="outline"><a href={`tel:+${site.phone}`}><Phone />{n(localPhone(site.phone))}</a></Button>}</div>
      {!site.whatsapp && !site.phone && <p className="text-sm text-muted-foreground">SoftOnli Tech</p>}</Card>
  );
}
