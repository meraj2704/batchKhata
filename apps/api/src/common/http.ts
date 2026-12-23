import { ArgumentsHost, CanActivate, Catch, createParamDecorator, ExceptionFilter, ExecutionContext, HttpException, Injectable, Logger, ParseUUIDPipe, PipeTransform, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { z, type ZodType } from 'zod';
import { accessState, type ErrorCode, type Role } from '@batchkhata/shared';
import type { Centre, User } from '../generated/prisma/client';
import { Db } from './db';
import { AppError, clock, sha256 } from './util';

export const COOKIE = 'bk_session';
export const SESSION_DAYS = 30;
const DAY = 86_400_000;

export interface Ctx { user: User; sessionId: string }
export interface CentreCtx extends Ctx { centreId: string; memberId: string; role: Role; centre: Centre }
export type Req = Request & { ctx?: Ctx | CentreCtx };

/** A route without any of these marks is for the centre owner only. */
type Access = { kind: 'public' } | { kind: 'user' } | { kind: 'admin' } | { kind: 'roles'; roles: Role[] };
const ACCESS = 'access', READONLY_OK = 'readonlyOk';
export const Public = () => SetMetadata(ACCESS, { kind: 'public' } satisfies Access);
export const UserOnly = () => SetMetadata(ACCESS, { kind: 'user' } satisfies Access);
export const PlatformAdmin = () => SetMetadata(ACCESS, { kind: 'admin' } satisfies Access);
export const Roles = (...roles: Role[]) => SetMetadata(ACCESS, { kind: 'roles', roles } satisfies Access);
export const Office = () => Roles('OWNER', 'ASSISTANT');
export const Everyone = () => Roles('OWNER', 'ASSISTANT', 'TEACHER');
export const ReadOnlyOk = () => SetMetadata(READONLY_OK, true);
export const Me = createParamDecorator((_: unknown, c: ExecutionContext) => c.switchToHttp().getRequest<Req>().ctx);

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly db: Db) {}

  async canActivate(c: ExecutionContext) {
    const req = c.switchToHttp().getRequest<Req>();
    const targets = [c.getHandler(), c.getClass()];
    const access = this.reflector.getAllAndOverride<Access | undefined>(ACCESS, targets) ?? { kind: 'roles', roles: ['OWNER'] };
    const write = !['GET', 'HEAD'].includes(req.method);
    // Browsers cannot add this header across sites without a CORS preflight, which is never granted.
    if (write && !req.path.startsWith('/api/webhooks/') && req.headers['x-requested-with'] !== 'batchkhata') throw new AppError('FORBIDDEN');
    if (access.kind === 'public') return true;

    const now = clock.now();
    const token = (req.cookies as Record<string, string> | undefined)?.[COOKIE];
    const session = token ? await this.db.root.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } }) : null;
    if (!session || session.expiresAt <= now) throw new AppError('UNAUTHENTICATED');
    if (now.getTime() - session.lastSeenAt.getTime() > DAY) {
      await this.db.root.session.updateMany({ where: { id: session.id }, data: { lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_DAYS * DAY) } });
    }
    const ctx: Ctx = { user: session.user, sessionId: session.id };
    req.ctx = ctx;
    if (access.kind === 'user') return true;
    if (access.kind === 'admin') {
      if (!session.user.isPlatformAdmin) throw new AppError('NOT_FOUND');
      return true;
    }
    if (!session.centreId) throw new AppError('NO_CENTRE');
    const member = await this.db.t.member.findUnique({ where: { centreId_userId: { centreId: session.centreId, userId: session.userId } }, include: { centre: true } });
    if (!member?.active) throw new AppError('NO_CENTRE');
    const { state } = accessState(member.centre, now);
    if (state === 'SUSPENDED') throw new AppError('SUSPENDED');
    if (!access.roles.includes(member.role)) throw new AppError('FORBIDDEN');
    if (write && state === 'READ_ONLY' && !this.reflector.getAllAndOverride<boolean>(READONLY_OK, targets)) throw new AppError('READ_ONLY');
    req.ctx = { ...ctx, centreId: member.centreId, memberId: member.id, role: member.role, centre: member.centre } satisfies CentreCtx;
    return true;
  }
}

/** Validates a body or query with a zod schema. */
export class Zod<T extends ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}
  transform(value: unknown): z.infer<T> { return parse(this.schema, value ?? {}); }
}
export function parse<T extends ZodType>(schema: T, value: unknown): z.infer<T> {
  const r = schema.safeParse(value);
  if (!r.success) throw new AppError('VALIDATION', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}
export const Id = new ParseUUIDPipe({ exceptionFactory: () => new AppError('NOT_FOUND') });

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Error');
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const send = (status: number, code: ErrorCode, details?: unknown) => { if (!res.headersSent) res.status(status).json({ code, details }); };
    if (e instanceof AppError) return send(e.status, e.code, e.details);
    const prisma = (e as { code?: string } | null)?.code;
    if (prisma === 'P2025') return send(404, 'NOT_FOUND');
    if (prisma === 'P2002') return send(409, 'DUPLICATE');
    if (e instanceof HttpException && e.getStatus() < 500) {
      const s = e.getStatus();
      return send(s, s === 404 ? 'NOT_FOUND' : s === 413 ? 'BAD_FILE' : 'VALIDATION');
    }
    this.log.error(e instanceof Error ? e.stack : String(e));
    return send(500, 'SERVER');
  }
}
