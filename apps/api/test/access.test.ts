import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertScoped } from '../src/common/db';
import { boot, newPhone, setNow, uuid, type Boot } from './helpers';

let t: Boot;
type C = Awaited<ReturnType<Boot['centre']>>;
let a: C, b: C;
const ids: Record<string, string> = {};
const SECRET = 'SECRETNAME';

beforeAll(async () => {
  setNow('2026-12-10T12:00:00+06:00');
  t = await boot();
  a = await t.centre('Centre A'); b = await t.centre('Centre B');
  const batch = await a.batch(100_000, { name: `${SECRET} batch` });
  const student = await a.student(batch, {}, { name: `${SECRET} child`, guardianName: `${SECRET} parent` });
  const payment = (await a.pay(student, 5000, { sendSms: true })).id;
  const exam = (await a.owner.post('/exams', { batchId: batch, name: `${SECRET} exam`, date: '2026-12-09', fullMarks: 10 })).id;
  await a.owner.put(`/exams/${exam}/marks`, { marks: [{ studentId: student, marks: 5 }] });
  await a.owner.put(`/attendance/${batch}/2026-12-10`, { absentIds: [student], markedAt: '2026-12-10T05:00:00.000Z' });
  await a.owner.post('/centre/invitations', { name: `${SECRET} staff`, role: 'TEACHER' });
  const d = await a.owner.get(`/students/${student}`);
  Object.assign(ids, {
    batch, student, payment, exam, due: d.dues[0].id, enrolment: d.enrolments[0].id, member: (await a.owner.get('/auth/me')).centre.memberId,
    invitation: (await a.owner.get('/centre/invitations'))[0].id, message: (await t.db.root.smsMessage.findFirstOrThrow({ where: { centreId: a.id } })).id,
  });
});
afterAll(() => t.close());

