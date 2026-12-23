import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4100),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  WEB_URL: z.url(),
  WORKER: z.enum(['on', 'off']).default('on'),
  SMS_PROVIDER: z.enum(['dummy', 'smsnetbd', 'http']).default('dummy'),
  SMS_DUMMY_MODE: z.enum(['success', 'fail', 'down', 'delay']).default('success'),
  SMSNETBD_API_KEY: z.string().optional(),
  SMSNETBD_SENDER_ID: z.string().optional(),
  SMS_HTTP_URL: z.string().optional(),
  SMS_HTTP_TOKEN: z.string().optional(),
  SMS_WEBHOOK_SECRET: z.string().min(16).optional(),
  MAIL_PROVIDER: z.enum(['dummy', 'smtp']).default('dummy'),
  MAIL_DUMMY_FILE: z.string().optional(),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('BatchKhata <no-reply@localhost>'),
  /** Staging runs with NODE_ENV=production but may use the dummy mail gateway. */
  STAGING: z.enum(['true', 'false']).default('false'),
}).superRefine((c, ctx) => {
  const need = (ok: unknown, message: string) => { if (!ok) ctx.addIssue({ code: 'custom', message }); };
  if (c.SMS_PROVIDER === 'smsnetbd') need(c.SMSNETBD_API_KEY, 'SMSNETBD_API_KEY is required');
  if (c.SMS_PROVIDER === 'http') need(c.SMS_HTTP_URL && c.SMS_HTTP_TOKEN, 'SMS_HTTP_URL and SMS_HTTP_TOKEN are required');
  if (c.MAIL_PROVIDER === 'smtp') need(c.SMTP_URL, 'SMTP_URL is required');
  if (c.NODE_ENV === 'production' && c.STAGING === 'false') need(c.MAIL_PROVIDER === 'smtp', 'Production needs MAIL_PROVIDER=smtp, or people cannot confirm their email');
});
export type Config = z.infer<typeof schema>;

const clean = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ''));
const parsed = schema.safeParse(clean);
if (!parsed.success) {
  console.error('Bad configuration:\n' + parsed.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n'));
  process.exit(1);
}
/** Mutable on purpose: tests switch the dummy gateway mode. */
export const config: Config = parsed.data;
export const smsTestMode = () => config.SMS_PROVIDER === 'dummy';
