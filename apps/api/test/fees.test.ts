import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { boot, setNow, uuid, type Boot } from './helpers';

let t: Boot;
beforeAll(async () => { t = await boot(); });
beforeEach(() => setNow('2026-12-10T12:00:00+06:00'));
afterEach(async () => { expect(await t.reconcile()).toBe(0); });
afterAll(() => t.close());
const FEE = 100_000;
const dues = async (c: Awaited<ReturnType<Boot['centre']>>, id: string) => (await c.owner.get(`/students/${id}`)) as { duePaisa: number; advancePaisa: number; status: string; enrolments: { id: string }[]; payments: { id: string; receiptNo: number }[]; dues: { id: string; month: string; kind: string; amountPaisa: number; paidPaisa: number; status: string }[] };
const jan = () => setNow('2027-01-01T00:10:00+06:00');

describe('monthly dues', () => {
  it('GATE: the job runs twice, or twice at once, and nobody is charged twice', async () => {
    const c = await t.centre();
    const b = await c.batch(FEE);
    const ids = await Promise.all([1, 2, 3].map(() => c.student(b)));
    jan();
    await Promise.all([t.fees.generate(c.id, '2027-01'), t.fees.generate(c.id, '2027-01'), t.jobs.createDues()]);
    await t.jobs.createDues();
    for (const id of ids) expect((await dues(c, id)).dues.map((d) => d.month)).toEqual(['2026-12', '2027-01']);
  });
  it('mid-month joiner pays the full month; the owner can change it', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE), { startDate: '2026-12-10' });
    const d = (await dues(c, id)).dues[0]!;
    expect(d).toMatchObject({ month: '2026-12', amountPaisa: FEE });
    await c.owner.post(`/fees/dues/${d.id}/adjust`, { amountPaisa: 60_000, reason: 'half month' });
    expect((await dues(c, id)).duePaisa).toBe(60_000);
  });
  it('a new batch fee touches future months only', async () => {
    const c = await t.centre();
    const b = await c.batch(FEE);
    const id = await c.student(b);
    await c.owner.put(`/batches/${b}`, { name: 'New fee', subject: 'Math', days: [], feePaisa: 200_000 });
    jan(); await t.jobs.createDues();
    expect((await dues(c, id)).dues.map((d) => d.amountPaisa)).toEqual([FEE, 200_000]);
  });
  it('leaving stops new dues and keeps the old one', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    await c.owner.post(`/enrolments/${(await dues(c, id)).enrolments[0]!.id}/leave`, { endDate: '2026-12-10' });
    jan(); await t.jobs.createDues();
    const d = await dues(c, id);
    expect([d.status, d.duePaisa, d.dues.length]).toEqual(['LEFT', FEE, 1]);
  });
  it('leaving and coming back in one month is charged once', async () => {
    const c = await t.centre();
    const b = await c.batch(FEE);
    const id = await c.student(b);
    await c.owner.post(`/enrolments/${(await dues(c, id)).enrolments[0]!.id}/leave`, { endDate: '2026-12-10' });
    await c.owner.post(`/students/${id}/enrolments`, { batchId: b, startDate: '2026-12-10' });
    await t.jobs.createDues();
    expect((await dues(c, id)).dues).toHaveLength(1);
  });
  it('changing batch bills the new one from next month, with history and discount kept', async () => {
    const c = await t.centre();
    const [a, b] = [await c.batch(FEE), await c.batch(150_000)];
    const id = await c.student(a, { discountPaisa: 20_000, discountReason: 'sibling' });
    await c.owner.post(`/enrolments/${(await dues(c, id)).enrolments[0]!.id}/move`, { batchId: b, date: '2026-12-10' });
    expect((await dues(c, id)).dues).toHaveLength(1);
    jan(); await t.jobs.createDues();
    const d = await dues(c, id);
    expect(d.dues.map((x) => x.amountPaisa)).toEqual([80_000, 130_000]);
    expect(d.enrolments).toHaveLength(2);
  });
  it('a batch change entered next month does not charge both batches, and paid money follows', async () => {
    const c = await t.centre();
    const [a, b] = [await c.batch(FEE), await c.batch(120_000)];
    const old = { startDate: '2026-11-01', billFromMonth: '2026-11' };
    for (const paid of [0, 2 * FEE]) {
      const id = await c.student(a, old);
      if (paid) await c.pay(id, paid);
      await c.owner.post(`/enrolments/${(await dues(c, id)).enrolments[0]!.id}/move`, { batchId: b, date: '2026-11-28' });
      await t.jobs.createDues();
      const d = await dues(c, id);
      expect(d.dues.map((x) => [x.month, x.amountPaisa]).sort()).toEqual([['2026-11', FEE], ['2026-12', 0], ['2026-12', 120_000]]);
      expect([d.duePaisa, d.advancePaisa]).toEqual([FEE + 120_000 - paid, 0]);
    }
  });
  it('old khata due comes in as an opening due and is cleared first', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE), { openingDuePaisa: 70_000 });
    await c.pay(id, 80_000);
    const d = await dues(c, id);
    expect(d.dues.map((x) => [x.kind, x.month, x.paidPaisa])).toEqual([['OPENING', '2026-11', 70_000], ['MONTHLY', '2026-12', 10_000]]);
  });
  it('100% discount needs no payment; owner cannot bill a future month', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE), { discountPaisa: FEE, discountReason: 'free' });
    expect((await dues(c, id)).dues[0]).toMatchObject({ amountPaisa: 0, status: 'PAID' });
    expect(await c.owner.fails('post', '/fees/dues/generate', { month: '2027-01' })).toBe('400 VALIDATION');
  });
  it('a fee cannot be negative or fractional', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    for (const amountPaisa of [0, -5, 10.5, 1e12]) expect(await c.owner.fails('post', '/fees/payments', { studentId: id, amountPaisa, method: 'CASH', idempotencyKey: uuid() })).toBe('400 VALIDATION');
  });
});

