import { Body, Controller, Get, Headers, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import * as s from '@batchkhata/shared';
import { config, smsTestMode } from '../common/config';
import { Db } from '../common/db';
import { Id, Me, Office, Public, Roles, Zod, type CentreCtx } from '../common/http';
import { audit } from '../common/services';
import { AppError, sha256 } from '../common/util';
import { SmsService } from './sms.service';

const listQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1), type: z.enum(s.SMS_TYPES).optional(),
  status: z.enum(['QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'FAILED', 'NO_BALANCE', 'CANCELLED']).optional(),
});
const reportSchema = z.object({ id: z.string().min(1).max(200), status: z.enum(['DELIVERED', 'FAILED']) });

@Controller('sms')
@Office()
export class SmsController {
  constructor(private readonly db: Db, private readonly sms: SmsService) {}

  @Get('messages') async list(@Me() me: CentreCtx, @Query(new Zod(listQuery)) q: z.infer<typeof listQuery>) {
    const where = { centreId: me.centreId, type: q.type, status: q.status };
    const [total, rows] = await Promise.all([
      this.db.t.smsMessage.count({ where }), this.db.t.smsMessage.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * 50, take: 50 }),
    ]);
    return { total, rows: rows.map((m) => ({ id: m.id, type: m.type, status: m.status, recipient: s.localPhone(m.recipient), text: m.text, parts: m.parts, costPaisa: m.costPaisa, testMode: m.testMode, error: m.error, createdAt: m.createdAt, sendAt: m.status === 'QUEUED' ? m.nextAttemptAt : null })) };
  }
  @Get('summary') async summary(@Me() me: CentreCtx) {
    const [c, ledger, custom] = await Promise.all([
      this.db.t.centre.findUniqueOrThrow({ where: { id: me.centreId } }),
      this.db.t.smsLedger.findMany({ where: { centreId: me.centreId, reason: { in: ['TOPUP', 'TRIAL', 'ADJUST'] } }, orderBy: { createdAt: 'desc' }, take: 20 }),
      this.db.t.smsTemplate.findMany({ where: { centreId: me.centreId } }),
    ]);
    const defaults = s.DEFAULT_TEMPLATES[c.smsLang as s.Lang];
    return {
      balancePaisa: c.smsBalancePaisa, lowBalancePaisa: c.lowBalancePaisa, pricePaisa: s.SMS_PRICE_PAISA, testMode: smsTestMode(), smsName: c.smsName,
      topups: ledger.map((l) => ({ id: l.id, amountPaisa: l.amountPaisa, reason: l.reason, note: l.note, createdAt: l.createdAt })),
      templates: s.TEMPLATE_TYPES.map((type) => ({ type, text: custom.find((t) => t.type === type)?.text ?? defaults[type], custom: custom.some((t) => t.type === type), default: defaults[type] })),
    };
  }
  @Post('messages/:id/resend') @HttpCode(200) resend(@Me() me: CentreCtx, @Param('id', Id) id: string) { return this.sms.resend(me, id); }
  @Post('reminders') @HttpCode(200) reminders(@Me() me: CentreCtx, @Body(new Zod(s.reminderSchema)) d: z.infer<typeof s.reminderSchema>) { return this.sms.reminders(me, d.studentIds, d.preview); }
  @Post('notices') @HttpCode(200) notices(@Me() me: CentreCtx, @Body(new Zod(s.noticeSchema)) d: z.infer<typeof s.noticeSchema>) { return this.sms.notice(me, d); }

  @Roles('OWNER') @Put('templates') async template(@Me() me: CentreCtx, @Body(new Zod(s.templateSchema)) d: z.infer<typeof s.templateSchema>) {
    if (d.text && s.unknownVars(d.type, d.text).length) throw new AppError('VALIDATION', s.unknownVars(d.type, d.text));
    await this.db.tx(async (tx) => {
      const key = { centreId_type: { centreId: me.centreId, type: d.type } };
      const old = await tx.smsTemplate.findUnique({ where: key });
      if (d.text) await tx.smsTemplate.upsert({ where: key, create: { centreId: me.centreId, type: d.type, text: d.text }, update: { text: d.text } });
      else await tx.smsTemplate.deleteMany({ where: { centreId: me.centreId, type: d.type } });
      await audit(tx, me, { action: 'sms.template', entity: 'sms_template', entityId: d.type, old: { text: old?.text ?? null }, new: { text: d.text } });
    });
    return { ok: true };
  }
}

@Controller('webhooks')
@Public()
export class SmsWebhookController {
  constructor(private readonly sms: SmsService) {}
  @Post('sms') @HttpCode(200) async report(@Headers('x-webhook-secret') secret: string | undefined, @Body(new Zod(reportSchema)) d: z.infer<typeof reportSchema>) {
    if (!config.SMS_WEBHOOK_SECRET || !timingSafeEqual(Buffer.from(sha256(secret ?? '')), Buffer.from(sha256(config.SMS_WEBHOOK_SECRET)))) throw new AppError('NOT_FOUND');
    await this.sms.webhook(d.id, d.status);
    return { ok: true };
  }
}
