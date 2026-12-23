import { Body, Controller, Get, HttpCode, Ip, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import * as s from '@batchkhata/shared';
import type { z } from 'zod';
import { config } from '../common/config';
import { Db } from '../common/db';
import { COOKIE, Me, Public, SESSION_DAYS, UserOnly, Zod, type Ctx } from '../common/http';
import { AuthService } from './auth.service';

type B<T extends z.ZodType> = z.infer<T>;
const cookie = { httpOnly: true, sameSite: 'lax' as const, secure: config.WEB_URL.startsWith('https:'), path: '/' };

@Controller('auth')
@UserOnly()
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly db: Db) {}
  private set(res: Response, token: string) { res.cookie(COOKIE, token, { ...cookie, maxAge: SESSION_DAYS * 86_400_000 }); return { ok: true }; }

  @Public() @Get('mode') async mode() { return { signupMode: (await this.auth.settings()).signupMode }; }
  @Public() @Post('waitlist') @HttpCode(200) waitlist(@Body(new Zod(s.waitlistSchema)) d: B<typeof s.waitlistSchema>, @Ip() ip: string) { return this.auth.waitlist(d, ip); }
  @Public() @Post('invite-info') @HttpCode(200) invite(@Body(new Zod(s.tokenSchema)) d: B<typeof s.tokenSchema>, @Ip() ip: string) { return this.auth.inviteInfo(d.token, ip); }
  @Public() @Post('signup') @HttpCode(200) signup(@Body(new Zod(s.signupSchema)) d: B<typeof s.signupSchema>, @Ip() ip: string) { return this.auth.signup(d, ip); }
  @Public() @Post('verify-email') @HttpCode(200) async verify(@Body(new Zod(s.tokenSchema)) d: B<typeof s.tokenSchema>, @Ip() ip: string, @Res({ passthrough: true }) res: Response) { return this.set(res, await this.auth.verifyEmail(d.token, ip)); }
  @Public() @Post('login') @HttpCode(200) async login(@Body(new Zod(s.loginSchema)) d: B<typeof s.loginSchema>, @Ip() ip: string, @Res({ passthrough: true }) res: Response) { return this.set(res, await this.auth.login(d.login, d.password, ip)); }
  @Public() @Post('forgot') @HttpCode(200) forgot(@Body(new Zod(s.forgotSchema)) d: B<typeof s.forgotSchema>, @Ip() ip: string) { return this.auth.forgot(d, ip); }
  @Public() @Post('reset') @HttpCode(200) reset(@Body(new Zod(s.resetSchema)) d: B<typeof s.resetSchema>, @Ip() ip: string) { return this.auth.reset(d, ip); }

  @Get('me') me(@Me() me: Ctx) { return this.auth.me(me); }
  @Post('logout') @HttpCode(200) async logout(@Me() me: Ctx, @Res({ passthrough: true }) res: Response) {
    await this.db.root.session.deleteMany({ where: { id: me.sessionId } });
    res.clearCookie(COOKIE, cookie);
    return { ok: true };
  }
  @Post('password') @HttpCode(200) password(@Me() me: Ctx, @Body(new Zod(s.changePasswordSchema)) d: B<typeof s.changePasswordSchema>) { return this.auth.changePassword(me, d.current, d.password); }
  @Post('phone/send') @HttpCode(200) sendCode(@Me() me: Ctx) { return this.auth.sendPhoneCode(me); }
  @Post('phone/verify') @HttpCode(200) verifyCode(@Me() me: Ctx, @Body(new Zod(s.codeSchema)) d: B<typeof s.codeSchema>) { return this.auth.verifyPhone(me, d.code); }
  @Post('accept-invite') @HttpCode(200) accept(@Me() me: Ctx, @Body(new Zod(s.tokenSchema)) d: B<typeof s.tokenSchema>) { return this.auth.acceptInvite(me, d.token); }
  @Post('switch-centre') @HttpCode(200) switch(@Me() me: Ctx, @Body(new Zod(s.switchCentreSchema)) d: B<typeof s.switchCentreSchema>) { return this.auth.switchCentre(me, d.centreId); }
}
