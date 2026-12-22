#!/bin/sh
# First run on a new server: ./setup.sh shop.example.com
# On a server that already has sites: ./setup.sh shop.example.com 3080
# Then nothing touches ports 80 and 443, and its own web server passes the site on to that port.
set -e
cd "$(dirname "$0")"
if [ ! -f .env ]; then
  [ -n "$1" ] || { echo 'Usage: ./setup.sh <domain> [port]'; exit 1; }
  (umask 077
    printf 'DOMAIN=%s\nDB_PASSWORD=%s\n' "$1" "$(openssl rand -hex 24)"
    [ -n "$2" ] && echo "PORT=$2" || echo 'COMPOSE_PROFILES=caddy') > .env
fi
mkdir -p backups
chmod 700 backups
docker compose up -d --build --wait
port=$(sed -n 's/^PORT=//p' .env)
if [ -n "$port" ]; then
  echo "Running on 127.0.0.1:$port. Next: pass the domain on to it, as in server/nginx.conf"
else
  echo "Ready at https://$(sed -n 's/^DOMAIN=//p' .env)"
fi
echo 'Add an account: docker compose exec app node server/users.ts add <name>'
