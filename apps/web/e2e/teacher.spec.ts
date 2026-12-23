import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { batchBody, mailLink, owner, phone, student, today, watch } from './helpers';

test('a teacher joins by link, sees no money, and marks 40 students in under a minute', async ({ page, browser }) => {
  const { api } = await owner(page);
  await page.goto('/app/staff');
  await page.locator('input[name=name]').fill('সুমন স্যার');
  await page.getByRole('button', { name: 'লিংক তৈরি করুন' }).click();
  const link = await page.getByTestId('invite-link').textContent();

  const ctx = await browser.newContext({ ...test.info().project.use });
  const tp = await ctx.newPage();
  const errors = watch(tp);
  const email = `${randomUUID()}@example.com`;
  await tp.goto(link!);
  await expect(tp.getByText(/শিক্ষক হিসেবে আমন্ত্রণ/)).toBeVisible();
  await tp.getByLabel('মোবাইল নম্বর').fill(phone());
  await tp.getByLabel('ইমেইল').fill(email);
  await tp.locator('input[name=password]').fill('correct horse');
  await tp.getByRole('checkbox').check();
  await tp.getByRole('button', { name: 'অ্যাকাউন্ট খুলুন' }).click();
  await expect(tp.getByText('ইমেইল দেখুন')).toBeVisible();
  await tp.goto(await mailLink(email));
  await tp.getByRole('button', { name: 'নিশ্চিত করুন' }).click();
  await expect(tp.getByText('আজ অনুপস্থিত')).toBeVisible();

  const members = await api<{ id: string; role: string }[]>('get', '/centre/members');
  const { id: b } = await api('post', '/batches', batchBody({ teacherId: members.find((m) => m.role === 'TEACHER')!.id }));
  await api('post', '/students/import', { rows: Array.from({ length: 40 }, (_, i) => ({ row: i, name: `ছাত্র ${i + 1}`, guardianPhone: phone(), batch: 'এসএসসি গণিত' })) });

  await tp.goto('/app');
  await expect(tp.getByText('মোট বাকি')).toHaveCount(0);
  await expect(tp.getByRole('link', { name: 'বকেয়া' })).toHaveCount(0);
  await tp.goto('/app/dues');
  await expect(tp.getByText('এই কাজের অনুমতি আপনার নেই।')).toBeVisible();

  const t0 = Date.now();
  await tp.goto('/app/attendance');
  await tp.getByRole('button', { name: /এসএসসি গণিত/ }).click();
  for (const n of [3, 17, 38]) await tp.getByRole('button', { name: new RegExp(`ছাত্র ${n}(?!\\d)`) }).click();
  await tp.getByRole('button', { name: '৩ জন অনুপস্থিত, নিশ্চিত করুন' }).click();
  await expect(tp.getByRole('button', { name: /হয়েছে, অনুপস্থিত ৩/ })).toBeVisible();
  expect(Date.now() - t0).toBeLessThan(60_000);
  const day = await api<{ batches: { id: string; session: { absentIds: string[] } }[] }>('get', '/attendance/day');
  expect(day.batches.find((x) => x.id === b)!.session.absentIds).toHaveLength(3);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('attendance without internet: opens, saves on the phone, and is sent later', async ({ page, context }) => {
  const { api } = await owner(page);
  const { id: b } = await api('post', '/batches', batchBody());
  const s = await student(api, b, 'রাকিব');
  await page.goto('/app/attendance');
  await expect(page.getByRole('button', { name: /এসএসসি গণিত/ })).toBeVisible();
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && !!(await caches.match('/app/attendance')));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('ইন্টারনেট নেই। হাজিরা নেওয়া যাবে')).toBeVisible();
  await page.getByRole('button', { name: /এসএসসি গণিত/ }).click();
  await page.getByRole('button', { name: /রাকিব/ }).click();
  await page.getByRole('button', { name: '১ জন অনুপস্থিত, নিশ্চিত করুন' }).click();
  await expect(page.getByText('ফোনে সেভ আছে')).toBeVisible();
  await expect(page.getByText('জমার অপেক্ষায়').first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('১টি হাজিরা জমার অপেক্ষায়')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: /হয়েছে, অনুপস্থিত ১/ })).toBeVisible({ timeout: 25_000 });
  const day = await api<{ batches: { session: { absentIds: string[] } }[] }>('get', '/attendance/day');
  expect(day.batches[0]!.session.absentIds).toEqual([s]);
});

test('an older offline list asks which one to keep', async ({ page, context }) => {
  const { api } = await owner(page);
  const { id: b } = await api('post', '/batches', batchBody());
  const s = await student(api, b, 'রাকিব');
  await page.goto('/app/attendance');
  await page.getByRole('button', { name: /এসএসসি গণিত/ }).click();
  await context.setOffline(true);
  await page.getByRole('button', { name: /রাকিব/ }).click();
  await page.getByRole('button', { name: /নিশ্চিত করুন/ }).click();
  await expect(page.getByText('ফোনে সেভ আছে')).toBeVisible();
  await page.waitForTimeout(50);
  await api('put', `/attendance/${b}/${today()}`, { absentIds: [], markedAt: new Date().toISOString() });
  await context.setOffline(false);
  await page.getByRole('button', { name: 'আমারটি রাখুন' }).click({ timeout: 25_000 });
  await expect(page.getByRole('button', { name: /হয়েছে, অনুপস্থিত ১/ })).toBeVisible();
  const day = await api<{ batches: { session: { absentIds: string[] } }[] }>('get', '/attendance/day');
  expect(day.batches[0]!.session.absentIds).toEqual([s]);
});

test('exam: marks, rank, average, absent', async ({ page }) => {
  const { api } = await owner(page);
  const { id: b } = await api('post', '/batches', batchBody());
  for (const n of ['অনিক', 'বীথি', 'চয়ন']) await student(api, b, n);
  await page.goto('/app/exams');
  await page.getByRole('button', { name: 'যোগ' }).click();
  await page.locator('select[name=batch]').selectOption({ index: 1 });
  await page.locator('input[name=name]').fill('মডেল টেস্ট');
  await page.locator('input[name=full]').fill('50');
  await page.getByRole('button', { name: 'সেভ করুন' }).click();
  await page.getByLabel('অনিক-এর নম্বর').fill('৪০');
  await page.getByLabel('বীথি-এর নম্বর').fill('60');
  await expect(page.getByText(/নম্বর ঠিক নেই/)).toBeVisible();
  await page.getByLabel('বীথি-এর নম্বর').fill('45.5');
  await page.getByRole('listitem').filter({ hasText: 'চয়ন' }).getByRole('button', { name: 'অনুপস্থিত' }).click();
  await page.getByRole('button', { name: 'নম্বর সেভ করুন' }).click();
  await expect(page.getByText('৪২.৭৫')).toBeVisible();
  await expect(page.getByRole('row').nth(1)).toContainText('১বীথি');
  await page.getByRole('button', { name: 'ফল এসএমএস করুন' }).click();
  await expect(page.getByRole('dialog')).toContainText('অভিভাবক২');
  await page.getByRole('dialog').getByRole('button', { name: 'না', exact: true }).click();
  await page.getByRole('button', { name: 'নম্বর বদলান' }).click();
  await page.getByLabel('অনিক-এর নম্বর').fill('');
  await page.getByRole('button', { name: 'নম্বর সেভ করুন' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'অনিক' })).toContainText('দেওয়া হয়নি');
});
