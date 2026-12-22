#!/bin/sh
# First run on a new server: ./setup.sh shop.example.com
set -e
cd "$(dirname "$0")"
if [ ! -f .env ]; then
  [ -n "$1" ] || { echo 'Usage: ./setup.sh <domain>'; exit 1; }
  (umask 077; printf 'DOMAIN=%s\nDB_PASSWORD=%s\n' "$1" "$(openssl rand -hex 24)" > .env)
fi
mkdir -p backups
chmod 700 backups
docker compose up -d --build --wait
echo "Ready at https://$(sed -n 's/^DOMAIN=//p' .env)"
echo 'Add an account: docker compose exec app node server/users.ts add <name>'
