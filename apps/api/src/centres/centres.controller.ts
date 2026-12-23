import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import * as s from '@batchkhata/shared';
import { config, smsTestMode } from '../common/config';
import { Db } from '../common/db';
import { Id, Me, Office, ReadOnlyOk, UserOnly, Zod, type CentreCtx, type Ctx } from '../common/http';
import { audit, RateLimit } from '../common/services';
import { AppError, clock, newToken, sha256 } from '../common/util';
import { SmsService } from '../sms/sms.service';
import { SampleService } from './sample.service';

type I<T extends z.ZodType> = z.infer<T>;
const DAY = 86_400_000;
const auditQuery = z.object({ page: z.coerce.number().int().min(1).max(10_000).default(1), studentId: s.zId.optional() });

@Controller('centres')
export class CreateCentreController {
  constructor(private readonly db: Db, private readonly sms: SmsService, private readonly limit: RateLimit) {}
  @UserOnly() @Post() async create(@Me() me: Ctx, @Body(new Zod(s.createCentreSchema)) d: I<typeof s.createCentreSchema>) {
    await this.limit.hit(`centre:${me.user.id}`, 10, 3600);
    if (!smsTestMode() && !me.user.phoneVerifiedAt) throw new AppError('PHONE_NOT_VERIFIED');
    const settings = await this.db.root.platformSettings.findUniqueOrThrow({ where: { id: 1 } });
    if (!me.user.canCreateCentre && settings.signupMode !== 'OPEN') throw new AppError('SIGNUP_CLOSED');
    const now = clock.now();
    const id = await this.db.tx(async (tx) => {
      // One owned centre per account, even when the button is tapped twice.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${me.user.id}::uuid FOR UPDATE`;
      if (await this.db.root.member.count({ where: { userId: me.user.id, role: 'OWNER' } })) throw new AppError('DUPLICATE');
      const c = await tx.centre.create({
        data: { name: d.name, smsName: d.name.slice(0, 20).trim(), area: d.area, phone: me.user.phone, plan: s.planFor(d.students), trialEndsAt: new Date(now.getTime() + s.TRIAL_DAYS * DAY), guardianConsentAt: now, guardianConsentBy: me.user.id, createdAt: now },
      });
      await tx.member.create({ data: { centreId: c.id, userId: me.user.id, role: 'OWNER', createdAt: now } });
      if (settings.trialSmsPaisa) await this.sms.credit(tx, c.id, settings.trialSmsPaisa, 'TRIAL', 'trial');
      await audit(tx, { centreId: c.id, user: me.user }, { action: 'centre.create', entity: 'centre', entityId: c.id, new: { name: c.name, plan: c.plan, guardianConsent: true } });
      await tx.session.update({ where: { id: me.sessionId }, data: { centreId: c.id } });
      return c.id;
    });
    return { id };
  }
}

/** No marks on most routes here: owner only. */
@Controller('centre')
export class CentreController {
  constructor(private readonly db: Db, private readonly sample: SampleService) {}

  @Get() async get(@Me() me: CentreCtx) {
    const c = me.centre;
    return { name: c.name, smsName: c.smsName, area: c.area, address: c.address, phone: c.phone && s.localPhone(c.phone), smsLang: c.smsLang as s.Lang, autoAbsenceSms: c.autoAbsenceSms, autoReceiptSms: c.autoReceiptSms, lowBalancePaisa: c.lowBalancePaisa };
  }
  @Put() async update(@Me() me: CentreCtx, @Body(new Zod(s.updateCentreSchema)) d: I<typeof s.updateCentreSchema>) {
    await this.db.tx(async (tx) => {
      await tx.centre.update({ where: { id: me.centreId }, data: d });
      const c = me.centre;
      await audit(tx, me, { action: 'centre.update', entity: 'centre', entityId: c.id, old: { name: c.name, smsName: c.smsName, area: c.area, address: c.address, phone: c.phone, smsLang: c.smsLang, autoAbsenceSms: c.autoAbsenceSms, autoReceiptSms: c.autoReceiptSms, lowBalancePaisa: c.lowBalancePaisa }, new: d });
    });
    return { ok: true };
  }
  @Get('billing') async billing(@Me() me: CentreCtx) {
    const [active, subs] = await Promise.all([
      this.db.t.student.count({ where: { centreId: me.centreId, status: 'ACTIVE' } }), this.db.t.subscription.findMany({ where: { centreId: me.centreId }, orderBy: { createdAt: 'desc' } }),
    ]);
    return { plan: me.centre.plan, access: s.accessState(me.centre, clock.now()), trialEndsAt: me.centre.trialEndsAt, paidUntil: me.centre.paidUntil, activeStudents: active, payments: subs.map((x) => ({ id: x.id, plan: x.plan, startsAt: x.startsAt, endsAt: x.endsAt, amountPaisa: x.amountPaisa, method: x.method, trxId: x.trxId })) };
  }

