import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { DEFAULT_TEMPLATES, isQuiet, nextAllowed, renderSms, SMS_PRICE_PAISA, smsMoney, smsParts, toBnDigits, type Lang, type SmsType, type TemplateType } from '@batchkhata/shared';
import type { Centre, Prisma, SmsMessage } from '../generated/prisma/client';
import { config, smsTestMode } from '../common/config';
import { Db, type Tx } from '../common/db';
import type { CentreCtx } from '../common/http';
import { Mailer } from '../common/services';
import { AppError, clock, today } from '../common/util';
import { SmsGateway } from './gateway';

export interface Outgoing { studentId?: string | null; type: SmsType; to: string; text: string; key: string; isSample?: boolean }
export interface Target { id: string; name: string | null; no: number; smsOptOut: boolean; isSample: boolean; guardian: { phone: string } | null }
export const targetSelect = { id: true, name: true, no: true, smsOptOut: true, isSample: true, guardian: { select: { phone: true } } } as const;

/** Reminders and notices respect quiet hours. Absence, receipt and result messages go at once. */
const TIMED = new Set<SmsType>(['REMINDER', 'NOTICE']);
const BACKOFF_MIN = [1, 5, 15, 60, 180];
export const redisConnection = () => {
  const u = new URL(config.REDIS_URL);
  return { host: u.hostname, port: Number(u.port || 6379), db: Number(u.pathname.slice(1) || 0), username: u.username || undefined, password: u.password ? decodeURIComponent(u.password) : undefined };
};

@Injectable()
export class SmsService implements OnModuleDestroy {
  private readonly log = new Logger('Sms');
  private readonly queue = config.NODE_ENV === 'test' ? null : new Queue('sms', { connection: { ...redisConnection(), enableOfflineQueue: false }, defaultJobOptions: { removeOnComplete: true, removeOnFail: true } });
  constructor(private readonly db: Db, private readonly gateway: SmsGateway, private readonly mail: Mailer) { this.queue?.on('error', () => undefined); }
  async onModuleDestroy() { await this.queue?.close(); }

  // ---- Writing messages -----------------------------------------------------

  async render(centre: Centre, type: TemplateType, vars: Record<string, string>) {
    const custom = await this.db.t.smsTemplate.findUnique({ where: { centreId_type: { centreId: centre.id, type } } });
    const lang = centre.smsLang as Lang;
    return renderSms(custom?.text ?? DEFAULT_TEMPLATES[lang][type], { centre: centre.smsName, ...vars }, !custom);
  }
  num(centre: Centre, n: string | number) { return centre.smsLang === 'bn' ? toBnDigits(n) : String(n); }
  money(centre: Centre, paisa: number) { return smsMoney(paisa, centre.smsLang as Lang); }
  studentName(centre: Centre, s: { name: string | null; no: number }) { return s.name ?? `#${this.num(centre, s.no)}`; }

