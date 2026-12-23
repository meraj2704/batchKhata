# Running BatchKhata

## First install (Ubuntu VPS with Docker, Nginx, certbot, rclone)

1. Put the code in `/srv/batchkhata`.
2. `cp infra/.env.production.example infra/.env.production && chmod 600 infra/.env.production`, then fill it in.
3. Start:
   ```bash
   docker compose -p batchkhata --env-file infra/.env.production -f infra/compose.yml up -d --build --wait
   ```
4. Copy `infra/nginx.conf` to `/etc/nginx/conf.d/batchkhata.conf`, change the domain, `nginx -t && systemctl reload nginx`, then `certbot --nginx -d your.domain`. HTTPS is required: offline attendance and safe login cookies need it.
5. Sign-up starts in waiting-list mode, so for the first account:
   ```bash
   alias bk='docker compose -p batchkhata --env-file infra/.env.production -f infra/compose.yml'
   bk exec api node dist/cli.js signup-mode OPEN
   # sign up on the website, confirm the email, then:
   bk exec api node dist/cli.js make-admin you@example.com
   bk exec api node dist/cli.js signup-mode WAITLIST
   ```

**Update:** take a backup, get the new code, run the command from step 3 again. Database changes run before the API starts.

**Staging:** same steps with `-p batchkhata-staging`, `infra/.env.staging` and its own domain. It has its own database. Never copy real student data there.

**Logs:** `bk logs -f api`. **Health:** `/api/health` gives `{"ok":true,"redis":true}`; point an uptime checker at it.

## Backup

```bash
mkdir -p /etc/batchkhata && openssl rand -base64 32 > /etc/batchkhata/backup.pass && chmod 600 /etc/batchkhata/backup.pass
```

**Keep a copy of this password away from the server. Without it no backup can be opened.**

Set up an rclone remote at another provider, then in root's crontab:

```
30 3 * * * REMOTE=offsite:batchkhata /srv/batchkhata/infra/backup.sh >> /var/log/batchkhata-backup.log 2>&1
0 5 1 * *  /srv/batchkhata/infra/restore-test.sh >> /var/log/batchkhata-backup.log 2>&1
```

The second line is the monthly restore test. It uses a throwaway database. Read the log: the counts must look right.
`backup.sh` ends with code 2 when `REMOTE` is missing, because a backup only on the same server is not a backup.
Files on the server are kept 14 days. Set a deletion rule at the remote too, since erased students stay in old backups.

**Real restore** (replaces the live data, so back up first and stop the app):

```bash
bk stop api web
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:/etc/batchkhata/backup.pass -in FILE.dump.enc \
  | bk exec -T db pg_restore -U batchkhata -d batchkhata --clean --if-exists --single-transaction
bk start api web
```

## SMS gateway

`SMS_PROVIDER=dummy` saves messages and sends nothing; the app says "Test mode". To go live:

| Provider | Settings |
|---|---|
| `smsnetbd` | `SMSNETBD_API_KEY`, optional `SMSNETBD_SENDER_ID`. Written from the [public documentation](https://www.alpha.net.bd/SMS/API/), **not yet tried with a real account** |
| `http` | `SMS_HTTP_URL`, `SMS_HTTP_TOKEN`. For any other gateway through a small adapter: receives `POST {"to","text"}` with a bearer token, answers `{"id"}` |

Delivery reports for `http`: `POST /api/webhooks/sms` with header `x-webhook-secret: SMS_WEBHOOK_SECRET` and body `{"id","status":"DELIVERED"|"FAILED"}`.

Before the pilot, on staging first:

- [ ] Send a real absence, receipt, reminder, result and notice to your own phones on every operator (Grameenphone, Robi, Airtel, Banglalink, Teletalk)
- [ ] Bangla shows correctly, one part is billed as one part
- [ ] Status changes to delivered; a wrong number fails and is refunded
- [ ] Set `SMS_LIVE=true` and rebuild web, so the landing page stops saying "Coming soon"

With a real gateway on, a new owner must also confirm a phone code before opening a centre.

## Daily admin (`/admin`)

Pages: Dashboard, Analytics, Reports (screen, print, Excel), Centres, Users, Waiting list, Payments, SMS, Activity log, Settings. The team sees account events and totals only, never students or a centre's fee records. Deleting a centre also removes its payments from the income reports, so download the income report first.

| Job | How |
|---|---|
| Plan payment | Open the centre, Record payment. 12 months uses the yearly price. Amount 0 = free referral month |
| SMS top-up | Open the centre, Change SMS balance, write the transaction ID |
| Waiting list | Invite sends an email with a 7-day link |
| Open sign-up | Settings. Only after the gateway works and the pilot passes |
| Unpaid | 5 days of grace, then view and export only, automatically. Delete is offered after 90 more days and never happens by itself |

## If something is wrong

| Sign | Do |
|---|---|
| SMS stay "Waiting" | `bk logs api`: wrong key or empty gateway balance. They go out by themselves once fixed |
| `"redis":false` | `bk restart redis`. Fees and attendance keep working; SMS and jobs wait |
| Dues missing for a month | Owner: Dues, menu, create dues for the month. Safe to repeat |
| Someone lost a phone | They change the password (other devices are logged out), or the owner turns off their access |
