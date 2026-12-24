import ExcelJS from 'exceljs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addMonthsTo } from '../src/admin/admin.controller';
import { boot, newPhone, setNow, uuid, type Boot } from './helpers';

let t: Boot;
beforeAll(async () => { t = await boot(); });
beforeEach(() => setNow('2026-12-10T12:00:00+06:00'));
afterEach(async () => { expect(await t.reconcile()).toBe(0); });
afterAll(() => t.close());
const longLogin = () => t.db.root.session.updateMany({ data: { expiresAt: new Date('2030-01-01T00:00:00Z'), lastSeenAt: new Date('2030-01-01T00:00:00Z') } });
const admin = async () => { const a = await t.user('Admin'); await t.db.root.user.update({ where: { email: a.email }, data: { isPlatformAdmin: true } }); return a; };

async function sheet(rows: unknown[][]) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('S').addRows(rows);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
describe('S4: Excel import', () => {
  it('previews errors, imports once, and enrols with dues', async () => {
    const c = await t.centre();
    const b = await c.batch(100_000, { name: 'এসএসসি গণিত' });
    const file = await sheet([
      ['নাম', 'শ্রেণি', 'অভিভাবকের ফোন', 'ব্যাচ', 'ভর্তির তারিখ', 'ছাড়', 'ছাড়ের কারণ', 'আগের বকেয়া'],
      ['আরিফ', '১০', '০১৭১২৩৪৫৬৭৮', 'এসএসসি গণিত', '15/1/2026', '২০০', 'ভাই', '৫০০'],
      ['নুসরাত', '10', 1812345678, 'এসএসসি গণিত', new Date('2026-12-01T00:00:00Z')],
      ['Bad phone', '', '123', ''], ['No batch', '', '01912345678', 'নেই'], ['No reason', '', '01912345679', 'এসএসসি গণিত', '', 100],
      ['আরিফ', '১০', '01712345678', 'এসএসসি গণিত'], [], ['=HYPERLINK("x")', '', '01612345678'],
    ]);
    const upload = (buf: Buffer) => t.raw('post', '/students/import/preview', undefined, c.owner.cookie).attach('file', buf, 'students.xlsx');
    const { body } = await upload(file);
    expect(body.summary).toEqual({ new: 3, enrol: 0, duplicate: 1, error: 3 });
    expect(body.rows.filter((r: { state: string }) => r.state === 'error').map((r: { errors: string[] }) => r.errors)).toEqual([['guardianPhone'], ['batchUnknown'], ['discountReason']]);
    expect(await c.owner.get('/students')).toHaveLength(0);
    const rows = body.rows.filter((r: { state: string }) => r.state === 'new').map((r: { data: unknown }) => r.data);
    const two = await Promise.all([c.owner.post('/students/import', { rows }), c.owner.post('/students/import', { rows })]);
    expect(two.map((x) => x.created).sort()).toEqual([0, 3]);
    const list = await c.owner.get(`/students?batchId=${b}`);
    expect(list.map((s: { duePaisa: number }) => s.duePaisa)).toEqual([130_000, 100_000]);
    const second = (await upload(file)).body.summary;
    expect([second.new, second.duplicate]).toEqual([0, 4]);
    expect((await upload(Buffer.from('not excel'))).body.code).toBe('BAD_FILE');
    const bomb = Buffer.from(file); // same file, but its directory claims 4 GB
    bomb.writeUInt32LE(0xffff0000, bomb.indexOf('PK\x01\x02', 0, 'latin1') + 24);
    expect((await upload(bomb)).body.code).toBe('BAD_FILE');
    expect((await t.raw('get', '/students/import/template', undefined, c.owner.cookie)).status).toBe(200);
  });
  it('plan limit holds for import and for two adds at once', async () => {
    const c = await t.centre();
    await t.db.root.centre.update({ where: { id: c.id }, data: { trialEndsAt: new Date('2026-12-01T00:00:00Z'), paidUntil: new Date('2027-12-01T00:00:00Z') } });
    const rows = [...Array(99)].map((_, i) => ({ row: i, name: `S${i}`, guardianPhone: newPhone() }));
    expect((await c.owner.post('/students/import', { rows })).created).toBe(99);
    const add = () => c.owner.call('post', '/students', { name: 'X', guardianPhone: newPhone() });
    expect((await Promise.all([add(), add(), add()])).map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await c.owner.fails('post', '/students/import', { rows: [{ row: 1, name: 'Y', guardianPhone: newPhone() }] })).toBe('409 PLAN_LIMIT');
  });
});

