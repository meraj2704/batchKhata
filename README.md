# BatchKhata

Fees, attendance, results and SMS for coaching centres. Bangla first, phone first.

| Folder | What |
|---|---|
| `apps/web` | Next.js app: landing page, owner/teacher app, admin |
| `apps/api` | NestJS API, jobs, database schema |
| `packages/shared` | Rules used by both: money, dates, SMS parts, plans, validation |
| `infra` | Production compose, Nginx, backup, restore test |
| `docs` | [Plan](docs/PLAN.md), [checklist](docs/CHECKLIST.md), [running it](docs/OPERATIONS.md) |

## Start on your computer

Needs Node 24, pnpm 12 and Docker.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm infra            # PostgreSQL on 5442, Redis on 6389
pnpm build
pnpm db:migrate
pnpm --filter @batchkhata/api run cli signup-mode OPEN
pnpm dev              # http://localhost:3100
```

No email is sent in development. The sign-up link is printed in the API log.
After signing up: `pnpm --filter @batchkhata/api run cli make-admin you@example.com`, then open `/admin`.

## Demo data

Six months of invented students, fees, attendance, exams and SMS, plus 14 other centres for the admin pages, for an account that has no centre yet (about 3 minutes, local only):

```bash
pnpm --filter @batchkhata/api run demo you@example.com
pnpm --filter @batchkhata/api run demo --reset     # deletes every demo centre, also changes made in it
```

It also makes your account platform admin. Staff logins: `teacher1@demo.example`, `assistant@demo.example`, password `demo12345`.

## Tests

```bash
pnpm typecheck
pnpm test             # rules and API, on real PostgreSQL and Redis
pnpm build && pnpm e2e                          # real browser, phone to desktop sizes
pnpm --filter @batchkhata/web e2e:speed         # under 3 seconds on slow mobile data
pnpm --filter @batchkhata/web e2e:shots         # new landing page pictures, then build again
```

First browser run: `pnpm --filter @batchkhata/web exec playwright install --only-shell chromium`