  /** Office staff need names to pick a teacher. */
  @Office() @Get('members') async members(@Me() me: CentreCtx) {
    const rows = await this.db.t.member.findMany({ where: { centreId: me.centreId }, include: { user: true }, orderBy: { createdAt: 'asc' } });
    return rows.map((m) => ({ id: m.id, name: m.user.name, role: m.role, active: m.active, ...(me.role === 'OWNER' ? { phone: s.localPhone(m.user.phone), email: m.user.email } : {}) }));
  }
  @Put('members/:id') async updateMember(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.updateMemberSchema)) d: I<typeof s.updateMemberSchema>) {
    await this.db.tx(async (tx) => {
      await tx.$queryRaw`SELECT id FROM centres WHERE id = ${me.centreId}::uuid FOR UPDATE`;
      const old = await tx.member.findFirst({ where: { id, centreId: me.centreId } });
      if (!old) throw new AppError('NOT_FOUND');
      const m = await tx.member.update({ where: { id, centreId: me.centreId }, data: d });
      if (!(await tx.member.count({ where: { centreId: me.centreId, role: 'OWNER', active: true } }))) throw new AppError('LAST_OWNER');
      await audit(tx, me, { action: 'member.update', entity: 'member', entityId: id, old: { role: old.role, active: old.active }, new: { role: m.role, active: m.active } });
    });
    return { ok: true };
  }
  @Get('invitations') async invitations(@Me() me: CentreCtx) {
    const rows = await this.db.t.invitation.findMany({ where: { centreId: me.centreId, acceptedAt: null, revokedAt: null, expiresAt: { gt: clock.now() } }, orderBy: { createdAt: 'desc' } });
    return rows.map((i) => ({ id: i.id, name: i.name, role: i.role, expiresAt: i.expiresAt }));
  }
  /** The link is shown once. Only its hash is stored. */
  @Post('invitations') async invite(@Me() me: CentreCtx, @Body(new Zod(s.inviteSchema)) d: I<typeof s.inviteSchema>) {
    const token = newToken();
    const expiresAt = new Date(clock.now().getTime() + 7 * DAY);
    await this.db.tx(async (tx) => {
      const i = await tx.invitation.create({ data: { ...d, centreId: me.centreId, tokenHash: sha256(token), expiresAt } });
      await audit(tx, me, { action: 'member.invite', entity: 'invitation', entityId: i.id, new: d });
    });
    return { url: `${config.WEB_URL}/invite?token=${token}`, expiresAt };
  }
  @Delete('invitations/:id') async revoke(@Me() me: CentreCtx, @Param('id', Id) id: string) {
    const { count } = await this.db.t.invitation.updateMany({ where: { id, centreId: me.centreId, acceptedAt: null }, data: { revokedAt: clock.now() } });
    if (!count) throw new AppError('NOT_FOUND');
    return { ok: true };
  }

  @Get('audit') async audit(@Me() me: CentreCtx, @Query(new Zod(auditQuery)) q: I<typeof auditQuery>) {
    const where = { centreId: me.centreId, studentId: q.studentId };
    const [total, rows] = await Promise.all([this.db.t.auditLog.count({ where }), this.db.t.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * 50, take: 50 })]);
    return { total, rows: rows.map(({ centreId: _, ...r }) => r) };
  }
  @Post('sample') @HttpCode(200) load(@Me() me: CentreCtx) { return this.sample.load(me); }
  @ReadOnlyOk() @Delete('sample') unload(@Me() me: CentreCtx) { return this.sample.remove(me); }
}