  /** Adds money to or takes it from a centre. The caller must already hold the centre row lock. */
  private async ledger(tx: Tx, centreId: string, amountPaisa: number, reason: 'TOPUP' | 'TRIAL' | 'CHARGE' | 'REFUND' | 'ADJUST', key: string, messageId?: string, note?: string) {
    const c = await tx.centre.update({ where: { id: centreId }, data: { smsBalancePaisa: { increment: amountPaisa } }, select: { smsBalancePaisa: true } });
    await tx.smsLedger.create({ data: { createdAt: clock.now(), centreId, amountPaisa, balanceAfter: c.smsBalancePaisa, reason, key, messageId, note } });
    return c.smsBalancePaisa;
  }
  private async lockCentre(tx: Tx, centreId: string) {
    await tx.$queryRaw`SELECT id FROM centres WHERE id = ${centreId}::uuid FOR UPDATE`;
    return tx.centre.findUniqueOrThrow({ where: { id: centreId } });
  }
  async credit(tx: Tx, centreId: string, amountPaisa: number, reason: 'TOPUP' | 'TRIAL' | 'ADJUST', key: string, note?: string) {
    await this.lockCentre(tx, centreId);
    return this.ledger(tx, centreId, amountPaisa, reason, key, undefined, note);
  }
  private async charge(tx: Tx, m: Pick<SmsMessage, 'id' | 'centreId' | 'costPaisa'>) {
    if (!m.costPaisa) return;
    const n = await tx.smsLedger.count({ where: { centreId: m.centreId, messageId: m.id } });
    await this.ledger(tx, m.centreId, -m.costPaisa, 'CHARGE', `charge:${m.id}:${n}`, m.id);
  }
  private async refund(tx: Tx, m: Pick<SmsMessage, 'id' | 'centreId' | 'costPaisa'>) {
    if (!m.costPaisa) return;
    await this.lockCentre(tx, m.centreId);
    const n = await tx.smsLedger.count({ where: { centreId: m.centreId, messageId: m.id } });
    await this.ledger(tx, m.centreId, m.costPaisa, 'REFUND', `refund:${m.id}:${n}`, m.id);
  }

  cost(list: Pick<Outgoing, 'text' | 'isSample'>[]) {
    const parts = list.reduce((n, m) => n + smsParts(m.text).parts, 0);
    const paid = list.reduce((n, m) => n + (m.isSample ? 0 : smsParts(m.text).parts), 0);
    return { recipients: list.length, parts, costPaisa: paid * SMS_PRICE_PAISA };
  }

  /**
   * Saves messages and takes their price, inside the caller's transaction. The same key is never saved twice.
   * With too little balance: `requireBalance` rejects everything, otherwise the message is kept as NO_BALANCE.
   */
  async enqueue(tx: Tx, centreId: string, list: Outgoing[], opt: { userId?: string; requireBalance?: boolean } = {}) {
    const result = { queued: 0, noBalance: 0, skipped: 0, ids: [] as string[] };
    if (!list.length) return result;
    const centre = await this.lockCentre(tx, centreId);
    const existing = new Set((await tx.smsMessage.findMany({ where: { centreId, dedupeKey: { in: list.map((m) => m.key) } }, select: { dedupeKey: true } })).map((m) => m.dedupeKey));
    let balance = centre.smsBalancePaisa;
    const now = clock.now();
    const fresh = list.filter((m) => !existing.has(m.key) && existing.add(m.key));
    result.skipped = list.length - fresh.length;
    if (opt.requireBalance && this.cost(fresh).costPaisa > balance) throw new AppError('LOW_BALANCE');
    for (const m of fresh) {
      const { parts } = smsParts(m.text);
      const costPaisa = m.isSample ? 0 : parts * SMS_PRICE_PAISA;
      const ok = costPaisa <= balance;
      const row = await tx.smsMessage.create({
        data: {
          centreId, studentId: m.studentId, type: m.type, recipient: m.to, text: m.text, parts, costPaisa, status: ok ? 'QUEUED' : 'NO_BALANCE', testMode: smsTestMode() || !!m.isSample,
          isSample: !!m.isSample, dedupeKey: m.key, nextAttemptAt: TIMED.has(m.type) ? nextAllowed(now) : now, createdById: opt.userId, createdAt: now,
        },
      });
      if (ok) { balance -= costPaisa; await this.charge(tx, row); result.queued++; result.ids.push(row.id); } else result.noBalance++;
    }
    if (centre.smsBalancePaisa >= centre.lowBalancePaisa && balance < centre.lowBalancePaisa) await this.warnLow(tx, centre, balance);
    return result;
  }
  private async warnLow(tx: Tx, centre: Centre, balance: number) {
    const owners = await tx.member.findMany({ where: { centreId: centre.id, role: 'OWNER', active: true }, include: { user: { select: { email: true } } } });
    for (const o of owners) this.mail.send({ to: o.user.email, subject: `এসএমএস ব্যালেন্স কম / SMS balance is low - ${centre.name}`, text: `${centre.name}: ৳${this.money(centre, balance)}\nব্যালেন্স শেষ হলে অভিভাবক এসএমএস পাবেন না। হাজিরা ও ফি জমা চলবে।\nAt zero, guardians get no SMS. Attendance and fees still save.\n${config.WEB_URL}/app/messages` });
  }

