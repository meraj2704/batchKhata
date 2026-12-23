import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { addDays, attendanceSchema, monthEnd, SMS_PRICE_PAISA, smsDate, weekday, zDate, zId, zMonth, type Lang } from '@batchkhata/shared';
import { Db, type Tx } from '../common/db';
import { Everyone, Id, Me, Zod, type CentreCtx } from '../common/http';
import { audit } from '../common/services';
import { AppError, clock, fromDb, toDb, today } from '../common/util';
import { SmsService, targetSelect, type Outgoing } from '../sms/sms.service';
import { batchScope } from '../students/students.service';

const dateQuery = z.object({ date: zDate.optional() });
const reportQuery = z.object({ batchId: zId, month: zMonth });
/** Late sync is fine for a week. */
const MAX_DAYS_BACK = 7;

@Controller('attendance')
@Everyone()
export class AttendanceController {
  constructor(private readonly db: Db, private readonly sms: SmsService) {}

  private async batch(db: Tx, me: CentreCtx, id: string) {
    const b = await db.batch.findFirst({ where: { id, ...batchScope(me) } });
    if (!b) throw new AppError('NOT_FOUND');
    return b;
  }
  private roster(db: Tx, centreId: string, batchId: string, date: string) {
    const d = toDb(date);
    return db.student.findMany({
      where: { centreId, status: { not: 'DELETED' }, enrolments: { some: { batchId, startDate: { lte: d }, OR: [{ endDate: null }, { endDate: { gte: d } }] } } }, select: targetSelect, orderBy: { no: 'asc' },
    });
  }

