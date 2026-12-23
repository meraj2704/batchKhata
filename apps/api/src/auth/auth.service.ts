import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { accessState, localPhone, normalizePhone, SMS_PRICE_PAISA, type forgotSchema, type resetSchema, type signupSchema, type waitlistSchema } from '@batchkhata/shared';
import { config, smsTestMode } from '../common/config';
import { Db } from '../common/db';
import { SESSION_DAYS, type Ctx } from '../common/http';
import { Mailer, RateLimit } from '../common/services';
import { AppError, checkPassword, clock, hashPassword, newCode, newToken, sha256 } from '../common/util';
import { SmsGateway } from '../sms/gateway';

const HOUR = 3600_000;
const after = (ms: number) => new Date(clock.now().getTime() + ms);

@Injectable()
export class AuthService {
  constructor(private readonly db: Db, private readonly mail: Mailer, private readonly limit: RateLimit, private readonly gateway: SmsGateway) {}

  settings() { return this.db.root.platformSettings.findUniqueOrThrow({ where: { id: 1 } }); }

  private staffInvite(token: string) {
    return this.db.root.invitation.findFirst({ where: { tokenHash: sha256(token), acceptedAt: null, revokedAt: null, expiresAt: { gt: clock.now() } }, include: { centre: { select: { name: true } } } });
  }
  private ownerInvite(token: string) {
    return this.db.root.waitlistEntry.findFirst({ where: { inviteTokenHash: sha256(token), joinedAt: null, inviteExpiresAt: { gt: clock.now() } } });
  }

  async inviteInfo(token: string, ip: string) {
    await this.limit.hit(`invite:${ip}`, 60, 900);
    const staff = await this.staffInvite(token);
    if (staff) return { kind: 'STAFF' as const, name: staff.name, role: staff.role, centreName: staff.centre.name };
    const owner = await this.ownerInvite(token);
    if (owner) return { kind: 'OWNER' as const, name: owner.name, phone: localPhone(owner.phone), email: owner.email, centreName: owner.centreName };
    throw new AppError('BAD_TOKEN');
  }

  async signup(d: z.infer<typeof signupSchema>, ip: string) {
    await this.limit.hit(`signup:ip:${ip}`, 20, 3600);
    await this.limit.hit(`signup:id:${d.email}`, 5, 3600);
    await this.limit.hit(`signup:id:${d.phone}`, 5, 3600);
    const staff = d.invite ? await this.staffInvite(d.invite) : null;
    const owner = d.invite && !staff ? await this.ownerInvite(d.invite) : null;
    if (d.invite && !staff && !owner) throw new AppError('BAD_TOKEN');
    if (!d.invite && (await this.settings()).signupMode !== 'OPEN') throw new AppError('SIGNUP_CLOSED');

    const passwordHash = await hashPassword(d.password);
    const existing = await this.db.root.user.findFirst({ where: { OR: [{ email: d.email }, { phone: d.phone }] } });
    const bn = d.lang === 'bn';
    if (existing) {
      this.mail.send({
        to: existing.email, subject: bn ? 'আপনার BatchKhata অ্যাকাউন্ট আগেই আছে' : 'You already have a BatchKhata account',
        text: bn ? `আপনার ফোন বা ইমেইল দিয়ে নতুন অ্যাকাউন্ট খোলার চেষ্টা হয়েছে। আপনার অ্যাকাউন্ট আগেই আছে।\nলগইন: ${config.WEB_URL}/login\nপাসওয়ার্ড ভুলে গেলে: ${config.WEB_URL}/forgot\nআমন্ত্রণ লিংক পেয়ে থাকলে আগে লগইন করুন, তারপর লিংকটি আবার খুলুন।`
          : `Someone tried to open a new account with your phone or email. You already have one.\nLog in: ${config.WEB_URL}/login\nForgot password: ${config.WEB_URL}/forgot\nIf you have an invitation link, log in first and then open the link again.`,
      });
    } else {
      const token = newToken();
      await this.db.root.pendingSignup.create({
        data: { name: d.name, phone: d.phone, email: d.email, passwordHash, tokenHash: sha256(token), invitationId: staff?.id, waitlistId: owner?.id, expiresAt: after(24 * HOUR) },
      });
      this.mail.send({
        to: d.email, subject: bn ? 'ইমেইল নিশ্চিত করুন - BatchKhata' : 'Confirm your email - BatchKhata',
        text: bn ? `${d.name}, অ্যাকাউন্ট চালু করতে লিংকটি খুলুন (২৪ ঘণ্টা কাজ করবে):\n${config.WEB_URL}/verify?token=${token}` : `${d.name}, open this link to start your account (works for 24 hours):\n${config.WEB_URL}/verify?token=${token}`,
      });
    }
    return { ok: true };
  }

