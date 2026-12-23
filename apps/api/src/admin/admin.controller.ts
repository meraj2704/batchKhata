import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import type { z } from 'zod';
import * as s from '@batchkhata/shared';
import type { Plan } from '../generated/prisma/client';
import { config, smsTestMode } from '../common/config';
import { allowPurge, Db } from '../common/db';
import { Id, Me, PlatformAdmin, Zod, type Ctx } from '../common/http';
import { audit, Mailer } from '../common/services';
import { AppError, clock, newToken, sha256 } from '../common/util';
import { SmsService } from '../sms/sms.service';
import { PLATFORM_ACTIONS, TEAM_ACTIONS } from './insights.controller';

type I<T extends z.ZodType> = z.infer<T>;
/** Adds calendar months in Dhaka time, clamped to the end of a short month. */
export function addMonthsTo(d: Date, n: number) {
  const date = s.dhakaDate(d);
  const month = s.addMonths(date.slice(0, 7), n);
  const last = s.monthEnd(month);
  const day = `${month}-${date.slice(8)}`;
  return new Date(s.dhakaStart(day > last ? last : day).getTime() + (d.getTime() - s.dhakaStart(date).getTime()));
}

@Controller('admin')
@PlatformAdmin()
export class AdminController {
  constructor(private readonly db: Db, private readonly sms: SmsService, private readonly mail: Mailer) {}

  @Get('settings') async settings() { const r = await this.db.root.platformSettings.findUniqueOrThrow({ where: { id: 1 } }); return { signupMode: r.signupMode, trialSmsPaisa: r.trialSmsPaisa, smsTestMode: smsTestMode() }; }
  @Put('settings') async save(@Body(new Zod(s.adminSettingsSchema)) d: I<typeof s.adminSettingsSchema>) { await this.db.root.platformSettings.update({ where: { id: 1 }, data: d }); return { ok: true }; }

  @Get('waitlist') async waitlist() {
    const rows = await this.db.root.waitlistEntry.findMany({ orderBy: { createdAt: 'desc' }, take: 500 });
    return rows.map((w) => ({ id: w.id, name: w.name, phone: s.localPhone(w.phone), email: w.email, centreName: w.centreName, area: w.area, students: w.students, createdAt: w.createdAt, joinedAt: w.joinedAt, invitedUntil: w.inviteExpiresAt }));
  }
  @Post('waitlist/:id/invite') @HttpCode(200) async inviteOwner(@Param('id', Id) id: string) {
    const w = await this.db.root.waitlistEntry.findUnique({ where: { id } });
    if (!w || w.joinedAt) throw new AppError('NOT_FOUND');
    const token = newToken();
    await this.db.root.waitlistEntry.update({ where: { id }, data: { inviteTokenHash: sha256(token), inviteExpiresAt: new Date(clock.now().getTime() + 7 * 86_400_000) } });
    const url = `${config.WEB_URL}/invite?token=${token}`;
    this.mail.send({ to: w.email, subject: 'BatchKhata: আপনার আমন্ত্রণ / your invitation', text: `${w.name}, অ্যাকাউন্ট খুলতে লিংকটি খুলুন (৭ দিন কাজ করবে):\nOpen this link to create your account (works for 7 days):\n${url}` });
    return { url };
  }

