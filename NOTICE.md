# Notice

## Upstream software

This repository contains Railway configuration and a small boot helper only. n8n is pulled at build time from n8n's official image; it is not stored in this repository.

| Software | License | Image used (publisher) |
|---|---|---|
| n8n | Sustainable Use License 1.0 (fair-code); files with `.ee` in the name or directory under the n8n Enterprise License | `n8nio/n8n:2.47.7@sha256:b4b90747b81fcda7e76550c0d3aa7f0f64917a1e9573cff40d6834eaf2e0f8ea` (n8n GmbH) |
| bcryptjs, pg (used by the boot helper from inside the n8n image, not copied) | BSD-3-Clause / MIT | shipped in `n8nio/n8n:2.47.7` |
| PostgreSQL 18 | PostgreSQL License | `ghcr.io/railwayapp-templates/postgres-ssl:18.6@sha256:4fc833b43d2aaf6ecc9b18615f5533602b723a32d0e2efe2dae8ca0f7217c863` (Railway; MIT-licensed image repository) |

### n8n Sustainable Use License: what it means for this template (summary, not legal advice)

The license text is at https://github.com/n8n-io/n8n/blob/n8n%402.47.7/LICENSE.md. In short:

- **Allowed:** using, modifying and self-hosting n8n for your own internal business purposes, or for non-commercial or personal use. Running this template in your own Railway project to automate your own work falls here.
- **Allowed with conditions:** distributing n8n or making it available to others only free of charge and for non-commercial purposes, keeping n8n's license and copyright notices.
- **Not allowed without a separate agreement with n8n:** selling n8n as a hosted service, or offering it to customers for a fee (for example a paid "n8n hosting" product, or embedding n8n in a paid product for third parties). Enterprise features in `.ee` files need an n8n Enterprise license.
- This template is a community configuration that points at n8n's official image; it does not sell or relicense n8n. Whether a particular commercial or customer-facing use is permitted depends on the details: read the license and ask n8n GmbH or a lawyer.

## Verified against

| What | Upstream file | Ref | Checked |
|---|---|---|---|
| Stable channel | npm dist-tags (`stable` = `latest` = 2.47.7, `beta` = 2.48.4), Docker Hub (`stable` digest = `2.47.7` digest), GitHub release `n8n@2.47.7` (2026-11-13) | `n8n@2.47.7` | 2026-11-14 |
| Owner from variables (names, bcrypt format check, overwrite on every start) | `packages/@n8n/config/src/configs/instance-settings-loader.config.ts`, `packages/cli/src/instance-settings-loader/loaders/owner.instance-settings-loader.ts`, `packages/cli/src/services/ownership.service.ts` | `n8n@2.47.7` | 2026-11-14 |
| URL, port, listen address, proxy hops, timezone variables (`N8N_WEBHOOK_URL` replaces `WEBHOOK_URL`) | `packages/@n8n/config/src/index.ts`, `packages/@n8n/config/src/configs/generic.config.ts` | `n8n@2.47.7` | 2026-11-14 |
| Binary data in Postgres in regular mode (`database`, max 512 MiB per file) | `packages/core/src/binary-data/binary-data.config.ts` | `n8n@2.47.7` | 2026-11-14 |
| Task runner default (`internal`) | `packages/@n8n/config/src/configs/runners.config.ts` | `n8n@2.47.7` | 2026-11-14 |
| Manual run API used by the deploy test | `packages/cli/src/workflows/workflows.controller.ts`, `packages/@n8n/api-types/src/dto/workflows/manual-run.dto.ts` | `n8n@2.47.7` | 2026-11-14 |
| Image entrypoint and layout (`/docker-entrypoint.sh`, `bcryptjs` 2.4.3 and `pg` 8.21.0 under `/usr/local/lib/node_modules/n8n/node_modules`) | `docker/images/n8n/docker-entrypoint.sh`; amd64 registry layers of `n8nio/n8n:2.47.7` | 2.47.7 | 2026-11-14 |
| Railway Postgres image (`18.6` = `18`) | ghcr.io tags of `railwayapp-templates/postgres-ssl` | 18.6 | 2026-11-14 |

## Adapted code

| Our file | Source | Changes |
|---|---|---|
| `services/n8n/railway-n8n-boot.cjs`, `services/n8n/railway-n8n.sh` | Our own `n8n 2 Production Stack` template (baranberkay96/n8n-production-railway, `services/n8n/hash-owner-password.cjs`, `railway-n8n.sh`) | Postgres wait, deploy-form checks with fallbacks (email, names, port, timezone, password lock instead of exit), single role |

## Trademarks

"n8n" is a trademark of n8n GmbH; "Railway" and "PostgreSQL" belong to their respective owners. This is a community template and is not affiliated with or endorsed by them.
