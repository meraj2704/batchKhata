import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { batchBody, mailLink, owner, phone, student, watch } from './helpers';

test('a new owner goes from the landing page to a saved payment in under 3 minutes', async ({ page }) => {
  const errors = watch(page);
  const started = Date.now();
  const email = `${randomUUID()}@example.com`;
  await page.goto('/');
  await page.getByRole('link', { name: 'ফ্রি শুরু করুন' }).first().click();
  await page.getByLabel('আপনার নাম').fill('করিম মিয়া');
  await page.getByLabel('মোবাইল নম্বর').fill(phone());
  await page.getByLabel('ইমেইল').fill(email);
  await page.locator('input[name=password]').fill('correct horse');
  await page.getByRole('button', { name: 'অ্যাকাউন্ট খুলুন' }).click();
  await expect(page.getByText('শর্ত মেনে নিতে হবে')).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'অ্যাকাউন্ট খুলুন' }).click();
  await expect(page.getByText('ইমেইল দেখুন')).toBeVisible();
  await page.goto(await mailLink(email));
  await page.getByRole('button', { name: 'নিশ্চিত করুন' }).click();
  await page.getByLabel('সেন্টারের নাম').fill('করিম একাডেমি');
  await page.getByLabel('এলাকা').fill('উত্তরা');
  await page.locator('input[name=students]').fill('60');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'সেন্টার খুলুন' }).click();
  await expect(page.getByText('ফ্রি ট্রায়ালের ৩০ দিন বাকি')).toBeVisible();

  await page.getByRole('link', { name: 'একটি ব্যাচ যোগ করুন' }).click();
  await page.locator('input[name=name]').fill('নবম গণিত');
  await page.locator('input[name=subject]').fill('গণিত');
  await page.locator('input[name=fee]').fill('১৫০০');
  await page.getByRole('button', { name: 'সেভ করুন' }).click();
  await expect(page.getByText('৳১,৫০০')).toBeVisible();

  await page.goto('/app/students/new');
  await page.locator('input[name=name]').fill('আরিফ');
  await page.locator('input[name=guardianPhone]').fill('01712345678');
  await page.locator('select[name=batch]').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'যোগ করুন' }).click();
  await expect(page.getByRole('heading', { name: 'আরিফ' })).toBeVisible();

  await page.getByRole('link', { name: 'ফি জমা নিন' }).click();
  await expect(page.locator('input[name=amount]')).toHaveValue('1500');
  await page.locator('input[name=amount]').fill('১০০০');
  await expect(page.getByText('৳৫০০ বাকি থাকবে')).toBeVisible();
  await page.getByRole('button', { name: '৳১,০০০ জমা নিন' }).click();
  const receipt = page.getByTestId('receipt');
  await expect(receipt).toContainText('করিম একাডেমি');
  await expect(receipt).toContainText('৳১,০০০');
  await expect(receipt).toContainText('এখন বাকি৳৫০০');
  await expect(page.getByText('টেস্ট মোড: পাঠানো হয়নি')).toBeVisible({ timeout: 40_000 });
  expect(Date.now() - started).toBeLessThan(180_000);
  expect(errors).toEqual([]);
});

test('receipt image downloads, and a payment is reversed with a reason', async ({ page }) => {
  const { api } = await owner(page);
  const { id: b } = await api('post', '/batches', batchBody());
  const s = await student(api, b, 'নুসরাত');
  const p = await api('post', '/fees/payments', { studentId: s, amountPaisa: 150_000, method: 'CASH', idempotencyKey: randomUUID() });
  await page.goto(`/app/receipt?id=${p.id}`);
  await page.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: () => false }); });
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'ছবি শেয়ার' }).click()]);
  expect(file.suggestedFilename()).toBe('receipt-1.png');
  await page.getByRole('button', { name: /পেমেন্ট বাতিল করুন/ }).click();
  const yes = page.getByRole('button', { name: 'বাতিল করুন', exact: true });
  await expect(yes).toBeDisabled();
  await page.getByLabel('কারণ').fill('ভুল শিক্ষার্থী');
  await yes.click();
  await expect(page.getByText(/বাতিল হয়েছে, রসিদ ২/)).toBeVisible();
  await page.goto('/app/dues');
  await expect(page.getByTestId('dues-list')).toContainText('৳১,৫০০');
});

