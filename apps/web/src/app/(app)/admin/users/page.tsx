'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { Role } from '@batchkhata/shared/client';
import { Load } from '@/components/app/bits';
import { DataTable } from '@/components/admin/table';
import { AdminPage, useDay } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApi } from '@/lib/data';

interface Users { total: number; pageSize: number; rows: { id: string; name: string; email: string; phone: string; admin: boolean; createdAt: string; lastSeenAt: string | null; centres: { id: string; name: string; role: Role }[] }[] }
export default function UsersPage() {
  const day = useDay();
  const [text, setText] = useState(''), [q, setQ] = useState(''), [page, setPage] = useState(1);
  const users = useApi<Users>(`/admin/users?q=${encodeURIComponent(q)}&page=${page}`);
  return (
    <AdminPage title="Users" sub="Owners, teachers and office assistants">
      <form role="search" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()); setPage(1); }}><Input type="search" aria-label="Search users" placeholder="Name, email or phone" value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit">Search</Button></form>
      <Load q={users}>{(u) => { const pages = Math.max(1, Math.ceil(u.total / u.pageSize)); return <>
        <div className="surface overflow-hidden"><DataTable key={`${q}${page}`} rows={u.rows} empty="Nobody found." cols={[
          { label: 'Name', value: (r) => r.name, cell: (r) => <>{r.name}{r.admin && <span className="ml-2 rounded-full border border-primary/40 px-2 py-0.5 text-xs text-primary">Platform admin</span>}</> },
          { label: 'Email', value: (r) => r.email, cell: (r) => <span className="break-all">{r.email}</span> }, { label: 'Phone', value: (r) => r.phone },
          { label: 'Centre', value: (r) => r.centres[0]?.name ?? null, cell: (r) => (r.centres.length ? r.centres.map((c) => <span key={c.id} className="block"><Link href={`/admin/centres/${c.id}`} className="text-primary hover:underline">{c.name}</Link>, {c.role.toLowerCase()}</span>) : 'None') },
          { label: 'Last seen', value: (r) => r.lastSeenAt, cell: (r) => day(r.lastSeenAt) }, { label: 'Joined', value: (r) => r.createdAt, cell: (r) => day(r.createdAt) },
        ]} /></div>
        <div className="tnum flex items-center justify-between gap-3 text-sm text-muted-foreground"><span>{u.total} users{pages > 1 && `, part ${page} of ${pages}`}</span>{pages > 1 && <span className="flex gap-2"><Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Newer users</Button><Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Older users</Button></span>}</div>
      </>; }}</Load>
    </AdminPage>
  );
}
