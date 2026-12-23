import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { addDays, dhakaStart, localPhone, monthEnd, type paymentSchema } from '@batchkhata/shared';
import { Prisma, type Centre, type DueStatus } from '../generated/prisma/client';
import { Db, type Tx } from '../common/db';
import type { CentreCtx } from '../common/http';
import { audit } from '../common/services';
import { AppError, clock, thisMonth, toDb } from '../common/util';
import { SmsService, targetSelect } from '../sms/sms.service';

type Amounts = { amountPaisa: number; paidPaisa: number; writtenOffPaisa: number };
export const outstanding = (d: Amounts) => d.amountPaisa - d.paidPaisa - d.writtenOffPaisa;
export const dueStatus = (d: Amounts): DueStatus => (outstanding(d) === 0 ? (d.writtenOffPaisa ? 'WRITTEN_OFF' : 'PAID') : d.paidPaisa ? 'PARTIAL' : 'UNPAID');
const OPEN: DueStatus[] = ['UNPAID', 'PARTIAL'];

/**
 * Money rules. Everything that touches one student's money first locks that student's row,
 * so two people collecting at once simply queue up. Lock order is always student, then centre.
 */
@Injectable()
export class FeesService {
  constructor(private readonly db: Db, private readonly sms: SmsService) {}

  async lockStudent(tx: Tx, centreId: string, studentId: string) {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM students WHERE id = ${studentId}::uuid AND "centreId" = ${centreId}::uuid FOR UPDATE`;
    if (!rows.length) throw new AppError('NOT_FOUND');
  }

  async balance(tx: Tx, centreId: string, studentId: string) {
    const where = { centreId, studentId };
    const [d, p, i] = await Promise.all([
      tx.due.aggregate({ where, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } }),
      tx.payment.aggregate({ where, _sum: { amountPaisa: true } }),
      tx.paymentItem.aggregate({ where: { centreId, payment: { studentId } }, _sum: { amountPaisa: true } }),
    ]);
    return {
      duePaisa: (d._sum.amountPaisa ?? 0) - (d._sum.paidPaisa ?? 0) - (d._sum.writtenOffPaisa ?? 0),
      advancePaisa: (p._sum.amountPaisa ?? 0) - (i._sum.amountPaisa ?? 0),
    };
  }

  private async move(tx: Tx, centreId: string, paymentId: string, dueId: string, amountPaisa: number) {
    await tx.paymentItem.create({ data: { centreId, paymentId, dueId, amountPaisa, createdAt: clock.now() } });
    const d = await tx.due.update({ where: { id: dueId, centreId }, data: { paidPaisa: { increment: amountPaisa } } });
    await tx.due.update({ where: { id: dueId, centreId }, data: { status: dueStatus(d) } });
  }

  /** Uses unspent money on open dues: oldest due first, oldest money first. */
  async applyAdvance(tx: Tx, centreId: string, studentId: string) {
    const dues = await tx.due.findMany({ where: { centreId, studentId, status: { in: OPEN } }, orderBy: [{ month: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] });
    if (!dues.length) return;
    const payments = await tx.payment.findMany({ where: { centreId, studentId, kind: 'PAYMENT', reversedBy: null }, include: { items: { select: { amountPaisa: true } } }, orderBy: { receiptNo: 'asc' } });
    const money = payments.map((p) => ({ id: p.id, left: p.amountPaisa - p.items.reduce((n, i) => n + i.amountPaisa, 0) })).filter((p) => p.left > 0);
    for (const d of dues) {
      let need = outstanding(d);
      while (need > 0 && money[0]) {
        const use = Math.min(need, money[0].left);
        await this.move(tx, centreId, money[0].id, d.id, use);
        need -= use;
        money[0].left -= use;
        if (!money[0].left) money.shift();
      }
      if (!money.length) return;
    }
  }

  /** Creates this month's dues once per student, batch and month. Running it again changes nothing. */
  async generate(centreId: string, month: string, ctx?: CentreCtx, enrolmentId?: string): Promise<number> {
    if (month > thisMonth()) throw new AppError('VALIDATION', [{ path: 'month', message: 'future' }]);
    return this.db.tx((tx) => this.generateIn(tx, centreId, month, ctx, enrolmentId), 60_000);
  }
  async generateIn(tx: Tx, centreId: string, month: string, ctx?: CentreCtx, enrolmentId?: string) {
    const past = month < thisMonth();
    const rows = await tx.$queryRaw<{ studentId: string }[]>`
      INSERT INTO dues (id, "centreId", "enrolmentId", "studentId", "batchId", month, "feePaisa", "discountPaisa", "amountPaisa", status, "createdAt")
      SELECT gen_random_uuid(), e."centreId", e.id, e."studentId", e."batchId", ${month}, b."feePaisa", LEAST(e."discountPaisa", b."feePaisa"),
             b."feePaisa" - LEAST(e."discountPaisa", b."feePaisa"), (CASE WHEN b."feePaisa" <= e."discountPaisa" THEN 'PAID' ELSE 'UNPAID' END)::"DueStatus", ${clock.now()}
      FROM enrolments e JOIN batches b ON b.id = e."batchId" JOIN students s ON s.id = e."studentId"
      WHERE e."centreId" = ${centreId}::uuid AND s.status <> 'DELETED' AND e."billFromMonth" <= ${month} AND e."startDate" <= ${toDb(monthEnd(month))}::date
        AND (e."endDate" IS NULL ${past ? Prisma.sql`OR e."endDate" >= ${toDb(`${month}-01`)}::date` : Prisma.empty})
        ${enrolmentId ? Prisma.sql`AND e.id = ${enrolmentId}::uuid` : Prisma.empty}
      ORDER BY e.id
      ON CONFLICT DO NOTHING RETURNING "studentId"`;
    const ids = [...new Set(rows.map((r) => r.studentId))].sort();
    if (!ids.length) return 0;
    await tx.$queryRaw`SELECT id FROM students WHERE "centreId" = ${centreId}::uuid AND id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
    const rich = await tx.$queryRaw<{ studentId: string }[]>`
      SELECT p."studentId" FROM payments p WHERE p."centreId" = ${centreId}::uuid AND p."studentId" = ANY(${ids}::uuid[]) GROUP BY p."studentId"
      HAVING SUM(p."amountPaisa") > COALESCE((SELECT SUM(i."amountPaisa") FROM payment_items i JOIN payments q ON q.id = i."paymentId" WHERE q."studentId" = p."studentId"), 0)`;
    for (const r of rich) await this.applyAdvance(tx, centreId, r.studentId);
    if (!enrolmentId) await audit(tx, ctx ?? { centreId, system: true }, { action: 'dues.generate', entity: 'due', new: { month, count: rows.length } });
    return rows.length;
  }

