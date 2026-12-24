import { expect, test } from '@playwright/test';
import { batchBody, noOverflow, owner, student, watch } from './helpers';

test('landing page: both languages, title, share image, no test claims', async ({ page }) => {
  const errors = watch(page);
  for (const [path, lang, title] of [['/', 'bn', 'কার বেতন বাকি, এক মিনিটেই জানুন'], ['/en', 'en', 'See every unpaid fee in one minute']] as const) {
    if (lang === 'en') await page.setViewportSize({ width: 1280, height: 800 }); // the computer picture shows only on wide screens
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /.{40,}/);
    expect((await page.request.get(new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!).pathname)).status()).toBe(200);
    for (const img of await page.locator('main img').filter({ visible: true }).all()) { await img.scrollIntoViewIfNeeded(); await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth), { message: await img.getAttribute('src') ?? '' }).toBeGreaterThan(200); }
    await expect(page.locator('main img[src*=desk]')).toBeVisible({ visible: lang === 'en' });
    await noOverflow(page, path);
  }
  expect(errors).toEqual([]);
});

test('landing demo: collecting a fee lowers the due and makes a receipt; the slider picks a plan', async ({ page }) => {
  await page.goto('/en');
  const due = page.getByTestId('demo-due'), receipt = page.getByTestId('demo-receipt');
  await expect(due).toHaveText('৳8,550');
  await page.getByRole('button', { name: 'Collect fee from Imran Kabir' }).click();
  await expect(due).toHaveText('৳5,550');
  await expect(receipt).toContainText('125');
  await expect(receipt).toContainText('Imran Kabir');
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(due).toHaveText('৳8,550');
  await page.getByRole('button', { name: 'Nayeem Islam Present' }).click();
  await expect(page.getByText('3 present, 2 absent')).toBeVisible();
  for (const [n, plan] of [['100', 'Small'], ['300', 'Standard'], ['310', 'Plus']] as const) { await page.getByLabel('How many students').fill(n); await expect(page.locator('[data-on=true] h3')).toHaveText(plan); }
});

