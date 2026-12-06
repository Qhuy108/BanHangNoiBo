#!/bin/sh
set -e

echo "[entrypoint] Running Prisma migrations..."
/migrate/node_modules/.bin/prisma migrate deploy --schema=/app/prisma/schema.prisma

if [ "$AUTO_SEED_IF_EMPTY" = "true" ]; then
  echo "[entrypoint] Checking initial bootstrap seed..."
  node /app/prisma/bootstrap-seed.mjs
fi

echo "[entrypoint] Starting Next.js standalone server..."
exec node /app/server.js