  private receiptNo(tx: Tx, centreId: string) {
    return tx.centre.update({ where: { id: centreId }, data: { receiptSeq: { increment: 1 } }, select: { receiptSeq: true } }).then((c) => c.receiptSeq);
  }

  async pay(ctx: CentreCtx, d: z.infer<typeof paymentSchema>) {
    const { centreId } = ctx;
    const r = await this.db.tx(async (tx) => {
      await this.lockStudent(tx, centreId, d.studentId);
      const same = await tx.payment.findUnique({ where: { centreId_idempotencyKey: { centreId, idempotencyKey: d.idempotencyKey } } });
      if (same) {
        if (same.studentId !== d.studentId || same.amountPaisa !== d.amountPaisa) throw new AppError('DUPLICATE');
        return { id: same.id, ids: [] as string[] };
      }
      if (d.trxId && d.method !== 'CASH' && !d.allowDuplicateTrx) {
        const used = await tx.payment.findFirst({ where: { centreId, method: d.method, trxId: { equals: d.trxId, mode: 'insensitive' }, kind: 'PAYMENT', reversedBy: null }, include: { student: { select: { name: true, no: true } } } });
        if (used) throw new AppError('DUPLICATE_TRX', { receiptNo: used.receiptNo, student: used.student.name ?? `#${used.student.no}` });
      }
      const b = await this.balance(tx, centreId, d.studentId);
      const net = b.advancePaisa - b.duePaisa + d.amountPaisa;
      const p = await tx.payment.create({
        data: {
          centreId, studentId: d.studentId, receiptNo: await this.receiptNo(tx, centreId), amountPaisa: d.amountPaisa, method: d.method, trxId: d.method === 'CASH' ? null : d.trxId, note: d.note,
          collectedById: ctx.memberId, recordedById: ctx.memberId, idempotencyKey: d.idempotencyKey, dueAfterPaisa: Math.max(0, -net), advanceAfterPaisa: Math.max(0, net), createdAt: clock.now(),
        },
      });
      await this.applyAdvance(tx, centreId, d.studentId);
      await this.sms.refreshReminders(tx, centreId, d.studentId);
      await audit(tx, ctx, { action: 'payment.create', entity: 'payment', entityId: p.id, studentId: d.studentId, old: b, new: { receiptNo: p.receiptNo, amountPaisa: p.amountPaisa, method: p.method, duePaisa: p.dueAfterPaisa, advancePaisa: p.advanceAfterPaisa } });
      return { id: p.id, ids: d.sendSms ? await this.receiptSms(tx, ctx.centre, p.id, ctx.user.id) : [] };
    });
    this.sms.kick(r.ids);
    return this.receipt(ctx, r.id);
  }