test('sample data: dues list, one-tap reminder with cost, notice, history', async ({ page }) => {
  const errors = watch(page);
  await owner(page);
  await page.goto('/app');
  await page.getByRole('button', { name: 'নমুনা তথ্য দিয়ে দেখুন' }).click();
  await expect(page.getByText('নমুনা তথ্য যোগ হয়েছে')).toBeVisible();
  await page.goto('/app/dues');
  await page.getByRole('button', { name: /জনকে মনে করান/ }).click();
  await expect(page.getByRole('dialog')).toContainText('টেস্ট মোড চালু');
  await expect(page.getByRole('dialog')).toContainText('খরচ');
  await page.getByRole('button', { name: 'পাঠান', exact: true }).click();
  await expect(page.getByText('টেস্ট মোড: সেভ হয়েছে, পাঠানো হয়নি')).toBeVisible();
  await page.goto('/app/messages');
  await page.locator('textarea[name=notice]').fill('আগামীকাল কোচিং বন্ধ।');
  await expect(page.getByText(/২০ অক্ষর, ১টি এসএমএস/)).toBeVisible();
  await page.getByRole('tab', { name: 'পাঠানো' }).click();
  await expect(page.getByText(/বেতন বাকি/).first()).toBeVisible();
  await page.goto('/app/history');
  await expect(page.getByText('নমুনা তথ্য যোগ')).toBeVisible();
  await page.goto('/app/more');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'সব তথ্য এক্সেলে নামান' }).click()]);
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  await page.getByRole('button', { name: 'নমুনা তথ্য মুছুন' }).click();
  await page.getByRole('button', { name: 'মুছুন', exact: true }).click();
  await expect(page.getByText('নমুনা তথ্য মুছে গেছে')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Excel template can be filled and imported', async ({ page }) => {
  const { api } = await owner(page);
  await api('post', '/batches', batchBody());
  await page.goto('/app/students/import');
  const [tpl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'নমুনা ফাইল' }).click()]);
  const { createRequire } = await import('node:module');
  const { default: ExcelJS } = await import(createRequire(`${process.cwd()}/../api/package.json`).resolve('exceljs')) as { default: { Workbook: new () => { xlsx: { readFile(p: string): Promise<unknown>; writeFile(p: string): Promise<void> }; worksheets: { addRow(r: unknown[]): void }[] } } };
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile((await tpl.path())!);
  wb.worksheets[0]!.addRow(['তানভীর', '১০', '', '', '01712345678', 'এসএসসি গণিত', '', '', '', '৫০০']);
  wb.worksheets[0]!.addRow(['ভুল', '', '', '', '123']);
  const out = test.info().outputPath('in.xlsx');
  await wb.xlsx.writeFile(out);
  await page.locator('input[type=file]').setInputFiles(out);
  await expect(page.getByText('ফোন নম্বর ঠিক নেই')).toBeVisible();
  await page.getByRole('button', { name: 'ভুলগুলো বাদ দিয়ে ১টি যোগ করুন' }).click();
  await expect(page.getByText('১ জন যোগ হয়েছে')).toBeVisible();
  await page.goto('/app/dues');
  await expect(page.getByTestId('dues-list')).toContainText('৳২,০০০');
});
test('a student in no batch is marked as left from the menu', async ({ page }) => {
  const { api } = await owner(page);
  const { id } = await api('post', '/students', { name: 'তানভীর', guardianPhone: '01712345678', enrolment: null });
  await page.goto(`/app/students/${id}`);
  await page.locator('main').getByRole('button', { name: /মেনু|আরও/ }).first().click();
  await page.getByRole('menuitem', { name: 'চলে গেছে' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'চলে গেছে' }).click();
  await expect(page.getByText(/· চলে গেছে/)).toBeVisible();
});

test('owner panel: menu, new button, alerts, analytics, reports with Excel', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  const { api } = await owner(page);
  const { id: b } = await api('post', '/batches', batchBody());
  const s = await student(api, b, 'নুসরাত');
  await api('post', '/fees/payments', { studentId: s, amountPaisa: 60_000, method: 'BKASH', idempotencyKey: randomUUID() });
  await page.goto('/app');
  await expect(page.getByRole('progressbar', { name: 'এ মাসের বেতন আদায়' })).toHaveAttribute('aria-valuenow', '40');
  await page.getByRole('button', { name: 'খবর: ১' }).click();
  await page.getByRole('menuitem', { name: /১টি ব্যাচের আজকের হাজিরা বাকি/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'হাজিরা' })).toBeVisible();
  // The New button opens the form also when its page is already open, and again after closing it.
  for (let k = 0; k < 2; k++) {
    await page.getByRole('button', { name: 'নতুন', exact: true }).click();
    await page.getByRole('menuitem', { name: 'ব্যাচ' }).click();
    await expect(page.getByRole('dialog')).toContainText('নতুন ব্যাচ');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  const menu = page.getByRole('navigation', { name: 'মেনু' });
  await menu.getByRole('link', { name: 'বিশ্লেষণ' }).click();
  await expect(page.getByRole('button', { name: /আদায় ৳৬০০, এখনও বাকি ৳৯০০/ })).toBeVisible();
  await menu.getByRole('link', { name: 'রিপোর্ট' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'নুসরাত' })).toContainText('বিকাশ');
  await page.getByRole('tab', { name: /বকেয়া/ }).click();
  await expect(page.getByRole('row').filter({ hasText: 'নুসরাত' })).toContainText('৳৯০০');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'এক্সেল' }).click()]);
  expect(file.suggestedFilename()).toBe('batchkhata-dues.xlsx');
  expect(errors).toEqual([]);
});
test('dues search finds a student by phone, and reminds only who is shown', async ({ page }) => {
  const { api } = await owner(page);
  const { id: b } = await api('post', '/batches', batchBody());
  await student(api, b, 'অনিক');
  await api('post', '/students', { name: 'বীথি', guardianPhone: '01712345678', enrolment: { batchId: b, startDate: new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10) } });
  await page.goto('/app/dues');
  await expect(page.getByRole('button', { name: '২ জনকে মনে করান' })).toBeVisible();
  await page.getByPlaceholder('নাম, নম্বর বা ফোন').fill('০১৭১২৩৪');
  await expect(page.getByTestId('dues-list').getByRole('listitem')).toHaveCount(1);
  await expect(page.getByTestId('dues-list')).toContainText('বীথি');
  await expect(page.getByRole('button', { name: '১ জনকে মনে করান' })).toBeVisible();
});
