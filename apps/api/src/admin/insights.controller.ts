import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import * as s from '@batchkhata/shared';
import type { AuditLog, Prisma } from '../generated/prisma/client';
import { smsTestMode } from '../common/config';
import { Db } from '../common/db';
import { PlatformAdmin, Zod } from '../common/http';
import { AppError, clock, thisMonth, today } from '../common/util';
import { XLSX } from '../students/students.controller';

const PAID_BY_HAND: Prisma.SmsLedgerWhereInput = { reason: { in: ['TOPUP', 'ADJUST'] } };
/** What the team may see of a centre's history: account events, never students or their fees. */
export const PLATFORM_ACTIONS = ['centre.create', 'centre.export', 'centre.suspend', 'centre.unsuspend', 'member.join', 'sms.topup', 'subscription.create'];
/** Done by the team, so it does not show that a centre is in use. */
export const TEAM_ACTIONS = ['centre.suspend', 'centre.unsuspend', 'sms.topup', 'subscription.create'];
const KINDS = ['revenue', 'centres', 'renewals', 'sms'] as const;
const isoDate = z.string().refine(s.isDate);
const rangeSchema = z.object({ from: isoDate, to: isoDate }).refine((r) => r.from <= r.to && s.addDays(r.from, 1100) >= r.to);
type Range = z.infer<typeof rangeSchema>;
const analyticsSchema = z.object({ months: z.enum(['3', '6', '12', '24']).default('6') });
const usersSchema = z.object({ q: z.string().trim().max(100).default(''), page: z.coerce.number().int().min(1).max(100_000).default(1) });
const PAGE = 50;
const METHOD: Record<s.Method, string> = { CASH: 'Cash', BKASH: 'bKash', NAGAD: 'Nagad', BANK: 'Bank' };
/** Database times have no zone and are UTC, so they are compared as plain text. */
const sqlTime = (d: Date) => d.toISOString().slice(0, 23).replace('T', ' ');
const between = (r: Range) => ({ gte: s.dhakaStart(r.from), lt: s.dhakaStart(s.addDays(r.to, 1)) });
type Col = { label: string; type: 'text' | 'date' | 'money' | 'number' };
type Cell = string | number | null;

@Controller('admin')
@PlatformAdmin()
export class InsightsController {
  constructor(private readonly db: Db) {}

