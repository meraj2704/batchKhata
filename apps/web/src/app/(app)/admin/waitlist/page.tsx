'use client';
import { useState } from 'react';
import { Load } from '@/components/app/bits';
import { DataTable } from '@/components/admin/table';
import { AdminPage, useDay } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/data';

interface Wait { id: string; name: string; phone: string; email: string; centreName: string; area: string; students: number; createdAt: string; joinedAt: string | null; invitedUntil: string | null }
export default function WaitlistPage() {
  const day = useDay();
  const q = useApi<Wait[]>('/admin/waitlist');
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const invite = useAction((w: Wait) => api.post<{ url: string }>(`/admin/waitlist/${w.id}/invite`), { done: 'Invitation emailed', onDone: (r, w) => setLink({ name: w.centreName, url: r.url }) });
  return (
    <AdminPage title="Waiting list" sub="People who asked for an account while sign-up is closed">
      {link && <div className="surface p-4"><p>Link for <b>{link.name}</b>. It was emailed too. Works for 7 days.</p><p className="mt-1 text-sm break-all text-muted-foreground">{link.url}</p></div>}
      <Load q={q}>{(rows) => <div className="surface overflow-hidden"><DataTable rows={rows} empty="Nobody is waiting." cols={[
        { label: 'Centre', value: (w) => w.centreName }, { label: 'Area', value: (w) => w.area }, { label: 'Students', num: true, value: (w) => w.students },
        { label: 'Person', value: (w) => w.name, cell: (w) => <>{w.name}<span className="block text-xs break-all text-muted-foreground">{w.phone}, {w.email}</span></> },
        { label: 'Asked', value: (w) => w.createdAt, cell: (w) => day(w.createdAt) },
        { label: 'Invitation', value: (w) => (w.joinedAt ? 'Joined' : w.invitedUntil ? 'Invited' : 'Waiting'), cell: (w) => (w.joinedAt ? <span className="text-paid">Joined {day(w.joinedAt)}</span> : <Button size="sm" variant="outline" disabled={invite.isPending} onClick={() => invite.mutate(w)}>{w.invitedUntil ? 'Invite again' : 'Invite'}</Button>) },
      ]} /></div>}</Load>
    </AdminPage>
  );
}
