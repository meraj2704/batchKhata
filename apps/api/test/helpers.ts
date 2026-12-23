import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomInt, randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule, setup } from '../src/app.module';
import { config } from '../src/common/config';
import { Db } from '../src/common/db';
import { Mailer } from '../src/common/services';
import { clock } from '../src/common/util';
import { FeesService } from '../src/fees/fees.service';
import { JobsService } from '../src/jobs/jobs.service';
import { SmsGateway } from '../src/sms/gateway';
import { SmsService } from '../src/sms/sms.service';

export const uuid = randomUUID;
export const newPhone = () => `017${String(randomInt(0, 1e8)).padStart(8, '0')}`;
export const setNow = (iso: string) => { const d = new Date(iso); clock.now = () => d; };
export { config };

type Method = 'get' | 'post' | 'put' | 'delete';
export async function boot() {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = setup(mod.createNestApplication<NestExpressApplication>({ bodyParser: false, logger: ['error'] })) as NestExpressApplication;
  await app.init();
  await app.listen(0);
  const db = app.get(Db), mail = app.get(Mailer), sms = app.get(SmsService);
  await db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: 'OPEN', trialSmsPaisa: 1500 } });
  const http = app.getHttpServer();
  const ip = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;

  const raw = (method: Method, path: string, body?: unknown, cookie = '') => {
    const r = request(http)[method](`/api${path}`).set('x-requested-with', 'batchkhata').set('x-forwarded-for', ip()).set('cookie', cookie);
    return body === undefined ? r : r.send(body as object);
  };
  class Client {
    cookie = '';
    centreId = '';
    async call(method: Method, path: string, body?: unknown) {
      const r = await raw(method, path, body, this.cookie);
      const c = (r.headers['set-cookie'] as unknown as string[] | undefined)?.find((x) => x.startsWith('bk_session='));
      if (c) this.cookie = c.split(';')[0]!;
      return r;
    }
    async ok(method: Method, path: string, body?: unknown) {
      const r = await this.call(method, path, body);
      if (r.status >= 300) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    }
    get(p: string) { return this.ok('get', p); }
    post(p: string, b: unknown = {}) { return this.ok('post', p, b); }
    put(p: string, b: unknown = {}) { return this.ok('put', p, b); }
    async fails(method: Method, path: string, body?: unknown) { const r = await this.call(method, path, body); return `${r.status} ${r.body.code ?? 'OK'}`; }
  }
  const link = (to: string) => /token=([\w-]+)/.exec(mail.outbox.filter((m) => m.to === to).at(-1)!.text)![1]!;

  async function user(name: string, invite?: string) {
    const c = new Client();
    const email = `${uuid()}@example.com`, phone = newPhone();
    await c.post('/auth/signup', { name, phone, email, password: 'correct horse', acceptTerms: true, invite });
    await c.post('/auth/verify-email', { token: link(email) });
    return Object.assign(c, { email, phone });
  }
  async function centre(name = 'Alokito Coaching') {
    const owner = await user(`Owner of ${name}`);
    owner.centreId = (await owner.post('/centres', { name, area: 'Uttara', students: 100, guardianConsent: true })).id;
    const staff = async (role: 'ASSISTANT' | 'TEACHER') => {
      const { url } = await owner.post('/centre/invitations', { name: role, role });
      const s = await user(`${role} of ${name}`, new URL(url).searchParams.get('token')!);
      s.centreId = owner.centreId;
      const memberId = (await s.get('/auth/me')).centre.memberId as string;
      return Object.assign(s, { memberId });
    };
    const batch = async (feePaisa = 100_000, extra: object = {}) => (await owner.post('/batches', { name: `Batch ${uuid().slice(0, 8)}`, subject: 'Math', days: ['SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI'], feePaisa, ...extra })).id as string;
    const student = async (batchId?: string, enrol: object = {}, extra: object = {}) =>
      (await owner.post('/students', { name: `Student ${uuid().slice(0, 6)}`, guardianPhone: newPhone(), ...extra, enrolment: batchId ? { batchId, startDate: '2026-12-01', ...enrol } : null })).id as string;
    const pay = (studentId: string, amountPaisa: number, extra: object = {}, by: Client = owner) => by.post('/fees/payments', { studentId, amountPaisa, method: 'CASH', idempotencyKey: uuid(), ...extra });
    const topup = (amountPaisa: number) => db.tx((tx) => sms.credit(tx, owner.centreId, amountPaisa, 'TOPUP', uuid()));
    const balance = async () => (await db.root.centre.findUniqueOrThrow({ where: { id: owner.centreId } })).smsBalancePaisa;
    return { owner, id: owner.centreId, staff, batch, student, pay, topup, balance };
  }
  /** The stored totals must always equal what the append-only rows say. */
  async function reconcile() {
    const bad = await db.root.$queryRaw<unknown[]>`
      SELECT d.id FROM dues d LEFT JOIN payment_items i ON i."dueId" = d.id GROUP BY d.id HAVING d."paidPaisa" <> COALESCE(SUM(i."amountPaisa"), 0)
      UNION ALL SELECT p.id FROM payments p LEFT JOIN payment_items i ON i."paymentId" = p.id GROUP BY p.id HAVING ABS(COALESCE(SUM(i."amountPaisa"), 0)) > ABS(p."amountPaisa")
      UNION ALL SELECT c.id FROM centres c LEFT JOIN sms_ledger l ON l."centreId" = c.id GROUP BY c.id HAVING c."smsBalancePaisa" <> COALESCE(SUM(l."amountPaisa"), 0)`;
    return bad.length;
  }
  return { app, db, mail, sms, raw, link, user, centre, reconcile, Client, gateway: app.get(SmsGateway), jobs: app.get(JobsService), fees: app.get(FeesService), close: () => app.close() };
}
export type Boot = Awaited<ReturnType<typeof boot>>;
