import { execFileSync } from 'node:child_process';
import { Redis } from 'ioredis';
import { Client } from 'pg';

export const ADMIN_URL = process.env.TEST_PG_URL ?? 'postgresql://batchkhata:batchkhata@localhost:5442/postgres';
/** Migrates one template database. Each test file then gets its own copy, so files can run side by side. */
export default async function () {
  const c = new Client(ADMIN_URL);
  await c.connect();
  const old = await c.query("SELECT datname FROM pg_database WHERE datname LIKE 'bk_test_%'");
  for (const r of old.rows) await c.query(`DROP DATABASE IF EXISTS "${r.datname}" WITH (FORCE)`);
  await c.query('CREATE DATABASE bk_test_template');
  const url = new URL(ADMIN_URL);
  url.pathname = '/bk_test_template';
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: url.href }, stdio: 'pipe' });
  await c.end();
  // Counters from an earlier run would hit the hourly limits. Only the test database is cleared.
  const redis = new Redis(process.env.TEST_REDIS_URL ?? 'redis://localhost:6389/9');
  await redis.flushdb();
  await redis.quit();
}
