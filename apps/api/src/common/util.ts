import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import { dhakaDate, dhakaMonth, type ErrorCode } from '@batchkhata/shared';

/** The only source of "now", so tests can move time. */
export const clock = { now: () => new Date() };
export const today = () => dhakaDate(clock.now());
export const thisMonth = () => dhakaMonth(clock.now());
/** Database `date` columns travel as UTC midnight. */
export const toDb = (date: string) => new Date(`${date}T00:00:00Z`);
export const fromDb = (d: Date) => d.toISOString().slice(0, 10);
/** Database times have no zone and are UTC, so raw SQL compares them as plain text. */
export const sqlTime = (d: Date) => d.toISOString().slice(0, 23).replace('T', ' ');

const STATUS: Partial<Record<ErrorCode, number>> = {
  VALIDATION: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, READ_ONLY: 403, SUSPENDED: 403, NO_CENTRE: 403, SIGNUP_CLOSED: 403, PHONE_NOT_VERIFIED: 403,
  NOT_FOUND: 404, RATE_LIMITED: 429, BAD_LOGIN: 401, BAD_TOKEN: 400, BAD_CODE: 400, BAD_FILE: 400, SERVER: 500,
};
export class AppError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode, readonly details?: unknown) {
    super(code);
    this.status = STATUS[code] ?? HttpStatus.CONFLICT;
  }
}

export const newToken = () => randomBytes(32).toString('base64url');
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const N = 2 ** 15, r = 8, p = 1;
const derive = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, no) =>
  scrypt(pw.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await derive(pw, salt)).toString('base64')}`;
}
const DECOY = `scrypt$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(32).toString('base64')}`;
/** Takes the same time whether or not the user exists. */
export async function checkPassword(pw: string, stored: string | undefined) {
  const [, salt, hash] = (stored ?? DECOY).split('$');
  const ok = timingSafeEqual(await derive(pw, Buffer.from(salt!, 'base64')), Buffer.from(hash!, 'base64'));
  return ok && stored !== undefined;
}
