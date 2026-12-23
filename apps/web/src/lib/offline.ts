'use client';
import { useSyncExternalStore } from 'react';
import { api, ApiError } from './api';

/** Attendance confirmed without internet waits here, on the phone, until it reaches the server. */
export interface Pending { key: string; userId: string; centreId: string; batchId: string; batch: string; date: string; absentIds: string[]; markedAt: string; force?: boolean; problem?: string }
const KEY = 'bk_queue';
const EMPTY: Pending[] = [];
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let parsed = EMPTY;
const read = () => {
  const now = localStorage.getItem(KEY);
  if (now !== raw) { raw = now; parsed = now ? (JSON.parse(now) as Pending[]) : EMPTY; }
  return parsed;
};
const write = (fn: (q: Pending[]) => Pending[]) => { localStorage.setItem(KEY, JSON.stringify(fn(read()))); listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); window.addEventListener('storage', f); return () => { listeners.delete(f); window.removeEventListener('storage', f); }; };
export const usePending = () => useSyncExternalStore(subscribe, read, () => EMPTY);
export const useOnline = () => useSyncExternalStore((f) => { window.addEventListener('online', f); window.addEventListener('offline', f); return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); }; }, () => navigator.onLine, () => true);

export const putPending = (p: Pending) => write((q) => [...q.filter((x) => x.key !== p.key), p]);
export const dropPending = (key: string) => write((q) => q.filter((x) => x.key !== key));
export const send = (p: Pick<Pending, 'batchId' | 'date' | 'absentIds' | 'markedAt' | 'force'>) =>
  api.put<{ total: number; absent: number; smsQueued: number; smsNoBalance: number }>(`/attendance/${p.batchId}/${p.date}`, { absentIds: p.absentIds, markedAt: p.markedAt, force: !!p.force });

let busy = false;
/** Sends what waits for this user and centre. Returns how many reached the server. */
export async function flush(userId: string, centreId: string) {
  if (busy) return 0;
  busy = true;
  let sent = 0;
  try {
    for (const p of read().filter((x) => x.userId === userId && x.centreId === centreId && !x.problem)) {
      try {
        await send(p);
        // Keep it if the teacher changed the list again while it was on its way.
        write((q) => q.filter((x) => x.key !== p.key || x.markedAt !== p.markedAt));
        sent++;
      } catch (e) {
        if (!(e instanceof ApiError) || e.code === 'OFFLINE' || e.status === 401 || e.status === 429 || e.status >= 500) break;
        write((q) => q.map((x) => (x.key === p.key ? { ...x, problem: e.code } : x)));
      }
    }
  } finally { busy = false; }
  return sent;
}
