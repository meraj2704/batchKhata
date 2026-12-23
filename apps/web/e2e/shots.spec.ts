import { test, type Page } from '@playwright/test';
import { owner } from './helpers';

/** Makes the landing page pictures from the real app: `SHOTS=1 npx playwright test shots`. Then rebuild. */
const clean = (page: Page) => page.addStyleTag({ content: '.bg-warn-bg{display:none!important} *{animation:none!important;caret-color:transparent!important}' });
for (const lang of ['bn', 'en'] as const) test(`screenshots ${lang}`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  const { api } = await owner(page, lang === 'bn' ? 'আলোকিত কোচিং' : 'Alokito Coaching');
  // No phone number in marketing pictures: an invented one may belong to a real person.
  await api('put', '/centre', { name: lang === 'bn' ? 'আলোকিত কোচিং' : 'Alokito Coaching', smsName: 'আলোকিত', area: 'উত্তরা, ঢাকা', phone: null, smsLang: lang, autoAbsenceSms: true, autoReceiptSms: true, lowBalancePaisa: 0 });
  await api('post', '/centre/sample');
  await page.addInitScript((l) => localStorage.setItem('bk_lang', l), lang);
  const shot = async (path: string, name: string, wait = '.khata, [data-testid=receipt]', before?: () => Promise<void>) => { await page.goto(path); await clean(page); await page.locator(wait).first().waitFor(); await before?.(); await page.waitForTimeout(300); await page.screenshot({ path: `public/shots/${name}-${lang}.png` }); };
  await shot('/app/dues', 'dues');
  const cash = await api<{ payments: { id: string }[] }>('get', '/fees/cash');
  await shot(`/app/receipt?id=${cash.payments[3]!.id}`, 'receipt');
  await page.goto('/app/attendance'); await clean(page);
  await page.locator('ul button').first().click(); await page.locator('.khata button').nth(2).click(); await page.locator('.khata button').nth(5).click(); await page.waitForTimeout(300);
  await page.screenshot({ path: `public/shots/attendance-${lang}.png` });
  await shot('/app/messages', 'sms', 'textarea', async () => { await page.locator('textarea').fill(lang === 'bn' ? 'আগামীকাল কোচিং বন্ধ থাকবে। শনিবার ক্লাস হবে।' : 'The centre is closed tomorrow. Classes start again on Saturday.'); });
  const [e] = await api<{ id: string }[]>('get', '/exams');
  await shot(`/app/exams/${e!.id}`, 'results');
  await page.setViewportSize({ width: 1280, height: 800 });
  await shot('/app/dues', 'desk');
});
test('icons and share image', async ({ page }) => {
  const svg = (await (await page.request.get('/icon.svg')).text());
  for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['icon-maskable', 512, 80]] as const) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<meta name=viewport content="width=device-width"><body style="margin:0;background:#fff;display:grid;place-items:center;height:100vh">${svg.replace('<svg', `<svg width="${size - 2 * pad}"`)}</body>`);
    await page.screenshot({ path: `public/${name}.png`, scale: 'css' });
  }
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto('/');
  const src = '/shots/dues-bn.png';
  await page.evaluate(({ svg, src }) => { document.body.innerHTML = `<div style="height:630px;background:#2b4fd0;color:#fff;display:flex;gap:60px;padding:70px 80px 0;overflow:hidden"><div style="flex:1"><div style="display:flex;align-items:center;gap:16px;font-size:36px;font-weight:700"><span style="width:56px;background:#fff;border-radius:10px;padding:4px">${svg}</span>BatchKhata</div><div style="font-size:78px;line-height:1.15;font-weight:800;margin-top:60px">কার বেতন বাকি, এক মিনিটেই জানুন</div></div><img src="${src}" style="width:340px;border:8px solid #10162b;border-radius:32px;align-self:flex-start"></div>`; }, { svg, src });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'public/og.png', scale: 'css' });
});
