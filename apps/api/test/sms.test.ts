import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { smsParts } from '@batchkhata/shared';
import { boot, config, newPhone, setNow, uuid, type Boot } from './helpers';

let t: Boot;
beforeAll(async () => { t = await boot(); });
beforeEach(() => { setNow('2026-12-10T12:00:00+06:00'); config.SMS_DUMMY_MODE = 'success'; });
afterEach(async () => { expect(await t.reconcile()).toBe(0); await t.db.root.smsMessage.updateMany({ where: { status: 'QUEUED' }, data: { status: 'CANCELLED' } }); });
afterAll(() => t.close());
const msgs = (centreId: string) => t.db.root.smsMessage.findMany({ where: { centreId }, orderBy: { id: 'asc' } });
const day = (absentIds: string[], markedAt = '2026-12-10T05:00:00.000Z', force = false) => ({ absentIds, markedAt, force });

describe('attendance and absence SMS', () => {
  it('GATE: confirming twice, even at once, sends one SMS to each guardian', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const [x, y] = [await c.student(b), await c.student(b)];
    const url = `/attendance/${b}/2026-12-10`;
    await Promise.all([c.owner.put(url, day([x])), c.owner.put(url, day([x]))]);
    await c.owner.put(url, day([x, y]));
    await Promise.all([t.sms.sweep(), t.sms.sweep()]);
    const m = await msgs(c.id);
    expect(m.map((r) => r.status)).toEqual(['DELIVERED', 'DELIVERED']);
    expect(new Set(m.map((r) => r.studentId))).toEqual(new Set([x, y]));
    expect(await c.balance()).toBe(1500 - 60);
    expect(t.gateway.dummy.accepted.filter((a) => m.some((r) => r.recipient === a.to))).toHaveLength(2);
  });
  it('a correction before sending stops the SMS and gives the money back; absent again sends it', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const x = await c.student(b);
    const url = `/attendance/${b}/2026-12-10`;
    await c.owner.put(url, day([x]));
    await c.owner.put(url, day([]));
    expect([(await msgs(c.id))[0]!.status, await c.balance()]).toEqual(['CANCELLED', 1500]);
    await c.owner.put(url, day([x]));
    await t.sms.sweep();
    expect([(await msgs(c.id)).map((m) => m.status), await c.balance()]).toEqual([['DELIVERED'], 1470]);
  });
  it('A3: an old offline copy does not overwrite a newer one, unless asked', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const x = await c.student(b);
    const url = `/attendance/${b}/2026-12-10`;
    await c.owner.put(url, day([], '2026-12-10T05:30:00.000Z'));
    expect(await c.owner.fails('put', url, day([x], '2026-12-10T05:00:00.000Z'))).toBe('409 STALE');
    await c.owner.put(url, day([x], '2026-12-10T05:00:00.000Z', true));
    expect((await c.owner.get('/attendance/day')).batches[0].session.absentIds).toEqual([x]);
  });
  it('no future date, nothing older than a week, and no SMS for old days', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const x = await c.student(b);
    for (const d of ['2026-12-11', '2026-12-02', '2026-13-01']) expect(await c.owner.fails('put', `/attendance/${b}/${d}`, day([x]))).toBe('400 VALIDATION');
    await c.owner.put(`/attendance/${b}/2026-12-07`, day([x]));
    expect(await msgs(c.id)).toHaveLength(0);
    expect((await c.owner.get(`/attendance/report?batchId=${b}&month=2026-12`)).students[0]).toMatchObject({ absent: 1, present: 0 });
  });
});

