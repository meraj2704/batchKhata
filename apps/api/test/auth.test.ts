import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { boot, config, newPhone, setNow, uuid, type Boot } from './helpers';

let t: Boot;
beforeAll(async () => { setNow('2026-12-23T12:00:00+06:00'); t = await boot(); });
afterAll(() => t.close());
const form = (o: object = {}) => ({ name: 'Rahim', phone: newPhone(), email: `${uuid()}@example.com`, password: 'correct horse', acceptTerms: true, ...o });

describe('sign-up', () => {
  it('L2: answers the same for new and known people, and makes one account', async () => {
    const u = await t.user('First');
    const fresh = await t.raw('post', '/auth/signup', form());
    const sameEmail = await t.raw('post', '/auth/signup', form({ email: u.email }));
    const samePhone = await t.raw('post', '/auth/signup', form({ phone: u.phone }));
    for (const r of [sameEmail, samePhone]) expect([r.status, r.body]).toEqual([fresh.status, fresh.body]);
    expect(t.mail.outbox.at(-1)!.to).toBe(u.email);
    expect(await t.db.root.user.count({ where: { email: u.email } })).toBe(1);
    expect((await t.raw('post', '/auth/forgot', { email: 'nobody@example.com' })).body).toEqual((await t.raw('post', '/auth/forgot', { email: u.email })).body);
  });
  it('needs terms, a real phone and a long password', async () => {
    for (const bad of [{ acceptTerms: false }, { phone: '01212345678' }, { password: 'short' }, { email: 'x' }]) expect((await t.raw('post', '/auth/signup', form(bad))).status).toBe(400);
  });
  it('does not let an unconfirmed sign-up block the real owner of a phone', async () => {
    const phone = newPhone();
    await t.raw('post', '/auth/signup', form({ phone }));
    const real = form({ phone });
    await t.raw('post', '/auth/signup', real);
    expect((await t.raw('post', '/auth/verify-email', { token: t.link(real.email) })).status).toBe(200);
  });
  it('email link works once and expires after 24 hours', async () => {
    const f = form(), g = form();
    await t.raw('post', '/auth/signup', f);
    await t.raw('post', '/auth/signup', g);
    expect((await t.raw('post', '/auth/verify-email', { token: t.link(f.email) })).status).toBe(200);
    expect((await t.raw('post', '/auth/verify-email', { token: t.link(f.email) })).body.code).toBe('BAD_TOKEN');
    setNow('2026-12-24T12:00:01+06:00');
    expect((await t.raw('post', '/auth/verify-email', { token: t.link(g.email) })).body.code).toBe('BAD_TOKEN');
    setNow('2026-12-23T12:00:00+06:00');
  });
  it('L8: waiting list mode closes sign-up, an invited owner still gets in', async () => {
    await t.db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: 'WAITLIST' } });
    expect((await t.raw('post', '/auth/signup', form())).body.code).toBe('SIGNUP_CLOSED');
    const w = { name: 'Karim', phone: newPhone(), email: `${uuid()}@example.com`, centreName: 'K Coaching', area: 'Uttara', students: 80 };
    expect((await t.raw('post', '/auth/waitlist', w)).status).toBe(200);
    expect((await t.raw('post', '/auth/waitlist', w)).status).toBe(200);
    const entry = await t.db.root.waitlistEntry.findUniqueOrThrow({ where: { email: w.email } });
    const admin = await t.db.root.user.findFirstOrThrow();
    await t.db.root.user.update({ where: { id: admin.id }, data: { isPlatformAdmin: true } });
    const a = new t.Client();
    await a.post('/auth/login', { login: admin.phone, password: 'correct horse' });
    const { url } = await a.post(`/admin/waitlist/${entry.id}/invite`);
    const owner = await t.user('Karim', new URL(url).searchParams.get('token')!);
    expect((await owner.post('/centres', { name: 'K Coaching', area: 'Uttara', students: 80, guardianConsent: true })).id).toBeTruthy();
    await t.db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: 'OPEN' } });
  });
  it('staff cannot open a centre while the waiting list is on', async () => {
    const c = await t.centre();
    const teacher = await c.staff('TEACHER');
    await t.db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: 'WAITLIST' } });
    expect(await teacher.fails('post', '/centres', { name: 'X', area: 'Y', students: 10, guardianConsent: true })).toBe('403 SIGNUP_CLOSED');
    await t.db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: 'OPEN' } });
  });
});

