import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

/** Runs the built app on its own ports and database, so `pnpm dev` can keep running. `pnpm e2e` builds first. */
export const MAIL = path.join(__dirname, 'test-results/mail.jsonl');
const DB = 'postgresql://batchkhata:batchkhata@localhost:5442/batchkhata_e2e';
export default defineConfig({
  testDir: './e2e', fullyParallel: true, workers: process.env.CI ? 2 : 5, timeout: 45_000, expect: { timeout: 8_000 }, reporter: [['list']],
  // speed runs alone (it measures time); shots makes the landing pictures.
  testIgnore: [...(process.env.SHOTS ? [] : ['**/shots.spec.ts']), ...(process.env.SPEED ? [] : ['**/speed.spec.ts'])],
  use: { ...devices['Pixel 7'], baseURL: 'http://localhost:3110', locale: 'bn-BD', timezoneId: 'Asia/Dhaka', trace: 'retain-on-failure', permissions: ['clipboard-write'] },
  webServer: [
    { command: 'node e2e/prepare.mjs && node dist/main.js', cwd: '../api', url: 'http://localhost:4110/api/health', env: { NODE_ENV: 'development', PORT: '4110', DATABASE_URL: DB, REDIS_URL: 'redis://localhost:6389/8', WEB_URL: 'http://localhost:3110', SMS_PROVIDER: 'dummy', MAIL_PROVIDER: 'dummy', MAIL_DUMMY_FILE: MAIL }, timeout: 60_000 },
    { command: 'node scripts/start.mjs', url: 'http://localhost:3110', env: { PORT: '3110' }, timeout: 60_000 },
  ],
});
