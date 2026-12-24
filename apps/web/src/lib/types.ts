import type { AccessState, Day, ErrorCode, Lang, Method, Plan, Role, SmsType, TemplateType } from '@batchkhata/shared/client';

export interface Me {
  user: { id: string; name: string; phone: string; email: string; phoneVerified: boolean; isPlatformAdmin: boolean };
  centres: { id: string; name: string; role: Role }[];
  canCreateCentre: boolean; phoneCodeRequired: boolean; smsTestMode: boolean; smsPricePaisa: number;
  centre: null | { id: string; name: string; role: Role; memberId: string; address: string | null; area: string; phone: string | null; plan: Plan; access: Access; suspendReason: string | null; smsBalancePaisa?: number; lowBalance?: boolean; autoAbsenceSms: boolean; autoReceiptSms: boolean };
}
export interface Access { state: AccessState; daysLeft: number; deleteAfter: string }
export interface Batch { id: string; name: string; subject: string; days: Day[]; startTime: string | null; endTime: string | null; teacherId: string | null; teacher: string | null; students: number; feePaisa?: number; isSample: boolean }
export interface StudentRow { id: string; no: number; name: string | null; className: string | null; isSample: boolean; batches: { id: string; name: string }[]; guardianPhone?: string | null; duePaisa?: number }
export interface Due { id: string; month: string; kind: 'MONTHLY' | 'OPENING'; batch: string; feePaisa: number; discountPaisa: number; amountPaisa: number; paidPaisa: number; writtenOffPaisa: number; duePaisa: number; status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'WRITTEN_OFF' }
export interface Student {
  id: string; no: number; name: string | null; className: string | null; school: string | null; status: 'ACTIVE' | 'LEFT' | 'DELETED'; isSample: boolean; joinedOn: string;
  attendance: { total: number; absent: number; recentAbsences: { date: string; batch: string }[] };
  results: { examId: string; exam: string; date: string; marks: number | null; fullMarks: number }[];
  enrolments: { id: string; batchId: string; batch: string; startDate: string; endDate: string | null; feePaisa?: number; discountPaisa?: number; discountReason?: string | null; billFromMonth?: string }[];
  guardianName?: string | null; guardianPhone?: string | null; smsOptOut?: boolean; duePaisa?: number; advancePaisa?: number; dues?: Due[];
  payments?: { id: string; receiptNo: number; kind: 'PAYMENT' | 'REVERSAL'; amountPaisa: number; method: Method; createdAt: string; collectedBy: string; reversed: boolean }[];
}
export interface DuesList { totals: { amountPaisa: number; paidPaisa: number; writtenOffPaisa: number; duePaisa: number }; students: { id: string; no: number; name: string | null; className: string | null; left: boolean; guardianPhone: string | null; canSms: boolean; duePaisa: number; lastReminderAt: string | null; dues: Due[] }[] }
export interface Receipt {
  id: string; receiptNo: number; kind: 'PAYMENT' | 'REVERSAL'; amountPaisa: number; method: Method; trxId: string | null; note: string | null; createdAt: string;
  student: { id: string; no: number; name: string | null; className: string | null; guardianPhone: string | null; smsOptOut: boolean }; centre: { name: string; address: string; phone: string | null }; collectedBy: string;
  lines: { month: string; batch: string; kind: 'MONTHLY' | 'OPENING'; amountPaisa: number }[]; dueAfterPaisa: number; advanceAfterPaisa: number;
  reversedBy: { id: string; receiptNo: number; reason: string | null } | null; reverses: { id: string; receiptNo: number } | null; sms: { status: SmsStatus; testMode: boolean } | null;
}
export interface Cash { date: string; totalPaisa: number; people: { memberId: string; name: string; totalPaisa: number; reversedPaisa: number; byMethod: Partial<Record<Method, number>> }[]; payments: { id: string; receiptNo: number; kind: 'PAYMENT' | 'REVERSAL'; amountPaisa: number; method: Method; createdAt: string; collectedBy: string; student: { id: string; name: string | null; no: number } }[] }
export interface AttendanceBatch { id: string; name: string; subject: string; startTime: string | null; scheduled: boolean; students: { id: string; no: number; name: string | null }[]; session: null | { confirmedAt: string; confirmedBy: string; absentIds: string[] } }
export interface AttendanceDay { date: string; smsOn: boolean; pricePaisa: number; batches: AttendanceBatch[] }
export interface ExamRow { id: string; name: string; batchId: string; batch: string; date: string; fullMarks: number; entered: number }
export interface Exam extends Omit<ExamRow, 'entered'> { subject: string; centre: string; average: number | null; highest: number | null; absent: number; students: { id: string; no: number; name: string | null; entered: boolean; marks: number | null; rank: number | null }[] }
export type SmsStatus = 'QUEUED' | 'SENDING' | 'SENT' | 'DELIVERED' | 'FAILED' | 'NO_BALANCE' | 'CANCELLED';
export interface SmsRow { id: string; type: SmsType; status: SmsStatus; recipient: string; text: string; parts: number; costPaisa: number; testMode: boolean; error: string | null; createdAt: string; sendAt: string | null }
export interface SmsSummary { balancePaisa: number; lowBalancePaisa: number; pricePaisa: number; testMode: boolean; smsName: string; topups: { id: string; amountPaisa: number; reason: 'TOPUP' | 'TRIAL' | 'ADJUST'; note: string | null; createdAt: string }[]; templates: { type: TemplateType; text: string; custom: boolean; default: string }[] }
export interface SmsPreview { recipients: number; parts: number; costPaisa: number; balancePaisa: number; alreadySent: number; excluded: number; testMode: boolean; sendAt: string | null; sample: string | null }
export interface Home { date: string; month: string; absentToday: number; attendanceDone: number; batches: number; toMark: { id: string; name: string }[]; office: null | { collectedPaisa: number; duePaisa: number; studentsDue: number; newStudents: number; activeStudents: number; hasSample: boolean; trend: { month: string; collectedPaisa: number }[]; billedPaisa: number; billedPaidPaisa: number; todayPaisa: number; collectedBeforePaisa: number; topDues: { id: string; no: number; name: string | null; fees: number; duePaisa: number }[]; recent: { id: string; receiptNo: number; kind: 'PAYMENT' | 'REVERSAL'; amountPaisa: number; method: Method; createdAt: string; student: { no: number; name: string | null } }[]; steps: { batch: boolean; students: boolean; payment: boolean; invite: boolean } } }
export interface Insights {
  activeStudents: number; months: { month: string; billedPaisa: number; paidPaisa: number; collectedPaisa: number; marked: number; absent: number; joined: number; left: number }[];
  methods: { method: Method; amountPaisa: number }[]; people: { id: string; name: string; amountPaisa: number }[]; ages: { duePaisa: number; students: number }[];
  batches: { id: string; name: string; students: number; billedPaisa: number; paidPaisa: number; duePaisa: number; marked: number; absent: number }[];
}
export interface ReportTable { title: string; dated: boolean; columns: { label: string; type: 'text' | 'date' | 'money' | 'number' }[]; rows: (string | number | null)[][] }
export interface Member { id: string; name: string; role: Role; active: boolean; phone?: string; email?: string }
export interface Settings { name: string; smsName: string; area: string; address: string | null; phone: string | null; smsLang: Lang; autoAbsenceSms: boolean; autoReceiptSms: boolean; lowBalancePaisa: number }
export interface Billing { plan: Plan; access: Access; trialEndsAt: string; paidUntil: string | null; activeStudents: number; payments: { id: string; plan: Plan; startsAt: string; endsAt: string; amountPaisa: number; method: Method; trxId: string | null }[] }
export interface ImportPreview { rows: { row: number; data: { name: string; className: string; guardianPhone: string; batch: string; [k: string]: unknown }; errors: string[]; state: 'new' | 'enrol' | 'duplicate' | 'error' }[]; summary: { new: number; enrol: number; duplicate: number; error: number } }
export type { ErrorCode };
