import { ERRORS, type ErrorCode, type Lang } from '@batchkhata/shared/client';

export class ApiError extends Error {
  constructor(readonly code: ErrorCode | 'OFFLINE', readonly status: number, readonly details?: unknown) { super(code); }
}
export function errorText(e: unknown, lang: Lang): string {
  const i = lang === 'bn' ? 0 : 1;
  if (e instanceof ApiError) return e.code === 'OFFLINE' ? ['ইন্টারনেট নেই। সংযোগ দেখে আবার চেষ্টা করুন।', 'No internet. Check the connection and try again.'][i]! : (ERRORS[e.code] ?? ERRORS.SERVER)[i]!;
  return ERRORS.SERVER[i]!;
}

/** Answers kept on the phone so attendance opens without internet. Removed at logout. */
const KEEP = ['/auth/me', '/attendance/day'];
const cacheKey = (path: string) => `bk_cache:${path}`;
export function clearDevice() { for (const k of Object.keys(localStorage)) if (k.startsWith('bk_cache:') || k === 'bk_queue') localStorage.removeItem(k); }

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, credentials: 'same-origin', headers: { 'x-requested-with': 'batchkhata', ...(body && !form ? { 'content-type': 'application/json' } : {}) }, body: form ? body : body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(form || path === '/students/import' ? 120_000 : 30_000) });
    // The proxy answers 502-504 when the API is away. For the user that is the same as no connection.
    if (res.status >= 502 && res.status <= 504) throw new TypeError('gateway');
  } catch {
    const kept = method === 'GET' && KEEP.includes(path) ? localStorage.getItem(cacheKey(path)) : null;
    if (kept) return JSON.parse(kept) as T;
    throw new ApiError('OFFLINE', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && data?.code === 'UNAUTHENTICATED' && location.pathname.match(/^\/(app|admin|start)/)) location.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    throw new ApiError((data?.code as ErrorCode) ?? 'SERVER', res.status, data?.details);
  }
  if (method === 'GET' && KEEP.includes(path)) try { localStorage.setItem(cacheKey(path), JSON.stringify(data)); } catch { /* storage full */ }
  return data as T;
}
export const api = {
  get: <T,>(p: string) => request<T>('GET', p),
  post: <T = { ok: true },>(p: string, b: unknown = {}) => request<T>('POST', p, b),
  put: <T = { ok: true },>(p: string, b: unknown = {}) => request<T>('PUT', p, b),
  del: <T = { ok: true },>(p: string) => request<T>('DELETE', p),
};
export async function download(path: string, name: string) {
  const res = await fetch(`/api${path}`, { credentials: 'same-origin' }).catch(() => { throw new ApiError('OFFLINE', 0); });
  if (!res.ok) throw new ApiError((await res.json().catch(() => null))?.code ?? 'SERVER', res.status);
  saveBlob(await res.blob(), name);
}
export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