  @Get('centres') async centres() {
    const now = clock.now();
    const [rows, students, used] = await Promise.all([
      this.db.root.centre.findMany({ include: { members: { where: { role: 'OWNER' }, include: { user: true } } }, orderBy: { createdAt: 'desc' } }),
      this.db.root.student.groupBy({ by: ['centreId'], where: { status: 'ACTIVE' }, _count: true }),
      this.db.root.auditLog.groupBy({ by: ['centreId'], where: { action: { notIn: TEAM_ACTIONS }, actorId: { not: null } }, _max: { createdAt: true } }),
    ]);
    const last = new Map(used.map((x) => [x.centreId, x._max.createdAt]));
    const by = new Map(students.map((x) => [x.centreId, x._count]));
    return rows.map((c) => ({
      id: c.id, name: c.name, area: c.area, plan: c.plan, access: s.accessState(c, now), activeStudents: by.get(c.id) ?? 0, smsBalancePaisa: c.smsBalancePaisa, createdAt: c.createdAt, paidUntil: c.paidUntil, lastUsedAt: last.get(c.id) ?? null,
      owner: c.members[0] ? { name: c.members[0].user.name, phone: s.localPhone(c.members[0].user.phone), email: c.members[0].user.email } : null,
    }));
  }
  @Get('centres/:id') async centre(@Param('id', Id) id: string) {
    const c = await this.db.root.centre.findUnique({ where: { id }, include: { subscriptions: { orderBy: { createdAt: 'desc' } }, smsLedger: { where: { reason: { in: ['TOPUP', 'TRIAL', 'ADJUST'] } }, orderBy: { createdAt: 'desc' }, take: 50 } } });
    if (!c) throw new AppError('NOT_FOUND');
    const [sms, students, batches, members, history] = await Promise.all([
      this.db.root.smsMessage.groupBy({ by: ['status'], where: { centreId: id }, _count: true }),
      this.db.root.student.count({ where: { centreId: id, status: 'ACTIVE' } }),
      this.db.root.batch.count({ where: { centreId: id, archivedAt: null } }),
      this.db.root.member.findMany({ where: { centreId: id }, include: { user: true }, orderBy: { createdAt: 'asc' } }),
      this.db.root.auditLog.findMany({ where: { centreId: id, action: { in: PLATFORM_ACTIONS } }, orderBy: { createdAt: 'desc' }, take: 20 }),
    ]);
    return {
      id: c.id, name: c.name, area: c.area, plan: c.plan, access: s.accessState(c, clock.now()), trialEndsAt: c.trialEndsAt, paidUntil: c.paidUntil, suspendedAt: c.suspendedAt, suspendReason: c.suspendReason, smsBalancePaisa: c.smsBalancePaisa,
      payments: c.subscriptions, ledger: c.smsLedger, sms: Object.fromEntries(sms.map((x) => [x.status, x._count])),
      createdAt: c.createdAt, activeStudents: students, batches, members: members.map((m) => ({ id: m.id, name: m.user.name, role: m.role, active: m.active, phone: s.localPhone(m.user.phone), email: m.user.email })),
      history: history.map((l) => ({ id: l.id, at: l.createdAt, action: l.action, actor: l.actorName })),
    };
  }
  private async lock(tx: Parameters<Parameters<Db['tx']>[0]>[0], id: string) {
    await tx.$queryRaw`SELECT id FROM centres WHERE id = ${id}::uuid FOR UPDATE`;
    const c = await tx.centre.findUnique({ where: { id } });
    if (!c) throw new AppError('NOT_FOUND');
    return c;
  }
  @Post('centres/:id/payments') @HttpCode(200) async payment(@Me() me: Ctx, @Param('id', Id) id: string, @Body(new Zod(s.adminPaymentSchema)) d: I<typeof s.adminPaymentSchema>) {
    await this.db.tx(async (tx) => {
      const c = await this.lock(tx, id);
      if (await tx.subscription.count({ where: { centreId: id, key: d.key } })) return;
      const now = clock.now();
      const { state } = s.accessState({ ...c, suspendedAt: null }, now);
      // Trial days are not lost by paying early; grace days already used are counted.
      const startsAt = state === 'TRIAL' ? new Date(Math.max(c.trialEndsAt.getTime(), c.paidUntil?.getTime() ?? 0)) : state === 'ACTIVE' || state === 'GRACE' ? c.paidUntil! : now;
      const endsAt = addMonthsTo(startsAt, d.months);
      const plan = d.plan as Plan;
      await tx.subscription.create({ data: { centreId: id, plan, startsAt, endsAt, amountPaisa: d.amountPaisa, method: d.method, trxId: d.trxId, note: d.note, key: d.key, recordedBy: me.user.id, createdAt: now } });
      await tx.centre.update({ where: { id }, data: { plan, paidUntil: endsAt } });
      await audit(tx, { centreId: id, user: me.user }, { action: 'subscription.create', entity: 'subscription', old: { plan: c.plan, paidUntil: c.paidUntil }, new: { plan, paidUntil: endsAt, amountPaisa: d.amountPaisa } });
    });
    return this.centre(id);
  }
  @Post('centres/:id/sms') @HttpCode(200) async topup(@Me() me: Ctx, @Param('id', Id) id: string, @Body(new Zod(s.adminTopupSchema)) d: I<typeof s.adminTopupSchema>) {
    await this.db.tx(async (tx) => {
      const c = await this.lock(tx, id);
      if (await tx.smsLedger.count({ where: { centreId: id, key: `topup:${d.key}` } })) return;
      if (c.smsBalancePaisa + d.amountPaisa < 0) throw new AppError('LOW_BALANCE');
      const after = await this.sms.credit(tx, id, d.amountPaisa, d.amountPaisa > 0 ? 'TOPUP' : 'ADJUST', `topup:${d.key}`, d.note);
      await audit(tx, { centreId: id, user: me.user }, { action: 'sms.topup', entity: 'centre', entityId: id, old: { balancePaisa: c.smsBalancePaisa }, new: { balancePaisa: after, note: d.note } });
    });
    return this.centre(id);
  }
  @Post('centres/:id/suspend') @HttpCode(200) async suspend(@Me() me: Ctx, @Param('id', Id) id: string, @Body(new Zod(s.suspendSchema)) d: I<typeof s.suspendSchema>) {
    await this.db.tx(async (tx) => {
      await this.lock(tx, id);
      await tx.centre.update({ where: { id }, data: { suspendedAt: d.suspended ? clock.now() : null, suspendReason: d.suspended ? d.reason : null } });
      await audit(tx, { centreId: id, user: me.user }, { action: d.suspended ? 'centre.suspend' : 'centre.unsuspend', entity: 'centre', entityId: id, new: { reason: d.reason } });
    });
    return this.centre(id);
  }
  /** Only 90 days after access ended, and only with the exact name typed. */
  @Post('centres/:id/delete') @HttpCode(200) async remove(@Param('id', Id) id: string, @Body(new Zod(s.deleteCentreSchema)) d: I<typeof s.deleteCentreSchema>) {
    await this.db.tx(async (tx) => {
      const c = await this.lock(tx, id);
      if (d.confirmName !== c.name) throw new AppError('VALIDATION', [{ path: 'confirmName', message: 'mismatch' }]);
      const a = s.accessState({ ...c, suspendedAt: null }, clock.now());
      if (a.state !== 'READ_ONLY' || a.deleteAfter > clock.now()) throw new AppError('RETENTION', { deleteAfter: a.deleteAfter });
      await allowPurge(tx);
      const where = { centreId: id };
      await tx.paymentItem.deleteMany({ where });
      await tx.payment.deleteMany({ where: { ...where, kind: 'REVERSAL' } });
      await tx.payment.deleteMany({ where });
      await tx.due.deleteMany({ where });
      await tx.attendance.deleteMany({ where });
      await tx.attendanceSession.deleteMany({ where });
      await tx.mark.deleteMany({ where });
      await tx.exam.deleteMany({ where });
      await tx.enrolment.deleteMany({ where });
      await tx.batch.deleteMany({ where });
      await tx.student.deleteMany({ where });
      await tx.guardian.deleteMany({ where });
      await tx.smsLedger.deleteMany({ where });
      await tx.smsMessage.deleteMany({ where });
      await tx.smsTemplate.deleteMany({ where });
      await tx.subscription.deleteMany({ where });
      await tx.auditLog.deleteMany({ where });
      await tx.noticeSent.deleteMany({ where });
      await tx.invitation.deleteMany({ where });
      await tx.member.deleteMany({ where });
      await tx.session.updateMany({ where, data: { centreId: null } });
      await tx.centre.delete({ where: { id } });
    }, 120_000);
    return { ok: true };
  }
}
