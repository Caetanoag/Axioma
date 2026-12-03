#!/bin/sh
set -eu

POSTGRES_PASSWORD=$(cat /run/axioma/postgres-password)
export POSTGRES_PASSWORD
exec bun run src/server/server.ts
