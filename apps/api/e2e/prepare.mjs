/** Fresh database for browser tests. Refuses any database whose name does not end in _e2e. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { Redis } from 'ioredis';

const url = new URL(process.env.DATABASE_URL);
const name = url.pathname.slice(1);
if (!/^\w+_e2e$/.test(name)) throw new Error(`Not a test database: ${name}`);
const admin = new URL(url); admin.pathname = '/postgres';
const c = new pg.Client(admin.href);
await c.connect();
await c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
await c.query(`CREATE DATABASE ${name}`);
await c.end();
execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'pipe' });
const d = new pg.Client(url.href);
await d.connect();
await d.query(`UPDATE platform_settings SET "signupMode" = 'OPEN'`);
await d.end();
const r = new Redis(process.env.REDIS_URL);
await r.flushdb();
await r.quit();
mkdirSync(path.dirname(process.env.MAIL_DUMMY_FILE), { recursive: true });
writeFileSync(process.env.MAIL_DUMMY_FILE, '');
