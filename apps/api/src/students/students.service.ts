import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { accessState, addDays, addMonths, localPhone, monthOf, PLANS, type createStudentSchema, type enrolSchema, type moveSchema, type updateStudentSchema } from '@batchkhata/shared';
import { Prisma } from '../generated/prisma/client';
import { allowPurge, Db, type Tx } from '../common/db';
import type { CentreCtx } from '../common/http';
import { audit } from '../common/services';
import { AppError, clock, fromDb, thisMonth, toDb, today } from '../common/util';
import { FeesService } from '../fees/fees.service';
import { SmsService } from '../sms/sms.service';

/** Teachers reach only their own batches. */
export const batchScope = (ctx: CentreCtx) => ({ centreId: ctx.centreId, ...(ctx.role === 'TEACHER' ? { teacherId: ctx.memberId } : {}) });
/** During the trial there is no plan to outgrow yet, so the biggest limit applies. */
export const studentLimit = (ctx: Pick<CentreCtx, 'centre'>) => (accessState(ctx.centre, clock.now()).state === 'TRIAL' ? PLANS.PLUS.limit : PLANS[ctx.centre.plan].limit);

type NewStudent = Omit<z.infer<typeof createStudentSchema>, 'enrolment'>;
type NewEnrolment = z.infer<typeof enrolSchema>;

@Injectable()
export class StudentsService {
  constructor(private readonly db: Db, private readonly fees: FeesService, private readonly sms: SmsService) {}

  /** Locks the centre and makes sure one more active student fits the plan. */
  async room(tx: Tx, ctx: CentreCtx, extra = 1) {
    await tx.$queryRaw`SELECT id FROM centres WHERE id = ${ctx.centreId}::uuid FOR UPDATE`;
    const active = await tx.student.count({ where: { centreId: ctx.centreId, status: 'ACTIVE' } });
    if (active + extra > studentLimit(ctx)) throw new AppError('PLAN_LIMIT', { limit: studentLimit(ctx), active });
  }
  private async guardian(tx: Tx, centreId: string, phone: string, name: string | null | undefined) {
    const found = await tx.guardian.findFirst({ where: { centreId, phone, name: name ?? null } });
    return (found ?? (await tx.guardian.create({ data: { centreId, phone, name } }))).id;
  }
  private dropOrphanGuardians(tx: Tx, centreId: string) { return tx.guardian.deleteMany({ where: { centreId, students: { none: {} } } }); }

  async insert(tx: Tx, ctx: CentreCtx, d: NewStudent, joinedOn: string, isSample = false) {
    const { studentSeq } = await tx.centre.update({ where: { id: ctx.centreId }, data: { studentSeq: { increment: 1 } }, select: { studentSeq: true } });
    const s = await tx.student.create({
      data: { centreId: ctx.centreId, no: studentSeq, name: d.name, className: d.className, school: d.school, guardianId: await this.guardian(tx, ctx.centreId, d.guardianPhone, d.guardianName), smsOptOut: d.smsOptOut, joinedOn: toDb(joinedOn), isSample, createdAt: clock.now() },
    });
    await audit(tx, ctx, { action: 'student.create', entity: 'student', entityId: s.id, studentId: s.id, new: { no: s.no, name: s.name } });
    return s;
  }
  async create(ctx: CentreCtx, d: z.infer<typeof createStudentSchema>) {
    const id = await this.db.tx(async (tx) => {
      await this.room(tx, ctx);
      const s = await this.insert(tx, ctx, d, d.enrolment?.startDate ?? today());
      if (d.enrolment) await this.enrolIn(tx, ctx, s.id, d.enrolment);
      return s.id;
    });
    return { id };
  }

