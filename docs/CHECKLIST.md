# Checklist

Checked on 24 December 2026. `[x]` = built **and** proven by an automatic test or a run I looked at. `[ ]` = not done; the reason is given.
Tests: **unit** `packages/shared/test`, **api** `apps/api/test`, **browser** `apps/web/e2e`.

## Requirements

| ID | What | Proven by |
|---|---|---|
| [x] U1 | Sign-up, one-owner centre | api auth, browser owner |
| [x] U2 | Owner, assistant, teacher | api access (every route, every role) |
| [x] U3 | Teacher: own batches, no fees | api access, browser teacher |
| [x] S1 S2 S3 | Students, batches, move and leave with history | api fees, api centre, browser owner |
| [x] S4 | Excel import | api centre, browser owner |
| [x] F1 | Monthly dues | api fees |
| [x] F2 | Full, part, advance payments | api fees, browser owner |
| [x] F3 | Discount with reason | api fees |
| [x] F4 | Receipt: SMS, print, image | browser owner (image, SMS in test mode). Print layout is built, not tried on paper |
| [x] F5 | Dues list, one-tap reminder | api sms, browser owner |
| [x] F6 | Reversal only | api fees (the database refuses changes), browser owner |
| [x] F7 | Daily cash per person | api fees |
| [x] A1 A2 | Attendance, SMS after confirming | api sms, browser teacher |
| [x] A3 | Works offline, syncs later | browser teacher |
| [x] E1 E2 | Marks, rank, average, result SMS | api sms, browser teacher |
| [x] E3 | Printable sheet | built, not tried on paper |
| [x] M1 M2 | Balance, cost first, status, notices | api sms, browser owner |
| [x] M3 M4 | Home numbers, Excel export | api centre, browser owner |
| [x] P1 | Platform admin | api centre, browser site |
| [x] L1 to L4 | Login, reset, limits, invitations | api auth, browser site |
| [x] L5 | Sample data | api centre, browser owner |
| [x] L6 L7 L8 | Trial days and emails, view only, two sign-up modes | api centre, api auth, browser site |

## UI

- [x] Every owner page fits 8 screen sizes, 320 px phone to 1920 px desktop, phone sideways and tablet too, no console errors
- [x] Desktop uses the full width: number cards, collection chart, side panels
- [x] Owner panel: grouped menu, New button, alerts, analytics, five reports with Excel (api centre, browser owner). Report print layout is built, not tried on paper
- [x] Landing page: all sections, real screenshots, both languages, share image, privacy, terms
- [x] Landing says SMS is "coming soon" until `SMS_LIVE=true`; no invented customers or numbers
- [x] New owner reaches a saved payment in under 3 minutes (scripted run)
- [x] 40 students' attendance in under 60 seconds (scripted run)
- [x] Landing, home, dues, attendance under 3 seconds on 1.6 Mbps with a 4x slower CPU
- [ ] Tried on real phones, installed from the browser, with a real person
- [ ] Privacy policy and terms read by a lawyer
- [ ] Contact numbers (WhatsApp, phone, bKash) filled in

## Database

- [x] Whole paisa only; checks and unique rules in the database
- [x] One due per student, batch and month, also when the job runs twice at once
- [x] Payments, payment items and history cannot be changed or deleted
- [x] Links across centres are impossible (composite foreign keys)
- [x] Migration matches the schema (no drift)
- [x] Random mix of money actions always adds up

## API and security

- [x] Every route closed by default; centre A cannot reach centre B on any route
- [x] Rate limits, also when a visitor fakes the address behind Nginx
- [x] CSRF header, httpOnly cookies, hashed sessions and passwords, security headers
- [x] No known vulnerable production packages (`pnpm audit --prod`)
- [x] Upload limits, including Excel files that unpack to a huge size
- [ ] Outside security test

## Integration

- [x] Production Docker stack behind Nginx: started, signed up, loaded data
- [x] Encrypted backup made and restored; wrong password refused
- [x] Gateway adapters follow the documentation, tested with imitated answers
- [ ] Real SMS gateway: needs an account and key
- [ ] Real email: needs SMTP details
- [ ] Off-server backup copy: needs a storage account
- [ ] Server, domain, HTTPS, staging site
- [ ] CI file is written but has never run (no GitHub repository yet)

## The pilot starts only when all of these pass

- [x] Dues job runs twice: no student is charged twice
- [x] Part payment, advance, discount and reversal give the correct balance
- [x] Two people collect from one student together: both payments kept and correct
- [x] Attendance confirmed twice: guardians get one SMS
- [x] A teacher cannot open fee totals or another teacher's batch
- [x] Centre A cannot open centre B's data on any route
- [x] SMS gateway is down: nothing is lost and messages retry
- [ ] A real owner records a payment without help: **needs a real person**