describe('payments', () => {
  it('GATE: part payment, advance, discount and reversal give the right balance', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE), { discountPaisa: 10_000, discountReason: 'merit' });
    const bal = async () => { const d = await dues(c, id); return [d.duePaisa, d.advancePaisa]; };
    expect(await bal()).toEqual([90_000, 0]);
    const p1 = await c.pay(id, 40_000);
    expect([p1.receiptNo, p1.dueAfterPaisa]).toEqual([1, 50_000]);
    expect(await bal()).toEqual([50_000, 0]);
    const p2 = await c.pay(id, 100_000);
    expect([p2.receiptNo, p2.dueAfterPaisa, p2.advanceAfterPaisa]).toEqual([2, 0, 50_000]);
    jan(); await t.jobs.createDues();
    expect(await bal()).toEqual([40_000, 0]);
    // Reversing the first payment re-opens December (oldest).
    const r = await c.owner.post(`/fees/payments/${p1.id}/reverse`, { reason: 'typed wrong' });
    expect([r.kind, r.amountPaisa, r.dueAfterPaisa]).toEqual(['REVERSAL', -40_000, 80_000]);
    expect(await bal()).toEqual([80_000, 0]);
    expect(await c.owner.fails('post', `/fees/payments/${p1.id}/reverse`, { reason: 'again' })).toBe('409 ALREADY_REVERSED');
    expect(await c.owner.fails('post', `/fees/payments/${r.id}/reverse`, { reason: 'x' })).toBe('404 NOT_FOUND');
    await c.owner.post(`/fees/payments/${p2.id}/reverse`, { reason: 'wrong student' });
    expect(await bal()).toEqual([180_000, 0]);
    expect((await dues(c, id)).payments.map((p) => p.receiptNo)).toEqual([4, 3, 2, 1]);
  });
  it('advance fills a due that a reversal re-opened', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    const p1 = await c.pay(id, FEE);
    await c.pay(id, 30_000);
    await c.owner.post(`/fees/payments/${p1.id}/reverse`, { reason: 'x' });
    const d = await dues(c, id);
    expect([d.duePaisa, d.advancePaisa]).toEqual([70_000, 0]);
  });
  it('GATE: two people collect from one student together, both are kept', async () => {
    const c = await t.centre();
    const a = await c.staff('ASSISTANT');
    const id = await c.student(await c.batch(FEE));
    const r = await Promise.all([...Array(4)].flatMap(() => [c.pay(id, 30_000), c.pay(id, 30_000, {}, a)]));
    expect(new Set(r.map((p) => p.receiptNo)).size).toBe(8);
    const d = await dues(c, id);
    expect([d.duePaisa, d.advancePaisa, d.payments.length]).toEqual([0, 140_000, 8]);
  });
  it('the same tap sent twice is one payment', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    const idempotencyKey = uuid();
    const r = await Promise.all([1, 2, 3].map(() => c.pay(id, 50_000, { idempotencyKey })));
    expect(new Set(r.map((p) => p.id)).size).toBe(1);
    expect((await dues(c, id)).duePaisa).toBe(50_000);
  });
  it('payment during the monthly job loses nothing', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    jan();
    await Promise.all([c.pay(id, 150_000), t.fees.generate(c.id, '2027-01'), c.pay(id, 20_000)]);
    const d = await dues(c, id);
    expect([d.duePaisa, d.advancePaisa]).toEqual([30_000, 0]);
  });
  it('warns when a bKash transaction ID is used again', async () => {
    const c = await t.centre();
    const b = await c.batch(FEE);
    const [x, y] = [await c.student(b), await c.student(b)];
    const p = await c.pay(x, 50_000, { method: 'BKASH', trxId: 'AB12' });
    const again = { studentId: y, amountPaisa: 50_000, method: 'BKASH', trxId: 'ab12', idempotencyKey: uuid() };
    expect(await c.owner.fails('post', '/fees/payments', again)).toBe('409 DUPLICATE_TRX');
    await c.owner.post('/fees/payments', { ...again, allowDuplicateTrx: true });
    await c.owner.post(`/fees/payments/${p.id}/reverse`, { reason: 'x' });
  });
  it('F6: the database itself refuses to change or delete a payment or its history', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    const p = await c.pay(id, 50_000);
    await expect(t.db.root.payment.update({ where: { id: p.id }, data: { amountPaisa: 1 } })).rejects.toThrow();
    await expect(t.db.root.payment.delete({ where: { id: p.id } })).rejects.toThrow();
    await expect(t.db.root.paymentItem.deleteMany({ where: { paymentId: p.id } })).rejects.toThrow();
    await expect(t.db.root.auditLog.deleteMany({ where: { centreId: c.id } })).rejects.toThrow();
    expect(await c.owner.fails('delete', `/fees/payments/${p.id}`)).toBe('404 NOT_FOUND');
  });
});

