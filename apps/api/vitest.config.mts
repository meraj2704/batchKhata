import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' }, jsc: { target: 'es2023', parser: { syntax: 'typescript', decorators: true }, transform: { legacyDecorator: true, decoratorMetadata: true } } })],
  test: { globalSetup: './test/global.ts', setupFiles: './test/setup.mts', testTimeout: 40_000, hookTimeout: 60_000, pool: 'forks', maxWorkers: 6 },
});
