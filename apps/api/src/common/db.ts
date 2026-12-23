import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { config } from './config';

const TENANT = new Set<string>(['Member', 'Invitation', 'Guardian', 'Student', 'Batch', 'Enrolment', 'Due', 'Payment', 'PaymentItem', 'AttendanceSession',
  'Attendance', 'Exam', 'Mark', 'SmsMessage', 'SmsLedger', 'SmsTemplate', 'Subscription', 'AuditLog', 'NoticeSent'] satisfies Prisma.ModelName[]);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const scoped = (where: unknown): boolean => isObj(where) && (typeof where.centreId === 'string'
  || Object.entries(where).some(([k, v]) => k.startsWith('centreId_') && isObj(v) && typeof v.centreId === 'string'));

/** Refuses any tenant query that does not name its centre. A forgotten filter becomes an error, never a leak. */
export function assertScoped(model: string | undefined, operation: string, args: unknown) {
  if (!model || !TENANT.has(model)) return;
  const a = (args ?? {}) as Obj;
  const rows = Array.isArray(a.data) ? (a.data as Obj[]) : [a.data as Obj];
  const ok = operation.startsWith('create') ? rows.every((d) => typeof d?.centreId === 'string')
    : operation === 'upsert' ? scoped(a.where) && typeof (a.create as Obj)?.centreId === 'string'
      : scoped(a.where);
  if (!ok) throw new Error(`Unscoped ${model}.${operation}: centreId is required`);
}

const extend = (root: PrismaClient) => root.$extends({
  query: { $allModels: { $allOperations({ model, operation, args, query }) { assertScoped(model, operation, args); return query(args); } } },
}) as unknown as PrismaClient;

export type Tx = Prisma.TransactionClient;

@Injectable()
export class Db implements OnModuleDestroy {
  /** Unguarded client. Only for platform tables, background jobs and the admin panel. */
  readonly root = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL, max: 15 }) });
  /** Use this one for everything that belongs to a centre. */
  readonly t = extend(this.root);
  tx<T>(fn: (tx: Tx) => Promise<T>, timeout = 20_000): Promise<T> {
    return this.t.$transaction(fn, { timeout, maxWait: 10_000 });
  }
  onModuleDestroy() { return this.root.$disconnect(); }
}
/** Lets this one transaction delete append-only rows. See the triggers in the first migration. */
export const allowPurge = (tx: Tx) => tx.$executeRaw`SELECT set_config('app.purge', 'on', true)`;
