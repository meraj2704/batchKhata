-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'ASSISTANT', 'TEACHER');

-- CreateEnum
CREATE TYPE "Plan" AS ENUM ('SMALL', 'STANDARD', 'PLUS');

-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'LEFT', 'DELETED');

-- CreateEnum
CREATE TYPE "DueStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID', 'WRITTEN_OFF');

-- CreateEnum
CREATE TYPE "DueKind" AS ENUM ('MONTHLY', 'OPENING');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('PAYMENT', 'REVERSAL');

-- CreateEnum
CREATE TYPE "Method" AS ENUM ('CASH', 'BKASH', 'NAGAD', 'BANK');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT');

-- CreateEnum
CREATE TYPE "SmsType" AS ENUM ('ABSENCE', 'RECEIPT', 'REMINDER', 'RESULT', 'NOTICE');

-- CreateEnum
CREATE TYPE "SmsStatus" AS ENUM ('QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'FAILED', 'NO_BALANCE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LedgerReason" AS ENUM ('TOPUP', 'TRIAL', 'CHARGE', 'REFUND', 'ADJUST');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "phoneVerifiedAt" TIMESTAMP(3),
    "isPlatformAdmin" BOOLEAN NOT NULL DEFAULT false,
    "canCreateCentre" BOOLEAN NOT NULL DEFAULT false,
    "termsAcceptedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "centreId" UUID,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tokens" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pending_signups" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "invitationId" UUID,
    "waitlistId" UUID,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_signups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waitlist_entries" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "centreName" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "students" INTEGER NOT NULL,
    "inviteTokenHash" TEXT,
    "inviteExpiresAt" TIMESTAMP(3),
    "joinedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "waitlist_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "signupMode" TEXT NOT NULL DEFAULT 'WAITLIST',
    "trialSmsPaisa" INTEGER NOT NULL DEFAULT 1500,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "centres" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "smsName" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "plan" "Plan" NOT NULL,
    "trialEndsAt" TIMESTAMP(3) NOT NULL,
    "paidUntil" TIMESTAMP(3),
    "suspendedAt" TIMESTAMP(3),
    "suspendReason" TEXT,
    "smsBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "lowBalancePaisa" INTEGER NOT NULL DEFAULT 3000,
    "smsLang" TEXT NOT NULL DEFAULT 'bn',
    "autoAbsenceSms" BOOLEAN NOT NULL DEFAULT true,
    "autoReceiptSms" BOOLEAN NOT NULL DEFAULT true,
    "guardianConsentAt" TIMESTAMP(3) NOT NULL,
    "guardianConsentBy" UUID NOT NULL,
    "receiptSeq" INTEGER NOT NULL DEFAULT 0,
    "studentSeq" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "centres_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "members" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardians" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "name" TEXT,
    "phone" TEXT NOT NULL,

    CONSTRAINT "guardians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "no" INTEGER NOT NULL,
    "name" TEXT,
    "className" TEXT,
    "school" TEXT,
    "guardianId" UUID,
    "smsOptOut" BOOLEAN NOT NULL DEFAULT false,
    "status" "StudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "joinedOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batches" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "teacherId" UUID,
    "days" TEXT[],
    "startTime" TEXT,
    "endTime" TEXT,
    "feePaisa" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrolments" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "endReason" TEXT,
    "billFromMonth" CHAR(7) NOT NULL,
    "discountPaisa" INTEGER NOT NULL DEFAULT 0,
    "discountReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrolments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dues" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "enrolmentId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "month" CHAR(7) NOT NULL,
    "kind" "DueKind" NOT NULL DEFAULT 'MONTHLY',
    "feePaisa" INTEGER NOT NULL,
    "discountPaisa" INTEGER NOT NULL DEFAULT 0,
    "amountPaisa" INTEGER NOT NULL,
    "paidPaisa" INTEGER NOT NULL DEFAULT 0,
    "writtenOffPaisa" INTEGER NOT NULL DEFAULT 0,
    "status" "DueStatus" NOT NULL DEFAULT 'UNPAID',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "receiptNo" INTEGER NOT NULL,
    "kind" "PaymentKind" NOT NULL DEFAULT 'PAYMENT',
    "amountPaisa" INTEGER NOT NULL,
    "method" "Method" NOT NULL,
    "trxId" TEXT,
    "note" TEXT,
    "collectedById" UUID NOT NULL,
    "recordedById" UUID NOT NULL,
    "reversesId" UUID,
    "idempotencyKey" UUID NOT NULL,
    "dueAfterPaisa" INTEGER NOT NULL,
    "advanceAfterPaisa" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_items" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "dueId" UUID NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "markedAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL,
    "confirmedBy" UUID NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "centreId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "status" "AttendanceStatus" NOT NULL,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("sessionId","studentId")
);

