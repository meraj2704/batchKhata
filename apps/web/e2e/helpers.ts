import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MAIL } from '../playwright.config';

export const phone = () => `018${String(randomInt(0, 1e8)).padStart(8, '0')}`;
export const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
export async function mailLink(to: string): Promise<string> {
  let url = '';
  await expect.poll(() => { const m = readFileSync(MAIL, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { to: string; text: string }).filter((x) => x.to === to).at(-1); url = m ? /http\S+token=\S+/.exec(m.text)?.[0] ?? '' : ''; return url; }).not.toBe('');
  return url;
}
export type Api = ReturnType<typeof client>;
/** Talks to the API with the browser's own cookies. Each account uses its own address, so rate limits stay out of the way. */
export function client(req: APIRequestContext) {
  const ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  return async <T = { id: string }>(method: 'get' | 'post' | 'put' | 'delete', path: string, data?: unknown): Promise<T> => {
    const r = await req[method](`http://localhost:4110/api${path}`, { data, headers: { 'x-requested-with': 'batchkhata', 'x-forwarded-for': ip } });
    expect(r.ok(), `${method} ${path}: ${r.status()} ${r.ok() ? '' : await r.text()}`).toBeTruthy();
    return r.json() as Promise<T>;
  };
}
/** Signs up through the API and leaves the page logged in as the owner of a new centre. */
export async function owner(page: Page, name = 'আলোকিত কোচিং') {
  const api = client(page.context().request);
  const email = `${randomUUID()}@example.com`, tel = phone();
  await api('post', '/auth/signup', { name: 'রহিম উদ্দিন', phone: tel, email, password: 'correct horse', acceptTerms: true });
  await api('post', '/auth/verify-email', { token: new URL(await mailLink(email)).searchParams.get('token') });
  await api('post', '/centres', { name, area: 'উত্তরা', students: 80, guardianConsent: true });
  return { api, email, phone: tel };
}
export const batchBody = (o: object = {}) => ({ name: 'এসএসসি গণিত', subject: 'গণিত', days: ['SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI'], feePaisa: 150_000, ...o });
export async function student(api: Api, batchId: string, name: string) { return (await api('post', '/students', { name, guardianPhone: phone(), enrolment: { batchId, startDate: today() } })).id; }
/** Collects browser errors so every test can end with "nothing broke in the console". */
export function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}
export const noOverflow = async (page: Page, at: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `sideways scroll on ${at}`).toBeLessThanOrEqual(0);