const sizes = [[320, 568, 'bn'], [360, 780, 'en'], [430, 932, 'bn'], [844, 390, 'bn'], [768, 1024, 'en'], [1024, 768, 'bn'], [1366, 768, 'en'], [1920, 1080, 'bn']] as const;
for (const [width, height, lang] of sizes) test(`every page fits ${width}x${height} (${lang}), with no console errors`, async ({ page }) => {
  const errors = watch(page);
  const { api } = await owner(page, 'অনেক লম্বা নামের আলোকিত একাডেমিক কোচিং সেন্টার উত্তরা শাখা');
  await api('post', '/centre/sample');
  const [s] = await api<{ id: string }[]>('get', '/students');
  const [e] = await api<{ id: string }[]>('get', '/exams');
  const cash = await api<{ payments: { id: string }[] }>('get', '/fees/cash');
  await page.setViewportSize({ width, height });
  await page.addInitScript((l) => localStorage.setItem('bk_lang', l), lang);
  const paths = ['/', '/en', '/login', '/signup', '/forgot', '/privacy', '/en/terms', '/app', '/app/dues', `/app/pay?student=${s!.id}`, `/app/receipt?id=${cash.payments[0]!.id}`, '/app/cash', '/app/analytics', '/app/reports', '/app/reports?kind=dues', '/app/reports?kind=attendance', '/app/students', '/app/students/new', '/app/students/import', `/app/students/${s!.id}`, '/app/batches', '/app/attendance', '/app/attendance/report', '/app/exams', `/app/exams/${e!.id}`, '/app/messages', '/app/staff', '/app/billing', '/app/settings', '/app/history', '/app/more', '/app/account'];
  for (const p of paths) {
    await page.goto(p);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('[role=status][aria-label]')).toHaveCount(0);
    await expect(page.getByText(/আবার চেষ্টা করুন|Try again/), p).toHaveCount(0);
    if (p.startsWith('/app')) await expect(page.getByText(/ট্রায়ালের ৩০ দিন বাকি|30 days left in your free trial|^(৩০ দিন আছে|30 days)$/).filter({ visible: true }), p).toHaveCount(1); // a strip on a phone, the plan card on a computer
    await noOverflow(page, `${p} at ${width}`);
    // Small controls are hard to tap. 32 px is the least we accept; main ones are 44.
    if (width < 768) expect(await page.locator('button:visible, select:visible, input:visible:not([type=checkbox]):not([type=file])').evaluateAll((all) => all.filter((x) => { const r = x.getBoundingClientRect(); return !x.matches('[role=switch],[role=checkbox]') && r.height < 32; }).map((x) => x.outerHTML.slice(0, 120))), `small controls on ${p}`).toEqual([]);
  }
  // Attendance: the confirm bar must not hide the last student.
  await page.goto('/app/attendance');
  await page.locator('main ul button').first().click();
  const last = page.locator('.khata button').last();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await last.click();
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('platform admin: record a payment and top up', async ({ page }) => {
  const { api, email } = await owner(page, 'অ্যাডমিন টেস্ট');
  await page.goto('/admin');
  await expect(page.getByText('Not found.')).toBeVisible();
  const { execFileSync } = await import('node:child_process');
  execFileSync('node', ['dist/cli.js', 'make-admin', email], { cwd: '../api', env: { ...process.env, NODE_ENV: 'development', DATABASE_URL: 'postgresql://batchkhata:batchkhata@localhost:5442/batchkhata_e2e', REDIS_URL: 'redis://localhost:6389/8', WEB_URL: 'http://localhost:3110' } });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  for (const [link, title] of [['Analytics', 'Analytics'], ['Reports', 'Reports'], ['Users', 'Users'], ['Waiting list', 'Waiting list'], ['Payments', 'Payments'], ['SMS', 'SMS'], ['Activity log', 'Activity log'], ['Settings', 'Settings']]) {
    if (await page.getByRole('button', { name: 'Open menu' }).isVisible()) await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: link!, exact: link !== 'Waiting list' }).click();
    await expect(page.getByRole('heading', { level: 1, name: title!, exact: true })).toBeVisible();
    await expect(page.getByText('Try again')).toHaveCount(0);
  }
  await page.goto('/admin/reports?kind=centres');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel' }).click();
  expect((await file).suggestedFilename()).toBe('batchkhata-centres.xlsx');
  await page.getByLabel('Find a centre').fill('অ্যাডমিন টেস্ট');
  await page.getByLabel('Find a centre').press('Enter');
  await page.getByRole('link', { name: /অ্যাডমিন টেস্ট/ }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Record payment' }).click();
  await page.getByLabel('Months').selectOption('12');
  await expect(page.getByLabel('Amount received')).toHaveValue('4990');
  await page.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Payment recorded')).toBeVisible();
  await page.getByRole('button', { name: 'Change SMS balance' }).click();
  await page.getByLabel('Amount').fill('300');
  await page.getByLabel('Note').fill('TRX1');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('৳315').first()).toBeVisible();
  expect((await api<{ payments: unknown[] }>('get', '/centre/billing')).payments).toHaveLength(1);
});

test('login: wrong password message, then in; page asked for is opened', async ({ page, context }) => {
  const { api, phone } = await owner(page);
  const { id: b } = await api('post', '/batches', batchBody());
  await student(api, b, 'রিয়া');
  await context.clearCookies();
  await page.goto('/app/dues');
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.locator('input[name=login]').fill(phone);
  await page.locator('input[name=password]').fill('wrong password');
  await page.getByRole('button', { name: 'লগইন করুন' }).click();
  await expect(page.getByText('ফোন/ইমেইল বা পাসওয়ার্ড ভুল।')).toBeVisible();
  await page.locator('input[name=password]').fill('correct horse');
  await page.getByRole('button', { name: 'লগইন করুন' }).click();
  await expect(page).toHaveURL(/\/app\/dues/);
  await expect(page.getByTestId('dues-list')).toContainText('রিয়া');
  await page.goto('/app/more');
  await page.getByRole('button', { name: 'লগআউট' }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('bk_cache')))).toEqual([]);
});