  /** Call after the transaction commits. If Redis is away, the sweep picks the messages up later. */
  kick(ids: string[]) {
    if (this.queue && ids.length) this.queue.addBulk(ids.map((id) => ({ name: 'send', data: { id }, opts: { jobId: `${id}-${Date.now()}` } }))).catch(() => undefined);
  }

  // ---- Sending ----------------------------------------------------------------

  /** Finds everything that should go now. Safe to run at any time, on any number of servers. */
  async sweep(limit = 500) {
    const now = clock.now();
    const due = await this.db.root.smsMessage.findMany({ where: { status: 'QUEUED', nextAttemptAt: { lte: now } }, select: { id: true }, orderBy: { nextAttemptAt: 'asc' }, take: limit });
    for (let i = 0; i < due.length; i += 10) await Promise.all(due.slice(i, i + 10).map((m) => this.process(m.id)));
    // A server died while sending: nobody knows whether it went out, so do not send again by ourselves.
    const stuck = await this.db.root.smsMessage.findMany({ where: { status: 'SENDING', claimedAt: { lt: new Date(now.getTime() - 10 * 60_000) } }, take: limit });
    for (const m of stuck) await this.fail(m, 'unknown: server stopped while sending', 'SENDING');
    await this.pollReports(now);
    return due.length;
  }
  private async pollReports(now: Date) {
    const sent = await this.db.root.smsMessage.findMany({ where: { status: 'SENT', providerId: { not: null }, nextAttemptAt: { lte: now }, sentAt: { gt: new Date(now.getTime() - 2 * 86_400_000) } }, orderBy: { nextAttemptAt: 'asc' }, take: 50 });
    for (const m of sent) {
      const r = await this.gateway.report(m.providerId!);
      if (r) await this.applyReport(m, r);
      // No news yet: ask again later, less and less often.
      else await this.db.root.smsMessage.updateMany({ where: { id: m.id, status: 'SENT' }, data: { nextAttemptAt: new Date(now.getTime() + Math.max(60_000, (now.getTime() - m.sentAt!.getTime()) / 2)) } });
    }
  }
  private async applyReport(m: SmsMessage, r: 'DELIVERED' | 'FAILED' | null) {
    if (r === 'DELIVERED') await this.db.root.smsMessage.updateMany({ where: { id: m.id, status: 'SENT' }, data: { status: 'DELIVERED' } });
    if (r === 'FAILED') await this.fail(m, 'not delivered', 'SENT');
  }
  async webhook(providerId: string, status: 'DELIVERED' | 'FAILED') {
    const m = providerId ? await this.db.root.smsMessage.findFirst({ where: { providerId } }) : null;
    if (m) await this.applyReport(m, status);
  }

