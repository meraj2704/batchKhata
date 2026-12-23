import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '../src/common/config';
import { HttpProvider, SmsNetBdProvider } from '../src/sms/gateway';

/** Follows the public documentation at alpha.net.bd/SMS/API. Not a replacement for a test with a real account. */
const answer = (status: number, body: unknown) => { const f = vi.fn(async (_url: string, _init?: RequestInit) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })); vi.stubGlobal('fetch', f); return f; };
const broken = (cause: object, name = 'TypeError') => vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('x'), { name, cause }); }));
afterEach(() => vi.unstubAllGlobals());
config.SMSNETBD_API_KEY = 'key'; config.SMS_HTTP_URL = 'https://gateway.test/send'; config.SMS_HTTP_TOKEN = 'token';

describe('sms.net.bd', () => {
  const p = new SmsNetBdProvider();
  it('sends number, Bangla text and key in the body, not in the address', async () => {
    const f = answer(200, { error: 0, msg: 'ok', data: { request_id: 77 } });
    expect(await p.send('8801712345678', 'আজ আসেনি')).toEqual({ kind: 'sent', providerId: '77' });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe('https://api.sms.net.bd/sendsms');
    expect(Object.fromEntries(init!.body as URLSearchParams)).toEqual({ api_key: 'key', msg: 'আজ আসেনি', to: '8801712345678' });
  });
  it.each([[417, 'retry'], [405, 'retry'], [409, 'unknown'], [416, 'failed']])('error %i means %s', async (error, kind) => { answer(200, { error, msg: 'no' }); expect((await p.send('8801', 'x')).kind).toBe(kind); });
  it.each([[503, 'retry'], [500, 'unknown'], [200, 'unknown']])('a web page with status %i means %s', async (status, kind) => { answer(status, '<html>'); expect((await p.send('8801', 'x')).kind).toBe(kind); });
  it('never connected: retry. Timed out after sending: never sent again by itself', async () => {
    broken({ code: 'ECONNREFUSED' }); expect((await p.send('8801', 'x')).kind).toBe('retry');
    broken({}, 'TimeoutError'); expect((await p.send('8801', 'x')).kind).toBe('unknown');
    broken({ code: 'ECONNRESET' }); expect((await p.send('8801', 'x')).kind).toBe('unknown');
  });
  it.each([['Sent', 'DELIVERED'], ['Failed', 'FAILED'], ['Pending', null]])('report %s', async (status, want) => { answer(200, { error: 0, data: { recipients: [{ number: '8801', status }] } }); expect(await p.report('77')).toBe(want); });
});
describe('generic http', () => {
  const p = new HttpProvider();
  it('posts JSON with the token and reads the id', async () => {
    const f = answer(201, { id: 'a1' });
    expect(await p.send('8801', 'x')).toEqual({ kind: 'sent', providerId: 'a1' });
    expect((f.mock.calls[0]![1]!.headers as Record<string, string>).authorization).toBe('Bearer token');
  });
  it.each([[400, 'failed'], [402, 'retry'], [429, 'retry'], [500, 'unknown']])('status %i means %s', async (status, kind) => { answer(status, {}); expect((await p.send('8801', 'x')).kind).toBe(kind); });
});
