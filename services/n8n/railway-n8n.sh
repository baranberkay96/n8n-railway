#!/bin/sh
# Entrypoint of the n8n service on Railway (one n8n process, regular mode, Postgres).
#
# 1. Wait until Postgres answers (it may still be starting on the first deploy).
# 2. Check the deploy-form values and hash the owner password (railway-n8n-boot.cjs).
#    Invalid values fall back to defaults with a warning; they never stop the boot.
# 3. Start n8n. With N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true, n8n creates or updates the
#    owner account from the variables before its HTTP server starts, so the setup page
#    is never open to the public.
set -eu

BOOT=/usr/local/lib/railway/railway-n8n-boot.cjs

log() { printf '[railway-n8n] %s\n' "$*"; }

node "${BOOT}" wait-db || log "WARNING: the database check failed; starting n8n anyway"

checked="$(node "${BOOT}" env)"
eval "${checked}"

# n8n only needs the hash; keep the plain password out of its environment.
unset N8N_OWNER_PASSWORD

log "starting n8n on port ${N8N_PORT}"
exec /docker-entrypoint.sh start