  /** Everything a phone needs to take attendance offline: batches, students and today's state. */
  @Get('day') async day(@Me() me: CentreCtx, @Query(new Zod(dateQuery)) q: z.infer<typeof dateQuery>) {
    const date = q.date ?? today();
    const batches = await this.db.t.batch.findMany({ where: { ...batchScope(me), archivedAt: null }, orderBy: [{ startTime: 'asc' }, { createdAt: 'asc' }] });
    const sessions = await this.db.t.attendanceSession.findMany({ where: { centreId: me.centreId, date: toDb(date), batchId: { in: batches.map((b) => b.id) } }, include: { records: true } });
    const names = new Map((await this.db.root.user.findMany({ where: { id: { in: sessions.map((s) => s.confirmedBy) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    return {
      date, smsOn: me.centre.autoAbsenceSms && date >= addDays(today(), -1), pricePaisa: SMS_PRICE_PAISA,
      batches: await Promise.all(batches.map(async (b) => {
        const s = sessions.find((x) => x.batchId === b.id);
        const students = await this.roster(this.db.t, me.centreId, b.id, date);
        return {
          id: b.id, name: b.name, subject: b.subject, startTime: b.startTime, scheduled: b.days.includes(weekday(date)), students: students.map((x) => ({ id: x.id, no: x.no, name: x.name })),
          session: s ? { confirmedAt: s.confirmedAt, confirmedBy: names.get(s.confirmedBy) ?? '', absentIds: s.records.filter((r) => r.status === 'ABSENT').map((r) => r.studentId) } : null,
        };
      })),
    };
  }

  /** Confirms the list. Safe to send twice: one guardian gets one SMS for one class. */
  @Put(':batchId/:date') async confirm(@Me() me: CentreCtx, @Param('batchId', Id) batchId: string, @Param('date', new Zod(zDate)) date: string, @Body(new Zod(attendanceSchema)) d: z.infer<typeof attendanceSchema>) {
    const { centreId } = me;
    if (date > today() || date < addDays(today(), -MAX_DAYS_BACK)) throw new AppError('VALIDATION', [{ path: 'date', message: 'range' }]);
    const now = clock.now();
    const markedAt = new Date(Math.min(Date.parse(d.markedAt), now.getTime()));
    const r = await this.db.tx(async (tx) => {
      const batch = await this.batch(tx, me, batchId);
      await tx.$queryRaw`SELECT id FROM batches WHERE id = ${batchId}::uuid FOR UPDATE`;
      const key = { batchId_date: { batchId, date: toDb(date) } };
      const old = await tx.attendanceSession.findUnique({ where: { ...key, centreId }, include: { records: true } });
      if (old && markedAt < old.markedAt && !d.force) throw new AppError('STALE', { confirmedAt: old.confirmedAt });
      const students = await this.roster(tx, centreId, batchId, date);
      const absent = new Set(d.absentIds);
      const session = await tx.attendanceSession.upsert({ where: { ...key, centreId }, create: { centreId, batchId, date: toDb(date), markedAt, confirmedAt: now, confirmedBy: me.user.id }, update: { markedAt: d.force ? now : markedAt, confirmedAt: now, confirmedBy: me.user.id } });
      await tx.attendance.deleteMany({ where: { centreId, sessionId: session.id } });
      await tx.attendance.createMany({ data: students.map((s) => ({ centreId, sessionId: session.id, studentId: s.id, status: absent.has(s.id) ? 'ABSENT' as const : 'PRESENT' as const })) });
      const list = students.filter((s) => absent.has(s.id));
      const smsKey = (id: string) => `absence:${session.id}:${id}`;
      const back = (old?.records ?? []).filter((x) => x.status === 'ABSENT' && !absent.has(x.studentId)).map((x) => smsKey(x.studentId));
      if (back.length) await this.sms.cancel(tx, centreId, { dedupeKey: { in: back } });
      let sms = { queued: 0, noBalance: 0, skipped: 0, ids: [] as string[] };
      if (me.centre.autoAbsenceSms && date >= addDays(today(), -1)) {
        const out: Outgoing[] = [];
        for (const s of list) {
          if (s.smsOptOut || !s.guardian) continue;
          const text = await this.sms.render(me.centre, 'ABSENCE', { student: this.sms.studentName(me.centre, s), date: smsDate(date, me.centre.smsLang as Lang), batch: batch.name });
          out.push({ studentId: s.id, type: 'ABSENCE', to: s.guardian.phone, text, key: smsKey(s.id), isSample: s.isSample });
        }
        const revived = await this.sms.revive(tx, centreId, out.map((o) => o.key));
        sms = await this.sms.enqueue(tx, centreId, out, { userId: me.user.id });
        sms.ids.push(...revived);
      }
      await audit(tx, me, { action: 'attendance.confirm', entity: 'attendance', entityId: session.id, old: old ? { absent: old.records.filter((x) => x.status === 'ABSENT').length } : undefined, new: { batch: batch.name, date, absent: list.length, total: students.length } });
      return { total: students.length, absent: list.length, sms };
    });
    this.sms.kick(r.sms.ids);
    return { total: r.total, absent: r.absent, smsQueued: r.sms.queued, smsNoBalance: r.sms.noBalance };
  }

  @Get('report') async report(@Me() me: CentreCtx, @Query(new Zod(reportQuery)) q: z.infer<typeof reportQuery>) {
    await this.batch(this.db.t, me, q.batchId);
    const sessions = await this.db.t.attendanceSession.findMany({ where: { centreId: me.centreId, batchId: q.batchId, date: { gte: toDb(`${q.month}-01`), lte: toDb(monthEnd(q.month)) } }, include: { records: { include: { student: { select: { name: true, no: true } } } } }, orderBy: { date: 'asc' } });
    const by = new Map<string, { id: string; no: number; name: string | null; present: number; absent: number }>();
    for (const r of sessions.flatMap((s) => s.records)) {
      const e = by.get(r.studentId) ?? { id: r.studentId, no: r.student.no, name: r.student.name, present: 0, absent: 0 };
      if (r.status === 'ABSENT') e.absent++; else e.present++;
      by.set(r.studentId, e);
    }
    return { classes: sessions.map((s) => fromDb(s.date)), students: [...by.values()].sort((a, b) => b.absent - a.absent || a.no - b.no) };
  }
}
