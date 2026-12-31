#!/bin/sh
# Pings the reminders endpoint. Run by cron every 5 minutes (see deploy/README.md).
cd /opt/muster
S=$(grep '^CRON_SECRET=' .env | cut -d= -f2- | tr -d '"')
D=$(grep '^DOMAIN=' .env | cut -d= -f2- | tr -d '"')
curl -fsS --max-time 60 -H "Authorization: Bearer $S" "https://$D/api/cron/reminders" >/dev/null