describe('changing dues', () => {
  it('lowering a paid month turns the rest into advance', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    await c.pay(id, 30_000); await c.pay(id, 70_000);
    await c.owner.post(`/fees/dues/${(await dues(c, id)).dues[0]!.id}/adjust`, { amountPaisa: 20_000, reason: 'x' });
    const d = await dues(c, id);
    expect([d.duePaisa, d.advancePaisa, d.dues[0]!.status]).toEqual([0, 80_000, 'PAID']);
  });
  it('write off, undo, and reversal after a write-off', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    const p = await c.pay(id, 30_000);
    const due = (await dues(c, id)).dues[0]!.id;
    await c.owner.post(`/fees/dues/${due}/write-off`, { reason: 'poor family' });
    expect((await dues(c, id)).dues[0]).toMatchObject({ status: 'WRITTEN_OFF' });
    expect((await dues(c, id)).duePaisa).toBe(0);
    expect(await c.owner.fails('post', `/fees/dues/${due}/write-off`, { reason: 'x' })).toBe('409 DUE_CLOSED');
    await c.owner.post(`/fees/payments/${p.id}/reverse`, { reason: 'x' });
    expect((await dues(c, id)).duePaisa).toBe(30_000);
    await c.owner.post(`/fees/dues/${due}/undo-write-off`, { reason: 'x' });
    expect((await dues(c, id)).duePaisa).toBe(FEE);
  });
  it('rule 6: history has who, when, old and new', async () => {
    const c = await t.centre();
    const id = await c.student(await c.batch(FEE));
    await c.owner.post(`/fees/dues/${(await dues(c, id)).dues[0]!.id}/adjust`, { amountPaisa: 90_000, reason: 'late start' });
    const log = (await c.owner.get(`/centre/audit?studentId=${id}`)).rows.find((r: { action: string }) => r.action === 'due.adjust');
    expect(log).toMatchObject({ actorName: 'Owner of Alokito Coaching', oldValue: { amountPaisa: FEE }, newValue: { amountPaisa: 90_000, reason: 'late start' } });
  });
});

