import { Injectable } from '@nestjs/common';
import { config } from '../common/config';

/**
 * sent    - the gateway accepted the message
 * retry   - it certainly was not sent; try again later
 * failed  - it will never be accepted (bad number, bad sender ID)
 * unknown - no clear answer after the request left. Never retried automatically, so nobody gets it twice.
 */
export type SendResult = { kind: 'sent'; providerId: string } | { kind: 'retry' | 'failed' | 'unknown'; error: string };
export type Report = 'DELIVERED' | 'FAILED' | null;
export interface SmsProvider {
  send(to: string, text: string): Promise<SendResult>;
  /** Delivery state, when the gateway can be asked. */
  report(providerId: string): Promise<Report>;
}

class DummyProvider implements SmsProvider {
  /** Every accepted message, for tests. Nothing leaves the server. */
  readonly accepted: { to: string; text: string }[] = [];
  private n = 0;
  async send(to: string, text: string): Promise<SendResult> {
    switch (config.SMS_DUMMY_MODE) {
      case 'fail': return { kind: 'failed', error: 'dummy: rejected' };
      case 'down': return { kind: 'retry', error: 'dummy: gateway down' };
      case 'delay': await new Promise((r) => setTimeout(r, 1500));
    }
    if (config.NODE_ENV === 'test') this.accepted.push({ to, text });
    else if (text.startsWith('BatchKhata code:')) console.log(`[dummy sms, not sent] ${to}: ${text}`);
    return { kind: 'sent', providerId: `dummy-${Date.now()}-${++this.n}` };
  }
  async report(): Promise<Report> { return 'DELIVERED'; }
}

const NOT_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT', 'CERT_HAS_EXPIRED']);
async function call(url: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> } | { kind: 'retry' | 'unknown'; error: string }> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000), redirect: 'error' });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, body };
  } catch (e) {
    const code = (e as { cause?: { code?: string } }).cause?.code ?? (e as Error).name;
    return { kind: NOT_SENT.has(code) ? 'retry' : 'unknown', error: code };
  }
}

/** https://www.alpha.net.bd/SMS/API/ */
export class SmsNetBdProvider implements SmsProvider {
  private readonly base = 'https://api.sms.net.bd';
  async send(to: string, text: string): Promise<SendResult> {
    const form = new URLSearchParams({ api_key: config.SMSNETBD_API_KEY!, msg: text, to });
    if (config.SMSNETBD_SENDER_ID) form.set('sender_id', config.SMSNETBD_SENDER_ID);
    const r = await call(`${this.base}/sendsms`, { method: 'POST', body: form });
    if ('kind' in r) return r;
    const error = r.body.error === undefined ? NaN : Number(r.body.error);
    const id = (r.body.data as { request_id?: unknown } | undefined)?.request_id;
    if (error === 0) return { kind: 'sent', providerId: String(id ?? '') };
    const text2 = `gateway ${Number.isNaN(error) ? `HTTP ${r.status}` : error}`;
    if (Number.isNaN(error)) return { kind: r.status === 502 || r.status === 503 || r.status === 429 ? 'retry' : 'unknown', error: text2 };
    // Key, permission, and our own gateway balance problems can be fixed by us, so the message waits.
    return { kind: [403, 405, 417].includes(error) ? 'retry' : error === 409 ? 'unknown' : 'failed', error: text2 };
  }
  async report(id: string): Promise<Report> {
    if (!id) return null;
    const r = await call(`${this.base}/report/request/${encodeURIComponent(id)}/?api_key=${encodeURIComponent(config.SMSNETBD_API_KEY!)}`, {});
    if ('kind' in r) return null;
    const s = String((r.body.data as { recipients?: { status?: string }[] } | undefined)?.recipients?.[0]?.status ?? '').toLowerCase();
    return s === 'sent' || s === 'delivered' ? 'DELIVERED' : /fail|reject|undeliver|expired/.test(s) ? 'FAILED' : null;
  }
}

/** Any gateway behind a small adapter: POST {to, text} with a bearer token, answer {id}. Reports arrive by webhook. */
export class HttpProvider implements SmsProvider {
  async send(to: string, text: string): Promise<SendResult> {
    const r = await call(config.SMS_HTTP_URL!, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${config.SMS_HTTP_TOKEN}` }, body: JSON.stringify({ to, text }) });
    if ('kind' in r) return r;
    if (r.status >= 200 && r.status < 300) return { kind: 'sent', providerId: String(r.body.id ?? '') };
    return { kind: [401, 402, 403, 429, 502, 503].includes(r.status) ? 'retry' : r.status >= 500 ? 'unknown' : 'failed', error: `gateway HTTP ${r.status}` };
  }
  async report(): Promise<Report> { return null; }
}

@Injectable()
export class SmsGateway implements SmsProvider {
  readonly dummy = new DummyProvider();
  private readonly real: SmsProvider = { dummy: this.dummy, smsnetbd: new SmsNetBdProvider(), http: new HttpProvider() }[config.SMS_PROVIDER];
  send(to: string, text: string, forceDummy = false) { return (forceDummy ? this.dummy : this.real).send(to, text); }
  report(providerId: string) { return (providerId.startsWith('dummy-') ? this.dummy : this.real).report(providerId); }
}
