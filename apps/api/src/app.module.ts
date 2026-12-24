import { Controller, Get, Module, type INestApplication } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AdminController } from './admin/admin.controller';
import { InsightsController } from './admin/insights.controller';
import { AttendanceController } from './attendance/attendance.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { CentreController, CreateCentreController } from './centres/centres.controller';
import { SampleService } from './centres/sample.service';
import { Db } from './common/db';
import { AccessGuard, ErrorFilter, Public } from './common/http';
import { Mailer, RateLimit } from './common/services';
import { ExamsController } from './exams/exams.controller';
import { FeesController } from './fees/fees.controller';
import { FeesService } from './fees/fees.service';
import { JobsService } from './jobs/jobs.service';
import { CentreInsightsController } from './reports/insights.controller';
import { ReportsController } from './reports/reports.controller';
import { SmsGateway } from './sms/gateway';
import { SmsController, SmsWebhookController } from './sms/sms.controller';
import { SmsService } from './sms/sms.service';
import { ImportService } from './students/import.service';
import { BatchesController, EnrolmentsController, StudentsController } from './students/students.controller';
import { StudentsService } from './students/students.service';

@Controller('health')
class HealthController {
  constructor(private readonly db: Db, private readonly limit: RateLimit) {}
  @Public() @Get() async health() {
    await this.db.root.$queryRaw`SELECT 1`;
    return { ok: true, redis: await this.limit.ping().catch(() => false) };
  }
}

@Module({
  controllers: [HealthController, AuthController, CreateCentreController, CentreController, StudentsController, EnrolmentsController, BatchesController, FeesController, SmsController, SmsWebhookController, AttendanceController, ExamsController, ReportsController, CentreInsightsController, InsightsController, AdminController],
  providers: [Db, RateLimit, Mailer, SmsGateway, AuthService, SmsService, FeesService, StudentsService, ImportService, SampleService, JobsService, { provide: APP_GUARD, useClass: AccessGuard }, { provide: APP_FILTER, useClass: ErrorFilter }],
})
export class AppModule {}

export function setup(app: INestApplication) {
  const x = app as NestExpressApplication;
  x.setGlobalPrefix('api');
  x.set('trust proxy', 1); // Nginx (or the Next.js dev proxy) sets the client address
  x.disable('x-powered-by');
  x.use(helmet());
  x.use((_req: unknown, res: { setHeader(k: string, v: string): void }, next: () => void) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  x.use(cookieParser());
  x.useBodyParser('json', { limit: '1mb' });
  x.enableShutdownHooks();
  return x;
}
export const createApp = async () => setup(await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false }));
