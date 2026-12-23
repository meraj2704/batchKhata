import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { createApp } from './app.module';
import { config } from './common/config';

async function main() {
  const app = await createApp();
  await app.listen(config.PORT);
  new Logger('Main').log(`API on :${config.PORT}, SMS gateway: ${config.SMS_PROVIDER}, mail: ${config.MAIL_PROVIDER}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
