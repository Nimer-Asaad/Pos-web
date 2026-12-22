#!/bin/sh
# A copy of the database when it starts and every day after, keeping the last 30 days.
# "sh /backup.sh once" makes one now.
umask 077
while true; do
  file=/backups/pos-$(date +%Y-%m-%d-%H%M%S).dump
  # Never write over an earlier backup.
  [ -e "$file" ] && sleep 1 && continue
  if pg_dump -Fc --exclude-table-data=pos_sessions -f "$file.part" && mv "$file.part" "$file"; then
    echo "Saved $file"
    find /backups -name 'pos-*.dump' -mtime +30 -delete
  else
    echo 'BACKUP FAILED' >&2
    [ "$1" = once ] && exit 1
  fi
  [ "$1" = once ] && exit
  sleep 86400
done
