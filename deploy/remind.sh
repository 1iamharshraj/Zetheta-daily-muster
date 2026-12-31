#!/bin/sh
# Pings the reminders endpoint. Run by cron every 5 minutes (see deploy/README.md).
# Goes straight to Caddy on this machine (not through Cloudflare), hence --resolve and -k.
cd /opt/muster
S=$(grep '^CRON_SECRET=' .env | cut -d= -f2- | tr -d '"')
D=$(grep '^DOMAIN=' .env | cut -d= -f2- | tr -d '"')
curl -fsSk --max-time 60 --resolve "$D:443:127.0.0.1" -H "Authorization: Bearer $S" "https://$D/api/cron/reminders" >/dev/null
