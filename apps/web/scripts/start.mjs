/** Runs the same standalone server that the Docker image runs. */
import { cpSync } from 'node:fs';
import path from 'node:path';
const web = path.join(import.meta.dirname, '..');
const out = path.join(web, '.next/standalone/apps/web');
cpSync(path.join(web, 'public'), path.join(out, 'public'), { recursive: true });
cpSync(path.join(web, '.next/static'), path.join(out, '.next/static'), { recursive: true });
process.env.PORT ??= '3100';
await import(path.join(out, 'server.js'));