describe('gateway trouble', () => {
  it('GATE: gateway down, nothing is lost, messages retry and arrive', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const x = await c.student(b);
    config.SMS_DUMMY_MODE = 'down';
    await c.owner.put(`/attendance/${b}/2026-12-10`, day([x]));
    await t.sms.sweep();
    expect((await msgs(c.id))[0]).toMatchObject({ status: 'QUEUED', attempts: 1, error: 'dummy: gateway down' });
    await t.sms.sweep();
    expect((await msgs(c.id))[0]!.attempts).toBe(1);
    setNow('2026-12-10T12:02:00+06:00');
    config.SMS_DUMMY_MODE = 'success';
    await t.sms.sweep();
    expect([(await msgs(c.id))[0]!.status, await c.balance()]).toEqual(['DELIVERED', 1470]);
  });
  it('rule 5: a failed message is refunded once and can be sent again', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch());
    config.SMS_DUMMY_MODE = 'fail';
    await c.pay(id, 1000, { sendSms: true });
    await t.sms.sweep(); await t.sms.sweep();
    const [m] = await msgs(c.id);
    expect([m!.status, await c.balance()]).toEqual(['FAILED', 1500]);
    config.SMS_DUMMY_MODE = 'success';
    await c.owner.post(`/sms/messages/${m!.id}/resend`);
    await t.sms.sweep();
    expect([(await msgs(c.id))[0]!.status, await c.balance()]).toEqual(['DELIVERED', 1470]);
    expect(await c.owner.fails('post', `/sms/messages/${m!.id}/resend`)).toBe('404 NOT_FOUND');
  });
  it('a server that died while sending never causes a second SMS', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch());
    await c.pay(id, 1000, { sendSms: true });
    const [m] = await msgs(c.id);
    await t.db.root.smsMessage.update({ where: { id: m!.id }, data: { status: 'SENDING', claimedAt: new Date('2026-12-10T05:00:00Z') } });
    const before = t.gateway.dummy.accepted.length;
    await t.sms.sweep();
    expect([(await msgs(c.id))[0]!.status, t.gateway.dummy.accepted.length, await c.balance()]).toEqual(['FAILED', before, 1500]);
  });
  it('a delivery report can fail a sent message, with refund; wrong secret is refused', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch());
    await c.pay(id, 1000, { sendSms: true });
    const [m] = await msgs(c.id);
    await t.db.root.smsMessage.update({ where: { id: m!.id }, data: { status: 'SENT', providerId: 'prov-1', sentAt: new Date() } });
    const hook = (secret: string) => t.raw('post', '/webhooks/sms', { id: 'prov-1', status: 'FAILED' }).set('x-webhook-secret', secret).unset('x-requested-with');
    expect((await hook('nope')).status).toBe(404);
    expect((await hook('test-secret-test-secret')).status).toBe(200);
    await hook('test-secret-test-secret');
    expect([(await msgs(c.id))[0]!.status, await c.balance()]).toEqual(['FAILED', 1500]);
  });
});

describe('balance', () => {
  it('rule 4: at zero, attendance and fees still save; owner is warned; message can go after a top-up', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const x = await c.student(b);
    await c.topup(-1500);
    await c.owner.put(`/attendance/${b}/2026-12-10`, day([x]));
    const p = await c.pay(x, 1000, { sendSms: true });
    expect(p.sms.status).toBe('NO_BALANCE');
    const [m] = await msgs(c.id);
    expect(await c.owner.fails('post', `/sms/messages/${m!.id}/resend`)).toBe('409 LOW_BALANCE');
    await c.topup(3010);
    await c.owner.post(`/sms/messages/${m!.id}/resend`);
    expect(await c.balance()).toBe(2980);
    await c.topup(50);
    const y = await c.student(b);
    await c.pay(y, 1000, { sendSms: true });
    await c.pay(y, 1000, { sendSms: true });
    expect(t.mail.outbox.filter((o) => o.to === c.owner.email && o.subject.includes('balance is low'))).toHaveLength(1);
    expect((await c.owner.get('/auth/me')).centre.lowBalance).toBe(true);
  });
});

