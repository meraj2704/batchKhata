'use client';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { api, errorText } from './api';
import { useI18n } from './i18n';
import type { Batch, Me } from './types';

export function DataProvider({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5_000, networkMode: 'always' }, mutations: { networkMode: 'always' } } }));
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}
export const useApi = <T,>(path: string | null) => useQuery({ queryKey: [path], queryFn: () => api.get<T>(path!), enabled: path !== null });
export const useMe = () => useApi<Me>('/auth/me');
export const useBatches = () => useApi<Batch[]>('/batches');

/** Runs a change, refreshes everything on screen, and shows any error as a toast. */
export function useAction<A = void, R = unknown>(fn: (a: A) => Promise<R>, opt: { done?: string; onDone?: (r: R, a: A) => void; onError?: (e: unknown) => boolean | void } = {}) {
  const qc = useQueryClient();
  const { lang } = useI18n();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r, a) => { if (opt.done) toast.success(opt.done); opt.onDone?.(r, a); await qc.invalidateQueries(); },
    onError: (e) => { if (!opt.onError?.(e)) toast.error(errorText(e, lang)); },
  });
}