  private async receiptSms(tx: Tx, centre: Centre, paymentId: string, userId: string) {
    const p = await tx.payment.findFirstOrThrow({ where: { id: paymentId, centreId: centre.id }, include: { student: { select: targetSelect } } });
    if (p.kind !== 'PAYMENT' || p.student.smsOptOut || !p.student.guardian) return [];
    const text = await this.sms.render(centre, 'RECEIPT', {
      student: this.sms.studentName(centre, p.student), amount: this.sms.money(centre, p.amountPaisa), receipt: this.sms.num(centre, p.receiptNo), due: this.sms.money(centre, p.dueAfterPaisa),
    });
    const r = await this.sms.enqueue(tx, centre.id, [{ studentId: p.studentId, type: 'RECEIPT', to: p.student.guardian.phone, text, key: `receipt:${p.id}`, isSample: p.student.isSample }], { userId });
    return r.ids;
  }
  async sendReceipt(ctx: CentreCtx, id: string) {
    const p = await this.db.t.payment.findFirst({ where: { id, centreId: ctx.centreId, kind: 'PAYMENT', reversedBy: null } });
    if (!p) throw new AppError('NOT_FOUND');
    this.sms.kick(await this.db.tx((tx) => this.receiptSms(tx, ctx.centre, id, ctx.user.id)));
    return this.receipt(ctx, id);
  }

  /** A correction: a second row with the opposite amount. The first row stays as it was. */
  async reverse(ctx: CentreCtx, id: string, reason: string) {
    const { centreId } = ctx;
    const found = await this.db.t.payment.findFirst({ where: { id, centreId, kind: 'PAYMENT' } });
    if (!found) throw new AppError('NOT_FOUND');
    const revId = await this.db.tx(async (tx) => {
      await this.lockStudent(tx, centreId, found.studentId);
      const p = await tx.payment.findFirstOrThrow({ where: { id, centreId }, include: { items: true, reversedBy: true } });
      if (p.reversedBy) throw new AppError('ALREADY_REVERSED');
      const b = await this.balance(tx, centreId, p.studentId);
      const net = b.advancePaisa - b.duePaisa - p.amountPaisa;
      const rev = await tx.payment.create({
        data: {
          centreId, studentId: p.studentId, receiptNo: await this.receiptNo(tx, centreId), kind: 'REVERSAL', amountPaisa: -p.amountPaisa, method: p.method, trxId: p.trxId, note: reason, reversesId: p.id,
          collectedById: p.collectedById, recordedById: ctx.memberId, idempotencyKey: p.id, dueAfterPaisa: Math.max(0, -net), advanceAfterPaisa: Math.max(0, net), createdAt: clock.now(),
        },
      });
      const perDue = new Map<string, number>();
      for (const i of p.items) perDue.set(i.dueId, (perDue.get(i.dueId) ?? 0) + i.amountPaisa);
      for (const [dueId, amount] of perDue) if (amount) await this.move(tx, centreId, rev.id, dueId, -amount);
      await this.applyAdvance(tx, centreId, p.studentId);
      await this.sms.cancel(tx, centreId, { dedupeKey: `receipt:${p.id}` });
      await this.sms.refreshReminders(tx, centreId, p.studentId);
      await audit(tx, ctx, { action: 'payment.reverse', entity: 'payment', entityId: p.id, studentId: p.studentId, old: { receiptNo: p.receiptNo, amountPaisa: p.amountPaisa, ...b }, new: { receiptNo: rev.receiptNo, reason, duePaisa: rev.dueAfterPaisa, advancePaisa: rev.advanceAfterPaisa } });
      return rev.id;
    });
    return this.receipt(ctx, revId);
  }