describe('login', () => {
  it('L1: works with phone in any form, or email', async () => {
    const u = await t.user('Login');
    for (const login of [u.phone, `+88${u.phone}`, u.email.toUpperCase()]) expect((await t.raw('post', '/auth/login', { login, password: 'correct horse' })).status).toBe(200);
    expect((await t.raw('post', '/auth/login', { login: u.phone, password: 'wrong horse' })).body.code).toBe('BAD_LOGIN');
    expect((await t.raw('post', '/auth/login', { login: newPhone(), password: 'wrong horse' })).body.code).toBe('BAD_LOGIN');
  });
  it('L3: blocks repeated guesses, from any address', async () => {
    const u = await t.user('Guess');
    const codes: string[] = [];
    for (let i = 0; i < 9; i++) codes.push((await t.raw('post', '/auth/login', { login: u.phone, password: 'nope nope' })).body.code);
    expect(codes.slice(0, 8)).toEqual(Array(8).fill('BAD_LOGIN'));
    expect(codes[8]).toBe('RATE_LIMITED');
  });
  it('L1: reset by email works once and ends old sessions', async () => {
    const u = await t.user('Reset');
    await t.raw('post', '/auth/forgot', { email: u.email });
    const token = t.link(u.email);
    expect((await t.raw('post', '/auth/reset', { token, password: 'new password' })).status).toBe(200);
    expect((await t.raw('post', '/auth/reset', { token, password: 'other password' })).body.code).toBe('BAD_TOKEN');
    expect(await u.fails('get', '/auth/me')).toBe('401 UNAUTHENTICATED');
    expect((await t.raw('post', '/auth/login', { login: u.email, password: 'new password' })).status).toBe(200);
  });
  it('writes without the app header are refused (CSRF)', async () => {
    const u = await t.user('Csrf');
    expect((await t.raw('post', '/auth/logout', {}, u.cookie).set('x-requested-with', 'other')).status).toBe(403);
    await u.post('/auth/logout');
    expect(await u.fails('get', '/auth/me')).toBe('401 UNAUTHENTICATED');
  });
});

describe('invitations', () => {
  it('L4: link expires in 7 days and works once', async () => {
    const c = await t.centre();
    const { url } = await c.owner.post('/centre/invitations', { name: 'T', role: 'TEACHER' });
    const token = new URL(url).searchParams.get('token')!;
    expect((await t.raw('post', '/auth/invite-info', { token })).body).toMatchObject({ kind: 'STAFF', role: 'TEACHER' });
    setNow('2026-12-30T12:00:01+06:00');
    expect((await t.raw('post', '/auth/invite-info', { token })).body.code).toBe('BAD_TOKEN');
    expect((await t.raw('post', '/auth/signup', form({ invite: token }))).body.code).toBe('BAD_TOKEN');
    setNow('2026-12-23T12:00:00+06:00');
    await t.user('Teacher', token);
    expect((await t.raw('post', '/auth/signup', form({ invite: token }))).body.code).toBe('BAD_TOKEN');
  });
  it('an existing user can accept; owner opening a teacher link stays owner; last owner cannot leave', async () => {
    const c = await t.centre(), other = await t.centre('Second');
    const invite = async () => new URL((await c.owner.post('/centre/invitations', { name: 'T', role: 'TEACHER' })).url).searchParams.get('token')!;
    await other.owner.post('/auth/accept-invite', { token: await invite() });
    expect((await other.owner.get('/auth/me')).centre).toMatchObject({ id: c.id, role: 'TEACHER' });
    await other.owner.post('/auth/switch-centre', { centreId: other.id });
    expect((await other.owner.get('/auth/me')).centre).toMatchObject({ id: other.id, role: 'OWNER' });
    await c.owner.post('/auth/accept-invite', { token: await invite() });
    const me = (await c.owner.get('/auth/me')).centre;
    expect(me.role).toBe('OWNER');
    expect(await c.owner.fails('put', `/centre/members/${me.memberId}`, { role: 'TEACHER' })).toBe('409 LAST_OWNER');
  });
  it('a removed member loses access at once', async () => {
    const c = await t.centre();
    const a = await c.staff('ASSISTANT');
    await a.get('/students');
    await c.owner.put(`/centre/members/${a.memberId}`, { active: false });
    expect(await a.fails('get', '/students')).toBe('403 NO_CENTRE');
  });
});

describe('phone code, once a real gateway is on', () => {
  it('U1: a centre needs a verified phone, with 5 tries', async () => {
    const u = await t.user('Phone');
    const body = { name: 'P', area: 'U', students: 10, guardianConsent: true };
    config.SMS_PROVIDER = 'http';
    try {
      expect(await u.fails('post', '/centres', body)).toBe('403 PHONE_NOT_VERIFIED');
      await u.post('/auth/phone/send');
      const code = /code: (\d{6})/.exec(t.gateway.dummy.accepted.at(-1)!.text)![1]!;
      const wrong = code === '000000' ? '000001' : '000000';
      for (let i = 0; i < 5; i++) expect(await u.fails('post', '/auth/phone/verify', { code: wrong })).toBe('400 BAD_CODE');
      expect(await u.fails('post', '/auth/phone/verify', { code })).toBe('400 BAD_CODE');
      await u.post('/auth/phone/send');
      await u.post('/auth/phone/verify', { code: /code: (\d{6})/.exec(t.gateway.dummy.accepted.at(-1)!.text)![1]! });
      await u.post('/centres', body);
    } finally { config.SMS_PROVIDER = 'dummy'; }
  });
  it('one account opens one centre, even on a double tap', async () => {
    const u = await t.user('Twice');
    const body = { name: 'P', area: 'U', students: 10, guardianConsent: true };
    const r = await Promise.all([u.call('post', '/centres', body), u.call('post', '/centres', body)]);
    expect(r.map((x) => x.status).sort()).toEqual([201, 409]);
    expect(await u.fails('post', '/centres', { ...body, guardianConsent: false })).toBe('400 VALIDATION');
  });
});