describe('student data', () => {
  it('rule 3: erasing removes everything personal and keeps the money rows', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const guardianPhone = newPhone();
    const id = await c.student(b, { discountPaisa: 100, discountReason: 'ZEBRA uncle' }, { name: 'ZEBRA', school: 'ZEBRA school', guardianName: 'ZEBRA mother', guardianPhone });
    await c.pay(id, 20_000, { sendSms: true, note: 'ZEBRA paid' });
    await c.owner.put(`/students/${id}`, { name: 'ZEBRA two', guardianPhone });
    await c.owner.post('/sms/notices', { text: 'hello', key: uuid() });
    await c.owner.put(`/attendance/${b}/2026-12-10`, { absentIds: [id], markedAt: '2026-12-10T05:00:00.000Z' });
    await c.owner.call('delete', `/students/${id}`);
    const tables = ['students', 'guardians', 'enrolments', 'payments', 'dues', 'sms_messages', 'audit_logs', 'attendance', 'marks'];
    for (const table of tables) {
      const rows = await t.db.root.$queryRawUnsafe<{ n: bigint }[]>(`SELECT COUNT(*) n FROM ${table} x WHERE "centreId" = '${c.id}' AND (x::text ILIKE '%zebra%' OR x::text LIKE '%${guardianPhone.slice(1)}%')`);
      expect(Number(rows[0]!.n), table).toBe(0);
    }
    const d = await c.owner.get('/fees/dues');
    expect(d.students[0]).toMatchObject({ no: 1, name: null, guardianPhone: null, duePaisa: 79_900 });
    expect((await c.owner.get('/fees/cash')).payments[0].student).toMatchObject({ no: 1, name: null });
    expect(await c.owner.fails('put', `/students/${id}`, { name: 'back', guardianPhone })).toBe('404 NOT_FOUND');
  });
  it('erasing one child keeps a sibling and the shared guardian', async () => {
    const c = await t.centre();
    const g = { guardianPhone: newPhone(), guardianName: 'Mother' };
    const [x, y] = [await c.student(undefined, {}, g), await c.student(undefined, {}, g)];
    await c.owner.call('delete', `/students/${x}`);
    expect((await c.owner.get(`/students/${y}`)).guardianPhone).toBe(g.guardianPhone);
  });
  it('editing one child does not change the sibling', async () => {
    const c = await t.centre();
    const g = { guardianPhone: newPhone(), guardianName: 'Mother' };
    const [x, y] = [await c.student(undefined, {}, g), await c.student(undefined, {}, g)];
    await c.owner.put(`/students/${x}`, { name: 'X', guardianPhone: newPhone(), guardianName: 'Uncle' });
    expect((await c.owner.get(`/students/${y}`)).guardianName).toBe('Mother');
  });
  it('a student in no batch can be marked as left, and comes back with a batch', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const [free, busy] = [await c.student(), await c.student(b)];
    const active = async () => (await c.owner.get('/centre/billing')).activeStudents;
    expect(await c.owner.fails('post', `/students/${busy}/leave`)).toBe('409 ALREADY_ENROLLED');
    await c.owner.post(`/students/${free}/leave`);
    expect([(await c.owner.get(`/students/${free}`)).status, await active()]).toEqual(['LEFT', 1]);
    await c.owner.post(`/students/${free}/enrolments`, { batchId: b, startDate: '2026-12-10' });
    expect(await active()).toBe(2);
  });
  it('attendance totals count every class, not only the latest 200', async () => {
    const c = await t.centre();
    const b = await c.batch();
    const s = await c.student(b);
    const x = { centreId: c.id, batchId: b, markedAt: new Date(), confirmedAt: new Date(), confirmedBy: uuid() };
    const days = Array.from({ length: 230 }, (_, i) => ({ ...x, id: uuid(), date: new Date(Date.UTC(2026, 0, 2 + i)) }));
    await t.db.root.attendanceSession.createMany({ data: days });
    await t.db.root.attendance.createMany({ data: days.map((d, i) => ({ centreId: c.id, sessionId: d.id, studentId: s, status: i < 20 ? 'ABSENT' as const : 'PRESENT' as const })) });
    const a = (await c.owner.get(`/students/${s}`)).attendance;
    expect([a.total, a.absent, a.recentAbsences.length, a.recentAbsences[0].date]).toEqual([230, 20, 10, '2026-01-21']);
  });
  it('batch with students cannot be removed; names are unique', async () => {
    const c = await t.centre();
    const b = await c.batch(1000, { name: 'Same' });
    await c.student(b);
    expect(await c.owner.fails('delete', `/batches/${b}`)).toBe('409 BATCH_HAS_STUDENTS');
    expect(await c.owner.fails('post', '/batches', { name: 'same', subject: 'x', days: [], feePaisa: 1 })).toBe('409 DUPLICATE');
  });
});