  /** Billing starts in the joining month (full month), but never before this month unless asked. */
  async enrolIn(tx: Tx, ctx: CentreCtx, studentId: string, e: NewEnrolment, generate = true) {
    const { centreId } = ctx;
    if (e.discountPaisa && ctx.role !== 'OWNER') throw new AppError('FORBIDDEN');
    const batch = await tx.batch.findFirst({ where: { id: e.batchId, centreId, archivedAt: null } });
    if (!batch) throw new AppError('NOT_FOUND');
    if (await tx.enrolment.count({ where: { centreId, studentId, batchId: e.batchId, endDate: null } })) throw new AppError('ALREADY_ENROLLED');
    const joined = monthOf(e.startDate);
    const now = thisMonth();
    const from = e.billFromMonth ?? (joined > now ? joined : now);
    if (from < joined || from < addMonths(now, -24) || from > addMonths(now, 12)) throw new AppError('VALIDATION', [{ path: 'billFromMonth', message: 'range' }]);
    const row = await tx.enrolment.create({
      data: { centreId, studentId, batchId: e.batchId, startDate: toDb(e.startDate), billFromMonth: from, discountPaisa: e.discountPaisa, discountReason: e.discountPaisa ? e.discountReason : null, createdAt: clock.now() },
    });
    if (e.openingDuePaisa) {
      await tx.due.create({ data: { centreId, enrolmentId: row.id, studentId, batchId: e.batchId, month: addMonths(from, -1), kind: 'OPENING', feePaisa: e.openingDuePaisa, amountPaisa: e.openingDuePaisa, createdAt: clock.now() } });
    }
    await audit(tx, ctx, { action: 'enrolment.create', entity: 'enrolment', entityId: row.id, studentId, new: { batch: batch.name, startDate: e.startDate, billFromMonth: from, discountPaisa: e.discountPaisa, discountReason: e.discountReason, openingDuePaisa: e.openingDuePaisa } });
    if (generate) {
      for (let m = from; m <= now; m = addMonths(m, 1)) await this.fees.generateIn(tx, centreId, m, ctx, row.id);
      await this.fees.applyAdvance(tx, centreId, studentId);
    }
    return row;
  }
  async enrol(ctx: CentreCtx, studentId: string, e: NewEnrolment) {
    await this.db.tx(async (tx) => {
      await this.fees.lockStudent(tx, ctx.centreId, studentId);
      const s = await tx.student.findFirstOrThrow({ where: { id: studentId, centreId: ctx.centreId } });
      if (s.status === 'DELETED') throw new AppError('NOT_FOUND');
      if (s.status === 'LEFT') {
        await this.room(tx, ctx);
        await tx.student.update({ where: { id: studentId, centreId: ctx.centreId }, data: { status: 'ACTIVE' } });
      }
      await this.enrolIn(tx, ctx, studentId, e);
    });
    return { ok: true };
  }