/** Reads every route from the running server, so a new route cannot be forgotten here. */
function routes() {
  const stack = (t.app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router.stack;
  return stack.flatMap((l) => (l.route ? Object.keys(l.route.methods).map((m) => `${m.toUpperCase()} ${l.route!.path.replace(/^\/api/, '')}`) : [])).filter((r) => /^(GET|POST|PUT|DELETE) /.test(r));
}
const enrol = () => ({ batchId: ids.batch, startDate: '2026-12-10' });
const batchBody = { name: 'N', subject: 'S', days: [], feePaisa: 1 };
const student = { name: 'N', guardianPhone: newPhone() };
/** Valid bodies, so a refusal is about access and not about the form. */
const WITH_ID: Record<string, [string, unknown?]> = {
  'GET /students/:id': ['student'], 'PUT /students/:id': ['student', student], 'DELETE /students/:id': ['student'], 'POST /students/:id/leave': ['student'], 'POST /students/:id/enrolments': ['student', { startDate: '2026-12-10', batchId: 'OWN' }],
  'POST /enrolments/:id/leave': ['enrolment', { endDate: '2026-12-10' }], 'POST /enrolments/:id/move': ['enrolment', { batchId: 'OWN', date: '2026-12-10' }], 'PUT /enrolments/:id/discount': ['enrolment', { discountPaisa: 0 }],
  'PUT /batches/:id': ['batch', batchBody], 'DELETE /batches/:id': ['batch'], 'GET /fees/payments/:id': ['payment'], 'POST /fees/payments/:id/sms': ['payment'], 'POST /fees/payments/:id/reverse': ['payment', { reason: 'x' }],
  'POST /fees/dues/:id/adjust': ['due', { amountPaisa: 1, reason: 'x' }], 'POST /fees/dues/:id/write-off': ['due', { reason: 'x' }], 'POST /fees/dues/:id/undo-write-off': ['due', { reason: 'x' }], 'POST /sms/messages/:id/resend': ['message'],
  'PUT /attendance/:batchId/:date': ['batch', { absentIds: [], markedAt: '2026-12-10T05:00:00.000Z' }], 'GET /exams/:id': ['exam'], 'PUT /exams/:id': ['exam', { name: 'x', date: '2026-12-09', fullMarks: 10 }], 'DELETE /exams/:id': ['exam'],
  'PUT /exams/:id/marks': ['exam', { marks: [] }], 'POST /exams/:id/send': ['exam', {}], 'PUT /centre/members/:id': ['member', { role: 'TEACHER' }], 'DELETE /centre/invitations/:id': ['invitation'],
};
type M = 'get' | 'post' | 'put' | 'delete';
const split = (r: string) => { const [m, p] = r.split(' ') as [string, string]; return [m.toLowerCase() as M, p] as const; };

describe('GATE: centre A and centre B', () => {
  it('B cannot reach any A record on any route', async () => {
    const own = await b.batch(1000);
    const all = routes().filter((r) => r.includes(':') && !r.includes('/admin/'));
    expect(all.length).toBeGreaterThan(20);
    for (const r of all) {
      const entry = WITH_ID[r];
      expect(entry, `add ${r} to this test`).toBeDefined();
      const [m, p] = split(r);
      const body = JSON.parse(JSON.stringify(entry![1] ?? null)?.replace('"OWN"', `"${own}"`));
      const path = p.replace(':date', '2026-12-10').replace(/:\w+/, ids[entry![0]]!);
      expect(await b.owner.fails(m, path, body ?? undefined), r).toBe('404 NOT_FOUND');
    }
  });
  it('B cannot use A ids inside a body or a query', async () => {
    const sB = await b.student(await b.batch(1000));
    const enrolment = (await b.owner.get(`/students/${sB}`)).enrolments[0].id;
    const cases: [M, string, unknown?][] = [
      ['post', '/fees/payments', { studentId: ids.student, amountPaisa: 100, method: 'CASH', idempotencyKey: uuid() }], ['post', '/students', { ...student, enrolment: enrol() }], ['post', `/students/${sB}/enrolments`, enrol()],
      ['post', `/enrolments/${enrolment}/move`, { batchId: ids.batch, date: '2026-12-10' }], ['post', '/exams', { batchId: ids.batch, name: 'x', date: '2026-12-09', fullMarks: 10 }], ['post', '/sms/notices', { batchId: ids.batch, text: 'x', key: uuid() }],
      ['post', '/batches', { ...batchBody, teacherId: ids.member }], ['get', `/attendance/report?batchId=${ids.batch}&month=2026-12`], ['post', '/auth/switch-centre', { centreId: a.id }],
    ];
    for (const [m, p, body] of cases) expect(await b.owner.fails(m, p, body), `${m} ${p}`).toBe('404 NOT_FOUND');
    expect(await b.owner.post('/sms/reminders', { studentIds: [ids.student], preview: true })).toMatchObject({ recipients: 0 });
  });
  it('no list in B shows anything from A', async () => {
    for (const r of routes().filter((x) => x.startsWith('GET ') && !x.includes(':') && !x.includes('/admin/') && !x.includes('/attendance/report'))) {
      const res = await b.owner.call('get', split(r)[1]);
      expect(res.status, r).toBeLessThan(300);
      expect(JSON.stringify(res.body), r).not.toContain(SECRET);
    }
    for (const kind of ['collection', 'dues', 'batches', 'attendance', 'students']) expect(JSON.stringify(await b.owner.get(`/report?kind=${kind}`)), kind).not.toContain(SECRET);
    expect(JSON.stringify((await b.owner.get(`/students?batchId=${ids.batch}`)))).toBe('[]');
    expect((await b.owner.get(`/fees/dues?batchId=${ids.batch}&show=all`)).students).toEqual([]);
    expect((await b.owner.get(`/centre/audit?studentId=${ids.student}`)).rows).toEqual([]);
  });
  it('the database refuses a cross-centre link, and unscoped queries throw', async () => {
    const batchB = await b.batch(1000);
    await expect(t.db.root.enrolment.create({ data: { centreId: b.id, studentId: ids.student!, batchId: batchB, startDate: new Date(), billFromMonth: '2026-12' } })).rejects.toThrow();
    await expect(t.db.t.student.findMany({ where: { name: 'x' } })).rejects.toThrow(/Unscoped/);
    await expect(t.db.t.student.findMany({ where: { centreId: undefined } })).rejects.toThrow(/Unscoped/);
    expect(() => assertScoped('Due', 'updateMany', { where: { OR: [{ centreId: 'x' }] } })).toThrow();
    expect(() => assertScoped('Due', 'createMany', { data: [{ centreId: 'x' }, {}] })).toThrow();
  });
});

describe('roles', () => {
  const TEACHER = ['GET /students', 'GET /students/:id', 'GET /batches', 'GET /attendance/day', 'PUT /attendance/:batchId/:date', 'GET /attendance/report', 'GET /exams', 'POST /exams', 'PUT /exams/:id', 'GET /exams/:id', 'PUT /exams/:id/marks', 'GET /home'];
  const OWNER_ONLY = ['DELETE /students/:id', 'PUT /enrolments/:id/discount', 'POST /batches', 'PUT /batches/:id', 'DELETE /batches/:id', 'POST /fees/payments/:id/reverse', 'POST /fees/dues/generate', 'POST /fees/dues/:id/adjust', 'POST /fees/dues/:id/write-off', 'POST /fees/dues/:id/undo-write-off', 'PUT /sms/templates',
    'GET /centre', 'PUT /centre', 'GET /centre/billing', 'PUT /centre/members/:id', 'GET /centre/invitations', 'POST /centre/invitations', 'DELETE /centre/invitations/:id', 'GET /centre/audit', 'POST /centre/sample', 'DELETE /centre/sample', 'GET /export', 'GET /insights', 'GET /report', 'GET /report/excel'];
  const inCentre = () => routes().filter((r) => !/ \/(auth|admin|health|webhooks|centres)(\/|$)/.test(r));
  // Guards run before forms are read, so an empty body is enough: 403 means refused by role.
  const refused = async (c: { call: C['owner']['call'] }) => { const out: string[] = []; for (const r of inCentre()) { const [m, p] = split(r); const x = await c.call(m, p.replace(/:\w+/g, uuid()), m === 'get' ? undefined : { nonsense: 1 }); if (x.body?.code === 'FORBIDDEN') out.push(r); } return out.sort(); };

  it('GATE: a teacher reaches only the listed routes', async () => {
    expect(await refused(await a.staff('TEACHER'))).toEqual(inCentre().filter((r) => !TEACHER.includes(r)).sort());
  });
  it('an assistant is refused exactly the owner routes', async () => { expect(await refused(await b.staff('ASSISTANT'))).toEqual([...OWNER_ONLY].sort()); });
  it('without login nothing opens, and admin routes hide from owners', async () => {
    const nobody = new t.Client();
    for (const r of routes()) {
      const [m, p] = split(r);
      const res = await nobody.call(m, p.replace(/:\w+/g, uuid()), m === 'get' ? undefined : {});
      if (!/^(GET \/(health|auth\/mode)|POST \/(webhooks\/sms|auth\/(waitlist|invite-info|signup|verify-email|login|forgot|reset)))$/.test(r)) expect(res.status, r).toBe(401);
      if (r.includes('/admin/')) expect((await a.owner.call(m, p.replace(/:\w+/g, uuid()), m === 'get' ? undefined : {})).status, r).toBe(404);
    }
  });
  it('U3: a teacher sees own batches only, with no money and no phone', async () => {
    const teacher = await a.staff('TEACHER');
    const mine = await a.batch(77_700, { teacherId: teacher.memberId });
    const kid = await a.student(mine, {}, { name: 'My kid' });
    expect((await teacher.get('/batches')).map((x: { id: string }) => x.id)).toEqual([mine]);
    expect((await teacher.get('/students')).map((x: { id: string }) => x.id)).toEqual([kid]);
    expect((await teacher.get('/attendance/day')).batches.map((x: { id: string }) => x.id)).toEqual([mine]);
    expect(await teacher.get('/exams')).toEqual([]);
    for (const [m, p, body] of [['get', `/students/${ids.student}`], ['get', `/exams/${ids.exam}`], ['get', `/attendance/report?batchId=${ids.batch}&month=2026-12`], ['put', `/attendance/${ids.batch}/2026-12-10`, { absentIds: [], markedAt: '2026-12-10T05:00:00.000Z' }], ['post', '/exams', { batchId: ids.batch, name: 'x', date: '2026-12-09', fullMarks: 10 }]] as [M, string, unknown?][]) expect(await teacher.fails(m, p, body), p).toBe('404 NOT_FOUND');
    const seen = JSON.stringify([await teacher.get('/home'), await teacher.get('/batches'), await teacher.get('/students'), await teacher.get(`/students/${kid}`), await teacher.get('/auth/me')]);
    for (const word of ['Paisa":7', 'feePaisa', 'duePaisa', 'collectedPaisa', 'guardianPhone', 'smsBalancePaisa', SECRET]) expect(seen).not.toContain(word);
    await teacher.put(`/attendance/${mine}/2026-12-10`, { absentIds: [kid], markedAt: '2026-12-10T05:00:00.000Z' });
  });
  it('an assistant cannot give a discount', async () => {
    const s = await b.staff('ASSISTANT');
    const batchId = await b.batch(1000);
    expect(await s.fails('post', '/students', { ...student, enrolment: { batchId, startDate: '2026-12-10', discountPaisa: 100, discountReason: 'friend' } })).toBe('403 FORBIDDEN');
    await s.post('/students', { ...student, enrolment: { batchId, startDate: '2026-12-10' } });
  });
});
