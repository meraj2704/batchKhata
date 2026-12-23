# BatchKhata build plan

Source: `BatchKhata end-to-end plan.pdf` (Dec 23, 2026). Requirement IDs below come from it.

## 1. Shape

| Part | Choice |
|---|---|
| Monorepo | pnpm: `apps/web`, `apps/api`, `packages/shared` |
| Web | Next.js, Tailwind CSS, shadcn/ui, installable PWA, Bangla default + English |
| API | NestJS, zod validation from `packages/shared` |
| Jobs | BullMQ on Redis (dues, SMS, trial reminders) |
| Database | PostgreSQL + Prisma, money in whole paisa |
| SMS | one `SmsProvider` interface: `dummy`, `smsnetbd`, `http` |
| Hosting | Docker + Nginx on a VPS, separate staging |

## 2. Decisions the PDF leaves open

| Question | Decision | Why |
|---|---|---|
| Batch changed mid-month: charge twice? | Enrolment has `billFromMonth`. A batch change bills the new batch from next month unless owner picks this month | Fee rule 1 and 2 stay exact |
| Leave and rejoin same batch in one month | Unique `(student, batch, month)` as well as `(enrolment, month)` | Rule 1: once per student, batch and month |
| Old dues from the paper khata | "Opening due" on add/import; stored as one due for the month before billing starts | App must match the khata |
| Who can reverse, write off, adjust | Owner only | Least risk |
| Reversal and daily cash | Counts on the day of reversal, against the original collector | Cash total per person stays right |
| Reversal frees a due but student has advance | Advance is re-applied at once, oldest due first | Rule 3 |
| Quiet hours 9 pm to 9 am | Reminders and notices wait until 9 am. Absence, receipt, result go at once | Rule SMS 3 |
| Gateway timed out, unknown if sent | Marked failed + refunded, not retried by itself | Rule SMS 2: never sent twice |
| Zero balance | Message saved as "no balance"; can be sent after top-up | Rule SMS 4 |
| Sample data phones | Always go to dummy gateway, never billed | Invented numbers may be real people |
| Missing dues for months in read-only | Owner can run dues for a past month; safe to repeat | Trial gaps |
| Teachers | See own batches, no fees, no guardian phone | U3 + collect only what is needed |

## 3. Security model

- Every tenant table has `centreId`. Composite foreign keys `(centreId, id)` stop cross-centre links in the database itself.
- Prisma guard throws if a tenant query has no `centreId`.
- Routes are owner-only unless marked otherwise.
- `payments`, `payment_items`, `audit_logs` cannot be updated or deleted (database triggers).
- Sessions: random token in httpOnly cookie, hash in DB. Passwords: scrypt. CSRF: SameSite + custom header.
- Rate limits in Redis for sign-up, login, reset, codes.

## 4. Order of work

1. Shared rules (money, months, phone, SMS parts, templates) + unit tests
2. Database schema, constraints, triggers
3. API: auth, centre, students, fees, SMS, attendance, exams, reports, admin
4. API tests against real PostgreSQL + Redis, including the 8 pilot gates
5. Web: landing, auth, app, admin, PWA/offline
6. Browser tests on a phone viewport
7. Docker, Nginx, backup, CI, docs