  private async openEnrolment(tx: Tx, ctx: CentreCtx, id: string) {
    const found = await tx.enrolment.findFirst({ where: { id, centreId: ctx.centreId } });
    if (!found) throw new AppError('NOT_FOUND');
    await this.fees.lockStudent(tx, ctx.centreId, found.studentId);
    const e = await tx.enrolment.findFirst({ where: { id, centreId: ctx.centreId, endDate: null }, include: { batch: true } });
    if (!e) throw new AppError('NOT_FOUND');
    return e;
  }
  private checkEnd(start: Date, date: string) {
    if (date > today() || date < fromDb(start)) throw new AppError('VALIDATION', [{ path: 'date', message: 'range' }]);
  }
  /** New dues stop. Old dues stay. History is kept. */
  async leave(ctx: CentreCtx, id: string, endDate: string, reason: string | null | undefined) {
    await this.db.tx(async (tx) => {
      const e = await this.openEnrolment(tx, ctx, id);
      this.checkEnd(e.startDate, endDate);
      await tx.enrolment.update({ where: { id, centreId: ctx.centreId }, data: { endDate: toDb(endDate), endReason: reason } });
      const open = await tx.enrolment.count({ where: { centreId: ctx.centreId, studentId: e.studentId, endDate: null } });
      if (!open) await tx.student.update({ where: { id: e.studentId, centreId: ctx.centreId }, data: { status: 'LEFT' } });
      await audit(tx, ctx, { action: 'enrolment.leave', entity: 'enrolment', entityId: id, studentId: e.studentId, old: { batch: e.batch.name }, new: { endDate, reason } });
    });
    return { ok: true };
  }
  /** For a student who is in no batch. Anyone in a batch leaves through the batch. */
  async markLeft(ctx: CentreCtx, id: string) {
    await this.db.tx(async (tx) => {
      await this.fees.lockStudent(tx, ctx.centreId, id);
      const s = await tx.student.findFirstOrThrow({ where: { id, centreId: ctx.centreId } });
      if (s.status !== 'ACTIVE') throw new AppError('NOT_FOUND');
      if (await tx.enrolment.count({ where: { centreId: ctx.centreId, studentId: id, endDate: null } })) throw new AppError('ALREADY_ENROLLED');
      await tx.student.update({ where: { id, centreId: ctx.centreId }, data: { status: 'LEFT' } });
      await audit(tx, ctx, { action: 'student.leave', entity: 'student', entityId: id, studentId: id });
    });
    return { ok: true };
  }
  async move(ctx: CentreCtx, id: string, d: z.infer<typeof moveSchema>) {
    await this.db.tx(async (tx) => {
      const e = await this.openEnrolment(tx, ctx, id);
      this.checkEnd(e.startDate, d.date);
      if (d.batchId === e.batchId) throw new AppError('ALREADY_ENROLLED');
      const lastDay = addDays(d.date, -1);
      await tx.enrolment.update({ where: { id, centreId: ctx.centreId }, data: { endDate: toDb(lastDay < fromDb(e.startDate) ? fromDb(e.startDate) : lastDay), endReason: 'moved' } });
      await audit(tx, ctx, { action: 'enrolment.move', entity: 'enrolment', entityId: id, studentId: e.studentId, old: { batch: e.batch.name }, new: { date: d.date, billFrom: d.billFrom } });
      const month = monthOf(d.date);
      await this.fees.clearAfter(tx, ctx, id, month);
      // The discount belongs to the student, so it moves too. The owner granted it, whoever makes the move.
      await this.enrolIn(tx, { ...ctx, role: 'OWNER' }, e.studentId, { batchId: d.batchId, startDate: d.date, billFromMonth: d.billFrom === 'THIS_MONTH' ? month : addMonths(month, 1), discountPaisa: e.discountPaisa, discountReason: e.discountReason, openingDuePaisa: 0 });
      await this.sms.refreshReminders(tx, ctx.centreId, e.studentId);
    });
    return { ok: true };
  }
  /** Affects dues created from now on. */
  async discount(ctx: CentreCtx, id: string, discountPaisa: number, discountReason: string | null | undefined) {
    await this.db.tx(async (tx) => {
      const e = await this.openEnrolment(tx, ctx, id);
      await tx.enrolment.update({ where: { id, centreId: ctx.centreId }, data: { discountPaisa, discountReason: discountPaisa ? discountReason : null } });
      await audit(tx, ctx, { action: 'enrolment.discount', entity: 'enrolment', entityId: id, studentId: e.studentId, old: { discountPaisa: e.discountPaisa, discountReason: e.discountReason }, new: { discountPaisa, discountReason } });
    });
    return { ok: true };
  }

  async update(ctx: CentreCtx, id: string, d: z.infer<typeof updateStudentSchema>) {
    await this.db.tx(async (tx) => {
      await this.fees.lockStudent(tx, ctx.centreId, id);
      const old = await tx.student.findFirstOrThrow({ where: { id, centreId: ctx.centreId }, include: { guardian: true } });
      if (old.status === 'DELETED') throw new AppError('NOT_FOUND');
      const guardianId = await this.guardian(tx, ctx.centreId, d.guardianPhone, d.guardianName);
      await tx.student.update({ where: { id, centreId: ctx.centreId }, data: { name: d.name, className: d.className, school: d.school, smsOptOut: d.smsOptOut, guardianId } });
      await this.dropOrphanGuardians(tx, ctx.centreId);
      const pick = { name: old.name, className: old.className, school: old.school, guardianName: old.guardian?.name, guardianPhone: old.guardian?.phone, smsOptOut: old.smsOptOut };
      await audit(tx, ctx, { action: 'student.update', entity: 'student', entityId: id, studentId: id, old: pick, new: d });
    });
    return { ok: true };
  }

