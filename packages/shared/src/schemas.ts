import { z } from 'zod';
import { DAYS, isDate } from './dates';
import { normalizePhone } from './phone';
import { METHODS, ROLES } from './enums';
import { PLAN_KEYS } from './plans';
import { TEMPLATE_TYPES } from './sms';

const text = (max: number) => z.string().trim().min(1).max(max);
const optText = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
export const zPhone = z.string().max(30).transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) { ctx.addIssue({ code: 'custom', message: 'phone' }); return z.NEVER; }
  return p;
});
export const zDate = z.string().refine(isDate, 'date');
export const zMonth = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);
export const zPaisa = z.number().int().min(0).max(100_000_000);
const zEmail = z.string().trim().toLowerCase().pipe(z.email().max(200));
const zPassword = z.string().min(8).max(200);
export const zId = z.uuid();
const zLang = z.enum(['bn', 'en']);


export const signupSchema = z.object({
  name: text(100), phone: zPhone, email: zEmail, password: zPassword, acceptTerms: z.literal(true),
  invite: z.string().max(200).nullish(), lang: zLang.default('bn'),
});
export const waitlistSchema = z.object({ name: text(100), phone: zPhone, email: zEmail, centreName: text(100), area: text(100), students: z.number().int().min(1).max(10000) });
export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const loginSchema = z.object({ login: text(200), password: z.string().min(1).max(200) });
export const forgotSchema = z.object({ email: zEmail, lang: zLang.default('bn') });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password: zPassword });
export const changePasswordSchema = z.object({ current: z.string().min(1).max(200), password: zPassword });
export const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/) });
export const switchCentreSchema = z.object({ centreId: zId });

export const createCentreSchema = z.object({ name: text(100), area: text(100), students: z.number().int().min(1).max(10000), guardianConsent: z.literal(true) });
export const updateCentreSchema = z.object({
  name: text(100), smsName: text(20), area: text(100), address: optText(200), phone: zPhone.nullish(),
  smsLang: zLang, autoAbsenceSms: z.boolean(), autoReceiptSms: z.boolean(), lowBalancePaisa: zPaisa,
});
export const inviteSchema = z.object({ name: text(100), role: z.enum(ROLES) });
export const updateMemberSchema = z.object({ role: z.enum(ROLES).optional(), active: z.boolean().optional() });

export const batchSchema = z.object({
  name: text(80), subject: text(80), teacherId: zId.nullish(), days: z.array(z.enum(DAYS)).max(7), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullish(),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullish(), feePaisa: zPaisa,
});
export const enrolSchema = z.object({
  batchId: zId, startDate: zDate, billFromMonth: zMonth.nullish(), discountPaisa: zPaisa.default(0), discountReason: optText(200), openingDuePaisa: zPaisa.default(0),
}).refine((v) => v.discountPaisa === 0 || v.discountReason, { path: ['discountReason'], message: 'reason' });
const studentBase = z.object({
  name: text(100), className: optText(40), school: optText(120), guardianName: optText(100), guardianPhone: zPhone, smsOptOut: z.boolean().default(false),
});
export const createStudentSchema = studentBase.extend({ enrolment: enrolSchema.nullish() });
export const updateStudentSchema = studentBase;
export const discountSchema = z.object({ discountPaisa: zPaisa, discountReason: optText(200) }).refine((v) => v.discountPaisa === 0 || v.discountReason, { path: ['discountReason'], message: 'reason' });
export const leaveSchema = z.object({ endDate: zDate, reason: optText(200) });
export const moveSchema = z.object({ batchId: zId, date: zDate, billFrom: z.enum(['THIS_MONTH', 'NEXT_MONTH']).default('NEXT_MONTH') });

export const importRowSchema = z.object({
  row: z.number().int(), name: text(100), className: optText(40), school: optText(120), guardianName: optText(100), guardianPhone: zPhone,
  batch: optText(80), joinDate: zDate.nullish(), discountPaisa: zPaisa.default(0), discountReason: optText(200), openingDuePaisa: zPaisa.default(0),
}).refine((v) => v.discountPaisa === 0 || v.discountReason, { path: ['discountReason'], message: 'reason' })
  .refine((v) => v.batch || (!v.discountPaisa && !v.openingDuePaisa), { path: ['batch'], message: 'batch' });
export type ImportRow = z.infer<typeof importRowSchema>;
export const importCommitSchema = z.object({ rows: z.array(z.unknown()).min(1).max(1000) });

export const paymentSchema = z.object({
  studentId: zId, amountPaisa: zPaisa.min(1), method: z.enum(METHODS), trxId: optText(60), note: optText(200),
  idempotencyKey: zId, sendSms: z.boolean().default(false), allowDuplicateTrx: z.boolean().default(false),
});
export const reasonSchema = z.object({ reason: text(200) });
export const adjustDueSchema = z.object({ amountPaisa: zPaisa, reason: text(200) });
export const generateDuesSchema = z.object({ month: zMonth });

export const attendanceSchema = z.object({ absentIds: z.array(zId).max(1000), markedAt: z.iso.datetime(), force: z.boolean().default(false) });
export const examSchema = z.object({ batchId: zId, name: text(60), date: zDate, fullMarks: z.number().int().min(1).max(1000) });
export const marksSchema = z.object({ marks: z.array(z.object({ studentId: zId, marks: z.number().min(0).max(1000).multipleOf(0.25).nullable() })).max(1000), clear: z.array(zId).max(1000).default([]) });

export const reminderSchema = z.object({ studentIds: z.array(zId).min(1).max(1000), preview: z.boolean().default(false) });
export const noticeSchema = z.object({ batchId: zId.nullish(), text: text(500), key: zId, preview: z.boolean().default(false) });
export const previewSchema = z.object({ preview: z.boolean().default(false) });
export const templateSchema = z.object({ type: z.enum(TEMPLATE_TYPES), text: z.string().trim().max(500).nullable() });

export const adminSettingsSchema = z.object({ signupMode: z.enum(['WAITLIST', 'OPEN']), trialSmsPaisa: zPaisa });
export const adminPaymentSchema = z.object({ plan: z.enum(PLAN_KEYS as [string, ...string[]]), months: z.number().int().min(1).max(24), amountPaisa: zPaisa, method: z.enum(METHODS), trxId: optText(60), note: optText(200), key: zId });
export const adminTopupSchema = z.object({ amountPaisa: z.number().int().min(-10_000_000).max(10_000_000).refine((v) => v !== 0), note: text(200), key: zId });
export const suspendSchema = z.object({ suspended: z.boolean(), reason: text(200) });
export const deleteCentreSchema = z.object({ confirmName: text(100) });