describe('home, export, sample', () => {
  it('M3: home numbers', async () => {
    const c = await t.centre();
    const b = await c.batch(100_000);
    const x = await c.student(b); await c.student(b);
    await c.pay(x, 30_000);
    await c.owner.put(`/attendance/${b}/2026-12-10`, { absentIds: [x], markedAt: '2026-12-10T05:00:00.000Z' });
    expect(await c.owner.get('/home')).toMatchObject({ absentToday: 1, attendanceDone: 1, office: { collectedPaisa: 30_000, duePaisa: 170_000, studentsDue: 2, newStudents: 2, trend: [{ month: '2026-07', collectedPaisa: 0 }, {}, {}, {}, {}, { month: '2026-12', collectedPaisa: 30_000 }], steps: { batch: true, students: true, payment: true, invite: false } } });
  });
  it('home shows what is billed, who owes most and the last payments; an assistant sees only their own payments', async () => {
    setNow('2026-11-20T12:00:00+06:00');
    const c = await t.centre();
    const b = await c.batch(100_000);
    const [x, y] = [await c.student(b, { startDate: '2026-11-20' }), await c.student(b, { startDate: '2026-11-20' })];
    await c.pay(x, 40_000);
    setNow('2026-12-10T12:00:00+06:00');
    await t.jobs.createDues();
    await c.pay(y, 150_000);
    const helper = await c.staff('ASSISTANT');
    const o = (await c.owner.get('/home')).office;
    // y paid November in full and half of December. The November payment on the 20th is later in the month than today, so it is not compared.
    expect(o).toMatchObject({ billedPaisa: 200_000, billedPaidPaisa: 50_000, todayPaisa: 150_000, collectedBeforePaisa: 0, topDues: [{ id: x, fees: 2, duePaisa: 160_000 }, { id: y, fees: 1, duePaisa: 50_000 }] });
    expect(o.recent.map((p: { amountPaisa: number }) => p.amountPaisa)).toEqual([150_000, 40_000]);
    expect((await helper.get('/home')).office).toMatchObject({ todayPaisa: 0, recent: [], duePaisa: 210_000 });
  });
  it('insights and reports agree with the payments, dues and attendance', async () => {
    setNow('2026-11-20T12:00:00+06:00');
    const c = await t.centre();
    const b = await c.batch(100_000);
    const [x, y] = [await c.student(b, { startDate: '2026-11-20' }, { name: 'Xeno' }), await c.student(b, { startDate: '2026-11-20' }, { name: 'Yara' })];
    await c.pay(x, 40_000);
    await c.owner.put(`/attendance/${b}/2026-11-20`, { absentIds: [x], markedAt: '2026-11-20T05:00:00.000Z' });
    setNow('2026-12-10T12:00:00+06:00');
    await t.jobs.createDues();
    const wrong = await c.pay(y, 100_000);
    await c.owner.post(`/fees/payments/${wrong.id}/reverse`, { reason: 'x' });
    await c.pay(y, 150_000);
    const i = await c.owner.get('/insights?months=3');
    expect(i.months).toMatchObject([
      { month: '2026-10', billedPaisa: 0, collectedPaisa: 0, joined: 0 },
      { month: '2026-11', billedPaisa: 200_000, paidPaisa: 140_000, collectedPaisa: 40_000, marked: 2, absent: 1, joined: 2, left: 0 },
      { month: '2026-12', billedPaisa: 200_000, paidPaisa: 50_000, collectedPaisa: 150_000, marked: 0 },
    ]);
    expect(i).toMatchObject({ activeStudents: 2, methods: [{ method: 'CASH', amountPaisa: 190_000 }], people: [{ amountPaisa: 190_000 }], ages: [{ duePaisa: 150_000, students: 2 }, { duePaisa: 60_000, students: 1 }, { duePaisa: 0 }, { duePaisa: 0 }], batches: [{ id: b, students: 2, billedPaisa: 400_000, paidPaisa: 190_000, duePaisa: 210_000, marked: 2, absent: 1 }] });
    const report = (kind: string, more = '') => c.owner.get(`/report?kind=${kind}&lang=en&from=2026-11-01&to=2026-12-31${more}`);
    expect((await report('collection')).rows.map((r: unknown[]) => [r[1], r[0], r[5], r[6]])).toEqual([['2026-11-20', 'Xeno', 'Payment', 40_000], ['2026-12-10', 'Yara', 'Payment', 100_000], ['2026-12-10', 'Yara', 'Reversal', -100_000], ['2026-12-10', 'Yara', 'Payment', 150_000]]);
    expect((await report('dues')).rows.map((r: unknown[]) => [r[0], r[3], r[4], r[5]])).toEqual([['Xeno', 'November 2026', 2, 160_000], ['Yara', 'December 2026', 1, 50_000]]);
    expect((await report('batches')).rows[0].slice(2)).toEqual([2, 400_000, 190_000, 0, 210_000]);
    expect((await report('attendance')).rows.map((r: unknown[]) => [r[0], ...r.slice(2)])).toEqual([['Xeno', 1, 0, 1, '0%'], ['Yara', 1, 1, 0, '100%']]);
    expect((await report('students')).rows).toHaveLength(2);
    expect((await c.owner.get('/report?kind=attendance&from=2026-11-01&to=2026-11-30')).rows[1][5]).toBe('১০০%');
    expect([await c.owner.fails('get', '/report?kind=other'), await c.owner.fails('get', '/report?from=2026-12-02&to=2026-12-01'), await c.owner.fails('get', '/insights?months=5')]).toEqual(Array(3).fill('400 VALIDATION'));
    const r = await t.raw('get', '/report/excel?kind=collection&lang=en&from=2026-11-01&to=2026-12-31', undefined, c.owner.cookie).buffer().parse((res, cb) => { const d: Buffer[] = []; res.on('data', (k: Buffer) => d.push(k)); res.on('end', () => cb(null, Buffer.concat(d))); });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.body);
    expect([wb.worksheets[0]!.getRow(2).getCell(7).value, wb.worksheets[0]!.getRow(6).getCell(7).value]).toEqual([400, 1900]);
  });
  it('M4: export opens and holds every sheet', async () => {
    const c = await t.centre();
    const x = await c.student(await c.batch(100_000), {}, { name: '=1+1' });
    await c.pay(x, 30_050);
    const r = await t.raw('get', '/export', undefined, c.owner.cookie).buffer().parse((res, cb) => { const d: Buffer[] = []; res.on('data', (k: Buffer) => d.push(k)); res.on('end', () => cb(null, Buffer.concat(d))); });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.body);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Students', 'Batches', 'Enrolments', 'Dues', 'Payments', 'Attendance', 'Results', 'SMS', 'SMS balance', 'Change log']);
    expect(wb.getWorksheet('Payments')!.getRow(2).getCell(6).value).toBe(300.5);
    expect(wb.getWorksheet('Students')!.getRow(2).getCell(2).value).toBe('=1+1');
  });
  it('L5: sample loads and goes in one tap, real data stays', async () => {
    const c = await t.centre();
    await c.owner.post('/centre/sample');
    expect((await c.owner.get('/home')).office).toMatchObject({ hasSample: true, activeStudents: 24, steps: { batch: false, students: false, payment: false } });
    expect(await c.owner.fails('post', '/centre/sample')).toBe('409 SAMPLE_BLOCKED');
    const d = await c.owner.get('/fees/dues');
    await c.owner.post('/sms/reminders', { studentIds: d.students.map((s: { id: string }) => s.id) });
    expect(await c.balance()).toBe(1500);
    const [b1] = await c.owner.get('/batches');
    const real = await c.student(b1.id);
    await c.pay(real, 5000);
    await c.owner.call('delete', '/centre/sample');
    expect((await c.owner.get('/students')).map((s: { id: string }) => s.id)).toEqual([real]);
    expect(await c.owner.get('/batches')).toEqual([expect.objectContaining({ id: b1.id, isSample: false })]);
    expect((await c.owner.get('/fees/cash')).payments).toHaveLength(1);
    expect((await c.owner.get('/sms/messages')).total).toBe(0);
  });
});

