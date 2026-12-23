import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { appendFileSync } from 'node:fs';
import { Redis } from 'ioredis';
import { createTransport, type Transporter } from 'nodemailer';
import type { Prisma } from '../generated/prisma/client';
import { config } from './config';
import type { Tx } from './db';
import type { CentreCtx } from './http';
import { AppError } from './util';

@Injectable()
export class RateLimit implements OnModuleDestroy {
  private readonly redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false, retryStrategy: (n) => Math.min(n * 500, 5000) });
  private readonly memory = new Map<string, { n: number; until: number }>();
  constructor() { this.redis.on('error', () => undefined); }

  /** Counts one attempt and throws when `max` is passed within the window. Falls back to memory if Redis is away. */
  async hit(key: string, max: number, seconds: number) {
    const k = `rl:${key}`;
    let n: number;
    try {
      n = Number(await this.redis.eval("local n=redis.call('INCR',KEYS[1]) if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end return n", 1, k, seconds));
    } catch {
      const now = Date.now();
      if (this.memory.size > 10_000) this.memory.clear();
      const cur = this.memory.get(k);
      const next = cur && cur.until > now ? { ...cur, n: cur.n + 1 } : { n: 1, until: now + seconds * 1000 };
      this.memory.set(k, next);
      n = next.n;
    }
    if (n > max) throw new AppError('RATE_LIMITED');
  }
  async clear(key: string) { this.memory.delete(`rl:${key}`); await this.redis.del(`rl:${key}`).catch(() => 0); }
  async ping() { return (await this.redis.ping()) === 'PONG'; }
  onModuleDestroy() { this.redis.disconnect(); }
}

export interface Mail { to: string; subject: string; text: string }
@Injectable()
export class Mailer {
  private readonly log = new Logger('Mail');
  private readonly smtp: Transporter | null = config.MAIL_PROVIDER === 'smtp' ? createTransport(config.SMTP_URL!) : null;
  /** Kept only by the dummy gateway, for tests. */
  readonly outbox: Mail[] = [];
  /** Never throws and never makes the caller wait: a slow mail server must not reveal which accounts exist. */
  send(mail: Mail) {
    if (this.smtp) {
      this.smtp.sendMail({ from: config.MAIL_FROM, ...mail }).catch((e: Error) => this.log.error(`Mail failed: ${e.message}`));
      return;
    }
    if (config.NODE_ENV === 'test') { this.outbox.push(mail); return; }
    if (config.MAIL_DUMMY_FILE) appendFileSync(config.MAIL_DUMMY_FILE, JSON.stringify(mail) + '\n');
    this.log.log(`[dummy, not sent] to=${mail.to} "${mail.subject}"\n${mail.text}`);
  }
}

export interface AuditEntry { action: string; entity: string; entityId?: string | null; studentId?: string | null; old?: unknown; new?: unknown }
export function audit(tx: Tx, ctx: Pick<CentreCtx, 'centreId' | 'user'> | { centreId: string; system: true }, e: AuditEntry) {
  const actor = 'system' in ctx ? { actorId: null, actorName: 'System' } : { actorId: ctx.user.id, actorName: ctx.user.name };
  return tx.auditLog.create({
    data: {
      centreId: ctx.centreId, ...actor, action: e.action, entity: e.entity, entityId: e.entityId ?? null, studentId: e.studentId ?? null,
      oldValue: e.old as Prisma.InputJsonValue | undefined, newValue: e.new as Prisma.InputJsonValue | undefined,
    },
  });
}
