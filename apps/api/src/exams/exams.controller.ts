import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import type { z } from 'zod';
import { averageMarks, examSchema, marksSchema, previewSchema, rankMarks } from '@batchkhata/shared';
import { Db } from '../common/db';
import { Everyone, Id, Me, Office, Zod, type CentreCtx } from '../common/http';
import { audit } from '../common/services';
import { AppError, clock, fromDb, toDb } from '../common/util';
import { SmsService, targetSelect, type Outgoing } from '../sms/sms.service';
import { batchScope } from '../students/students.service';

@Controller('exams')
@Everyone()
export class ExamsController {
  constructor(private readonly db: Db, private readonly sms: SmsService) {}

  private async exam(me: CentreCtx, id: string) {
    const e = await this.db.t.exam.findFirst({ where: { id, centreId: me.centreId, batch: batchScope(me) }, include: { batch: true, marks: true } });
    if (!e) throw new AppError('NOT_FOUND');
    return e;
  }
  /** Students in the batch on the exam day, plus anyone who already has marks. */
  private roster(me: CentreCtx, e: { id: string; batchId: string; date: Date }) {
    return this.db.t.student.findMany({
      where: { centreId: me.centreId, status: { not: 'DELETED' }, OR: [{ enrolments: { some: { batchId: e.batchId, startDate: { lte: e.date }, OR: [{ endDate: null }, { endDate: { gte: e.date } }] } } }, { marks: { some: { examId: e.id } } }] },
      select: targetSelect, orderBy: { no: 'asc' },
    });
  }

