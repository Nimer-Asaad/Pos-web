#!/bin/bash
# Sets the whole thing up the way README.md says, in this folder, then uses it: account, data, backup, restore.
# For a fresh machine only (the CI): it writes .env and starts the real services.
set -euo pipefail
cd "$(dirname "$0")/.."
[ ! -f .env ] || { echo '.env is already here. Not touching this machine.'; exit 1; }

site=https://localhost
password=$(openssl rand -hex 8)
api() { curl -fsSk -b cookies.txt -c cookies.txt -H 'content-type: application/json' "$site/api/$1" ${2:+-d "$2"}; }
customers() { docker compose exec -T db psql -U pos -d pos -Atc 'select name from customers order by name' | paste -sd,; }
add() { api push "{\"ops\":[{\"t\":\"customers\",\"id\":\"$1\",\"rev\":0,\"row\":{\"id\":\"$1\",\"name\":\"$1\",\"balance\":0,\"created_at\":\"2026-01-01T00:00:00Z\"}}]}" > /dev/null; }
expect() { [ "$2" = "$3" ] && echo "ok: $1" || { echo "FAILED: $1: expected '$3', got '$2'"; exit 1; }; }

./setup.sh localhost
echo "$password" | docker compose exec -T app node server/users.ts add علي
expect 'the page opens over https' "$(curl -sko /dev/null -w '%{http_code}' $site/)" 200
expect 'http goes to https' "$(curl -so /dev/null -w '%{http_code}' http://localhost/)" 308
expect 'data is closed without an account' "$(curl -sko /dev/null -w '%{http_code}' $site/api/me)" 401
expect 'only the web is open to the outside' "$(docker compose ps --format '{{.Ports}}' | grep -oE '0\.0\.0\.0:[0-9]+' | sort -u | paste -sd,)" 0.0.0.0:443,0.0.0.0:80

api login "{\"name\":\"علي\",\"password\":\"$password\"}" > /dev/null
expect 'the cookie is only for https' "$(awk '/pos_session/ {print $4}' cookies.txt)" TRUE
add before
docker compose exec -T backup sh /backup.sh once
backup=$(ls -t backups/*.dump | head -1)
add after
expect 'both are saved' "$(customers)" after,before

echo yes | ./restore.sh "$backup"
docker compose up -d --wait
expect 'the restore goes back to the backup' "$(customers)" before
expect 'accounts are still there' "$(docker compose exec -T app node server/users.ts list)" علي
api login "{\"name\":\"علي\",\"password\":\"$password\"}" > /dev/null
add again
docker compose down
docker compose up -d --wait
expect 'data survives a restart' "$(customers)" again,before