describe('lists', () => {
  it('F5: dues by month and batch', async () => {
    const c = await t.centre();
    const [a, b] = [await c.batch(FEE), await c.batch(50_000)];
    const [x, y] = [await c.student(a), await c.student(b)];
    await c.pay(y, 50_000);
    await c.pay(x, 40_000);
    const all = await c.owner.get('/fees/dues?month=2026-12');
    expect(all.totals).toMatchObject({ amountPaisa: 150_000, paidPaisa: 90_000, duePaisa: 60_000 });
    expect(all.students.map((s: { id: string }) => s.id)).toEqual([x]);
    expect((await c.owner.get(`/fees/dues?batchId=${b}`)).students).toEqual([]);
    expect((await c.owner.get(`/fees/dues?batchId=${b}&show=all`)).students).toHaveLength(1);
  });
  it('F7: daily cash per person, in Dhaka days, reversal on its own day', async () => {
    const c = await t.centre();
    const a = await c.staff('ASSISTANT');
    const id = await c.student(await c.batch(FEE));
    setNow('2026-12-10T23:59:00+06:00');
    const p = await c.pay(id, 30_000, {}, a);
    await c.pay(id, 20_000, { method: 'BKASH', trxId: 'T1' });
    setNow('2026-12-11T00:01:00+06:00');
    await c.owner.post(`/fees/payments/${p.id}/reverse`, { reason: 'x' });
    const d10 = await c.owner.get('/fees/cash?date=2026-12-10'), d11 = await c.owner.get('/fees/cash');
    expect(d10.totalPaisa).toBe(50_000);
    expect(d10.people).toHaveLength(2);
    expect(d11.people).toEqual([expect.objectContaining({ memberId: a.memberId, totalPaisa: -30_000, reversedPaisa: 30_000 })]);
    const mine = await a.get('/fees/cash?date=2026-12-10');
    expect([mine.totalPaisa, mine.people.length]).toEqual([30_000, 1]);
  });
});

it('many random money actions still add up', async () => {
  const c = await t.centre();
  const b = await c.batch(FEE);
  const id = await c.student(b);
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  let paid = 0;
  const far = new Date('2030-01-01T00:00:00Z');
  await t.db.root.centre.update({ where: { id: c.id }, data: { paidUntil: far } });
  await t.db.root.session.updateMany({ data: { expiresAt: far, lastSeenAt: far } });
  const live: { id: string; amount: number }[] = [];
  for (let m = 0; m < 6; m++) {
    setNow(`2027-0${m + 1}-05T12:00:00+06:00`);
    await t.fees.generate(c.id, `2027-0${m + 1}`);
    for (let i = 0; i < 6; i++) {
      const act = rnd(4);
      if (act < 2) { const amount = (rnd(150) + 1) * 1000; const p = await c.pay(id, amount); live.push({ id: p.id, amount }); paid += amount; }
      else if (act === 2 && live.length) { const [p] = live.splice(rnd(live.length), 1); await c.owner.post(`/fees/payments/${p!.id}/reverse`, { reason: 'r' }); paid -= p!.amount; }
      else { const d = (await dues(c, id)).dues; await c.owner.post(`/fees/dues/${d[rnd(d.length)]!.id}/adjust`, { amountPaisa: (rnd(100) + 1) * 1000, reason: 'r' }); }
      const s = await dues(c, id);
      const billed = s.dues.reduce((n, d) => n + d.amountPaisa, 0);
      expect(s.advancePaisa - s.duePaisa).toBe(paid - billed);
      expect(Math.min(s.advancePaisa, s.duePaisa)).toBe(0);
    }
  }
});