  async process(id: string) {
    const now = clock.now();
    const m = await this.db.root.smsMessage.findUnique({ where: { id } });
    if (!m || m.status !== 'QUEUED' || m.nextAttemptAt > now) return;
    if (TIMED.has(m.type) && isQuiet(now)) {
      await this.db.root.smsMessage.updateMany({ where: { id, status: 'QUEUED' }, data: { nextAttemptAt: nextAllowed(now) } });
      return;
    }
    // Only one worker can win this update.
    const { count } = await this.db.root.smsMessage.updateMany({ where: { id, status: 'QUEUED', nextAttemptAt: { lte: now } }, data: { status: 'SENDING', claimedAt: now, attempts: { increment: 1 } } });
    if (!count) return;
    const r = await this.gateway.send(m.recipient, m.text, m.isSample).catch((e: Error) => ({ kind: 'unknown' as const, error: e.message }));
    if (r.kind === 'sent') {
      await this.db.root.smsMessage.update({ where: { id }, data: { status: 'SENT', sentAt: clock.now(), nextAttemptAt: clock.now(), providerId: r.providerId || null, error: null } });
    } else if (r.kind === 'retry' && m.attempts < BACKOFF_MIN.length) {
      const next = new Date(now.getTime() + BACKOFF_MIN[m.attempts]! * 60_000);
      await this.db.root.smsMessage.update({ where: { id }, data: { status: 'QUEUED', nextAttemptAt: TIMED.has(m.type) ? nextAllowed(next) : next, error: r.error } });
    } else {
      this.log.warn(`Message ${id} failed: ${r.error}`);
      await this.fail(m, r.error, 'SENDING');
    }
  }
  /** Moves to FAILED and refunds, once. */
  private fail(m: SmsMessage, error: string, from: 'SENDING' | 'SENT') {
    return this.db.tx(async (tx) => {
      const { count } = await tx.smsMessage.updateMany({ where: { id: m.id, centreId: m.centreId, status: from }, data: { status: 'FAILED', error } });
      if (count) await this.refund(tx, m);
    });
  }
  /** Stops messages that have not left yet, and gives the money back. */
  async cancel(tx: Tx, centreId: string, where: Prisma.SmsMessageWhereInput) {
    const list = await tx.smsMessage.findMany({ where: { ...where, centreId, status: { in: ['QUEUED', 'NO_BALANCE'] } } });
    for (const m of list) {
      const { count } = await tx.smsMessage.updateMany({ where: { id: m.id, centreId, status: m.status }, data: { status: 'CANCELLED' } });
      if (count && m.status === 'QUEUED') await this.refund(tx, m);
    }
    return list.length;
  }
  /** Like cancel, but also frees the key, so a corrected message can be made later. Returns what was really stopped. */
  async withdraw(tx: Tx, centreId: string, where: Prisma.SmsMessageWhereInput) {
    const list = await tx.smsMessage.findMany({ where: { ...where, centreId, status: { in: ['QUEUED', 'NO_BALANCE'] } } });
    const stopped: SmsMessage[] = [];
    for (const m of list) {
      await this.cancel(tx, centreId, { id: m.id });
      const { count } = await tx.smsMessage.updateMany({ where: { id: m.id, centreId, status: 'CANCELLED' }, data: { dedupeKey: `${m.dedupeKey}:old:${m.id}` } });
      if (count) stopped.push(m);
    }
    return stopped;
  }

