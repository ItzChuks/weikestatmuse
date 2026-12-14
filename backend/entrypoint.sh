#!/bin/sh
set -e

cd /pb

# Create/update the admin (superuser) from Railway variables, if set
if [ -n "$PB_ADMIN_EMAIL" ] && [ -n "$PB_ADMIN_PASSWORD" ]; then
  ./pocketbase superuser upsert "$PB_ADMIN_EMAIL" "$PB_ADMIN_PASSWORD" --dir=/pb/pb_data || true
fi

# Railway provides $PORT; migrations in /pb/pb_migrations run automatically on start
exec ./pocketbase serve --http="0.0.0.0:${PORT:-8090}" --dir=/pb/pb_data --migrationsDir=/pb/pb_migrations
