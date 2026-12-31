#!/bin/sh
# Nightly Postgres backup. Cron example (host):
#   15 2 * * * cd /opt/sheetdost && ./scripts/backup.sh >> /var/log/sheetdost-backup.log 2>&1
# Then sync $BACKUP_DIR off-host (S3/rclone). Test restores monthly.
set -eu
BACKUP_DIR="${BACKUP_DIR:-./backups}"; KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U sheetdost -Fc sheetdost > "$BACKUP_DIR/sheetdost-$STAMP.dump"
find "$BACKUP_DIR" -name 'sheetdost-*.dump' -mtime +"$KEEP_DAYS" -delete
echo "backup ok: $BACKUP_DIR/sheetdost-$STAMP.dump"