  /** Every centre with its state, size, owner and last use. One query each, however many centres there are. */
  private async all() {
    const now = clock.now();
    const [rows, students, used] = await Promise.all([
      this.db.root.centre.findMany({ include: { members: { where: { role: 'OWNER' }, include: { user: true } }, subscriptions: { orderBy: { startsAt: 'asc' } } }, orderBy: { createdAt: 'desc' } }),
      this.db.root.student.groupBy({ by: ['centreId'], where: { status: 'ACTIVE' }, _count: true }),
      this.db.root.auditLog.groupBy({ by: ['centreId'], where: { action: { notIn: TEAM_ACTIONS }, actorId: { not: null } }, _max: { createdAt: true } }),
    ]);
    const count = new Map(students.map((x) => [x.centreId, x._count])), last = new Map(used.map((x) => [x.centreId, x._max.createdAt]));
    return rows.map((c) => ({ ...c, access: s.accessState(c, now), activeStudents: count.get(c.id) ?? 0, lastUsedAt: last.get(c.id) ?? null, owner: c.members[0]?.user ?? null }));
  }
  /** Monthly value of the plans running at a moment: a yearly payment counts as one twelfth. */
  private mrr(centres: { suspendedAt: Date | null; subscriptions: { startsAt: Date; endsAt: Date; amountPaisa: number }[] }[], at: Date) {
    let sum = 0;
    for (const c of centres) for (const p of c.subscriptions) if (!c.suspendedAt && p.startsAt <= at && p.endsAt > at) sum += p.amountPaisa / Math.max(1, Math.round((p.endsAt.getTime() - p.startsAt.getTime()) / s.DAY_MS / 30.44));
    return Math.round(sum);
  }
  private async income(gte: Date, lt: Date) {
    const where = { createdAt: { gte, lt } };
    const [plan, sms] = await Promise.all([this.db.root.subscription.aggregate({ where, _sum: { amountPaisa: true } }), this.db.root.smsLedger.aggregate({ where: { ...where, ...PAID_BY_HAND }, _sum: { amountPaisa: true } })]);
    return (plan._sum.amountPaisa ?? 0) + (sms._sum.amountPaisa ?? 0);
  }
  private months(n: number) { return Array.from({ length: n }, (_, k) => s.addMonths(thisMonth(), k - n + 1)); }
  private async incomeByMonth(months: string[]) {
    const from = sqlTime(s.dhakaStart(`${months[0]}-01`));
    const [plan, sms] = await Promise.all([
      this.db.root.$queryRaw<{ m: string; n: number }[]>`SELECT to_char("createdAt" + interval '6 hours', 'YYYY-MM') AS m, SUM("amountPaisa")::float8 AS n FROM subscriptions WHERE "createdAt" >= ${from}::timestamp GROUP BY 1`,
      this.db.root.$queryRaw<{ m: string; n: number }[]>`SELECT to_char("createdAt" + interval '6 hours', 'YYYY-MM') AS m, SUM("amountPaisa")::float8 AS n FROM sms_ledger WHERE reason IN ('TOPUP', 'ADJUST') AND "createdAt" >= ${from}::timestamp GROUP BY 1`,
    ]);
    const a = new Map(plan.map((x) => [x.m, x.n])), b = new Map(sms.map((x) => [x.m, x.n]));
    return months.map((month) => ({ month, planPaisa: a.get(month) ?? 0, smsPaisa: b.get(month) ?? 0 }));
  }
  private event(l: AuditLog & { centre: { name: string } }) {
    const v = (l.newValue ?? {}) as Record<string, unknown>, o = (l.oldValue ?? {}) as Record<string, unknown>;
    const paisa = l.action === 'subscription.create' ? Number(v.amountPaisa ?? 0) : l.action === 'sms.topup' ? Number(v.balancePaisa ?? 0) - Number(o.balancePaisa ?? 0) : null;
    return { id: l.id, at: l.createdAt, action: l.action, actor: l.actorName, centreId: l.centreId, centre: l.centre.name, amountPaisa: paisa, note: typeof v.reason === 'string' ? v.reason : typeof v.note === 'string' ? v.note : null };
  }