  private async owed(tx: Tx, centreId: string, studentId: string) {
    const { _sum: s } = await tx.due.aggregate({ where: { centreId, studentId, status: { in: ['UNPAID', 'PARTIAL'] } }, _sum: { amountPaisa: true, paidPaisa: true, writtenOffPaisa: true } });
    return (s.amountPaisa ?? 0) - (s.paidPaisa ?? 0) - (s.writtenOffPaisa ?? 0);
  }
  private async reminderText(tx: Tx, centre: Centre, studentId: string, due: number) {
    const s = await tx.student.findFirstOrThrow({ where: { id: studentId, centreId: centre.id }, select: { name: true, no: true } });
    return this.render(centre, 'REMINDER', { student: this.studentName(centre, s), due: this.money(centre, due) });
  }
  /** Call when a student's due changes. A waiting reminder is stopped, or replaced by one with the right amount. */
  async refreshReminders(tx: Tx, centreId: string, studentId: string) {
    const where = { centreId, studentId, type: 'REMINDER' as const };
    if (!(await tx.smsMessage.count({ where: { ...where, status: { in: ['QUEUED', 'NO_BALANCE'] } } }))) return;
    const due = await this.owed(tx, centreId, studentId);
    if (!due) { await this.withdraw(tx, centreId, where); return; }
    const centre = await this.lockCentre(tx, centreId);
    const text = await this.reminderText(tx, centre, studentId, due);
    // Without balance it stays as it is: sending it again writes the text anew.
    for (const m of await this.withdraw(tx, centreId, { ...where, status: 'QUEUED', text: { not: text } })) {
      await this.enqueue(tx, centreId, [{ studentId, type: 'REMINDER', to: m.recipient, text, key: m.dedupeKey, isSample: m.isSample }], { userId: m.createdById ?? undefined });
    }
  }
  /** A message that failed earlier may have become untrue. Returns it ready to send, or null. */
  private async stillTrue(tx: Tx, centre: Centre, m: SmsMessage): Promise<SmsMessage | null> {
    const { centreId, studentId } = m;
    const [, id, , marks] = m.dedupeKey.split(':');
    if (!studentId || !id) return m;
    switch (m.type) {
      case 'ABSENCE': return (await tx.attendance.count({ where: { centreId, sessionId: id, studentId, status: 'ABSENT' } })) ? m : null;
      case 'RECEIPT': return (await tx.payment.count({ where: { centreId, id, reversedBy: null } })) ? m : null;
      case 'RESULT': {
        const now = await tx.mark.findFirst({ where: { centreId, examId: id, studentId } });
        return now && now.marks !== null && String(Number(now.marks)) === marks ? m : null;
      }
      case 'REMINDER': {
        const due = await this.owed(tx, centreId, studentId);
        if (!due) return null;
        const text = await this.reminderText(tx, centre, studentId, due);
        const { parts } = smsParts(text);
        return tx.smsMessage.update({ where: { id: m.id, centreId }, data: { text, parts, costPaisa: m.isSample ? 0 : parts * SMS_PRICE_PAISA } });
      }
      default: return m;
    }
  }
  /** Puts back a message stopped by correction, e.g. absent -> present -> absent. */
  async revive(tx: Tx, centreId: string, keys: string[]) {
    const ids: string[] = [];
    for (const m of await tx.smsMessage.findMany({ where: { centreId, dedupeKey: { in: keys }, status: 'CANCELLED', recipient: { not: '' } } })) if (await this.requeue(tx, m)) ids.push(m.id);
    return ids;
  }
  private async requeue(tx: Tx, m: SmsMessage) {
    const centre = await this.lockCentre(tx, m.centreId);
    const ok = centre.smsBalancePaisa >= m.costPaisa;
    const now = clock.now();
    const { count } = await tx.smsMessage.updateMany({
      where: { id: m.id, centreId: m.centreId, status: m.status },
      data: { status: ok ? 'QUEUED' : 'NO_BALANCE', testMode: smsTestMode() || m.isSample, attempts: 0, error: null, nextAttemptAt: TIMED.has(m.type) ? nextAllowed(now) : now },
    });
    if (count && ok) await this.charge(tx, m);
    return !!count && ok;
  }
  async resend(ctx: CentreCtx, id: string) {
    await this.db.tx(async (tx) => {
      const where = { id, centreId: ctx.centreId, status: { in: ['FAILED' as const, 'NO_BALANCE' as const] }, recipient: { not: '' } };
      // Same lock as payments, so the amount cannot change while we look at it.
      const who = await tx.smsMessage.findFirst({ where, select: { studentId: true } });
      if (who?.studentId) await tx.$queryRaw`SELECT id FROM students WHERE id = ${who.studentId}::uuid AND "centreId" = ${ctx.centreId}::uuid FOR UPDATE`;
      const found = await tx.smsMessage.findFirst({ where });
      if (!found) throw new AppError('NOT_FOUND');
      const m = await this.stillTrue(tx, ctx.centre, found);
      if (!m) throw new AppError('SMS_OUTDATED');
      if (!(await this.requeue(tx, m))) throw new AppError('LOW_BALANCE');
    });
    this.kick([id]);
    return { ok: true };
  }