  /** Removes everything personal. Dues and payments stay, tied only to the student number. */
  async erase(ctx: CentreCtx, id: string) {
    const { centreId } = ctx;
    await this.db.tx(async (tx) => {
      await this.fees.lockStudent(tx, centreId, id);
      const s = await tx.student.findFirstOrThrow({ where: { id, centreId }, include: { guardian: { include: { students: { select: { id: true } } } } } });
      if (s.status === 'DELETED') throw new AppError('NOT_FOUND');
      await allowPurge(tx);
      await this.sms.cancel(tx, centreId, { studentId: id });
      const own = s.guardian && s.guardian.students.length === 1 ? s.guardian.phone : null;
      const shared = own ? await tx.guardian.count({ where: { centreId, phone: own, id: { not: s.guardianId! } } }) : 1;
      if (own && !shared) await this.sms.cancel(tx, centreId, { recipient: own });
      await tx.$executeRaw`UPDATE sms_messages SET recipient = '', text = '', "dedupeKey" = 'erased:' || id WHERE "centreId" = ${centreId}::uuid AND ("studentId" = ${id}::uuid OR (recipient = ${own ?? ''} AND ${!shared}))`;
      await tx.attendance.deleteMany({ where: { centreId, studentId: id } });
      await tx.mark.deleteMany({ where: { centreId, studentId: id } });
      await tx.enrolment.updateMany({ where: { centreId, studentId: id, endDate: null }, data: { endDate: toDb(today()) } });
      await tx.enrolment.updateMany({ where: { centreId, studentId: id }, data: { endReason: null } });
      await tx.enrolment.updateMany({ where: { centreId, studentId: id, discountPaisa: { gt: 0 } }, data: { discountReason: '-' } });
      await tx.payment.updateMany({ where: { centreId, studentId: id }, data: { note: null } });
      await tx.auditLog.updateMany({ where: { centreId, studentId: id, entity: { in: ['student', 'enrolment'] } }, data: { oldValue: Prisma.DbNull, newValue: Prisma.DbNull } });
      await tx.student.update({ where: { id, centreId }, data: { name: null, className: null, school: null, guardianId: null, smsOptOut: true, status: 'DELETED' } });
      await this.dropOrphanGuardians(tx, centreId);
      await audit(tx, ctx, { action: 'student.erase', entity: 'student', entityId: id, new: { no: s.no } });
    });
    return { ok: true };
  }

