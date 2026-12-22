#!/bin/sh
# Puts the shop's data back to how it was in a backup: ./restore.sh backups/pos-2027-01-31-020000.dump
set -e
cd "$(dirname "$0")"
[ -f "$1" ] || { echo "Usage: ./restore.sh backups/<file>.dump"; exit 1; }
printf 'Everything saved after this backup will be replaced. Type yes to go on: '
read -r answer
[ "$answer" = yes ] || exit 1
# First a copy of how things are now, in case this was the wrong file.
docker compose exec -T backup sh /backup.sh once
docker compose stop app
status=0
docker compose exec -T db pg_restore -U pos -d pos --clean --if-exists --no-owner --single-transaction < "$1" || status=1
docker compose start app
[ $status = 0 ] && echo 'Done. Reload the program on every device.' || { echo 'It did not work. The data is as it was.'; exit 1; }