-- CreateTable
CREATE TABLE "exams" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "fullMarks" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marks" (
    "centreId" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "marks" DECIMAL(6,2),

    CONSTRAINT "marks_pkey" PRIMARY KEY ("examId","studentId")
);

-- CreateTable
CREATE TABLE "sms_messages" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "studentId" UUID,
    "type" "SmsType" NOT NULL,
    "recipient" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "parts" INTEGER NOT NULL,
    "costPaisa" INTEGER NOT NULL,
    "status" "SmsStatus" NOT NULL,
    "testMode" BOOLEAN NOT NULL,
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "dedupeKey" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    "providerId" TEXT,
    "error" TEXT,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "sms_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sms_ledger" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" "LedgerReason" NOT NULL,
    "note" TEXT,
    "messageId" UUID,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sms_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sms_templates" (
    "centreId" UUID NOT NULL,
    "type" "SmsType" NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "sms_templates_pkey" PRIMARY KEY ("centreId","type")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "plan" "Plan" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "method" "Method" NOT NULL,
    "trxId" TEXT,
    "note" TEXT,
    "key" UUID NOT NULL,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "centreId" UUID NOT NULL,
    "actorId" UUID,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "studentId" UUID,
    "oldValue" JSONB,
    "newValue" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notices_sent" (
    "centreId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notices_sent_pkey" PRIMARY KEY ("centreId","key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "tokens_tokenHash_idx" ON "tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "tokens_userId_kind_idx" ON "tokens"("userId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "pending_signups_tokenHash_key" ON "pending_signups"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "waitlist_entries_email_key" ON "waitlist_entries"("email");

-- CreateIndex
CREATE UNIQUE INDEX "waitlist_entries_inviteTokenHash_key" ON "waitlist_entries"("inviteTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "members_centreId_userId_key" ON "members"("centreId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "members_centreId_id_key" ON "members"("centreId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_tokenHash_key" ON "invitations"("tokenHash");

-- CreateIndex
CREATE INDEX "invitations_centreId_idx" ON "invitations"("centreId");

-- CreateIndex
CREATE INDEX "guardians_centreId_phone_idx" ON "guardians"("centreId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "guardians_centreId_id_key" ON "guardians"("centreId", "id");

-- CreateIndex
CREATE INDEX "students_centreId_status_idx" ON "students"("centreId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "students_centreId_id_key" ON "students"("centreId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "students_centreId_no_key" ON "students"("centreId", "no");

-- CreateIndex
CREATE UNIQUE INDEX "batches_centreId_id_key" ON "batches"("centreId", "id");

-- CreateIndex
CREATE INDEX "enrolments_centreId_batchId_idx" ON "enrolments"("centreId", "batchId");

-- CreateIndex
CREATE INDEX "enrolments_centreId_studentId_idx" ON "enrolments"("centreId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "enrolments_centreId_id_key" ON "enrolments"("centreId", "id");

-- CreateIndex
CREATE INDEX "dues_centreId_month_idx" ON "dues"("centreId", "month");

-- CreateIndex
CREATE INDEX "dues_centreId_studentId_idx" ON "dues"("centreId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "dues_centreId_id_key" ON "dues"("centreId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "dues_enrolmentId_month_key" ON "dues"("enrolmentId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "dues_studentId_batchId_month_key" ON "dues"("studentId", "batchId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "payments_reversesId_key" ON "payments"("reversesId");

-- CreateIndex
CREATE INDEX "payments_centreId_createdAt_idx" ON "payments"("centreId", "createdAt");

-- CreateIndex
CREATE INDEX "payments_centreId_studentId_idx" ON "payments"("centreId", "studentId");

-- CreateIndex
CREATE INDEX "payments_centreId_method_trxId_idx" ON "payments"("centreId", "method", "trxId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_centreId_id_key" ON "payments"("centreId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_centreId_receiptNo_key" ON "payments"("centreId", "receiptNo");

-- CreateIndex
CREATE UNIQUE INDEX "payments_centreId_idempotencyKey_key" ON "payments"("centreId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "payment_items_centreId_paymentId_idx" ON "payment_items"("centreId", "paymentId");

-- CreateIndex
CREATE INDEX "payment_items_centreId_dueId_idx" ON "payment_items"("centreId", "dueId");

-- CreateIndex
CREATE INDEX "attendance_sessions_centreId_date_idx" ON "attendance_sessions"("centreId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_centreId_id_key" ON "attendance_sessions"("centreId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_batchId_date_key" ON "attendance_sessions"("batchId", "date");

-- CreateIndex
CREATE INDEX "attendance_centreId_studentId_idx" ON "attendance"("centreId", "studentId");

-- CreateIndex
CREATE INDEX "exams_centreId_batchId_idx" ON "exams"("centreId", "batchId");

-- CreateIndex
CREATE UNIQUE INDEX "exams_centreId_id_key" ON "exams"("centreId", "id");

-- CreateIndex
CREATE INDEX "marks_centreId_studentId_idx" ON "marks"("centreId", "studentId");

-- CreateIndex
CREATE INDEX "sms_messages_status_nextAttemptAt_idx" ON "sms_messages"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "sms_messages_centreId_createdAt_idx" ON "sms_messages"("centreId", "createdAt");

-- CreateIndex
CREATE INDEX "sms_messages_providerId_idx" ON "sms_messages"("providerId");

-- CreateIndex
CREATE UNIQUE INDEX "sms_messages_centreId_id_key" ON "sms_messages"("centreId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sms_messages_centreId_dedupeKey_key" ON "sms_messages"("centreId", "dedupeKey");

-- CreateIndex
CREATE INDEX "sms_ledger_centreId_createdAt_idx" ON "sms_ledger"("centreId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "sms_ledger_centreId_key_key" ON "sms_ledger"("centreId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_key_key" ON "subscriptions"("key");

-- CreateIndex
CREATE INDEX "subscriptions_centreId_idx" ON "subscriptions"("centreId");

-- CreateIndex
CREATE INDEX "audit_logs_centreId_createdAt_idx" ON "audit_logs"("centreId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_centreId_studentId_idx" ON "audit_logs"("centreId", "studentId");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tokens" ADD CONSTRAINT "tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_centreId_guardianId_fkey" FOREIGN KEY ("centreId", "guardianId") REFERENCES "guardians"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_centreId_teacherId_fkey" FOREIGN KEY ("centreId", "teacherId") REFERENCES "members"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_centreId_studentId_fkey" FOREIGN KEY ("centreId", "studentId") REFERENCES "students"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_centreId_batchId_fkey" FOREIGN KEY ("centreId", "batchId") REFERENCES "batches"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dues" ADD CONSTRAINT "dues_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dues" ADD CONSTRAINT "dues_centreId_enrolmentId_fkey" FOREIGN KEY ("centreId", "enrolmentId") REFERENCES "enrolments"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dues" ADD CONSTRAINT "dues_centreId_studentId_fkey" FOREIGN KEY ("centreId", "studentId") REFERENCES "students"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dues" ADD CONSTRAINT "dues_centreId_batchId_fkey" FOREIGN KEY ("centreId", "batchId") REFERENCES "batches"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_centreId_studentId_fkey" FOREIGN KEY ("centreId", "studentId") REFERENCES "students"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_centreId_collectedById_fkey" FOREIGN KEY ("centreId", "collectedById") REFERENCES "members"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_centreId_recordedById_fkey" FOREIGN KEY ("centreId", "recordedById") REFERENCES "members"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_items" ADD CONSTRAINT "payment_items_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_items" ADD CONSTRAINT "payment_items_centreId_paymentId_fkey" FOREIGN KEY ("centreId", "paymentId") REFERENCES "payments"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_items" ADD CONSTRAINT "payment_items_centreId_dueId_fkey" FOREIGN KEY ("centreId", "dueId") REFERENCES "dues"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_centreId_batchId_fkey" FOREIGN KEY ("centreId", "batchId") REFERENCES "batches"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_centreId_sessionId_fkey" FOREIGN KEY ("centreId", "sessionId") REFERENCES "attendance_sessions"("centreId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_centreId_studentId_fkey" FOREIGN KEY ("centreId", "studentId") REFERENCES "students"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_centreId_batchId_fkey" FOREIGN KEY ("centreId", "batchId") REFERENCES "batches"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_centreId_examId_fkey" FOREIGN KEY ("centreId", "examId") REFERENCES "exams"("centreId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_centreId_studentId_fkey" FOREIGN KEY ("centreId", "studentId") REFERENCES "students"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sms_messages" ADD CONSTRAINT "sms_messages_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sms_ledger" ADD CONSTRAINT "sms_ledger_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sms_ledger" ADD CONSTRAINT "sms_ledger_centreId_messageId_fkey" FOREIGN KEY ("centreId", "messageId") REFERENCES "sms_messages"("centreId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sms_templates" ADD CONSTRAINT "sms_templates_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notices_sent" ADD CONSTRAINT "notices_sent_centreId_fkey" FOREIGN KEY ("centreId") REFERENCES "centres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---- Rules the database itself enforces ------------------------------------

-- One open enrolment per student and batch.
CREATE UNIQUE INDEX "enrolments_one_open" ON "enrolments" ("studentId", "batchId") WHERE "endDate" IS NULL;

ALTER TABLE "dues" ADD CONSTRAINT "dues_amounts" CHECK (
  "feePaisa" >= 0 AND "discountPaisa" >= 0 AND "amountPaisa" >= 0 AND "paidPaisa" >= 0 AND "writtenOffPaisa" >= 0
  AND "paidPaisa" + "writtenOffPaisa" <= "amountPaisa");
ALTER TABLE "payments" ADD CONSTRAINT "payments_sign" CHECK (
  ("kind" = 'PAYMENT' AND "amountPaisa" > 0 AND "reversesId" IS NULL) OR ("kind" = 'REVERSAL' AND "amountPaisa" < 0 AND "reversesId" IS NOT NULL));
ALTER TABLE "batches" ADD CONSTRAINT "batches_fee" CHECK ("feePaisa" >= 0);
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_discount" CHECK ("discountPaisa" >= 0 AND ("discountPaisa" = 0 OR "discountReason" IS NOT NULL));
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_one" CHECK ("id" = 1 AND "signupMode" IN ('WAITLIST', 'OPEN'));
INSERT INTO "platform_settings" ("id") VALUES (1);

-- Payments, their items and the audit log are append only.
-- `app.purge` is set, for one transaction, only by sample-data removal, personal-data erasure and centre deletion.
CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.purge', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION '% on % is not allowed', TG_OP, TG_TABLE_NAME;
END $$;
CREATE TRIGGER payments_append_only BEFORE UPDATE OR DELETE ON "payments" FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER payment_items_append_only BEFORE UPDATE OR DELETE ON "payment_items" FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON "audit_logs" FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER sms_ledger_append_only BEFORE UPDATE OR DELETE ON "sms_ledger" FOR EACH ROW EXECUTE FUNCTION forbid_change();
