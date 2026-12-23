/** Server-side commands: `cli.js make-admin <email>` and `cli.js signup-mode OPEN|WAITLIST`. */
import { Db } from './common/db';

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  const db = new Db();
  try {
    if (cmd === 'make-admin' && arg) {
      const { count } = await db.root.user.updateMany({ where: { email: arg.toLowerCase() }, data: { isPlatformAdmin: true } });
      if (!count) throw new Error(`No user with email ${arg}. Sign up first.`);
    } else if (cmd === 'signup-mode' && (arg === 'OPEN' || arg === 'WAITLIST')) await db.root.platformSettings.update({ where: { id: 1 }, data: { signupMode: arg } });
    else throw new Error('Usage: make-admin <email> | signup-mode OPEN|WAITLIST');
    console.log('Done');
  } finally { await db.onModuleDestroy(); }
}
main().catch((e: Error) => { console.error(e.message); process.exit(1); });