  async list(ctx: CentreCtx, q: { q?: string; batchId?: string; status: 'ACTIVE' | 'LEFT' }) {
    const teacher = ctx.role === 'TEACHER';
    const enrolled = { endDate: null, ...(q.batchId ? { batchId: q.batchId } : {}), batch: batchScope(ctx) };
    const digits = q.q?.replace(/\D/g, '');
    const rows = await this.db.t.student.findMany({
      where: {
        centreId: ctx.centreId, status: q.status, ...(teacher || q.batchId ? { enrolments: { some: enrolled } } : {}),
        ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' as const } }, ...(digits ? [{ no: Number(digits.slice(0, 9)) }, ...(teacher ? [] : [{ guardian: { phone: { contains: digits.replace(/^0/, '') } } }])] : [])] } : {}),
      },
      include: { guardian: true, enrolments: { where: { endDate: null, batch: batchScope(ctx) }, include: { batch: { select: { id: true, name: true } } } } }, orderBy: { no: 'asc' }, take: 1000,
    });
    const due = teacher ? [] : await this.db.t.due.groupBy({ by: ['studentId'], where: { centreId: ctx.centreId, studentId: { in: rows.map((r) => r.id) }, status: { in: ['UNPAID', 'PARTIAL'] } }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } });
    const by = new Map(due.map((d) => [d.studentId, (d._sum.amountPaisa ?? 0) - (d._sum.paidPaisa ?? 0) - (d._sum.writtenOffPaisa ?? 0)]));
    return rows.map((s) => ({
      id: s.id, no: s.no, name: s.name, className: s.className, isSample: s.isSample, batches: s.enrolments.map((e) => e.batch),
      ...(teacher ? {} : { guardianPhone: s.guardian ? localPhone(s.guardian.phone) : null, duePaisa: by.get(s.id) ?? 0 }),
    }));
  }

  async detail(ctx: CentreCtx, id: string) {
    const teacher = ctx.role === 'TEACHER';
    const batch = batchScope(ctx);
    const s = await this.db.t.student.findFirst({
      where: { id, centreId: ctx.centreId, ...(teacher ? { enrolments: { some: { endDate: null, batch } } } : {}) },
      include: {
        guardian: true, enrolments: { where: { batch }, include: { batch: true }, orderBy: { startDate: 'desc' } },
        attendance: { where: { status: 'ABSENT', session: { batch } }, include: { session: { include: { batch: { select: { name: true } } } } }, orderBy: { session: { date: 'desc' } }, take: 10 },
        marks: { where: { exam: { batch } }, include: { exam: true }, orderBy: { exam: { date: 'desc' } }, take: 50 },
      },
    });
    if (!s) throw new AppError('NOT_FOUND');
    const count = (status?: 'ABSENT') => this.db.t.attendance.count({ where: { centreId: ctx.centreId, studentId: id, status, session: { batch } } });
    const [total, absent] = await Promise.all([count(), count('ABSENT')]);
    const base = {
      id: s.id, no: s.no, name: s.name, className: s.className, school: s.school, status: s.status, isSample: s.isSample, joinedOn: fromDb(s.joinedOn),
      attendance: { total, absent, recentAbsences: s.attendance.map((a) => ({ date: fromDb(a.session.date), batch: a.session.batch.name })) },
      results: s.marks.map((m) => ({ examId: m.examId, exam: m.exam.name, date: fromDb(m.exam.date), marks: m.marks === null ? null : Number(m.marks), fullMarks: m.exam.fullMarks })),
      enrolments: s.enrolments.map((e) => ({
        id: e.id, batchId: e.batchId, batch: e.batch.name, startDate: fromDb(e.startDate), endDate: e.endDate && fromDb(e.endDate),
        ...(teacher ? {} : { feePaisa: e.batch.feePaisa, discountPaisa: e.discountPaisa, discountReason: e.discountReason, billFromMonth: e.billFromMonth }),
      })),
    };
    if (teacher) return base;
    const [balance, dues, payments] = await Promise.all([
      this.fees.balance(this.db.t, ctx.centreId, id), this.fees.dues(ctx, { studentId: id, show: 'all' }),
      this.db.t.payment.findMany({ where: { centreId: ctx.centreId, studentId: id }, include: { reversedBy: { select: { id: true } }, collectedBy: { include: { user: { select: { name: true } } } } }, orderBy: { receiptNo: 'desc' } }),
    ]);
    return {
      ...base, guardianName: s.guardian?.name ?? null, guardianPhone: s.guardian ? localPhone(s.guardian.phone) : null, smsOptOut: s.smsOptOut, ...balance,
      dues: (dues.students[0]?.dues ?? []) as DueRow[],
      payments: payments.map((p) => ({ id: p.id, receiptNo: p.receiptNo, kind: p.kind, amountPaisa: p.amountPaisa, method: p.method, createdAt: p.createdAt, collectedBy: p.collectedBy.user.name, reversed: !!p.reversedBy })),
    };
  }
}
export interface DueRow { id: string; month: string; kind: 'MONTHLY' | 'OPENING'; batch: string; feePaisa: number; discountPaisa: number; amountPaisa: number; paidPaisa: number; writtenOffPaisa: number; duePaisa: number; status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'WRITTEN_OFF' }
