#!/usr/bin/env bash
# Daily encrypted backup, copied off the server. Cron: 30 3 * * * /srv/batchkhata/infra/backup.sh
# Needs: PASSFILE (keep a copy of it away from the server) and REMOTE (an rclone path on another provider).
set -euo pipefail
PROJECT=${PROJECT:-batchkhata}
DIR=${DIR:-/var/backups/$PROJECT}
PASSFILE=${PASSFILE:-/etc/batchkhata/backup.pass}
REMOTE=${REMOTE:-}
KEEP_DAYS=${KEEP_DAYS:-14}
umask 077
[ -s "$PASSFILE" ] || { echo "Missing password file: $PASSFILE" >&2; exit 1; }
mkdir -p "$DIR"
file="$DIR/$PROJECT-$(date -u +%Y%m%dT%H%M%SZ).dump.enc"
trap 'rm -f "$file.part"' EXIT
db=$(docker ps -q -f "label=com.docker.compose.project=$PROJECT" -f "label=com.docker.compose.service=db")
[ -n "$db" ] || { echo "Database container of $PROJECT is not running" >&2; exit 1; }
docker exec "$db" pg_dump -U batchkhata -Fc batchkhata | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$PASSFILE" -out "$file.part"
mv "$file.part" "$file"
find "$DIR" -name "$PROJECT-*.dump.enc" -mtime "+$KEEP_DAYS" -delete
echo "Saved $file ($(stat -c %s "$file") bytes)"
if [ -n "$REMOTE" ]; then rclone copy "$file" "$REMOTE" && echo "Copied to $REMOTE"
else echo "WARNING: REMOTE is not set, so this backup exists only on this server" >&2; exit 2; fi
