#!/usr/bin/env bash
# Proves that a backup can be restored: loads it into a throwaway database and checks it. Never touches the live one.
# Usage: infra/restore-test.sh [file.dump.enc]   (default: the newest)
set -euo pipefail
PROJECT=${PROJECT:-batchkhata}
DIR=${DIR:-/var/backups/$PROJECT}
PASSFILE=${PASSFILE:-/etc/batchkhata/backup.pass}
file=${1:-$(ls -1 "$DIR/$PROJECT"-*.dump.enc | tail -1)}
name="$PROJECT-restore-test-$$"
trap 'docker rm -fv "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$name" --network none -e POSTGRES_USER=batchkhata -e POSTGRES_PASSWORD=x -e POSTGRES_DB=batchkhata postgres:16-alpine >/dev/null
for _ in $(seq 60); do docker exec "$name" pg_isready -q -h 127.0.0.1 -U batchkhata && break; sleep 0.5; done
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$PASSFILE" -in "$file" | docker exec -i "$name" pg_restore -U batchkhata -d batchkhata --exit-on-error
docker exec "$name" psql -U batchkhata -v ON_ERROR_STOP=1 -c "SELECT (SELECT count(*) FROM centres) centres, (SELECT count(*) FROM students) students, (SELECT count(*) FROM payments) payments, (SELECT max(\"createdAt\") FROM payments) last_payment"
echo "Restore OK: $file"