  @Get('overview') async overview() {
    const now = clock.now(), month = thisMonth(), start = s.dhakaStart(`${month}-01`), prev = s.addMonths(month, -1);
    // Compared with the same number of days of last month: a half month against a whole one always looks bad.
    const prevStart = s.dhakaStart(`${prev}-01`), prevEnd = new Date(Math.min(prevStart.getTime() + (now.getTime() - start.getTime()), start.getTime()));
    const [centres, income, before, waiting, sms, logs, trend] = await Promise.all([
      this.all(), this.income(start, new Date(now.getTime() + 1)), this.income(prevStart, prevEnd),
      this.db.root.waitlistEntry.count({ where: { joinedAt: null } }),
      this.db.root.smsMessage.groupBy({ by: ['status'], where: { createdAt: { gte: start } }, _sum: { parts: true }, _count: true }),
      this.db.root.auditLog.findMany({ where: { action: { in: PLATFORM_ACTIONS } }, orderBy: { createdAt: 'desc' }, take: 8, include: { centre: { select: { name: true } } } }),
      this.incomeByMonth(this.months(6)),
    ]);
    const n = (st: string) => sms.find((x) => x.status === st);
    const states = Object.fromEntries((['TRIAL', 'ACTIVE', 'GRACE', 'READ_ONLY', 'SUSPENDED'] as const).map((k) => [k, centres.filter((c) => c.access.state === k).length]));
    const attention = centres.flatMap((c) => {
      const { state, daysLeft } = c.access;
      const row = (kind: string, rank: number) => [{ id: c.id, name: c.name, owner: c.owner?.name ?? null, phone: c.owner ? s.localPhone(c.owner.phone) : null, kind, rank, daysLeft, smsBalancePaisa: c.smsBalancePaisa }];
      if (state === 'GRACE') return row('GRACE', daysLeft);
      if (state === 'READ_ONLY') return row('EXPIRED', 20);
      if (state === 'TRIAL' && daysLeft <= 7) return row('TRIAL_ENDING', daysLeft + 5);
      if (state === 'ACTIVE' && daysLeft <= 7) return row('PLAN_ENDING', daysLeft + 5);
      if (state === 'ACTIVE' && c.smsBalancePaisa < c.lowBalancePaisa) return row('LOW_SMS', 30);
      return [];
    }).sort((a, b) => a.rank - b.rank);
    return {
      month, states, centres: centres.length, newCentres: centres.filter((c) => c.createdAt >= start).length, activeStudents: centres.reduce((a, c) => a + c.activeStudents, 0),
      incomePaisa: income, incomeBeforePaisa: before, mrrPaisa: this.mrr(centres, now), waiting,
      smsParts: (n('SENT')?._sum.parts ?? 0) + (n('DELIVERED')?._sum.parts ?? 0), smsFailed: n('FAILED')?._count ?? 0, smsBalancePaisa: centres.reduce((a, c) => a + c.smsBalancePaisa, 0), smsTestMode: smsTestMode(),
      attentionCount: attention.length, attention: attention.slice(0, 8), activity: logs.map((l) => this.event(l)), trend,
    };
  }

  @Get('analytics') async analytics(@Query(new Zod(analyticsSchema)) q: z.infer<typeof analyticsSchema>) {
    const months = this.months(Number(q.months)), first = s.dhakaStart(`${months[0]}-01`), from = sqlTime(first), now = clock.now();
    const [centres, income, joined, left, sms, types] = await Promise.all([
      this.all(), this.incomeByMonth(months),
      this.db.root.$queryRaw<{ m: string; n: number }[]>`SELECT to_char("joinedOn", 'YYYY-MM') AS m, COUNT(*)::int AS n FROM students GROUP BY 1`,
      this.db.root.$queryRaw<{ m: string; n: number }[]>`SELECT to_char(e.last, 'YYYY-MM') AS m, COUNT(*)::int AS n FROM students st JOIN (SELECT "studentId", MAX("endDate") AS last FROM enrolments GROUP BY 1) e ON e."studentId" = st.id WHERE st.status <> 'ACTIVE' AND e.last IS NOT NULL GROUP BY 1`,
      this.db.root.$queryRaw<{ m: string; ok: number; failed: number }[]>`SELECT to_char("createdAt" + interval '6 hours', 'YYYY-MM') AS m, (COUNT(*) FILTER (WHERE status IN ('SENT', 'DELIVERED')))::int AS ok, (COUNT(*) FILTER (WHERE status = 'FAILED'))::int AS failed FROM sms_messages WHERE "createdAt" >= ${from}::timestamp GROUP BY 1`,
      this.db.root.smsMessage.groupBy({ by: ['type'], where: { createdAt: { gte: first }, status: { in: ['SENT', 'DELIVERED'] } }, _count: true }),
    ]);
    const upTo = (rows: { m: string; n: number }[], m: string) => rows.reduce((a, x) => (x.m <= m ? a + x.n : a), 0);
    const bySms = new Map(sms.map((x) => [x.m, x]));
    const paidEver = (c: (typeof centres)[number]) => c.subscriptions.some((p) => p.amountPaisa > 0);
    const decided = centres.filter((c) => paidEver(c) || c.trialEndsAt <= now), paying = centres.filter((c) => c.access.state === 'ACTIVE' && paidEver(c));
    const mrr = this.mrr(centres, now), sum = (k: 'ok' | 'failed') => sms.reduce((a, x) => a + x[k], 0);
    return {
      income,
      growth: months.map((month) => {
        const end = s.dhakaStart(`${s.addMonths(month, 1)}-01`), at = end > now ? now : new Date(end.getTime() - 1);
        return { month, newCentres: centres.filter((c) => s.dhakaMonth(c.createdAt) === month).length, centres: centres.filter((c) => c.createdAt < end).length, students: upTo(joined, month) - upTo(left, month), mrrPaisa: this.mrr(centres, at), smsOk: bySms.get(month)?.ok ?? 0, smsFailed: bySms.get(month)?.failed ?? 0 };
      }),
      totalPaisa: income.reduce((a, x) => a + x.planPaisa + x.smsPaisa, 0), mrrPaisa: mrr, paying: paying.length, perPayingPaisa: paying.length ? Math.round(mrr / paying.length) : 0,
      trialsEnded: decided.length, trialsPaid: decided.filter(paidEver).length, lapsed: centres.filter((c) => paidEver(c) && c.access.state === 'READ_ONLY').length, smsOk: sum('ok'), smsFailed: sum('failed'),
      plans: s.PLAN_KEYS.map((plan) => ({ plan, centres: centres.filter((c) => c.plan === plan).length })),
      states: (['ACTIVE', 'TRIAL', 'GRACE', 'READ_ONLY', 'SUSPENDED'] as const).map((state) => ({ state, centres: centres.filter((c) => c.access.state === state).length })),
      smsTypes: types.map((x) => ({ type: x.type, count: x._count })).sort((a, b) => b.count - a.count),
      top: [...centres].sort((a, b) => b.activeStudents - a.activeStudents).slice(0, 8).map((c) => ({ id: c.id, name: c.name, students: c.activeStudents })),
    };
  }

