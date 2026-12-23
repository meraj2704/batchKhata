/**
 * Demo data for a local computer: one centre that has run since July, four staff, four more centres for the admin page.
 * It replays every day through the real API, so receipts, dues, balances and history all agree.
 *   node --env-file=.env scripts/demo.mjs owner@email     fill the account of this person (who must have no centre yet)
 *   node --env-file=.env scripts/demo.mjs --more          only add the 10 extra centres, for the admin pages
 *   node --env-file=.env scripts/demo.mjs --reset         delete every demo centre and demo person
 * All people and numbers are invented. Never point a real SMS gateway at this database.
 */
import { createRequire } from 'node:module';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const arg = process.argv[2];
if (!arg) throw new Error('Usage: demo.mjs <owner email> | --reset');
const host = new URL(process.env.DATABASE_URL).hostname;
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(host) || (process.env.SMS_PROVIDER ?? 'dummy') !== 'dummy') throw new Error('Only for a local database with the dummy SMS gateway.');
const dir = mkdtempSync(path.join(tmpdir(), 'bk-demo-'));
const mailFile = path.join(dir, 'mail');
writeFileSync(mailFile, '');
const redis = new URL(process.env.REDIS_URL); redis.pathname = '/7'; // not the running app's queue
Object.assign(process.env, { WORKER: 'off', MAIL_PROVIDER: 'dummy', MAIL_DUMMY_FILE: mailFile, REDIS_URL: redis.href });

const need = createRequire(import.meta.url);
const { createApp } = need('../dist/app.module.js');
const { clock } = need('../dist/common/util.js');
const { config } = need('../dist/common/config.js');
const { Db } = need('../dist/common/db.js');
const { JobsService } = need('../dist/jobs/jobs.service.js');
const { SmsService } = need('../dist/sms/sms.service.js');
const { dhakaDate, addDays, addMonths, weekday } = need('@batchkhata/shared');

const DOMAIN = '@demo.example', PASSWORD = 'demo12345';
const realStart = new Date(), realNow = () => new Date();
const TODAY = dhakaDate(realStart);
/** Sets the time in Dhaka. The clock keeps running from there, so rows stay in order. Never later than the real time. */
const at = (date, time) => { const base = Math.min(new Date(`${date}T${time}:00+06:00`).getTime(), Date.now() - 1000), t0 = Date.now(); clock.now = () => new Date(base + (Date.now() - t0)); };
let seed = 20261223;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const chance = (p) => rnd() < p;
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[int(0, a.length - 1)];

const app = await createApp();
app.useLogger(['error', 'warn']);
await app.listen(0, '127.0.0.1');
const base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
const db = app.get(Db), jobs = app.get(JobsService), sms = app.get(SmsService);

