import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { addDays, addMonths, dhakaDate, dhakaStart, localPhone, weekday } from '@batchkhata/shared';
import { Db } from '../common/db';
import { Everyone, Me, type CentreCtx } from '../common/http';
import { audit } from '../common/services';
import { clock, fromDb, thisMonth, toDb, today } from '../common/util';
import { batchScope } from '../students/students.service';
import { XLSX } from '../students/students.controller';

@Controller()
export class ReportsController {
  constructor(private readonly db: Db) {}

  @Everyone() @Get('home') async home(@Me() me: CentreCtx) {
    const { centreId } = me;
    const scope = batchScope(me);
    const month = thisMonth();
    const [sessions, batches] = await Promise.all([
      this.db.t.attendanceSession.findMany({ where: { centreId, date: toDb(today()), batch: scope }, include: { records: { where: { status: 'ABSENT' }, select: { studentId: true } } } }),
      this.db.t.batch.findMany({ where: { ...scope, archivedAt: null }, orderBy: [{ startTime: 'asc' }, { createdAt: 'asc' }], select: { id: true, name: true, days: true, isSample: true } }),
    ]);
    const base = { date: today(), month, absentToday: new Set(sessions.flatMap((s) => s.records.map((r) => r.studentId))).size, attendanceDone: sessions.length, batches: batches.length, toMark: batches.filter((b) => b.days.includes(weekday(today())) && !sessions.some((x) => x.batchId === b.id)).map((b) => ({ id: b.id, name: b.name })) };
    if (me.role === 'TEACHER') return { ...base, office: null };
    // An assistant's own takings only, the same rule as on the daily cash page.
    const mine = me.role === 'OWNER' ? {} : { collectedById: me.memberId };
    // Last month up to the same day, so the comparison is fair in the middle of a month.
    const last = addMonths(month, -1);
    const until = addDays(`${last}-01`, Number(today().slice(8)));
    const [billed, todaySum, before, recent] = await Promise.all([
      this.db.t.due.aggregate({ where: { centreId, month, kind: 'MONTHLY' }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } }),
      this.db.t.payment.aggregate({ where: { centreId, ...mine, createdAt: { gte: dhakaStart(today()) } }, _sum: { amountPaisa: true } }),
      this.db.t.payment.aggregate({ where: { centreId, createdAt: { gte: dhakaStart(`${last}-01`), lt: dhakaStart(until > `${month}-01` ? `${month}-01` : until) } }, _sum: { amountPaisa: true } }),
      this.db.t.payment.findMany({ where: { centreId, ...mine }, orderBy: [{ createdAt: 'desc' }, { receiptNo: 'desc' }], take: 6, select: { id: true, receiptNo: true, kind: true, amountPaisa: true, method: true, createdAt: true, student: { select: { name: true, no: true } } } }),
    ]);
    const [paid, dues, monthDues, newStudents, active, sample, realStudents, payments, teachers] = await Promise.all([
      this.db.t.payment.aggregate({ where: { centreId, createdAt: { gte: dhakaStart(`${month}-01`) } }, _sum: { amountPaisa: true } }),
      this.db.t.due.aggregate({ where: { centreId }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } }),
      this.db.t.due.groupBy({ by: ['studentId'], where: { centreId, status: { in: ['UNPAID', 'PARTIAL'] } }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true }, _count: true }),
      this.db.t.student.count({ where: { centreId, status: 'ACTIVE', createdAt: { gte: dhakaStart(`${month}-01`) } } }),
      this.db.t.student.count({ where: { centreId, status: 'ACTIVE' } }), this.db.t.student.count({ where: { centreId, isSample: true } }),
      this.db.t.student.count({ where: { centreId, isSample: false } }), this.db.t.payment.count({ where: { centreId, student: { isSample: false } } }),
      this.db.t.member.count({ where: { centreId, userId: { not: me.user.id } } }),
    ]);
    // Payments minus reversals, for this month and the five before it.
    const trend = await Promise.all([-5, -4, -3, -2, -1, 0].map(async (d) => {
      const m = addMonths(month, d);
      const s = await this.db.t.payment.aggregate({ where: { centreId, createdAt: { gte: dhakaStart(`${m}-01`), lt: dhakaStart(`${addMonths(m, 1)}-01`) } }, _sum: { amountPaisa: true } });
      return { month: m, collectedPaisa: s._sum.amountPaisa ?? 0 };
    }));
    const owed = (x: { _sum: { amountPaisa: number | null; paidPaisa: number | null; writtenOffPaisa: number | null } }) => (x._sum.amountPaisa ?? 0) - (x._sum.paidPaisa ?? 0) - (x._sum.writtenOffPaisa ?? 0);
    const top = monthDues.map((x) => ({ id: x.studentId, fees: x._count, duePaisa: owed(x) })).sort((a, b) => b.duePaisa - a.duePaisa).slice(0, 5);
    const names = new Map((await this.db.t.student.findMany({ where: { centreId, id: { in: top.map((x) => x.id) } }, select: { id: true, no: true, name: true } })).map((x) => [x.id, x]));
    const invited = teachers || (await this.db.t.invitation.count({ where: { centreId } }));
    return {
      ...base,
      office: {
        collectedPaisa: paid._sum.amountPaisa ?? 0, duePaisa: owed(dues), studentsDue: monthDues.length, newStudents, activeStudents: active, hasSample: sample > 0, trend,
        billedPaisa: (billed._sum.amountPaisa ?? 0) - (billed._sum.writtenOffPaisa ?? 0), billedPaidPaisa: billed._sum.paidPaisa ?? 0, todayPaisa: todaySum._sum.amountPaisa ?? 0, collectedBeforePaisa: before._sum.amountPaisa ?? 0,
        topDues: top.map((x) => ({ ...x, no: names.get(x.id)!.no, name: names.get(x.id)!.name })), recent,
        steps: { batch: batches.some((b) => !b.isSample), students: realStudents > 0, payment: payments > 0, invite: !!invited },
      },
    };
  }

  /** Everything the centre owns, in one Excel file. Works in view-only mode too. */
  @Get('export') async export(@Me() me: CentreCtx, @Res() res: Response) {
    const where = { centreId: me.centreId };
    const wb = new ExcelJS.Workbook();
    const sheet = (name: string, headers: string[], rows: unknown[][]) => {
      const ws = wb.addWorksheet(name);
      ws.addRow(headers).font = { bold: true };
      ws.addRows(rows);
      ws.views = [{ state: 'frozen', ySplit: 1 }];
      ws.columns.forEach((c, i) => { c.width = Math.max(12, headers[i]!.length + 4); });
    };
    const tk = (p: number) => p / 100; // display only
    const at = (d: Date) => `${dhakaDate(d)} ${new Date(d.getTime() + 6 * 3600_000).toISOString().slice(11, 16)}`;
    const t = this.db.t;
    const st = { select: { no: true, name: true } } as const;
    const bn = { select: { name: true } } as const;
    const who = { include: { user: { select: { name: true } } } } as const;

    const students = await t.student.findMany({ where, include: { guardian: true }, orderBy: { no: 'asc' } });
    sheet('Students', ['No', 'Name', 'Class', 'School', 'Guardian', 'Guardian phone', 'Status', 'Joined', 'No SMS'], students.map((s) => [s.no, s.name, s.className, s.school, s.guardian?.name, s.guardian && localPhone(s.guardian.phone), s.status, fromDb(s.joinedOn), s.smsOptOut ? 'yes' : '']));
    const batches = await t.batch.findMany({ where, include: { teacher: who }, orderBy: { createdAt: 'asc' } });
    sheet('Batches', ['Name', 'Subject', 'Teacher', 'Days', 'Start', 'End', 'Monthly fee', 'Archived'], batches.map((b) => [b.name, b.subject, b.teacher?.user.name, b.days.join(' '), b.startTime, b.endTime, tk(b.feePaisa), b.archivedAt && at(b.archivedAt)]));
    const enrolments = await t.enrolment.findMany({ where, include: { student: st, batch: bn }, orderBy: { createdAt: 'asc' } });
    sheet('Enrolments', ['Student no', 'Student', 'Batch', 'Start', 'End', 'Billed from', 'Discount', 'Discount reason'], enrolments.map((e) => [e.student.no, e.student.name, e.batch.name, fromDb(e.startDate), e.endDate && fromDb(e.endDate), e.billFromMonth, tk(e.discountPaisa), e.discountReason]));
    const dues = await t.due.findMany({ where, include: { student: st, batch: bn }, orderBy: [{ month: 'asc' }] });
    sheet('Dues', ['Month', 'Student no', 'Student', 'Batch', 'Type', 'Fee', 'Discount', 'Amount', 'Paid', 'Written off', 'Due', 'Status'], dues.map((d) => [d.month, d.student.no, d.student.name, d.batch.name, d.kind, tk(d.feePaisa), tk(d.discountPaisa), tk(d.amountPaisa), tk(d.paidPaisa), tk(d.writtenOffPaisa), tk(d.amountPaisa - d.paidPaisa - d.writtenOffPaisa), d.status]));
    const payments = await t.payment.findMany({ where, include: { student: st, collectedBy: who, recordedBy: who, reverses: true, reversedBy: true }, orderBy: { receiptNo: 'asc' } });
    sheet('Payments', ['Receipt', 'Time', 'Student no', 'Student', 'Type', 'Amount', 'Method', 'Transaction ID', 'Collected by', 'Entered by', 'Reverses receipt', 'Reversed by receipt', 'Note'], payments.map((p) => [p.receiptNo, at(p.createdAt), p.student.no, p.student.name, p.kind, tk(p.amountPaisa), p.method, p.trxId, p.collectedBy.user.name, p.recordedBy.user.name, p.reverses?.receiptNo, p.reversedBy?.receiptNo, p.note]));
    const attendance = await t.attendance.findMany({ where, include: { student: st, session: { include: { batch: bn } } }, orderBy: { session: { date: 'asc' } } });
    sheet('Attendance', ['Date', 'Batch', 'Student no', 'Student', 'Status'], attendance.map((a) => [fromDb(a.session.date), a.session.batch.name, a.student.no, a.student.name, a.status]));
    const marks = await t.mark.findMany({ where, include: { student: st, exam: { include: { batch: bn } } }, orderBy: { exam: { date: 'asc' } } });
    sheet('Results', ['Date', 'Exam', 'Batch', 'Full marks', 'Student no', 'Student', 'Marks'], marks.map((m) => [fromDb(m.exam.date), m.exam.name, m.exam.batch.name, m.exam.fullMarks, m.student.no, m.student.name, m.marks === null ? 'absent' : Number(m.marks)]));
    const sms = await t.smsMessage.findMany({ where, orderBy: { createdAt: 'asc' } });
    sheet('SMS', ['Time', 'Type', 'To', 'Text', 'Parts', 'Cost', 'Status', 'Test mode'], sms.map((m) => [at(m.createdAt), m.type, m.recipient && localPhone(m.recipient), m.text, m.parts, tk(m.costPaisa), m.status, m.testMode ? 'not sent' : '']));
    const ledger = await t.smsLedger.findMany({ where, orderBy: { createdAt: 'asc' } });
    sheet('SMS balance', ['Time', 'Reason', 'Amount', 'Balance after', 'Note'], ledger.map((l) => [at(l.createdAt), l.reason, tk(l.amountPaisa), tk(l.balanceAfter), l.note]));
    const logs = await t.auditLog.findMany({ where, orderBy: { createdAt: 'asc' } });
    sheet('Change log', ['Time', 'Who', 'Action', 'Old', 'New'], logs.map((l) => [at(l.createdAt), l.actorName, l.action, l.oldValue ? JSON.stringify(l.oldValue).slice(0, 32_000) : '', l.newValue ? JSON.stringify(l.newValue).slice(0, 32_000) : '']));
    await this.db.tx((tx) => audit(tx, me, { action: 'centre.export', entity: 'centre', entityId: me.centreId }));
    res.attachment(`batchkhata-${dhakaDate(clock.now())}.xlsx`).type(XLSX).send(Buffer.from(await wb.xlsx.writeBuffer()));
  }
}