  private async changeDue<T>(ctx: CentreCtx, id: string, action: string, reason: string, change: (tx: Tx, d: Prisma.DueGetPayload<object>) => Promise<T>) {
    const found = await this.db.t.due.findFirst({ where: { id, centreId: ctx.centreId } });
    if (!found) throw new AppError('NOT_FOUND');
    await this.db.tx(async (tx) => {
      await this.lockStudent(tx, ctx.centreId, found.studentId);
      const d = await tx.due.findFirstOrThrow({ where: { id, centreId: ctx.centreId } });
      await change(tx, d);
      const cur = await tx.due.findFirstOrThrow({ where: { id, centreId: ctx.centreId } });
      const now = await tx.due.update({ where: { id, centreId: ctx.centreId }, data: { status: dueStatus(cur) } });
      await this.applyAdvance(tx, ctx.centreId, d.studentId);
      await this.sms.refreshReminders(tx, ctx.centreId, d.studentId);
      const pick = (x: typeof d) => ({ month: x.month, amountPaisa: x.amountPaisa, paidPaisa: x.paidPaisa, writtenOffPaisa: x.writtenOffPaisa });
      await audit(tx, ctx, { action, entity: 'due', entityId: id, studentId: d.studentId, old: pick(d), new: { ...pick(now), reason } });
    });
    return { ok: true };
  }
  /** Owner changes what one month costs. Money already paid above the new amount becomes advance. */
  adjust(ctx: CentreCtx, id: string, amountPaisa: number, reason: string) {
    return this.changeDue(ctx, id, 'due.adjust', reason, async (tx, d) => {
      if (d.writtenOffPaisa) throw new AppError('DUE_CLOSED');
      await this.setAmount(tx, ctx.centreId, d, amountPaisa);
    });
  }
  /** Changes a due's amount. Money held above it goes back to its payment, as advance. The caller sets the status. */
  private async setAmount(tx: Tx, centreId: string, d: { id: string; paidPaisa: number }, amountPaisa: number) {
    let excess = d.paidPaisa - amountPaisa;
    if (excess > 0) {
      const items = await tx.paymentItem.findMany({ where: { centreId, dueId: d.id }, include: { payment: { include: { reversedBy: true } } }, orderBy: { createdAt: 'desc' } });
      const per = new Map<string, number>();
      for (const i of items) if (i.payment.kind === 'PAYMENT' && !i.payment.reversedBy) per.set(i.paymentId, (per.get(i.paymentId) ?? 0) + i.amountPaisa);
      for (const [paymentId, held] of per) {
        const back = Math.min(excess, held);
        if (back > 0) { await this.move(tx, centreId, paymentId, d.id, -back); excess -= back; }
      }
    }
    return tx.due.update({ where: { id: d.id, centreId }, data: { amountPaisa } });
  }
  /** A batch change entered late: months after the change belong to the new batch, so the old batch costs nothing then. */
  async clearAfter(tx: Tx, ctx: CentreCtx, enrolmentId: string, month: string) {
    const { centreId } = ctx;
    for (const d of await tx.due.findMany({ where: { centreId, enrolmentId, kind: 'MONTHLY', month: { gt: month }, amountPaisa: { gt: 0 }, writtenOffPaisa: 0 } })) {
      const now = await this.setAmount(tx, centreId, d, 0);
      await tx.due.update({ where: { id: d.id, centreId }, data: { status: dueStatus(now) } });
      await audit(tx, ctx, { action: 'due.adjust', entity: 'due', entityId: d.id, studentId: d.studentId, old: { month: d.month, amountPaisa: d.amountPaisa, paidPaisa: d.paidPaisa }, new: { month: d.month, amountPaisa: 0, paidPaisa: now.paidPaisa, reason: 'batch change' } });
    }
  }
  writeOff(ctx: CentreCtx, id: string, reason: string) {
    return this.changeDue(ctx, id, 'due.writeoff', reason, async (tx, d) => {
      if (outstanding(d) === 0) throw new AppError('DUE_CLOSED');
      await tx.due.update({ where: { id, centreId: ctx.centreId }, data: { writtenOffPaisa: d.amountPaisa - d.paidPaisa } });
    });
  }
  undoWriteOff(ctx: CentreCtx, id: string, reason: string) {
    return this.changeDue(ctx, id, 'due.writeoff_undo', reason, async (tx, d) => {
      if (!d.writtenOffPaisa) throw new AppError('DUE_CLOSED');
      await tx.due.update({ where: { id, centreId: ctx.centreId }, data: { writtenOffPaisa: 0 } });
    });
  }