describe('plans', () => {
  it('L6: trial emails at 7, 3 and 1 days, once each', async () => {
    const c = await t.centre();
    const n = () => t.mail.outbox.filter((m) => m.to === c.owner.email && m.subject.includes('left')).length;
    const at = async (d: string) => { setNow(`${d}T12:30:00+06:00`); await t.jobs.planReminders(); await t.jobs.planReminders(); return n(); };
    expect([await at('2026-12-31'), await at('2027-01-02'), await at('2027-01-03'), await at('2027-01-06'), await at('2027-01-08')]).toEqual([0, 1, 1, 2, 3]);
  });
  it('L7: after the trial, view and export only, no new dues; paying opens it again', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch());
    await longLogin();
    setNow('2027-02-01T12:00:00+06:00');
    await t.jobs.createDues();
    expect(await c.owner.fails('post', '/fees/payments', { studentId: id, amountPaisa: 1, method: 'CASH', idempotencyKey: uuid() })).toBe('403 READ_ONLY');
    expect((await c.owner.get(`/students/${id}`)).dues).toHaveLength(1);
    expect((await c.owner.call('get', '/export')).status).toBe(200);
    const a = await admin();
    const pay = { plan: 'SMALL', months: 1, amountPaisa: 49_900, method: 'BKASH', key: uuid() };
    await Promise.all([a.post(`/admin/centres/${c.id}/payments`, pay), a.post(`/admin/centres/${c.id}/payments`, pay)]);
    expect((await a.get(`/admin/centres/${c.id}`)).paidUntil).toBe('2027-03-01T06:00:00.000Z');
    await c.pay(id, 1000);
    await t.jobs.createDues();
    await c.owner.post('/fees/dues/generate', { month: '2027-01' });
    expect((await c.owner.get(`/students/${id}`)).dues.map((d: { month: string }) => d.month)).toEqual(['2026-12', '2027-01', '2027-02']);
    setNow('2027-03-05T12:00:00+06:00');
    expect((await c.owner.get('/auth/me')).centre.access.state).toBe('GRACE');
    setNow('2027-03-06T12:00:00+06:00');
    expect((await c.owner.get('/auth/me')).centre.access.state).toBe('READ_ONLY');
  });
  it('P1: top-up once per key, suspend and open again, delete only after 90 days', async () => {
    const c = await t.centre('Gone Coaching');
    const id = await c.student(await c.batch());
    const p = await c.pay(id, 1000, { sendSms: true });
    await c.owner.post(`/fees/payments/${p.id}/reverse`, { reason: 'x' });
    const a = await admin();
    const topup = { amountPaisa: 5000, note: 'bKash', key: uuid() };
    const before = await c.balance();
    await a.post(`/admin/centres/${c.id}/sms`, topup); await a.post(`/admin/centres/${c.id}/sms`, topup);
    expect(await c.balance()).toBe(before + 5000);
    expect(await a.fails('post', `/admin/centres/${c.id}/sms`, { amountPaisa: -999_999, note: 'x', key: uuid() })).toBe('409 LOW_BALANCE');
    await a.post(`/admin/centres/${c.id}/suspend`, { suspended: true, reason: 'abuse' });
    expect(await c.owner.fails('get', '/students')).toBe('403 SUSPENDED');
    expect((await c.owner.get('/auth/me')).centre).toMatchObject({ suspendReason: 'abuse', access: { state: 'SUSPENDED' } });
    await a.post(`/admin/centres/${c.id}/suspend`, { suspended: false, reason: 'ok' });
    await c.owner.get('/students');
    await longLogin();
    expect(await a.fails('post', `/admin/centres/${c.id}/delete`, { confirmName: 'Gone Coaching' })).toBe('409 RETENTION');
    setNow('2027-04-10T12:00:00+06:00');
    expect(await a.fails('post', `/admin/centres/${c.id}/delete`, { confirmName: 'gone' })).toBe('400 VALIDATION');
    await a.post(`/admin/centres/${c.id}/delete`, { confirmName: 'Gone Coaching' });
    expect(await t.db.root.payment.count({ where: { centreId: c.id } })).toBe(0);
  });
  it('adds calendar months', () => {
    expect(addMonthsTo(new Date('2027-01-31T06:00:00Z'), 1).toISOString()).toBe('2027-02-28T06:00:00.000Z');
    expect(addMonthsTo(new Date('2026-12-31T20:00:00Z'), 12).toISOString()).toBe('2027-12-31T20:00:00.000Z');
  });
});