describe('reminders, notices, results', () => {
  it('F5: preview shows the cost; one reminder a day; nobody without dues gets one', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const [x, y, z] = [await c.student(b), await c.student(b), await c.student(b, {}, { smsOptOut: true })];
    await c.pay(y, 100_000);
    const body = { studentIds: [x, y, z] };
    expect(await c.owner.post('/sms/reminders', { ...body, preview: true })).toMatchObject({ recipients: 1, parts: 1, costPaisa: 30, excluded: 2, testMode: true, balancePaisa: 1500 });
    expect(await msgs(c.id)).toHaveLength(0);
    await c.owner.post('/sms/reminders', body);
    expect(await c.owner.post('/sms/reminders', body)).toMatchObject({ recipients: 0, alreadySent: 1 });
    const m = await msgs(c.id);
    expect(m).toHaveLength(1);
    expect(m[0]!.text).toContain('১,০০০');
  });
  it('rule 3: a reminder made at night waits for 9 am', async () => {
    const c = await t.centre();
    const x = await c.student(await c.batch());
    setNow('2026-12-10T21:00:00+06:00');
    expect((await c.owner.post('/sms/reminders', { studentIds: [x] })).sendAt).toBe('2026-12-11T03:00:00.000Z');
    await t.sms.sweep();
    expect((await msgs(c.id))[0]!.status).toBe('QUEUED');
    // Even if it becomes due at night (a retry), it is moved, not sent.
    await t.db.root.smsMessage.updateMany({ where: { centreId: c.id }, data: { nextAttemptAt: new Date('2026-12-10T15:00:00Z') } });
    setNow('2026-12-11T08:59:00+06:00');
    await t.sms.sweep();
    expect((await msgs(c.id))[0]!.status).toBe('QUEUED');
    setNow('2026-12-11T09:00:00+06:00');
    await t.sms.sweep();
    expect((await msgs(c.id))[0]!.status).toBe('DELIVERED');
  });
  it('M2: brothers and sisters get one notice; long Bangla text costs more parts; too little money sends none', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const guardianPhone = newPhone();
    await c.student(b, {}, { guardianPhone }); await c.student(b, {}, { guardianPhone }); await c.student(b);
    const text = 'ক'.repeat(71);
    expect(await c.owner.post('/sms/notices', { text, key: uuid(), batchId: b, preview: true })).toMatchObject({ recipients: 2, parts: 4, costPaisa: 120 });
    const key = uuid();
    await c.owner.post('/sms/notices', { text, key });
    await c.owner.post('/sms/notices', { text, key });
    expect(await msgs(c.id)).toHaveLength(2);
    await c.topup(-(await c.balance()) + 60);
    expect(await c.owner.fails('post', '/sms/notices', { text, key: uuid() })).toBe('409 LOW_BALANCE');
    expect(await msgs(c.id)).toHaveLength(2);
  });
  it('E1, E2: rank, average, and each guardian gets only their own child', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const s: { name: string; phone: string; id: string }[] = [];
    for (const name of ['Anik', 'Bithi', 'Chayan', 'Dola']) { const phone = newPhone(); s.push({ name, phone, id: await c.student(b, {}, { name, guardianPhone: phone }) }); }
    const { id } = await c.owner.post('/exams', { batchId: b, name: 'Model test', date: '2026-12-09', fullMarks: 50 });
    const marks = [40, 45.5, 40, null].map((m, i) => ({ studentId: s[i]!.id, marks: m }));
    const r = await c.owner.put(`/exams/${id}/marks`, { marks });
    expect(r.students.map((x: { rank: number }) => x.rank)).toEqual([2, 1, 2, null]);
    expect([r.average, r.highest, r.absent]).toEqual([41.83, 45.5, 1]);
    expect(await c.owner.fails('put', `/exams/${id}/marks`, { marks: [{ studentId: s[0]!.id, marks: 51 }] })).toBe('400 VALIDATION');
    await c.owner.post(`/exams/${id}/send`);
    await c.owner.post(`/exams/${id}/send`);
    const m = await msgs(c.id);
    expect(m).toHaveLength(3);
    for (const x of m) { const own = s.find((y) => `88${y.phone}` === x.recipient)!; expect(x.text).toContain(own.name); for (const o of s) if (o !== own) expect(x.text).not.toContain(o.name); }
    await c.owner.put(`/exams/${id}/marks`, { marks: [{ studentId: s[0]!.id, marks: 42 }] });
    expect(await c.owner.post(`/exams/${id}/send`)).toMatchObject({ recipients: 1, alreadySent: 2 });
  });
  it('a waiting reminder stops after full payment and shows the new amount after part payment', async () => {
    setNow('2026-12-10T22:00:00+06:00');
    const c = await t.centre();
    const b = await c.batch(100_000);
    const [full, part, same] = [await c.student(b), await c.student(b), await c.student(b)];
    await c.owner.post('/sms/reminders', { studentIds: [full, part, same] });
    setNow('2026-12-11T08:30:00+06:00');
    const p = await c.pay(full, 100_000); await c.pay(part, 40_000);
    setNow('2026-12-11T09:05:00+06:00');
    await t.sms.sweep();
    const of = async (id: string) => (await msgs(c.id)).filter((m) => m.studentId === id && m.status !== 'CANCELLED');
    expect(await of(full)).toEqual([]);
    expect((await of(part)).map((m) => [m.status, m.text.includes('৬০০')])).toEqual([['DELIVERED', true]]);
    expect((await of(same)).map((m) => m.status)).toEqual(['DELIVERED']);
    expect(await c.balance()).toBe(1500 - 60);
    await c.owner.post(`/fees/payments/${p.id}/reverse`, { reason: 'x' });
    expect(await c.owner.post('/sms/reminders', { studentIds: [full] })).toMatchObject({ queued: 1 });
  });
  it('a failed SMS that is no longer true cannot be sent again', async () => {
    const c = await t.centre();
    const b = await c.batch(100_000);
    const s = await c.student(b);
    const url = `/attendance/${b}/2026-12-10`;
    const { id: exam } = await c.owner.post('/exams', { batchId: b, name: 'Test', date: '2026-12-09', fullMarks: 50 });
    await c.owner.put(`/exams/${exam}/marks`, { marks: [{ studentId: s, marks: 40 }] });
    config.SMS_DUMMY_MODE = 'fail';
    await c.owner.put(url, day([s]));
    await c.owner.post('/sms/reminders', { studentIds: [s] });
    await c.owner.post(`/exams/${exam}/send`);
    const p = await c.pay(s, 40_000, { sendSms: true });
    await t.sms.sweep();
    config.SMS_DUMMY_MODE = 'success';
    const id = Object.fromEntries((await msgs(c.id)).filter((m) => m.status === 'FAILED').map((m) => [m.type, m.id]));
    expect(Object.keys(id).sort()).toEqual(['ABSENCE', 'RECEIPT', 'REMINDER', 'RESULT']);
    await c.owner.put(url, day([], '2026-12-10T05:30:00.000Z'));
    await c.owner.put(`/exams/${exam}/marks`, { marks: [], clear: [s] });
    await c.owner.post(`/fees/payments/${p.id}/reverse`, { reason: 'x' });
    for (const k of ['ABSENCE', 'RECEIPT', 'RESULT']) expect(await c.owner.fails('post', `/sms/messages/${id[k]}/resend`), k).toBe('409 SMS_OUTDATED');
    await c.owner.post(`/sms/messages/${id.REMINDER}/resend`);
    expect((await msgs(c.id)).find((m) => m.id === id.REMINDER)!.text).toContain('১,০০০');
    expect(await c.balance()).toBe(1500 - 30);
  });
  it('a cleared mark is "not entered" again, and its waiting result SMS stops', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const [x, y] = [await c.student(b), await c.student(b)];
    const { id } = await c.owner.post('/exams', { batchId: b, name: 'Test', date: '2026-12-09', fullMarks: 50 });
    const marks = [{ studentId: x, marks: 40 }, { studentId: y, marks: 30 }];
    await c.owner.put(`/exams/${id}/marks`, { marks });
    await c.owner.post(`/exams/${id}/send`);
    const r = await c.owner.put(`/exams/${id}/marks`, { marks: [marks[1]], clear: [x] });
    expect(r.students.map((s: { entered: boolean; rank: number | null }) => [s.entered, s.rank])).toEqual([[false, null], [true, 1]]);
    expect((await msgs(c.id)).map((m) => m.status).sort()).toEqual(['CANCELLED', 'QUEUED']);
    await c.owner.put(`/exams/${id}/marks`, { marks });
    expect(await c.owner.post(`/exams/${id}/send`)).toMatchObject({ queued: 1, alreadySent: 1 });
  });
  it('templates: custom text is used, unknown fields are refused, default comes back', async () => {
    const c = await t.centre();
    const x = await c.student(await c.batch(), {}, { name: 'Anik' });
    expect(await c.owner.fails('put', '/sms/templates', { type: 'RECEIPT', text: '{student} {password}' })).toBe('400 VALIDATION');
    await c.owner.put('/sms/templates', { type: 'RECEIPT', text: 'Got {amount} for {student}' });
    await c.pay(x, 1000, { sendSms: true });
    expect((await msgs(c.id))[0]!.text).toBe('Got ১০ for Anik');
    await c.owner.put('/sms/templates', { type: 'RECEIPT', text: null });
    await c.pay(x, 1000, { sendSms: true });
    const last = (await msgs(c.id)).at(-1)!;
    expect([last.text.includes('রসিদ'), smsParts(last.text).parts]).toEqual([true, 1]);
  });
});
