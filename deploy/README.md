# Running Muster on Google Cloud

Muster runs on one Compute Engine VM. Postgres runs on the same VM, so employee data stays on Zetheta's own server.

| What | Value |
|---|---|
| Project | `zetheta-muster` (billing: Zetheta Algorithms Private Limited) |
| VM | `muster`, e2-small, `asia-south1-a` (Mumbai), Debian 12, 30 GB disk, 2 GB swap |
| Address | **https://muster.zetheta.online** (Cloudflare DNS, proxied) → static IP `8.231.65.17` |
| On the VM | `/opt/muster`: `docker-compose.yml`, `Caddyfile`, `backup.sh`, `.env` (secrets, mode 600), `src/` (app code), `backups/` |

## What runs

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| CF[Cloudflare proxy] -->|HTTPS 443| C[Caddy]
  C --> A[app<br/>next start :3000]
  A --> D[(Postgres 18<br/>volume pgdata)]
  K[cron on VM<br/>every 5 min] -->|/api/cron/reminders| A
  B[cron on VM<br/>daily 02:00 IST] -->|pg_dump| F[/opt/muster/backups/]
```

- **db**: `postgres:18-alpine`. Data lives in the Docker volume `pgdata`. Port 5432 isn't published, so only the app can reach it.
- **app**: built from `src/` with the repo's `Dockerfile`. It applies new migrations on start.
- **caddy**: serves HTTPS to Cloudflare with its own internal certificate. Cloudflare's SSL mode must be **Full**.
- **Firewall**: ports 80/443 accept only Cloudflare's IP ranges (rule `allow-web`). SSH (22) is open for key-only login.

## Server `.env`

Keys: `CRON_SECRET`, `DATA_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `APP_URL`, `DOMAIN`, `DB_PASSWORD`. Compose builds `DATABASE_URL` from `DB_PASSWORD`. Optionally add `SMTP_*`, `MAIL_FROM` and `HR_EMAILS`.

**Keep a copy of `DATA_KEY` outside the server.** It encrypts bank, PAN and Aadhaar numbers, so without it those numbers can't be read.

## Deploy a new version

From the repo on your Mac:

```sh
COPYFILE_DISABLE=1 git ls-files | grep -v -E '^(deploy/|e2e/|tests/)' | tar --no-xattrs -czf /tmp/src.tgz -T -
scp -i ~/.ssh/muster_gce /tmp/src.tgz deploy@8.231.65.17:/opt/muster/
ssh -i ~/.ssh/muster_gce deploy@8.231.65.17 \
  'cd /opt/muster && rm -rf src && mkdir src && tar xzf src.tgz -C src && rm src.tgz && docker compose up -d --build app'
```

The build takes about 3–5 minutes on the e2-small. The site keeps running the old version until the new one starts.

## Cron (user `deploy`, `crontab -l`)

```
*/5 2-16 * * * /opt/muster/remind.sh
30 20 * * *    /opt/muster/backup.sh
```

Cron runs in UTC, so this is reminders every 5 minutes from 07:30 to 22:25 IST, and a backup at 02:00 IST. The disk also has a daily snapshot schedule (`muster-daily`, kept for 14 days).

## Everyday commands

```sh
ssh -i ~/.ssh/muster_gce deploy@8.231.65.17
cd /opt/muster
docker compose ps                    # what is running
docker compose logs -f app           # app logs
docker compose exec db psql -U muster muster
docker compose exec -T db pg_restore -U muster -d muster --clean --if-exists < backups/muster-YYYY-MM-DD.dump   # restore
```

## Domain

`muster.zetheta.online` is an A record in Cloudflare (zetheta.online zone) pointing at `8.231.65.17`, **proxied**, with SSL mode **Full**. To change it, set `DOMAIN` and `APP_URL` in `.env`, then run `docker compose up -d --force-recreate caddy app`. Also update `MOVED_TO` in `next.config.ts`, which is the address the old Vercel link forwards to. Everyone then has to sign in and turn notifications on again, because cookies and push are tied to the address.

If Cloudflare's IP list changes, update the firewall from https://www.cloudflare.com/ips-v4:

```sh
gcloud compute firewall-rules update allow-web --project zetheta-muster --source-ranges "$(curl -s https://www.cloudflare.com/ips-v4 | paste -sd, -)"
```
