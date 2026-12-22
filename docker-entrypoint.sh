#!/bin/sh
set -eu

# Run database migrations before the web service accepts traffic. The worker
# container sets RUN_MIGRATIONS=false so two containers do not race.
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "[entrypoint] Applying Prisma migrations..."
  npx prisma migrate deploy
fi

exec "$@"
