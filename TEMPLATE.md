# n8n 2 Workflow Automation (Postgres): composer spec

Listing name: **n8n 2 Workflow Automation (Postgres)**
Description (74 chars): Simple, low-cost n8n with Postgres, secure owner login and pinned version.
Category: Automation. Icon: `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/n8n.svg`
Repository: `baranberkay96/n8n-railway` (this folder is the repo root).

Positioning: the simple n8n most Railway users deploy (one n8n service + Postgres), next to our heavier
`n8n 2 Production Stack (Queue Mode, Workers, Python)` and `n8n 2 AI Agent Stack` listings.

## Services

| Service | Source | Public | Volume | Healthcheck |
|---|---|---|---|---|
| n8n | repo `/services/n8n` (Dockerfile `FROM n8nio/n8n:2.47.7@sha256:b4b9…f8ea` + boot helper) | domain → 5678 | none | `/healthz/readiness`, 600 s |
| Postgres | image `ghcr.io/railwayapp-templates/postgres-ssl:18.6@sha256:4fc8…c863` (= `:18`, checked 2026-11-14) | no | `/var/lib/postgresql/data` | — |

Restart policy: n8n `ALWAYS`, Postgres `ON_FAILURE` (10 retries, Railway's default for its Postgres).

## Boot sequence (n8n)

1. `railway-n8n-boot.cjs wait-db`: connects with n8n's own `pg` module and runs `SELECT 1` every 3 s, up to 10 min (cold start: Postgres may still be initialising its volume).
2. `railway-n8n-boot.cjs env`: checks deploy-form values and prints shell-quoted exports:
   - `N8N_INSTANCE_OWNER_EMAIL`: lower-cased; invalid/empty → `admin@example.com` + warning.
   - First/last name: empty → `Instance`/`Owner`; longer than 32 chars (varchar(32)) → shortened.
   - `N8N_OWNER_PASSWORD`: 8–72 bytes → bcrypt hash (n8n's bcryptjs 2.4.3, 10 rounds) into `N8N_INSTANCE_OWNER_PASSWORD_HASH`. Otherwise the login is **locked** with the hash of a random password and the log says how to fix it (STANDARD 8.29: never exit on a form value).
   - A user-supplied valid `N8N_INSTANCE_OWNER_PASSWORD_HASH` is used as is; an invalid one is ignored.
   - `PORT` → `N8N_PORT` (invalid → 5678); `GENERIC_TIMEZONE` checked with `Intl` (invalid → `Etc/UTC`).
   - `N8N_INSTANCE_OWNER_MANAGED_BY_ENV`: true/false/yes/no/1/0; anything else → true.
3. `unset N8N_OWNER_PASSWORD`, `exec /docker-entrypoint.sh start` (tini stays the parent; Railway's podman-init is PID 1).

n8n's instance-settings loader creates/updates the owner before the HTTP server starts, so `/rest/owner/setup`
always answers "Instance owner already setup".

## Improvements over market templates

Market (2026-11, from the caller's scan): plain "n8n" templates ≈2.6k recent deploys, leader ≈14k active with
health 92; several copies at health 48–80. Typical gaps we guard against (common in community templates, not checked one by one):

- Setup page open on a public domain (first visitor becomes owner) → owner created from generated variables before the editor is served.
- `latest`/unpinned images → n8n pinned by tag + digest, Postgres by tag + digest.
- n8n crash-loops while Postgres initialises on the first deploy → explicit DB wait.
- Invalid form values crash the service → fallbacks and a fail-closed login lock.
- `WEBHOOK_URL` (deprecated) / missing editor URL → `N8N_WEBHOOK_URL` + `N8N_EDITOR_BASE_URL` on the Railway domain, `N8N_PROXY_HOPS=1`.
- Binary data on an ephemeral filesystem → `N8N_DEFAULT_BINARY_DATA_MODE=database`; community nodes reinstalled on boot; no n8n volume, so redeploys are zero-downtime.
- Unbounded execution history on small volumes → pruning at 7 days / 10,000 executions.
- Telemetry, personalization survey and hiring banner off.

## Resources

Measured on Railway, test project, 2026-11-14 (n8n 2.47.7, Postgres 18.6):

| Service | Idle, no limit | First boot (migrations) | Under a 0.5 GB limit | CPU idle |
|---|---|---|---|---|
| n8n | 0.50 GB | up to 0.85 GB (0.50 GB under a 0.5 GB cap, boot succeeded) | 0.41-0.43 GB idle; login + Manual Trigger/Code run succeeded (published template, capped from the first boot) | ~0.005 vCPU |
| Postgres | 0.08-0.16 GB | — | — | ~0.002 vCPU |

Estimated cost for a lightly used instance: ~0.6 GB RAM ≈ $6/month + a little CPU and a <0.5 GB volume ≈ **$6-7/month**.
Plans: Free (0.5 GB/service) starts and runs small workflows with little headroom; Trial (1 GB), Hobby and Pro recommended.
Node sizes its heap from the container limit, so on bigger plans n8n simply uses more memory at idle.

Railway prices: RAM $10/GB-month, vCPU $20/vCPU-month, volume $0.15/GB-month.

## Known limits

- During a redeploy the old and new n8n overlap for up to `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` (zero-downtime deploy without a volume); a Schedule trigger that fires exactly then can run twice. Set a volume on n8n if that matters (Railway then stops the old deployment first).
- Python Code nodes need external task runners (Production Stack). n8n 2.47.7 logs "Failed to start Python task runner in internal mode … Python 3 is missing" at boot; harmless, JavaScript Code nodes work.
- n8n 2.47.7 marks `N8N_RUNNERS_MODE=internal` as deprecated ("will be removed in a future version"). It works in the pinned version; before upgrading to a release that removes it, add the runner launcher from `n8nio/runners` to this image (as the Production Stack's worker does) and switch to `external`.
- Other 2.47.7 deprecation notices are silenced by setting today's values explicitly (`N8N_UNVERIFIED_PACKAGES_ENABLED`, `N8N_RUNNERS_TASK_TIMEOUT`) or n8n's announced future defaults (`N8N_COMPRESSION_NODE_*`).
- No automatic backups (Railway's Postgres backups on paid plans, or the Production Stack's nightly `pg_dump`).

## Verification checklist

1. Both services SUCCESS; `GET /healthz/readiness` 200 on the public domain.
2. `POST /rest/owner/setup` anonymously → 400 "already setup".
3. Login with `N8N_INSTANCE_OWNER_EMAIL` / `N8N_OWNER_PASSWORD` → 200; wrong password → 401.
4. Create a Manual Trigger → Code workflow through the REST API, run it, execution `success`.
5. Memory idle and after a run; boot under a 0.5 GB limit (Free plan).
6. Redeploy: login and workflow still there (Postgres volume).

## Open questions

- None blocking. Railway shows template updates for repo-based services; users who eject pick versions themselves.
