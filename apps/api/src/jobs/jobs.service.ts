import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { accessState, dhakaDate, dhakaHour, isQuiet, TRIAL_REMINDER_DAYS } from '@batchkhata/shared';
import { config } from '../common/config';
import { Db } from '../common/db';
import { Mailer } from '../common/services';
import { clock, thisMonth } from '../common/util';
import { FeesService } from '../fees/fees.service';
import { redisConnection, SmsService } from '../sms/sms.service';

@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('Jobs');
  private readonly closers: { close(): Promise<void> }[] = [];
  constructor(private readonly db: Db, private readonly fees: FeesService, private readonly sms: SmsService, private readonly mail: Mailer) {}

  async onApplicationBootstrap() {
    if (config.NODE_ENV === 'test' || config.WORKER === 'off') return;
    const connection = { ...redisConnection(), maxRetriesPerRequest: null };
    const worker = (name: string, run: (data: { id: string }) => Promise<unknown>, concurrency: number) => {
      const w = new Worker(name, async (job) => { await run(job.data as { id: string }); }, { connection, concurrency });
      w.on('error', (e) => this.log.warn(`${name}: ${e.message}`));
      w.on('failed', (_, e) => this.log.error(`${name} job failed: ${e.stack}`));
      this.closers.push(w);
    };
    worker('sms', (d) => this.sms.process(d.id), 10);
    worker('sweep', () => this.sms.sweep(), 1);
    // Runs every hour, not once a day: every step is safe to repeat, and a server that was down on the 1st catches up.
    worker('hourly', () => this.hourly(), 1);
    const schedule = async (name: string, every: number) => {
      const q = new Queue(name, { connection, defaultJobOptions: { removeOnComplete: 10, removeOnFail: 100 } });
      q.on('error', () => undefined);
      this.closers.push(q);
      await q.upsertJobScheduler(name, { every });
    };
    // Not awaited: the API must start and save fees even while Redis is away.
    Promise.all([schedule('sweep', 30_000), schedule('hourly', 3600_000)]).then(() => this.log.log('Jobs scheduled'), (e: Error) => this.log.error(e.message));
    this.hourly().catch((e: Error) => this.log.error(e.stack));
  }
  async onModuleDestroy() { await Promise.all(this.closers.map((c) => c.close())); }

  async hourly() {
    await this.createDues();
    await this.planReminders();
    await this.cleanUp();
  }

  /** One failing centre must not stop the others. */
  async createDues() {
    let created = 0;
    for (const c of await this.db.root.centre.findMany({ where: { suspendedAt: null } })) {
      if (accessState(c, clock.now()).state === 'READ_ONLY') continue;
      try { created += await this.fees.generate(c.id, thisMonth()); } catch (e) { this.log.error(`Dues for centre ${c.id}: ${(e as Error).stack}`); }
    }
    if (created) this.log.log(`Created ${created} dues`);
    return created;
  }

  /** Emails the owner at 7, 3 and 1 days before the trial or paid plan ends. */
  async planReminders() {
    const now = clock.now();
    if (isQuiet(now) || dhakaHour(now) < 9) return;
    for (const c of await this.db.root.centre.findMany({ where: { suspendedAt: null }, include: { members: { where: { role: 'OWNER', active: true }, include: { user: true } } } })) {
      const a = accessState(c, now);
      if (a.state !== 'TRIAL' && a.state !== 'ACTIVE') continue;
      const day = [...TRIAL_REMINDER_DAYS].sort((x, y) => x - y).find((d) => a.daysLeft <= d);
      if (!day) continue;
      const end = dhakaDate(a.state === 'TRIAL' ? c.trialEndsAt : c.paidUntil!);
      const { count } = await this.db.t.noticeSent.createMany({ data: [{ centreId: c.id, key: `plan:${end}:${day}` }], skipDuplicates: true });
      if (!count) continue;
      const what = a.state === 'TRIAL' ? ['ফ্রি ট্রায়াল', 'free trial'] : ['প্ল্যান', 'plan'];
      for (const m of c.members) {
        this.mail.send({ to: m.user.email, subject: `BatchKhata: ${a.daysLeft} দিন বাকি / ${a.daysLeft} day(s) left`, text: `${c.name}: আপনার ${what[0]} শেষ হবে ${end}। এরপর শুধু দেখা ও ডাউনলোড করা যাবে।\nYour ${what[1]} ends on ${end}. After that you can only view and export.\n${config.WEB_URL}/app/billing` });
      }
    }
  }

  async cleanUp() {
    const now = clock.now();
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    await this.db.root.session.deleteMany({ where: { expiresAt: { lt: now } } });
    await this.db.root.pendingSignup.deleteMany({ where: { expiresAt: { lt: now } } });
    await this.db.root.token.deleteMany({ where: { expiresAt: { lt: weekAgo } } });
  }
}