  // ---- Bulk: preview first, then send -----------------------------------------

  private async bulk(ctx: CentreCtx, list: Outgoing[], excluded: number, preview: boolean) {
    const seen = new Set((await this.db.t.smsMessage.findMany({ where: { centreId: ctx.centreId, dedupeKey: { in: list.map((m) => m.key) } }, select: { dedupeKey: true } })).map((m) => m.dedupeKey));
    const fresh = list.filter((m) => !seen.has(m.key));
    const c = await this.db.t.centre.findUniqueOrThrow({ where: { id: ctx.centreId } });
    const timed = !!fresh[0] && TIMED.has(fresh[0].type) && isQuiet(clock.now());
    const info = {
      ...this.cost(fresh), balancePaisa: c.smsBalancePaisa, alreadySent: list.length - fresh.length, excluded, testMode: smsTestMode(),
      sendAt: timed ? nextAllowed(clock.now()).toISOString() : null, sample: fresh[0]?.text ?? null,
    };
    if (preview) return info;
    const r = await this.db.tx((tx) => this.enqueue(tx, ctx.centreId, list, { userId: ctx.user.id, requireBalance: true }), 60_000);
    this.kick(r.ids);
    return { ...info, queued: r.queued };
  }
  send(ctx: CentreCtx, list: Outgoing[], excluded: number, preview: boolean) { return this.bulk(ctx, list, excluded, preview); }

  async reminders(ctx: CentreCtx, studentIds: string[], preview: boolean) {
    const ids = [...new Set(studentIds)];
    const [students, dues] = await Promise.all([
      this.db.t.student.findMany({ where: { centreId: ctx.centreId, id: { in: ids } }, select: targetSelect }),
      this.db.t.due.findMany({ where: { centreId: ctx.centreId, studentId: { in: ids }, status: { in: ['UNPAID', 'PARTIAL'] } } }),
    ]);
    const list: Outgoing[] = [];
    for (const s of students) {
      const due = dues.filter((d) => d.studentId === s.id).reduce((n, d) => n + d.amountPaisa - d.paidPaisa - d.writtenOffPaisa, 0);
      if (!due || s.smsOptOut || !s.guardian) continue;
      const text = await this.render(ctx.centre, 'REMINDER', { student: this.studentName(ctx.centre, s), due: this.money(ctx.centre, due) });
      list.push({ studentId: s.id, type: 'REMINDER', to: s.guardian.phone, text, key: `reminder:${s.id}:${today()}`, isSample: s.isSample });
    }
    return this.bulk(ctx, list, ids.length - list.length, preview);
  }

  async notice(ctx: CentreCtx, d: { batchId?: string | null; text: string; key: string; preview: boolean }) {
    if (d.batchId && !(await this.db.t.batch.count({ where: { id: d.batchId, centreId: ctx.centreId } }))) throw new AppError('NOT_FOUND');
    const students = await this.db.t.student.findMany({
      where: { centreId: ctx.centreId, status: 'ACTIVE', ...(d.batchId ? { enrolments: { some: { batchId: d.batchId, endDate: null } } } : {}) }, select: targetSelect,
    });
    const byPhone = new Map<string, Outgoing>();
    let excluded = 0;
    for (const s of students) {
      if (s.smsOptOut || !s.guardian) { excluded++; continue; }
      // Brothers and sisters: one guardian gets one notice.
      if (!byPhone.has(s.guardian.phone)) byPhone.set(s.guardian.phone, { type: 'NOTICE', to: s.guardian.phone, text: d.text, key: `notice:${d.key}:${s.guardian.phone}`, isSample: s.isSample });
    }
    return this.bulk(ctx, [...byPhone.values()], excluded, d.preview);
  }
}