  @Get() async list(@Me() me: CentreCtx) {
    const rows = await this.db.t.exam.findMany({ where: { centreId: me.centreId, batch: batchScope(me) }, include: { batch: { select: { name: true } }, _count: { select: { marks: true } } }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 200 });
    return rows.map((e) => ({ id: e.id, name: e.name, batchId: e.batchId, batch: e.batch.name, date: fromDb(e.date), fullMarks: e.fullMarks, entered: e._count.marks }));
  }
  @Post() async create(@Me() me: CentreCtx, @Body(new Zod(examSchema)) d: z.infer<typeof examSchema>) {
    if (!(await this.db.t.batch.count({ where: { id: d.batchId, ...batchScope(me), archivedAt: null } }))) throw new AppError('NOT_FOUND');
    return this.db.tx(async (tx) => {
      const e = await tx.exam.create({ data: { ...d, date: toDb(d.date), centreId: me.centreId, createdAt: clock.now() } });
      await audit(tx, me, { action: 'exam.create', entity: 'exam', entityId: e.id, new: { name: d.name, date: d.date, fullMarks: d.fullMarks } });
      return { id: e.id };
    });
  }
  @Put(':id') async update(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(examSchema.omit({ batchId: true }))) d: Omit<z.infer<typeof examSchema>, 'batchId'>) {
    const e = await this.exam(me, id);
    if (e.marks.some((m) => m.marks !== null && Number(m.marks) > d.fullMarks)) throw new AppError('VALIDATION', [{ path: 'fullMarks', message: 'below marks' }]);
    await this.db.tx(async (tx) => {
      await tx.exam.update({ where: { id, centreId: me.centreId }, data: { name: d.name, date: toDb(d.date), fullMarks: d.fullMarks } });
      await audit(tx, me, { action: 'exam.update', entity: 'exam', entityId: id, old: { name: e.name, date: fromDb(e.date), fullMarks: e.fullMarks }, new: d });
    });
    return { ok: true };
  }
  @Office() @Delete(':id') async remove(@Me() me: CentreCtx, @Param('id', Id) id: string) {
    const e = await this.exam(me, id);
    await this.db.tx(async (tx) => {
      await tx.exam.delete({ where: { id, centreId: me.centreId } });
      await audit(tx, me, { action: 'exam.delete', entity: 'exam', entityId: id, old: { name: e.name, marks: e.marks.length } });
    });
    return { ok: true };
  }

  private async results(me: CentreCtx, id: string) {
    const e = await this.exam(me, id);
    const students = await this.roster(me, e);
    const by = new Map(e.marks.map((m) => [m.studentId, m.marks === null ? null : Number(m.marks)]));
    const rows = rankMarks(students.map((s) => ({ s, entered: by.has(s.id), marks: by.get(s.id) ?? null })));
    return { e, rows };
  }
  @Get(':id') async get(@Me() me: CentreCtx, @Param('id', Id) id: string) {
    const { e, rows } = await this.results(me, id);
    const marks = rows.flatMap((r) => (r.marks === null ? [] : [r.marks]));
    return {
      id: e.id, name: e.name, batchId: e.batchId, batch: e.batch.name, subject: e.batch.subject, date: fromDb(e.date), fullMarks: e.fullMarks, centre: me.centre.name,
      average: averageMarks(rows), highest: marks.length ? Math.max(...marks) : null, absent: rows.filter((r) => r.entered && r.marks === null).length,
      students: rows.map((r) => ({ id: r.s.id, no: r.s.no, name: r.s.name, entered: r.entered, marks: r.marks, rank: r.rank })),
    };
  }
  @Put(':id/marks') async marks(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(marksSchema)) d: z.infer<typeof marksSchema>) {
    const e = await this.exam(me, id);
    const allowed = new Set((await this.roster(me, e)).map((s) => s.id));
    const bad = d.marks.filter((m) => !allowed.has(m.studentId) || (m.marks !== null && m.marks > e.fullMarks));
    const cleared = e.marks.filter((m) => d.clear.includes(m.studentId) && !d.marks.some((x) => x.studentId === m.studentId));
    if (bad.length) throw new AppError('VALIDATION', bad.map((b) => ({ path: b.studentId, message: 'marks' })));
    await this.db.tx(async (tx) => {
      const changes: { studentId: string; old: number | null | undefined; new: number | null; cleared?: true }[] = [];
      // A result still waiting with the old mark must not go out.
      const stop = (m: { studentId: string; marks: unknown }) => (m.marks === null ? null : this.sms.withdraw(tx, me.centreId, { dedupeKey: `result:${id}:${m.studentId}:${Number(m.marks)}` }));
      for (const m of d.marks) {
        const old = e.marks.find((x) => x.studentId === m.studentId);
        const was = old && (old.marks === null ? null : Number(old.marks));
        if (old && was === m.marks) continue;
        changes.push({ studentId: m.studentId, old: was, new: m.marks });
        if (old) await stop(old);
        await tx.mark.upsert({ where: { examId_studentId: { examId: id, studentId: m.studentId }, centreId: me.centreId }, create: { centreId: me.centreId, examId: id, studentId: m.studentId, marks: m.marks }, update: { marks: m.marks } });
      }
      for (const m of cleared) {
        changes.push({ studentId: m.studentId, old: m.marks === null ? null : Number(m.marks), new: null, cleared: true });
        await stop(m);
        await tx.mark.deleteMany({ where: { centreId: me.centreId, examId: id, studentId: m.studentId } });
      }
      if (changes.length) await audit(tx, me, { action: 'exam.marks', entity: 'exam', entityId: id, old: changes.map((c) => ({ studentId: c.studentId, marks: c.old ?? null })), new: changes.map((c) => ({ studentId: c.studentId, marks: c.new, ...(c.cleared ? { cleared: true } : {}) })) });
    });
    return this.get(me, id);
  }
  /** Each guardian gets one message, about their own child only. */
  @Office() @Post(':id/send') @HttpCode(200) async send(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(previewSchema)) d: z.infer<typeof previewSchema>) {
    const { e, rows } = await this.results(me, id);
    const out: Outgoing[] = [];
    const ready = rows.filter((r) => r.marks !== null);
    for (const { s, marks, rank } of ready) {
      if (s.smsOptOut || !s.guardian) continue;
      const n = (x: number) => this.sms.num(me.centre, x);
      const text = await this.sms.render(me.centre, 'RESULT', { student: this.sms.studentName(me.centre, s), exam: e.name, marks: n(marks!), full: n(e.fullMarks), rank: n(rank!) });
      // The mark is part of the key: a corrected mark can be sent again, the same one cannot.
      out.push({ studentId: s.id, type: 'RESULT', to: s.guardian.phone, text, key: `result:${id}:${s.id}:${marks}`, isSample: s.isSample });
    }
    return this.sms.send(me, out, rows.length - out.length, d.preview);
  }
}