  async verifyEmail(token: string, ip: string) {
    await this.limit.hit(`verify:${ip}`, 30, 900);
    const now = clock.now();
    const p = await this.db.root.pendingSignup.findUnique({ where: { tokenHash: sha256(token) } });
    if (!p || p.expiresAt <= now) throw new AppError('BAD_TOKEN');
    const open = (await this.settings()).signupMode === 'OPEN';
    const { userId, centreId } = await this.db.root.$transaction(async (tx) => {
      const { count } = await tx.pendingSignup.deleteMany({ where: { OR: [{ id: p.id }, { email: p.email }, { phone: p.phone }] } });
      if (!count || (await tx.user.count({ where: { OR: [{ email: p.email }, { phone: p.phone }] } }))) throw new AppError('BAD_TOKEN');
      const user = await tx.user.create({
        data: { name: p.name, phone: p.phone, email: p.email, passwordHash: p.passwordHash, termsAcceptedAt: p.createdAt, canCreateCentre: !p.invitationId && (open || !!p.waitlistId) },
      });
      if (p.waitlistId) await tx.waitlistEntry.update({ where: { id: p.waitlistId }, data: { joinedAt: now } });
      return { userId: user.id, centreId: p.invitationId ? await this.join(tx, p.invitationId, user.id, user.name) : null };
    });
    return this.openSession(userId, centreId);
  }