  // ---- Reading ----------------------------------------------------------------

  async receipt(ctx: CentreCtx, id: string) {
    const p = await this.db.t.payment.findFirst({
      where: { id, centreId: ctx.centreId },
      include: { student: { include: { guardian: true } }, collectedBy: { include: { user: true } }, reversedBy: true, reverses: true, items: { include: { due: { include: { batch: true } } } } },
    });
    if (!p) throw new AppError('NOT_FOUND');
    const sms = await this.db.t.smsMessage.findFirst({ where: { centreId: ctx.centreId, dedupeKey: `receipt:${p.id}` } });
    const lines = new Map<string, { month: string; batch: string; kind: string; amountPaisa: number }>();
    // Only what this payment settled on the day; money used later on new months is not part of the receipt.
    for (const i of p.items.filter((x) => x.createdAt.getTime() - p.createdAt.getTime() < 60_000 && Math.sign(x.amountPaisa) === Math.sign(p.amountPaisa))) {
      const l = lines.get(i.dueId) ?? { month: i.due.month, batch: i.due.batch.name, kind: i.due.kind, amountPaisa: 0 };
      l.amountPaisa += i.amountPaisa;
      lines.set(i.dueId, l);
    }
    return {
      id: p.id, receiptNo: p.receiptNo, kind: p.kind, amountPaisa: p.amountPaisa, method: p.method, trxId: p.trxId, note: p.note, createdAt: p.createdAt,
      student: { id: p.studentId, no: p.student.no, name: p.student.name, className: p.student.className, guardianPhone: p.student.guardian ? localPhone(p.student.guardian.phone) : null, smsOptOut: p.student.smsOptOut },
      centre: { name: ctx.centre.name, address: ctx.centre.address ?? ctx.centre.area, phone: ctx.centre.phone && localPhone(ctx.centre.phone) },
      collectedBy: p.collectedBy.user.name, lines: [...lines.values()].sort((a, b) => a.month.localeCompare(b.month)), dueAfterPaisa: p.dueAfterPaisa, advanceAfterPaisa: p.advanceAfterPaisa,
      reversedBy: p.reversedBy && { id: p.reversedBy.id, receiptNo: p.reversedBy.receiptNo, reason: p.reversedBy.note }, reverses: p.reverses && { id: p.reverses.id, receiptNo: p.reverses.receiptNo },
      sms: sms && { status: sms.status, testMode: sms.testMode },
    };
  }

