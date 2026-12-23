import { expect, test } from '@playwright/test';
import { owner } from './helpers';

/** Mobile data (1.6 Mbps, 150 ms) and a CPU 4x slower than this computer. Target from the plan: under 3 seconds. */
test('landing and main screens open in under 3 seconds on mobile data', async ({ page, browser }) => {
  const slow = async (p: typeof page) => {
    const c = await p.context().newCDPSession(p);
    await c.send('Network.enable');
    await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 94_000 });
    await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  };
  const ctx = await browser.newContext({ ...test.info().project.use, serviceWorkers: 'block' });
  const site = await ctx.newPage();
  await slow(site);
  await site.goto('/');
  const lcp = await site.evaluate(() => new Promise<number>((r) => { new PerformanceObserver((l) => r(l.getEntries().at(-1)!.startTime)).observe({ type: 'largest-contentful-paint', buffered: true }); }));
  console.log(`landing: main content at ${Math.round(lcp)} ms`);
  expect(lcp).toBeLessThan(3000);
  await ctx.close();

  const { api } = await owner(page);
  await api('post', '/centre/sample');
  await slow(page);
  for (const [path, ready] of [['/app', 'main a[href="/app/cash"]'], ['/app/dues', '[data-testid=dues-list] li'], ['/app/attendance', 'main ul button']] as const) {
    const t0 = Date.now();
    await page.goto(path, { waitUntil: 'commit' });
    await page.locator(ready).first().waitFor();
    console.log(`${path}: ready in ${Date.now() - t0} ms`);
    expect(Date.now() - t0, path).toBeLessThan(3000);
  }
});