const made = [];
/** A logged-in caller. The session is made directly, because years of clock time pass between calls. */
async function as(userId, centreId = null) {
  const token = randomBytes(32).toString('base64url');
  const s = await db.root.session.create({ data: { tokenHash: createHash('sha256').update(token).digest('hex'), userId, centreId, expiresAt: new Date('2040-01-01'), lastSeenAt: new Date('2035-01-01') } });
  made.push(s.id);
  return (method, url, body) => call(method, url, body, `bk_session=${token}`);
}
async function call(method, url, body, cookie = '') {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'batchkhata', 'x-forwarded-for': `10.${int(0, 255)}.${int(0, 255)}.${int(1, 254)}`, cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${url} -> ${r.status} ${JSON.stringify(out)}`);
  return out;
}
let phones = 0;
const phone = () => `01300${String(100000 + ++phones)}`; // 013 00 1xxxxx: invented
async function person(name, id, invite) {
  const email = `${id}${DOMAIN}`;
  await call('POST', '/auth/signup', { name, phone: phone(), email, password: PASSWORD, acceptTerms: true, invite });
  const mail = readFileSync(mailFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((m) => m.to === email).at(-1);
  await call('POST', '/auth/verify-email', { token: /token=([\w-]+)/.exec(mail.text)[1] });
  return db.root.user.update({ where: { email }, data: { createdAt: clock.now() } });
}
/** Rows that take the database's own time get the replayed time instead. */
async function stamp(centreId) {
  await db.root.$transaction([
    db.root.$executeRawUnsafe(`SELECT set_config('app.purge', 'on', true)`),
    ...['audit_logs', 'sms_ledger'].map((t) => db.root.$executeRawUnsafe(`UPDATE ${t} SET "createdAt" = $1 WHERE "centreId" = $2::uuid AND "createdAt" >= $3`, clock.now(), centreId, realStart)),
  ]);
}
async function sendSms(centreId) {
  for (const m of await db.root.smsMessage.findMany({ where: { centreId, status: 'QUEUED', nextAttemptAt: { lte: clock.now() } }, select: { id: true } })) await sms.process(m.id);
  await db.root.smsMessage.updateMany({ where: { centreId, status: 'SENT' }, data: { status: 'DELIVERED' } });
}

const BOYS = ['আরিফ', 'তানভীর', 'রাকিব', 'ফাহিম', 'সাকিব', 'ইমরান', 'নাঈম', 'আবির', 'মাহমুদুল', 'শাওন', 'জুবায়ের', 'রাফি', 'সিয়াম', 'তাহমিদ', 'আদনান', 'মেহেদী', 'রিফাত', 'সজীব', 'নাফিস', 'ইশতিয়াক'];
const GIRLS = ['নুসরাত', 'সাদিয়া', 'মিম', 'তাসনিম', 'জান্নাতুল', 'রিয়া', 'সুমাইয়া', 'লামিয়া', 'আফসানা', 'ঐশী', 'নিশাত', 'মারিয়া', 'ফারিহা', 'সামিয়া', 'তানজিলা', 'মাইশা', 'রাইসা', 'আনিকা', 'ফাতেমা', 'জারিন'];
const LAST = { b: ['হোসেন', 'আহমেদ', 'হাসান', 'রহমান', 'খান', 'কবির', 'ইসলাম', 'দাস', 'সরকার', 'আলম', 'মাহমুদ', 'চৌধুরী'], g: ['জাহান', 'ইসলাম', 'আক্তার', 'সুলতানা', 'চৌধুরী', 'খাতুন', 'হক', 'রায়', 'তাবাসসুম', 'রহমান'] };
const SCHOOLS = ['উত্তরা হাই স্কুল', 'সবুজবাগ বিদ্যালয়', 'শাপলা উচ্চ বিদ্যালয়', 'নবজাগরণ স্কুল', 'আদর্শ বালিকা বিদ্যালয়'];
const used = new Set();
function child() {
  for (;;) { const g = chance(0.5); const last = pick(LAST[g ? 'g' : 'b']); const name = `${pick(g ? GIRLS : BOYS)} ${last}`; if (!used.has(name)) { used.add(name); return { name, school: pick(SCHOOLS), guardianName: `${pick(['মোঃ', 'আব্দুল', 'মিসেস'])} ${pick(LAST.b)}`, guardianPhone: phone() }; } }
}

async function main(email) {
  const owner = await db.root.user.findUnique({ where: { email }, include: { members: true } });
  if (!owner) throw new Error(`No account with ${email}. Sign up first.`);
  if (owner.members.length) throw new Error('This account already has a centre. Its data is left alone.');
  const mode = await db.root.platformSettings.findUniqueOrThrow({ where: { id: 1 } });
  await db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: 'OPEN' } });
  const START = `${addMonths(TODAY.slice(0, 7), -5)}-01`;

  at(START, '09:30');
  const setup = await as(owner.id);
  const { id: centreId } = await setup('POST', '/centres', { name: 'আলোকিত কোচিং সেন্টার', area: 'উত্তরা, ঢাকা', students: 150, guardianConsent: true });
  const boss = await as(owner.id, centreId);
  await boss('PUT', '/centre', { name: 'আলোকিত কোচিং সেন্টার', smsName: 'আলোকিত', area: 'উত্তরা, ঢাকা', address: 'সেক্টর ৭, উত্তরা, ঢাকা', phone: phone(), smsLang: 'bn', autoAbsenceSms: true, autoReceiptSms: true, lowBalancePaisa: 5000 });

  const staff = {};
  for (const [id, name, role] of [['teacher1', 'সুমন আহমেদ', 'TEACHER'], ['teacher2', 'শারমিন আক্তার', 'TEACHER'], ['teacher3', 'কামরুল হাসান', 'TEACHER'], ['assistant', 'মিজানুর রহমান', 'ASSISTANT']]) {
    const { url } = await boss('POST', '/centre/invitations', { name, role });
    const u = await person(name, id, new URL(url).searchParams.get('token'));
    const m = await db.root.member.findFirstOrThrow({ where: { userId: u.id } });
    staff[id] = { api: await as(u.id, centreId), memberId: m.id };
  }
  const batches = [];
  for (const [name, subject, t, days, startTime, endTime, fee, cls, size] of [
    ['এসএসসি গণিত', 'গণিত', 'teacher1', ['SAT', 'MON', 'WED'], '16:00', '17:30', 1500, '১০ম', 24], ['এসএসসি বিজ্ঞান', 'বিজ্ঞান', 'teacher2', ['SUN', 'TUE', 'THU'], '16:00', '17:30', 1500, '১০ম', 20],
    ['নবম গণিত', 'গণিত', 'teacher1', ['SUN', 'TUE', 'THU'], '17:45', '19:00', 1200, '৯ম', 22], ['নবম ইংরেজি', 'ইংরেজি', 'teacher3', ['SAT', 'MON', 'WED'], '17:45', '19:00', 1200, '৯ম', 18],
    ['অষ্টম সব বিষয়', 'সব বিষয়', 'teacher3', ['SUN', 'MON', 'TUE', 'WED', 'THU'], '15:00', '16:30', 2000, '৮ম', 20], ['এইচএসসি পদার্থ', 'পদার্থবিজ্ঞান', 'teacher2', ['SAT', 'MON', 'WED'], '19:15', '20:45', 2000, 'একাদশ', 14],
  ]) batches.push({ name, days, startTime, t, cls, size, ids: [], id: (await boss('POST', '/batches', { name, subject, teacherId: staff[t].memberId, days, startTime, endTime, feePaisa: fee * 100 })).id });

  const students = [];
  async function join(b, date, i) {
    const disc = i % 11 === 5 ? [30000, pick(['ভাই-বোন একসাথে পড়ে', 'মেধাবী ছাত্র'])] : [0, null];
    const s = await boss('POST', '/students', { ...child(), className: b.cls, enrolment: { batchId: b.id, startDate: date, discountPaisa: disc[0], discountReason: disc[1], openingDuePaisa: date === START && i % 13 === 3 ? 100000 : 0 } });
    // How this family pays: most on time, some a month late, some in parts, a few hardly ever.
    const kind = i % 20 === 7 ? 'rare' : i % 5 === 2 ? 'late' : i % 9 === 4 ? 'part' : 'good';
    const x = { id: s.id, b, kind, payDay: kind === 'good' ? int(2, 12) : int(10, 24) };
    b.ids.push(s.id); students.push(x);
    return x;
  }
  let i = 0;
  for (const b of batches) for (let k = 0; k < Math.round(b.size * 0.75); k++) await join(b, START, i++);
  await db.root.user.update({ where: { id: owner.id }, data: { isPlatformAdmin: true } });
  const admin = await as(owner.id, centreId);
  await admin('POST', `/admin/centres/${centreId}/sms`, { amountPaisa: 50000, note: 'bKash TRX7K2M9', key: randomUUID() });
  await stamp(centreId);

  const pay = async (x, amountPaisa) => {
    const method = chance(0.55) ? 'CASH' : pick(['BKASH', 'BKASH', 'NAGAD', 'BANK']);
    return (chance(0.6) ? staff.assistant.api : boss)('POST', '/fees/payments', { studentId: x.id, amountPaisa, method, trxId: method === 'CASH' ? null : `DEMO${randomBytes(4).toString('hex').toUpperCase()}`, idempotencyKey: randomUUID(), sendSms: chance(0.7) });
  };
  let exams = 0, reversed = false;
  for (let date = START; date <= TODAY; date = addDays(date, 1)) {
    const d = Number(date.slice(8)), month = date.slice(0, 7), day = weekday(date), now = date === TODAY;
    if (d === 1) { at(date, '00:20'); await jobs.createDues(); }
    // New students, a few leavers
    at(date, now ? '09:10' : '11:00');
    const room = batches.filter((b) => b.ids.length < b.size);
    if (date > START && room.length && [3, 6, 9, 14, 20, 23].includes(d)) await join(pick(room), date, i++);
    if (d === 27 && students.length > 60) { const x = pick(students.filter((s) => !s.left && s.kind !== 'good')); const s = await boss('GET', `/students/${x.id}`); await boss('POST', `/enrolments/${s.enrolments[0].id}/leave`, { endDate: date, reason: pick(['বাসা বদল', 'অন্য জায়গায় পড়বে']) }); x.left = true; x.b.ids = x.b.ids.filter((id) => id !== x.id); }
    // Fees
    at(date, now ? '09:40' : '15:10');
    for (const x of students) {
      if (x.payDay !== d || (x.left && chance(0.7)) || (x.kind === 'rare' && !chance(0.3))) continue;
      const s = await boss('GET', `/students/${x.id}`);
      const fee = s.enrolments[0].feePaisa - (s.enrolments[0].discountPaisa ?? 0);
      const amount = x.kind === 'late' ? s.duePaisa - fee : x.kind === 'part' ? Math.min(s.duePaisa, chance(0.5) ? fee / 2 : fee) : chance(0.04) ? s.duePaisa + fee : s.duePaisa;
      if (amount > 0) await pay(x, Math.round(amount / 100) * 100);
    }
    if (!reversed && month === addMonths(TODAY.slice(0, 7), -1) && d === 13) { const x = students.find((s) => s.kind === 'good' && !s.left); const p = await pay(x, 50000); await boss('POST', `/fees/payments/${p.id}/reverse`, { reason: 'ভুল শিক্ষার্থীর নামে জমা হয়েছিল' }); reversed = true; }
    // Classes. Today only the 3 pm batch is done, so there is something left to try.
    for (const b of batches.filter((x) => x.days.includes(day) && x.ids.length)) {
      if (now && b.startTime !== '15:00') continue;
      if (!now && chance(0.03)) continue;
      at(date, now ? '10:05' : b.startTime);
      const absentIds = b.ids.filter(() => chance(0.08));
      await staff[b.t].api('PUT', `/attendance/${b.id}/${date}`, { absentIds, markedAt: clock.now().toISOString() });
    }
    // One exam a month in each batch
    if (d >= 21 && d <= 26 && !now) {
      const b = batches[d - 21];
      at(date, '20:50');
      const e = await staff[b.t].api('POST', '/exams', { batchId: b.id, name: ['মডেল টেস্ট', 'মাসিক পরীক্ষা', 'অধ্যায় পরীক্ষা'][exams++ % 3] + ` ${'১২৩৪৫৬'[Number(month.slice(5)) - Number(START.slice(5, 7))] ?? ''}`.trimEnd(), date, fullMarks: 50 });
      await staff[b.t].api('PUT', `/exams/${e.id}/marks`, { marks: b.ids.map((studentId) => ({ studentId, marks: chance(0.05) ? null : int(18, 48) + (chance(0.25) ? 0.5 : 0) })) });
      if (d % 2) await boss('POST', `/exams/${e.id}/send`, { preview: false });
    }
    if (d === 15) { at(date, '18:00'); const list = await boss('GET', '/fees/dues?show=unpaid'); const ids = list.students.filter((s) => s.canSms && s.duePaisa > 0).map((s) => s.id); if (ids.length) await boss('POST', '/sms/reminders', { studentIds: ids, preview: false }); }
    if (d === 18 && [9, 12].includes(Number(month.slice(5)))) { at(date, '12:00'); await boss('POST', '/sms/notices', { batchId: null, text: 'আগামীকাল কোচিং বন্ধ থাকবে।', key: randomUUID(), preview: false }); }
    // The plan and SMS balance, paid by hand as in version 1
    if (d === 28 && [0, 3].includes(monthsSince(START, month))) { at(date, '13:00'); await admin('POST', `/admin/centres/${centreId}/payments`, { plan: 'STANDARD', months: 3, amountPaisa: 269700, method: 'BKASH', trxId: `DEMO${month.replace('-', '')}`, note: null, key: randomUUID() }); }
    if (d === 5 && monthsSince(START, month) > 0) { at(date, '13:05'); await admin('POST', `/admin/centres/${centreId}/sms`, { amountPaisa: 20000, note: `bKash DEMO${month.replace('-', '')}`, key: randomUUID() }); }
    at(date, now ? '10:20' : '21:00');
    config.SMS_DUMMY_MODE = d === 11 ? 'fail' : 'success';
    await sendSms(centreId);
    config.SMS_DUMMY_MODE = 'success';
    await stamp(centreId);
    if (d === 1) console.log(`${month}: ${students.filter((s) => !s.left).length} students`);
  }

  // Other centres, for the platform admin page
  const day = (n) => addDays(TODAY, n);
  for (const [id, name, area, who, from, count, what] of [
    ['owner1', 'মেধা কোচিং', 'মিরপুর, ঢাকা', 'জাহাঙ্গীর আলম', -12, 34, 'trial'], ['owner2', 'সাফল্য একাডেমি', 'ধানমন্ডি, ঢাকা', 'রোকসানা পারভীন', -28, 58, 'trial'],
    ['owner3', 'প্রত্যাশা কোচিং', 'গাজীপুর', 'হাবিবুর রহমান', -32, 41, 'grace'], ['owner4', 'বিজয় শিক্ষা কেন্দ্র', 'নারায়ণগঞ্জ', 'শফিকুল ইসলাম', -70, 22, 'suspended'],
  ]) {
    at(day(from), '12:00');
    const u = await person(who, id);
    const first = await as(u.id);
    const c = (await first('POST', '/centres', { name, area, students: count, guardianConsent: true })).id;
    const api = await as(u.id, c);
    const b = await api('POST', '/batches', { name: 'দশম গণিত', subject: 'গণিত', days: ['SAT', 'MON', 'WED'], startTime: '16:00', endTime: '17:30', feePaisa: 100000 });
    for (let k = 0; k < count; k++) await api('POST', '/students', { ...child(), className: '১০ম', enrolment: { batchId: b.id, startDate: day(from) } });
    await stamp(c);
    if (what === 'suspended') { at(day(-20), '12:00'); await admin('POST', `/admin/centres/${c}/suspend`, { suspended: true, reason: 'ভুয়া তথ্য দেওয়া হয়েছে' }); await stamp(c); }
  }
  await moreCentres(admin);
  await db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: 'WAITLIST' } });
  for (const [k, [name, centreName, area, n]] of [['নাজমুল হক', 'উদয়ন কোচিং', 'সাভার', 45], ['তাহমিনা বেগম', 'প্রজ্ঞা একাডেমি', 'মোহাম্মদপুর, ঢাকা', 120], ['আশরাফুল করিম', 'দিশারী কোচিং', 'টঙ্গী', 80]].entries()) { at(day(-k - 1), '18:30'); await call('POST', '/auth/waitlist', { name, phone: phone(), email: `wait${k + 1}${DOMAIN}`, centreName, area, students: n }); await db.root.waitlistEntry.update({ where: { email: `wait${k + 1}${DOMAIN}` }, data: { createdAt: clock.now() } }); }
  await db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: mode.signupMode } });
  // Sessions the owner already has in a browser open the new centre.
  await db.root.session.updateMany({ where: { userId: owner.id, centreId: null }, data: { centreId } });

  const count = async (t) => db.root[t].count({ where: { centreId } });
  console.log(Object.fromEntries(await Promise.all(['student', 'batch', 'due', 'payment', 'attendanceSession', 'exam', 'smsMessage', 'auditLog'].map(async (t) => [t, await count(t)]))));
  const [bad] = await db.root.$queryRaw`SELECT (SELECT count(*) FROM (SELECT d.id FROM dues d LEFT JOIN payment_items i ON i."dueId" = d.id GROUP BY d.id HAVING d."paidPaisa" <> COALESCE(SUM(i."amountPaisa"), 0)) x)::int + (SELECT count(*) FROM (SELECT c.id FROM centres c LEFT JOIN sms_ledger l ON l."centreId" = c.id GROUP BY c.id HAVING c."smsBalancePaisa" <> COALESCE(SUM(l."amountPaisa"), 0)) y)::int AS n`;
  console.log(`Totals that do not add up: ${bad.n}`);
  console.log(`Log in as staff: teacher1${DOMAIN}, assistant${DOMAIN}, password ${PASSWORD}`);
}
/** Ten customers who came at different times: monthly, yearly, late, lapsed. [plan, months, amount in taka] by day. */
async function moreCentres(admin) {
  const day = (n) => addDays(TODAY, n);
  phones = 5000;
  for (const [id, name, area, who, from, count, pays] of [
    ['owner11', 'আইডিয়াল কোচিং', 'ফার্মগেট, ঢাকা', 'মাহবুব আলম', -172, 44, [[-143, 'STANDARD', 3, 2697], [-52, 'STANDARD', 3, 2697]]],
    ['owner12', 'বর্ণমালা একাডেমি', 'বগুড়া', 'সেলিনা আক্তার', -158, 32, [[-130, 'SMALL', 1, 499], [-98, 'SMALL', 1, 499], [-68, 'SMALL', 3, 1497]]],
    ['owner13', 'স্বপ্নযাত্রা কোচিং', 'কুমিল্লা', 'রফিকুল ইসলাম', -139, 28, [[-111, 'SMALL', 1, 499]]],
    ['owner14', 'জ্ঞানগৃহ', 'রাজশাহী', 'দিলরুবা ইয়াসমিন', -125, 38, [[-97, 'SMALL', 3, 1497]]],
    ['owner15', 'নিউটন সায়েন্স কেয়ার', 'চট্টগ্রাম', 'তৌহিদুল আলম', -118, 46, [[-90, 'PLUS', 12, 15990]]],
    ['owner16', 'মুক্তধারা কোচিং', 'খুলনা', 'অনুপ কুমার দাস', -96, 30, [[-67, 'SMALL', 3, 1497]]],
    ['owner17', 'শিখন কেন্দ্র', 'সিলেট', 'নাহিদা সুলতানা', -84, 36, [[-55, 'STANDARD', 1, 899], [-25, 'STANDARD', 1, 899]]],
    ['owner18', 'প্রভাতী টিউটোরিয়াল', 'ময়মনসিংহ', 'জসিম উদ্দিন', -63, 24, []],
    ['owner19', 'গণিত ঘর', 'বরিশাল', 'আবু সাঈদ', -41, 40, [[-12, 'SMALL', 12, 4990]]],
    ['owner20', 'সোপান একাডেমি', 'রংপুর', 'কামরুন নাহার', -19, 26, []],
  ]) {
    at(day(from), '12:00');
    const u = await person(who, id);
    const c = (await (await as(u.id))('POST', '/centres', { name, area, students: count, guardianConsent: true })).id;
    const api = await as(u.id, c);
    const b = await api('POST', '/batches', { name: 'নবম-দশম', subject: 'গণিত', days: ['SUN', 'TUE', 'THU'], startTime: '16:00', endTime: '17:30', feePaisa: 100000 });
    const add = async (n, date) => { for (let k = 0; k < n; k++) await api('POST', '/students', { ...child(), className: '৯ম', enrolment: { batchId: b.id, startDate: date } }); };
    await add(Math.ceil(count / 2), day(from));
    await stamp(c);
    const last = pays.length ? from + 30 + pays.reduce((a, p) => a + p[2] * 30, 0) : from + 30; // roughly when access ends
    const events = [[from + 15, 'more'], ...pays.map((p) => [p[0], 'pay', p]), ...[20, 50, 80, 110, 140].map((n) => [from + n, 'notice'])].filter(([n]) => n < 0 && n < last).sort((a, b) => a[0] - b[0]);
    for (const [n, what, p] of events) {
      at(day(n), '14:00');
      if (what === 'more') await add(Math.floor(count / 2), day(n));
      if (what === 'pay') {
        await admin('POST', `/admin/centres/${c}/payments`, { plan: p[1], months: p[2], amountPaisa: p[3] * 100, method: pick(['BKASH', 'BKASH', 'NAGAD', 'BANK']), trxId: `DEMO${randomBytes(4).toString('hex').toUpperCase()}`, note: null, key: randomUUID() });
        await admin('POST', `/admin/centres/${c}/sms`, { amountPaisa: pick([10000, 20000, 30000]), note: 'bKash', key: randomUUID() });
      }
      if (what === 'notice') { const { smsBalancePaisa } = await db.root.centre.findUniqueOrThrow({ where: { id: c } }); if (smsBalancePaisa >= count * 60) await api('POST', '/sms/notices', { batchId: null, text: 'আগামীকাল ক্লাস হবে না।', key: randomUUID(), preview: false }); await sendSms(c); }
      await stamp(c);
    }
  }
}
async function more() {
  if (await db.root.user.count({ where: { email: `owner11${DOMAIN}` } })) throw new Error('The extra centres are already there.');
  const boss = await db.root.user.findFirstOrThrow({ where: { isPlatformAdmin: true } });
  const { signupMode } = await db.root.platformSettings.findUniqueOrThrow({ where: { id: 1 } });
  await db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: 'OPEN' } });
  try { await moreCentres(await as(boss.id)); } finally { await db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode } }); }
}
function monthsSince(start, month) { return (Number(month.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(month.slice(5)) - Number(start.slice(5, 7)); }

async function reset() {
  const people = await db.root.user.findMany({ where: { email: { endsWith: DOMAIN } }, include: { members: { include: { centre: true } } } });
  const centres = new Map(people.flatMap((u) => u.members.map((m) => [m.centreId, m.centre.name])));
  const boss = people[0] && await db.root.user.update({ where: { id: people[0].id }, data: { isPlatformAdmin: true } });
  clock.now = () => new Date('2034-01-01'); // past the 90 days that protect real centres
  for (const [id, confirmName] of centres) { await (await as(boss.id))('POST', `/admin/centres/${id}/delete`, { confirmName }); console.log(`Deleted ${confirmName}`); }
  await db.root.session.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
  await db.root.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await db.root.waitlistEntry.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

try { await (arg === '--reset' ? reset() : arg === '--more' ? more() : main(arg.toLowerCase())); }
finally {
  clock.now = realNow;
  await db.root.session.deleteMany({ where: { id: { in: made } } });
  rmSync(dir, { recursive: true });
  await app.close();
}
process.exit(0);