  /** Uses up the invitation and returns the centre joined. */
  private async join(tx: Pick<Db['root'], 'invitation' | 'member' | 'auditLog'>, invitationId: string, userId: string, userName: string) {
    const now = clock.now();
    const { count } = await tx.invitation.updateMany({ where: { id: invitationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } }, data: { acceptedAt: now } });
    if (!count) throw new AppError('BAD_TOKEN');
    const inv = await tx.invitation.findUniqueOrThrow({ where: { id: invitationId } });
    const key = { centreId_userId: { centreId: inv.centreId, userId } };
    const current = await tx.member.findUnique({ where: key });
    // An active member who opens a link keeps their role: a teacher link must not demote the owner.
    if (current?.active) return inv.centreId;
    const m = await tx.member.upsert({ where: key, create: { centreId: inv.centreId, userId, role: inv.role }, update: { active: true, role: inv.role } });
    await tx.auditLog.create({ data: { centreId: inv.centreId, actorId: userId, actorName: userName, action: 'member.join', entity: 'member', entityId: m.id, newValue: { role: inv.role } } });
    return inv.centreId;
  }

  async acceptInvite(ctx: Ctx, token: string) {
    await this.limit.hit(`accept:${ctx.user.id}`, 20, 900);
    const inv = await this.staffInvite(token);
    if (!inv) throw new AppError('BAD_TOKEN');
    const centreId = await this.db.root.$transaction((tx) => this.join(tx, inv.id, ctx.user.id, ctx.user.name));
    await this.db.root.session.update({ where: { id: ctx.sessionId }, data: { centreId } });
    return { ok: true };
  }

  async openSession(userId: string, centreId: string | null = null) {
    const token = newToken();
    centreId ??= (await this.db.root.member.findFirst({ where: { userId, active: true }, orderBy: { createdAt: 'asc' } }))?.centreId ?? null;
    await this.db.root.session.create({ data: { tokenHash: sha256(token), userId, centreId, expiresAt: after(SESSION_DAYS * 24 * HOUR), lastSeenAt: clock.now() } });
    return token;
  }

  async login(login: string, password: string, ip: string) {
    const id = login.includes('@') ? login.trim().toLowerCase() : normalizePhone(login);
    await this.limit.hit(`login:ip:${ip}`, 50, 900);
    await this.limit.hit(`login:id:${id ?? login.trim().toLowerCase()}`, 8, 900);
    const user = id ? await this.db.root.user.findFirst({ where: id.includes('@') ? { email: id } : { phone: id } }) : null;
    if (!(await checkPassword(password, user?.passwordHash))) throw new AppError('BAD_LOGIN');
    await this.limit.clear(`login:id:${id}`);
    return this.openSession(user!.id);
  }

  async forgot(d: z.infer<typeof forgotSchema>, ip: string) {
    await this.limit.hit(`forgot:ip:${ip}`, 20, 3600);
    await this.limit.hit(`forgot:id:${d.email}`, 4, 3600);
    const user = await this.db.root.user.findUnique({ where: { email: d.email } });
    if (user) {
      const token = newToken();
      await this.db.root.token.create({ data: { kind: 'RESET', userId: user.id, tokenHash: sha256(token), expiresAt: after(HOUR) } });
      this.mail.send({
        to: user.email, subject: d.lang === 'bn' ? 'পাসওয়ার্ড বদলান - BatchKhata' : 'Reset your password - BatchKhata',
        text: `${d.lang === 'bn' ? 'নতুন পাসওয়ার্ড দিতে লিংকটি খুলুন (১ ঘণ্টা কাজ করবে)। আপনি না চাইলে কিছু করবেন না।' : 'Open this link to set a new password (works for 1 hour). If you did not ask, do nothing.'}\n${config.WEB_URL}/reset?token=${token}`,
      });
    }
    return { ok: true };
  }

  async reset(d: z.infer<typeof resetSchema>, ip: string) {
    await this.limit.hit(`reset:${ip}`, 20, 3600);
    const passwordHash = await hashPassword(d.password);
    await this.db.root.$transaction(async (tx) => {
      const t = await tx.token.findFirst({ where: { kind: 'RESET', tokenHash: sha256(d.token), usedAt: null, expiresAt: { gt: clock.now() } } });
      if (!t) throw new AppError('BAD_TOKEN');
      const { count } = await tx.token.updateMany({ where: { userId: t.userId, kind: 'RESET', usedAt: null }, data: { usedAt: clock.now() } });
      if (!count) throw new AppError('BAD_TOKEN');
      await tx.user.update({ where: { id: t.userId }, data: { passwordHash } });
      await tx.session.deleteMany({ where: { userId: t.userId } });
    });
    return { ok: true };
  }

  async changePassword(ctx: Ctx, current: string, password: string) {
    await this.limit.hit(`pw:${ctx.user.id}`, 8, 900);
    if (!(await checkPassword(current, ctx.user.passwordHash))) throw new AppError('BAD_LOGIN');
    await this.db.root.user.update({ where: { id: ctx.user.id }, data: { passwordHash: await hashPassword(password) } });
    await this.db.root.session.deleteMany({ where: { userId: ctx.user.id, id: { not: ctx.sessionId } } });
    return { ok: true };
  }

  async sendPhoneCode(ctx: Ctx) {
    await this.limit.hit(`code:${ctx.user.id}`, 3, 3600);
    const code = newCode();
    await this.db.root.token.updateMany({ where: { userId: ctx.user.id, kind: 'PHONE', usedAt: null }, data: { usedAt: clock.now() } });
    await this.db.root.token.create({ data: { kind: 'PHONE', userId: ctx.user.id, tokenHash: sha256(`${ctx.user.id}:${code}`), expiresAt: after(10 * 60_000) } });
    const r = await this.gateway.send(ctx.user.phone, `BatchKhata code: ${code}`);
    if (r.kind !== 'sent') throw new AppError('SERVER');
    return { ok: true };
  }
  async verifyPhone(ctx: Ctx, code: string) {
    // Count the try first, in the database, so parallel guesses cannot pass the limit of 5.
    const t = await this.db.root.token.findFirst({ where: { userId: ctx.user.id, kind: 'PHONE', usedAt: null, expiresAt: { gt: clock.now() } }, orderBy: { createdAt: 'desc' } });
    const tried = t && (await this.db.root.token.updateMany({ where: { id: t.id, attempts: { lt: 5 } }, data: { attempts: { increment: 1 } } })).count;
    if (!t || !tried || t.tokenHash !== sha256(`${ctx.user.id}:${code}`)) throw new AppError('BAD_CODE');
    await this.db.root.token.update({ where: { id: t.id }, data: { usedAt: clock.now() } });
    await this.db.root.user.update({ where: { id: ctx.user.id }, data: { phoneVerifiedAt: clock.now() } });
    return { ok: true };
  }

  async waitlist(d: z.infer<typeof waitlistSchema>, ip: string) {
    await this.limit.hit(`wait:${ip}`, 10, 3600);
    await this.db.root.waitlistEntry.upsert({ where: { email: d.email }, create: d, update: {} });
    return { ok: true };
  }

  async me(ctx: Ctx) {
    const [session, members, settings] = await Promise.all([
      this.db.root.session.findUniqueOrThrow({ where: { id: ctx.sessionId } }),
      this.db.root.member.findMany({ where: { userId: ctx.user.id, active: true }, include: { centre: true }, orderBy: { createdAt: 'asc' } }),
      this.settings(),
    ]);
    const m = members.find((x) => x.centreId === session.centreId);
    const u = ctx.user;
    const c = m?.centre;
    return {
      user: { id: u.id, name: u.name, phone: localPhone(u.phone), email: u.email, phoneVerified: !!u.phoneVerifiedAt, isPlatformAdmin: u.isPlatformAdmin },
      centres: members.map((x) => ({ id: x.centreId, name: x.centre.name, role: x.role })),
      canCreateCentre: !members.some((x) => x.role === 'OWNER') && (u.canCreateCentre || settings.signupMode === 'OPEN'),
      phoneCodeRequired: !smsTestMode(), smsTestMode: smsTestMode(), smsPricePaisa: SMS_PRICE_PAISA,
      centre: c ? {
        id: c.id, name: c.name, role: m!.role, memberId: m!.id, address: c.address, area: c.area, phone: c.phone && localPhone(c.phone), plan: c.plan,
        access: accessState(c, clock.now()), suspendReason: c.suspendedAt ? c.suspendReason : null,
        ...(m!.role === 'TEACHER' ? {} : { smsBalancePaisa: c.smsBalancePaisa, lowBalance: c.smsBalancePaisa < c.lowBalancePaisa }),
        autoAbsenceSms: c.autoAbsenceSms, autoReceiptSms: c.autoReceiptSms,
      } : null,
    };
  }
  async switchCentre(ctx: Ctx, centreId: string) {
    const m = await this.db.root.member.findUnique({ where: { centreId_userId: { centreId, userId: ctx.user.id } } });
    if (!m?.active) throw new AppError('NOT_FOUND');
    await this.db.root.session.update({ where: { id: ctx.sessionId }, data: { centreId } });
    return { ok: true };
  }
}
export type MeResponse = Awaited<ReturnType<AuthService['me']>>;