  async dues(ctx: CentreCtx, q: { month?: string; batchId?: string; show: 'unpaid' | 'all'; studentId?: string }) {
    const where = { centreId: ctx.centreId, month: q.month, batchId: q.batchId, studentId: q.studentId };
    const rows = await this.db.t.due.findMany({
      where: { ...where, ...(q.show === 'unpaid' ? { status: { in: OPEN } } : {}) }, orderBy: [{ month: 'asc' }],
      include: { batch: { select: { name: true } }, student: { select: { ...targetSelect, className: true, status: true } } },
    });
    const sum = await this.db.t.due.aggregate({ where, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } });
    const ids = [...new Set(rows.map((r) => r.studentId))];
    const last = await this.db.t.smsMessage.groupBy({ by: ['studentId'], where: { centreId: ctx.centreId, type: 'REMINDER', studentId: { in: ids }, status: { notIn: ['CANCELLED', 'NO_BALANCE', 'FAILED'] } }, _max: { createdAt: true } });
    const lastBy = new Map(last.map((l) => [l.studentId, l._max.createdAt]));
    const students = new Map<string, { id: string; no: number; name: string | null; className: string | null; left: boolean; guardianPhone: string | null; canSms: boolean; duePaisa: number; lastReminderAt: Date | null; dues: unknown[] }>();
    for (const r of rows) {
      const s = r.student;
      const e = students.get(s.id) ?? { id: s.id, no: s.no, name: s.name, className: s.className, left: s.status !== 'ACTIVE', guardianPhone: s.guardian ? localPhone(s.guardian.phone) : null, canSms: !!s.guardian && !s.smsOptOut, duePaisa: 0, lastReminderAt: lastBy.get(s.id) ?? null, dues: [] };
      e.duePaisa += outstanding(r);
      e.dues.push({ id: r.id, month: r.month, kind: r.kind, batch: r.batch.name, feePaisa: r.feePaisa, discountPaisa: r.discountPaisa, amountPaisa: r.amountPaisa, paidPaisa: r.paidPaisa, writtenOffPaisa: r.writtenOffPaisa, duePaisa: outstanding(r), status: r.status });
      students.set(s.id, e);
    }
    const [amount, paid, off] = [sum._sum.amountPaisa ?? 0, sum._sum.paidPaisa ?? 0, sum._sum.writtenOffPaisa ?? 0];
    return { totals: { amountPaisa: amount, paidPaisa: paid, writtenOffPaisa: off, duePaisa: amount - paid - off }, students: [...students.values()].sort((a, b) => b.duePaisa - a.duePaisa || a.no - b.no) };
  }

  /** What each person collected in a day. An assistant sees only their own. */
  async cash(ctx: CentreCtx, date: string) {
    const rows = await this.db.t.payment.findMany({
      where: { centreId: ctx.centreId, createdAt: { gte: dhakaStart(date), lt: dhakaStart(addDays(date, 1)) }, ...(ctx.role === 'OWNER' ? {} : { collectedById: ctx.memberId }) },
      include: { collectedBy: { include: { user: { select: { name: true } } } }, student: { select: { name: true, no: true } } }, orderBy: { receiptNo: 'desc' },
    });
    const people = new Map<string, { memberId: string; name: string; totalPaisa: number; reversedPaisa: number; byMethod: Record<string, number> }>();
    for (const p of rows) {
      const e = people.get(p.collectedById) ?? { memberId: p.collectedById, name: p.collectedBy.user.name, totalPaisa: 0, reversedPaisa: 0, byMethod: {} };
      e.totalPaisa += p.amountPaisa;
      if (p.kind === 'REVERSAL') e.reversedPaisa -= p.amountPaisa;
      e.byMethod[p.method] = (e.byMethod[p.method] ?? 0) + p.amountPaisa;
      people.set(p.collectedById, e);
    }
    return {
      date, totalPaisa: rows.reduce((n, p) => n + p.amountPaisa, 0), people: [...people.values()].sort((a, b) => b.totalPaisa - a.totalPaisa),
      payments: rows.map((p) => ({ id: p.id, receiptNo: p.receiptNo, kind: p.kind, amountPaisa: p.amountPaisa, method: p.method, createdAt: p.createdAt, collectedBy: p.collectedBy.user.name, student: { id: p.studentId, name: p.student.name, no: p.student.no } })),
    };
  }
}
