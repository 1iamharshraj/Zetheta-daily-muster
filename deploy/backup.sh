#!/bin/sh
# Daily database dump on the server, keeps 14 days. Run by cron (see deploy/README.md).
set -e
cd /opt/muster
mkdir -p backups
docker compose exec -T db pg_dump -U muster -Fc muster > "backups/muster-$(date +%F).dump"
find backups -name 'muster-*.dump' -mtime +14 -delete
