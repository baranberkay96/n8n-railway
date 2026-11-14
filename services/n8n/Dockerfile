# n8n for Railway: the official image plus a small boot helper.
#
# Pinned by tag and digest (n8n `stable` channel). To upgrade, change both values to a
# newer stable release: https://hub.docker.com/r/n8nio/n8n/tags
FROM n8nio/n8n:2.47.7@sha256:b4b90747b81fcda7e76550c0d3aa7f0f64917a1e9573cff40d6834eaf2e0f8ea

# Boot helper (Postgres wait, deploy-form checks, owner password hash) and entrypoint.
# 755, not 644: BuildKit gives a directory it creates the same mode, and 644 would lock
# USER node out of /usr/local/lib/railway.
COPY --chmod=755 railway-n8n.sh /usr/local/bin/railway-n8n
COPY --chmod=755 railway-n8n-boot.cjs /usr/local/lib/railway/railway-n8n-boot.cjs

# Fail the build early if the image no longer ships bcryptjs or pg where the helper expects them.
RUN node /usr/local/lib/railway/railway-n8n-boot.cjs --self-test

# The image keeps USER node and tini; Railway's podman-init is PID 1 and tini forwards
# signals to n8n, which shuts down gracefully (N8N_GRACEFUL_SHUTDOWN_TIMEOUT).
ENTRYPOINT ["tini", "--", "/usr/local/bin/railway-n8n"]