  /** Money received from centres, plans and SMS top-ups together. Newest first. */
  private async money(r: Range) {
    const createdAt = between(r), centre = { select: { name: true } } as const;
    const [plans, sms] = await Promise.all([
      this.db.root.subscription.findMany({ where: { createdAt }, include: { centre } }),
      this.db.root.smsLedger.findMany({ where: { createdAt, ...PAID_BY_HAND }, include: { centre } }),
    ]);
    return [
      ...plans.map((p) => ({ id: p.id, at: p.createdAt, centreId: p.centreId, centre: p.centre.name, kind: 'PLAN' as const, plan: p.plan as string | null, startsAt: p.startsAt as Date | null, endsAt: p.endsAt as Date | null, method: p.method as string | null, note: [p.trxId, p.note].filter(Boolean).join(', ') || null, amountPaisa: p.amountPaisa })),
      ...sms.map((l) => ({ id: l.id, at: l.createdAt, centreId: l.centreId, centre: l.centre.name, kind: 'SMS' as const, plan: null, startsAt: null, endsAt: null, method: null, note: l.note, amountPaisa: l.amountPaisa })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());
  }
  @Get('payments') payments(@Query(new Zod(rangeSchema)) r: Range) { return this.money(r); }

  @Get('sms') async sms() {
    const start = s.dhakaStart(`${thisMonth()}-01`);
    const [centres, stats, queued, stuck] = await Promise.all([
      this.db.root.centre.findMany({ orderBy: { smsBalancePaisa: 'asc' } }),
      this.db.root.smsMessage.groupBy({ by: ['centreId', 'status'], where: { createdAt: { gte: start } }, _count: true, _sum: { parts: true, costPaisa: true } }),
      this.db.root.smsMessage.count({ where: { status: { in: ['QUEUED', 'SENDING'] } } }),
      this.db.root.smsMessage.count({ where: { status: { in: ['QUEUED', 'SENDING'] }, nextAttemptAt: { lt: new Date(clock.now().getTime() - 15 * 60_000) } } }),
    ]);
    const rows = centres.map((c) => {
      const mine = stats.filter((x) => x.centreId === c.id), add = (st: string[], f: (x: (typeof mine)[number]) => number) => mine.filter((x) => st.includes(x.status)).reduce((a, x) => a + f(x), 0);
      return { id: c.id, name: c.name, balancePaisa: c.smsBalancePaisa, low: c.smsBalancePaisa < c.lowBalancePaisa, sent: add(['SENT', 'DELIVERED'], (x) => x._count), parts: add(['SENT', 'DELIVERED'], (x) => x._sum.parts ?? 0), failed: add(['FAILED'], (x) => x._count), noBalance: add(['NO_BALANCE'], (x) => x._count), usedPaisa: add(['SENT', 'DELIVERED'], (x) => x._sum.costPaisa ?? 0) };
    });
    return { month: thisMonth(), testMode: smsTestMode(), queued, stuck, rows };
  }

  @Get('users') async users(@Query(new Zod(usersSchema)) q: z.infer<typeof usersSchema>) {
    const digits = q.q.replace(/\D/g, '').replace(/^0/, '');
    const where: Prisma.UserWhereInput = q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])] } : {};
    const [total, rows] = await Promise.all([
      this.db.root.user.count({ where }),
      this.db.root.user.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (q.page - 1) * PAGE, take: PAGE, include: { members: { include: { centre: { select: { name: true } } } }, sessions: { orderBy: { lastSeenAt: 'desc' }, take: 1, select: { lastSeenAt: true } } } }),
    ]);
    return { total, pageSize: PAGE, rows: rows.map((u) => ({ id: u.id, name: u.name, email: u.email, phone: s.localPhone(u.phone), admin: u.isPlatformAdmin, createdAt: u.createdAt, lastSeenAt: u.sessions[0]?.lastSeenAt ?? null, centres: u.members.map((m) => ({ id: m.centreId, name: m.centre.name, role: m.role })) })) };
  }

  @Get('activity') async activity() {
    const rows = await this.db.root.auditLog.findMany({ where: { action: { in: PLATFORM_ACTIONS } }, orderBy: { createdAt: 'desc' }, take: 500, include: { centre: { select: { name: true } } } });
    return rows.map((l) => this.event(l));
  }

  private async report(kind: string, r: Range): Promise<{ title: string; dated: boolean; columns: Col[]; rows: Cell[][] }> {
    const text = (label: string): Col => ({ label, type: 'text' }), date = (label: string): Col => ({ label, type: 'date' }), money = (label: string): Col => ({ label, type: 'money' }), number = (label: string): Col => ({ label, type: 'number' });
    const d = (x: Date | null) => (x ? s.dhakaDate(x) : null);
    const planName = (p: string) => s.PLANS[p as s.Plan].name[1], state = (x: string) => ({ TRIAL: 'Trial', ACTIVE: 'Active', GRACE: 'Grace', READ_ONLY: 'Expired', SUSPENDED: 'Suspended' })[x] ?? x;
    if (kind === 'revenue') {
      const rows = await this.money(r);
      return { title: 'Income', dated: true, columns: [date('Date'), text('Centre'), text('For'), text('Method'), text('Reference'), money('Amount')], rows: rows.reverse().map((p) => [d(p.at), p.centre, p.kind === 'PLAN' ? `${planName(p.plan!)} plan until ${s.formatDate(s.dhakaDate(p.endsAt!), 'en')}` : 'SMS balance', p.method && METHOD[p.method as s.Method], p.note, p.amountPaisa]) };
    }
    if (kind === 'sms') {
      const [centres, stats] = await Promise.all([this.db.root.centre.findMany({ orderBy: { name: 'asc' } }), this.db.root.smsMessage.groupBy({ by: ['centreId', 'status'], where: { createdAt: between(r) }, _count: true, _sum: { parts: true, costPaisa: true } })]);
      const add = (id: string, st: string[], f: (x: (typeof stats)[number]) => number) => stats.filter((x) => x.centreId === id && st.includes(x.status)).reduce((a, x) => a + f(x), 0);
      const ok = ['SENT', 'DELIVERED'];
      return { title: 'SMS usage', dated: true, columns: [text('Centre'), number('Sent'), number('SMS parts'), number('Failed'), money('Charged'), money('Balance now')], rows: centres.map((c) => [c.name, add(c.id, ok, (x) => x._count), add(c.id, ok, (x) => x._sum.parts ?? 0), add(c.id, ['FAILED'], (x) => x._count), add(c.id, ok, (x) => x._sum.costPaisa ?? 0), c.smsBalancePaisa]) };
    }
    const all = await this.all();
    if (kind === 'renewals') {
      const due = all.map((c) => ({ c, end: c.paidUntil && c.paidUntil > c.trialEndsAt ? c.paidUntil : c.trialEndsAt })).filter(({ c, end }) => !c.suspendedAt && s.dhakaDate(end) >= r.from && s.dhakaDate(end) <= r.to).sort((a, b) => a.end.getTime() - b.end.getTime());
      return { title: 'Renewals due', dated: true, columns: [date('Ends'), text('Centre'), text('Owner'), text('Phone'), text('State'), number('Students'), text('Plan'), money('Monthly price')], rows: due.map(({ c, end }) => { const plan = c.activeStudents > s.PLANS[c.plan].limit ? s.planFor(c.activeStudents) : c.plan; return [d(end), c.name, c.owner?.name ?? null, c.owner && s.localPhone(c.owner.phone), state(c.access.state), c.activeStudents, planName(plan), s.PLANS[plan].monthly]; }) };
    }
    return { title: 'Centres', dated: false, columns: [text('Centre'), text('Area'), text('Owner'), text('Phone'), text('Email'), text('Plan'), text('State'), number('Students'), date('Joined'), date('Paid until'), date('Last used'), money('Paid in total')], rows: all.map((c) => [c.name, c.area, c.owner?.name ?? null, c.owner && s.localPhone(c.owner.phone), c.owner?.email ?? null, planName(c.plan), state(c.access.state), c.activeStudents, d(c.createdAt), d(c.paidUntil), d(c.lastUsedAt), c.subscriptions.reduce((a, p) => a + p.amountPaisa, 0)]) };
  }
  private kind(k: string) { if (!(KINDS as readonly string[]).includes(k)) throw new AppError('NOT_FOUND'); return k; }
  @Get('reports/:kind') show(@Param('kind') kind: string, @Query(new Zod(rangeSchema)) r: Range) { return this.report(this.kind(kind), r); }
  @Get('reports/:kind/excel') async excel(@Param('kind') kind: string, @Query(new Zod(rangeSchema)) r: Range, @Res() res: Response) {
    const x = await this.report(this.kind(kind), r);
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(x.title);
    ws.addRow(x.columns.map((c) => c.label)).font = { bold: true };
    ws.addRows(x.rows.map((row) => row.map((v, i) => (x.columns[i]!.type === 'money' && typeof v === 'number' ? v / 100 : v))));
    const sums = x.columns.map((c, i) => (c.type === 'money' || c.type === 'number' ? x.rows.reduce((a, row) => a + Number(row[i] ?? 0), 0) / (c.type === 'money' ? 100 : 1) : null));
    sums[0] ??= 'Total' as unknown as number;
    ws.addRow(sums).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.columns.forEach((c, i) => { c.width = Math.min(45, Math.max(12, x.columns[i]!.label.length + 3, ...x.rows.slice(0, 200).map((row) => String(row[i] ?? '').length + 2))); });
    res.attachment(`batchkhata-${kind}-${x.dated ? `${r.from}-to-${r.to}` : today()}.xlsx`).type(XLSX).send(Buffer.from(await wb.xlsx.writeBuffer()));
  }
}