describe('platform admin dashboard, analytics and reports', () => {
  it('money, states and counts agree with each other and with what was recorded', async () => {
    setNow('2026-03-10T12:00:00+06:00');
    const a = await admin(), before = await a.get('/admin/overview'), range = 'from=2026-01-01&to=2026-12-31';
    const had = (await a.get(`/admin/payments?${range}`)).length;
    const { id: c } = await t.centre('Insight Coaching');
    await longLogin();
    await a.post(`/admin/centres/${c}/payments`, { plan: 'SMALL', months: 12, amountPaisa: 499_000, method: 'BKASH', trxId: '=1+1', note: null, key: uuid() });
    await a.post(`/admin/centres/${c}/sms`, { amountPaisa: 30_000, note: 'x', key: uuid() });
    await a.post(`/admin/centres/${c}/sms`, { amountPaisa: -10_000, note: 'too much', key: uuid() });
    const now = await a.get('/admin/overview');
    expect(now.incomePaisa - before.incomePaisa).toBe(519_000); // trial credit is a gift, not income
    expect(now.trend.at(-1).planPaisa + now.trend.at(-1).smsPaisa).toBe(now.incomePaisa);
    expect(Object.values(now.states as Record<string, number>).reduce((x, y) => x + y, 0)).toBe(now.centres);
    expect(now.activity[0]).toMatchObject({ centreId: c, action: 'sms.topup', amountPaisa: -10_000 });
    const rows = await a.get(`/admin/payments?${range}`);
    expect(rows.length - had).toBe(3);
    const report = await a.get(`/admin/reports/revenue?${range}`);
    expect(report.rows.reduce((s: number, r: unknown[]) => s + Number(r[5]), 0)).toBe(rows.reduce((s: number, r: { amountPaisa: number }) => s + r.amountPaisa, 0));
    // The trial runs first, so a yearly plan adds one twelfth only after it.
    setNow('2026-05-10T12:00:00+06:00');
    const an = await a.get('/admin/analytics?months=3');
    expect(an.income.map((x: { month: string }) => x.month)).toEqual(['2026-03', '2026-04', '2026-05']);
    expect(an.growth.at(-1).mrrPaisa).toBe(an.mrrPaisa);
    expect(an.mrrPaisa).toBeGreaterThanOrEqual(41_583);
    expect((await a.get(`/admin/reports/renewals?from=2027-04-01&to=2027-04-30`)).rows.some((r: unknown[]) => r[1] === 'Insight Coaching')).toBe(true);
    expect((await a.get('/admin/sms')).rows.find((r: { id: string }) => r.id === c).balancePaisa).toBe(21_500);
    const email = (await t.db.root.member.findFirstOrThrow({ where: { centreId: c }, include: { user: true } })).user.email;
    expect((await a.get(`/admin/users?q=${email.toUpperCase()}`)).rows).toMatchObject([{ email, centres: [{ id: c, role: 'OWNER' }] }]);
    expect(await a.fails('get', '/admin/reports/other?from=2026-01-01&to=2026-01-02')).toBe('404 NOT_FOUND');
    expect(await a.fails('get', '/admin/reports/sms?from=2026-02-01&to=2026-01-02')).toBe('400 VALIDATION');
  });
  it('never shows student or fee records to the team', async () => {
    const a = await admin(), { owner: o } = await t.centre('Private Coaching');
    await longLogin();
    const b = await o.post('/batches', { name: 'B', subject: 'S', days: ['SAT'], startTime: null, endTime: null, feePaisa: 50_000 });
    await o.post('/students', { name: 'Secret Student', guardianPhone: newPhone(), enrolment: { batchId: b.id, startDate: '2026-12-10' } });
    for (const p of ['overview', 'activity', `centres/${o.centreId}`, 'analytics', 'sms', 'reports/centres?from=2026-01-01&to=2026-12-31']) expect(JSON.stringify(await a.get(`/admin/${p}`)), p).not.toMatch(/Secret|student\.create/);
  });
});
