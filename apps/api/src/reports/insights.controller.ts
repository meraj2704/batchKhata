import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import * as s from '@batchkhata/shared';
import { Db } from '../common/db';
import { Me, Zod, type CentreCtx } from '../common/http';
import { tableFile, type Cell, type Col, type Table } from '../common/sheet';
import { fromDb, sqlTime, thisMonth, toDb, today } from '../common/util';
import { XLSX } from '../students/students.controller';

export const REPORTS = ['collection', 'dues', 'batches', 'attendance', 'students'] as const;
const insightsQuery = z.object({ months: z.enum(['3', '6', '12']).default('6') });
const reportQuery = z.object({ kind: z.enum(REPORTS).default('collection'), from: s.zDate.optional(), to: s.zDate.optional(), lang: z.enum(['bn', 'en']).default('bn') })
  .transform((q) => ({ ...q, from: q.from ?? `${thisMonth()}-01`, to: q.to ?? today() })).refine((q) => q.from <= q.to && s.addDays(q.from, 1100) >= q.to);
type Report = z.infer<typeof reportQuery>;
type ByMonth<T> = ({ m: string } & T)[];

/** No marks here: owner only. */
@Controller()
export class CentreInsightsController {
  constructor(private readonly db: Db) {}

  /** How the centre is doing over the last months: fees, attendance, students. Raw SQL is not checked by the tenant guard, so every query names the centre itself. */
  @Get('insights') async insights(@Me() me: CentreCtx, @Query(new Zod(insightsQuery)) q: z.infer<typeof insightsQuery>) {
    const { centreId } = me, n = Number(q.months);
    const months = Array.from({ length: n }, (_, k) => s.addMonths(thisMonth(), k - n + 1));
    const first = `${months[0]}-01`, from = sqlTime(s.dhakaStart(first)), createdAt = { gte: s.dhakaStart(first) };
    const [fees, cash, classes, joined, left, methods, people, open, batches, batchFees, batchDue, batchClasses, active] = await Promise.all([
      this.db.t.due.groupBy({ by: ['month'], where: { centreId, kind: 'MONTHLY', month: { gte: months[0] } }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } }),
      this.db.root.$queryRaw<ByMonth<{ n: number }>>`SELECT to_char("createdAt" + interval '6 hours', 'YYYY-MM') AS m, SUM("amountPaisa")::float8 AS n FROM payments WHERE "centreId" = ${centreId}::uuid AND "createdAt" >= ${from}::timestamp GROUP BY 1`,
      this.db.root.$queryRaw<ByMonth<{ total: number; absent: number }>>`SELECT to_char(x.date, 'YYYY-MM') AS m, COUNT(*)::int AS total, (COUNT(*) FILTER (WHERE a.status = 'ABSENT'))::int AS absent FROM attendance a JOIN attendance_sessions x ON x.id = a."sessionId" WHERE x."centreId" = ${centreId}::uuid AND a."centreId" = ${centreId}::uuid AND x.date >= ${first}::date GROUP BY 1`,
      this.db.root.$queryRaw<ByMonth<{ n: number }>>`SELECT to_char("joinedOn", 'YYYY-MM') AS m, COUNT(*)::int AS n FROM students WHERE "centreId" = ${centreId}::uuid AND "joinedOn" >= ${first}::date GROUP BY 1`,
      this.db.root.$queryRaw<ByMonth<{ n: number }>>`SELECT to_char(e.last, 'YYYY-MM') AS m, COUNT(*)::int AS n FROM students st JOIN (SELECT "studentId", MAX("endDate") AS last FROM enrolments WHERE "centreId" = ${centreId}::uuid GROUP BY 1) e ON e."studentId" = st.id WHERE st."centreId" = ${centreId}::uuid AND st.status <> 'ACTIVE' AND e.last >= ${first}::date GROUP BY 1`,
      this.db.t.payment.groupBy({ by: ['method'], where: { centreId, createdAt }, _sum: { amountPaisa: true } }),
      this.db.t.payment.groupBy({ by: ['collectedById'], where: { centreId, createdAt }, _sum: { amountPaisa: true } }),
      this.db.t.due.findMany({ where: { centreId, status: { in: ['UNPAID', 'PARTIAL'] } }, select: { studentId: true, month: true, amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } }),
      this.db.t.batch.findMany({ where: { centreId, archivedAt: null }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, _count: { select: { enrolments: { where: { endDate: null } } } } } }),
      this.db.t.due.groupBy({ by: ['batchId'], where: { centreId, kind: 'MONTHLY', month: { gte: months[0] } }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } }),
      this.db.t.due.groupBy({ by: ['batchId'], where: { centreId, status: { in: ['UNPAID', 'PARTIAL'] } }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } }),
      this.db.root.$queryRaw<{ id: string; total: number; absent: number }[]>`SELECT x."batchId" AS id, COUNT(*)::int AS total, (COUNT(*) FILTER (WHERE a.status = 'ABSENT'))::int AS absent FROM attendance a JOIN attendance_sessions x ON x.id = a."sessionId" WHERE x."centreId" = ${centreId}::uuid AND a."centreId" = ${centreId}::uuid AND x.date >= ${first}::date GROUP BY 1`,
      this.db.t.student.count({ where: { centreId, status: 'ACTIVE' } }),
    ]);
    const names = new Map((await this.db.t.member.findMany({ where: { centreId }, include: { user: { select: { name: true } } } })).map((m) => [m.id, m.user.name]));
    const fee = new Map(fees.map((x) => [x.month, x._sum])), money = new Map(cash.map((x) => [x.m, x.n])), cls = new Map(classes.map((x) => [x.m, x])), inn = new Map(joined.map((x) => [x.m, x.n])), out = new Map(left.map((x) => [x.m, x.n]));
    /** What was really expected: a written-off fee is no longer asked for. */
    const net = (x?: { amountPaisa: number | null; writtenOffPaisa: number | null } | null) => (x?.amountPaisa ?? 0) - (x?.writtenOffPaisa ?? 0);
    const bFee = new Map(batchFees.map((x) => [x.batchId, x._sum])), bDue = new Map(batchDue.map((x) => [x.batchId, net(x._sum) - (x._sum.paidPaisa ?? 0)])), bCls = new Map(batchClasses.map((x) => [x.id, x]));
    // Age of unpaid fees: this month, last month, two months ago, older.
    const ages = [0, 1, 2, 3].map(() => ({ duePaisa: 0, students: new Set<string>() }));
    const at = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
    for (const d of open) { const a = ages[Math.min(3, Math.max(0, at(thisMonth()) - at(d.month)))]!; a.duePaisa += d.amountPaisa - d.paidPaisa - d.writtenOffPaisa; a.students.add(d.studentId); }
    return {
      activeStudents: active,
      months: months.map((month) => ({ month, billedPaisa: net(fee.get(month)), paidPaisa: fee.get(month)?.paidPaisa ?? 0, collectedPaisa: money.get(month) ?? 0, marked: cls.get(month)?.total ?? 0, absent: cls.get(month)?.absent ?? 0, joined: inn.get(month) ?? 0, left: out.get(month) ?? 0 })),
      methods: methods.map((x) => ({ method: x.method, amountPaisa: x._sum.amountPaisa ?? 0 })).sort((a, b) => b.amountPaisa - a.amountPaisa),
      people: people.map((x) => ({ id: x.collectedById, name: names.get(x.collectedById) ?? '', amountPaisa: x._sum.amountPaisa ?? 0 })).sort((a, b) => b.amountPaisa - a.amountPaisa),
      ages: ages.map((a) => ({ duePaisa: a.duePaisa, students: a.students.size })),
      batches: batches.map((b) => ({ id: b.id, name: b.name, students: b._count.enrolments, billedPaisa: net(bFee.get(b.id)), paidPaisa: bFee.get(b.id)?.paidPaisa ?? 0, duePaisa: bDue.get(b.id) ?? 0, marked: bCls.get(b.id)?.total ?? 0, absent: bCls.get(b.id)?.absent ?? 0 })),
    };
  }

  private async report({ centreId }: CentreCtx, q: Report): Promise<Table> {
    const t = (bn: string, en: string) => (q.lang === 'bn' ? bn : en);
    const col = (type: Col['type']) => (bn: string, en: string): Col => ({ label: t(bn, en), type });
    const text = col('text'), date = col('date'), money = col('money'), number = col('number');
    const student = (x: { no: number; name: string | null }) => x.name ?? t(`শিক্ষার্থী #${x.no}`, `Student #${x.no}`);
    const method: Record<s.Method, string> = { CASH: t('নগদ', 'Cash'), BKASH: t('বিকাশ', 'bKash'), NAGAD: t('নগদ (Nagad)', 'Nagad'), BANK: t('ব্যাংক', 'Bank') };
    const st = { select: { no: true, name: true } } as const;
    if (q.kind === 'collection') {
      const rows = await this.db.t.payment.findMany({ where: { centreId, createdAt: { gte: s.dhakaStart(q.from), lt: s.dhakaStart(s.addDays(q.to, 1)) } }, include: { student: st, collectedBy: { include: { user: { select: { name: true } } } } }, orderBy: { receiptNo: 'asc' } });
      return { title: t('ফি আদায়', 'Fees collected'), dated: true, columns: [text('শিক্ষার্থী', 'Student'), date('তারিখ', 'Date'), text('রসিদ', 'Receipt'), text('মাধ্যম', 'Method'), text('কে নিয়েছেন', 'Collected by'), text('ধরন', 'Type'), money('টাকা', 'Amount')],
        rows: rows.map((p) => [student(p.student), s.dhakaDate(p.createdAt), String(p.receiptNo), method[p.method], p.collectedBy.user.name, p.kind === 'REVERSAL' ? t('বাতিল', 'Reversal') : t('জমা', 'Payment'), p.amountPaisa]) };
    }
    if (q.kind === 'dues') {
      const rows = await this.db.t.due.findMany({ where: { centreId, status: { in: ['UNPAID', 'PARTIAL'] } }, orderBy: { month: 'asc' }, include: { batch: { select: { name: true } }, student: { include: { guardian: true } } } });
      const by = new Map<string, typeof rows>();
      for (const r of rows) by.set(r.studentId, [...(by.get(r.studentId) ?? []), r]);
      const sum = (x: typeof rows) => x.reduce((a, d) => a + d.amountPaisa - d.paidPaisa - d.writtenOffPaisa, 0);
      return { title: t('বকেয়া', 'Unpaid fees'), dated: false, columns: [text('শিক্ষার্থী', 'Student'), text('ব্যাচ', 'Batch'), text('অভিভাবকের ফোন', 'Guardian phone'), text('কোন মাস থেকে', 'Since'), number('কয় মাস', 'Months'), money('বাকি', 'Due')],
        rows: [...by.values()].sort((a, b) => sum(b) - sum(a)).map((x) => [student(x[0]!.student), [...new Set(x.map((d) => d.batch.name))].join(', '), x[0]!.student.guardian && s.localPhone(x[0]!.student.guardian.phone), s.formatMonth(x[0]!.month, q.lang), new Set(x.map((d) => d.month)).size, sum(x)]) };
    }
    if (q.kind === 'batches') {
      const [batches, dues] = await Promise.all([
        this.db.t.batch.findMany({ where: { centreId }, orderBy: { createdAt: 'asc' }, include: { teacher: { include: { user: { select: { name: true } } } }, _count: { select: { enrolments: { where: { endDate: null } } } } } }),
        this.db.t.due.groupBy({ by: ['batchId'], where: { centreId, kind: 'MONTHLY', month: { gte: s.monthOf(q.from), lte: s.monthOf(q.to) } }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } }),
      ]);
      const by = new Map(dues.map((d) => [d.batchId, d._sum]));
      // A closed batch is listed only while it still has fees in this period.
      return { title: t('ব্যাচের হিসাব', 'Fees by batch'), dated: true, columns: [text('ব্যাচ', 'Batch'), text('শিক্ষক', 'Teacher'), number('শিক্ষার্থী', 'Students'), money('ধার্য', 'Billed'), money('আদায়', 'Paid'), money('মওকুফ', 'Written off'), money('বাকি', 'Due')],
        rows: batches.filter((b) => !b.archivedAt || by.has(b.id)).map((b) => { const x = by.get(b.id), [amount, paid, off] = [x?.amountPaisa ?? 0, x?.paidPaisa ?? 0, x?.writtenOffPaisa ?? 0]; return [b.name, b.teacher?.user.name ?? null, b._count.enrolments, amount, paid, off, amount - paid - off]; }) };
    }
    if (q.kind === 'attendance') {
      const rows = await this.db.t.attendance.findMany({ where: { centreId, session: { date: { gte: toDb(q.from), lte: toDb(q.to) } } }, select: { status: true, studentId: true, student: st, session: { select: { batch: { select: { name: true } } } } } });
      const by = new Map<string, { name: string; no: number; batches: Set<string>; total: number; absent: number }>();
      for (const r of rows) {
        const e = by.get(r.studentId) ?? { name: student(r.student), no: r.student.no, batches: new Set<string>(), total: 0, absent: 0 };
        e.total++; e.batches.add(r.session.batch.name); if (r.status === 'ABSENT') e.absent++;
        by.set(r.studentId, e);
      }
      return { title: t('হাজিরা', 'Attendance'), dated: true, columns: [text('শিক্ষার্থী', 'Student'), text('ব্যাচ', 'Batch'), number('ক্লাস', 'Classes'), number('উপস্থিত', 'Present'), number('অনুপস্থিত', 'Absent'), text('উপস্থিতির হার', 'Attendance')],
        rows: [...by.values()].sort((a, b) => b.absent - a.absent || a.no - b.no).map((e): Cell[] => { const rate = `${Math.round(((e.total - e.absent) / e.total) * 100)}%`; return [e.name, [...e.batches].join(', '), e.total, e.total - e.absent, e.absent, q.lang === 'bn' ? s.toBnDigits(rate) : rate]; }) };
    }
    const rows = await this.db.t.student.findMany({ where: { centreId, status: 'ACTIVE' }, orderBy: { no: 'asc' }, include: { guardian: true, enrolments: { where: { endDate: null }, include: { batch: { select: { name: true } } } } } });
    return { title: t('শিক্ষার্থীর তালিকা', 'Student list'), dated: false, columns: [text('শিক্ষার্থী', 'Student'), text('নম্বর', 'Number'), text('ক্লাস', 'Class'), text('ব্যাচ', 'Batch'), text('অভিভাবক', 'Guardian'), text('ফোন', 'Phone'), date('ভর্তি', 'Joined')],
      rows: rows.map((x) => [student(x), String(x.no), x.className, x.enrolments.map((e) => e.batch.name).join(', ') || null, x.guardian?.name ?? null, x.guardian && s.localPhone(x.guardian.phone), fromDb(x.joinedOn)]) };
  }
  @Get('report') show(@Me() me: CentreCtx, @Query(new Zod(reportQuery)) q: Report) { return this.report(me, q); }
  @Get('report/excel') async excel(@Me() me: CentreCtx, @Query(new Zod(reportQuery)) q: Report, @Res() res: Response) {
    const x = await this.report(me, q);
    res.attachment(`batchkhata-${q.kind}-${x.dated ? `${q.from}-to-${q.to}` : today()}.xlsx`).type(XLSX).send(await tableFile(x, q.lang === 'bn' ? 'মোট' : 'Total'));
  }
}
