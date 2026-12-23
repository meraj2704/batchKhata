import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { Client } from 'pg';
const ADMIN_URL = process.env.TEST_PG_URL ?? 'postgresql://batchkhata:batchkhata@localhost:5442/postgres';

const name = `bk_test_${randomBytes(6).toString('hex')}`;
const c = new Client(ADMIN_URL);
await c.connect();
await c.query(`CREATE DATABASE ${name} TEMPLATE bk_test_template`);
await c.end();
const url = new URL(ADMIN_URL);
url.pathname = `/${name}`;
Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: url.href, REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:6389/9', WEB_URL: 'http://localhost:3100', SMS_PROVIDER: 'dummy', MAIL_PROVIDER: 'dummy', SMS_WEBHOOK_SECRET: 'test-secret-test-secret' });
