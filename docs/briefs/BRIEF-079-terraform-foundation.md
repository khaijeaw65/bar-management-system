# BRIEF-079 — Terraform foundation: network, data and migrations on AWS (dev stack)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Chore |
| **Link** | `standalone` — `docs/infra.md` (*Workloads*, *Public Subnet Fargate*, *Traffic Flows → Data*, *Terraform Rollout Plan* steps 0–6, 9); DR-001, DR-033, **DR-037** (Route 53), **DR-038** (demo login — env keys only here) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-078 — merged (#137) · DR-037 + DR-038 (uncommitted in the main checkout — **ride in the seed commit**) · **Unblocks** BRIEF-080 (edge + services: ECS `api`/`web`, ALB, ACM, Route 53), BRIEF-081 (DR-038 demo-login flag), BRIEF-082 (GitHub Actions deploy, after 14 Dec) |
| **Sections on** | `runproof` `guard` |
| **Flags** | **integration** (AWS — hard) · new pattern (Terraform) · secrets handling (SEC-5 added as a criterion) |
| **Run with** | Claude Code · Opus-class build model · effort high (hard flag, first Terraform in the repo) |

## 1. Goal
Field runs one command and AWS (ap-southeast-1) holds the dev stack's network and data layer — VPC, security groups, RDS PostgreSQL, Redis, private S3 bucket, ECR, Secrets Manager, ECS cluster — with the `api` image pushed and the database migrated and seeded by one-off ECS tasks. BRIEF-080 then only adds the ALB, certificate, DNS and the two services.

## 2. Scope
**In:** `infra/terraform/bootstrap/` (state bucket, applied once) · `infra/terraform/` root module (resources in §4) · three scripts under `infra/terraform/scripts/` (apply wrapper, `api` image push, one-off task runner) · docs for DR-037: `docs/infra.md`, `infra/README.md`, `infra/terraform/README.md`, the Infra row of `CLAUDE.md` + `AGENTS.md`.
**Out:** ALB, ACM certificate, Route 53 records, ECS services, `web` image push, S3 CORS for the web origin (BRIEF-080) · demo-login flag code (BRIEF-081, DR-038) · GitHub Actions + OIDC role (BRIEF-082) · `worker` split, `ml` task, EventBridge (later) · `terraform destroy` (the stack stays up until after 14 Dec — Field, 2026-12-09) · any `app/` change · Route 53 domain purchase (Field, AWS console — payment).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `terraform -chdir=infra/terraform/bootstrap apply` (once) | versioned, private, encrypted S3 bucket `bar-tfstate-<account_id>` exists; bootstrap has no `destroy` path in the main stack |
| 2 | `DOMAIN_NAME=<domain> infra/terraform/scripts/apply.sh apply` (reads secret keys from `app/backend/.env`, prints none) | `terraform apply` exits 0; state lives in the bootstrap bucket (`use_lockfile = true`); outputs list RDS endpoint, Redis endpoint, ECR URLs, S3 bucket, cluster name, subnet + SG IDs |
| 3 | `apply.sh plan` right after AC2, and again after a later commit | "No changes" both times (the config is stable; no commit-dependent input) |
| 4 | `infra/terraform/scripts/push-api.sh` | image (linux/arm64) is in ECR `bar-dev-api` with two tags: `<git short sha>` and `dev` (P12) |
| 5 | `scripts/run-task.sh` → migration command (BRIEF-078 P6) | ECS task exit code 0; CloudWatch log shows the migrations applied (20 on an empty DB) |
| 6 | `run-task.sh` → `seed-venue-main`, `seed-menu`, `seed-roster` (owner from `DEV_OWNER_LINE_SUBS`), then `seed-demo-history` with `NODE_ENV=local` | each task exit 0; history task logs 30 business days written (exit 0 also proves `--env NODE_ENV=local` replaced `production` — the history CLI refuses `production`, `demo-history.ts:47-50`); the roster log has **no** `could not bump` line (Redis reachable — `iam-version-bump.ts:20` only warns) |
| 7 | AWS read-only checks (§7) | RDS `PubliclyAccessible=false`, in the two data subnets; Redis in the data subnets; RDS/Redis SGs allow only the app SG; S3 Block Public Access all `true`; data subnets' route table has no `0.0.0.0/0` |
| 8 | Repo + logs check (SEC-5) | no P7 secret value in Git — the count-only check in §7 exits 1 (no match) and prints nothing; a hit is inspected with `git grep -l -F -f <(…)` (file names only) and judged — a short numeric value like `LINE_CHANNEL_ID` can match unrelated ids; a real value in a tracked file = fail, none echoed by the scripts, none in task logs; state, `.terraform/`, `*.tfvars` gitignored (`infra/terraform/.gitignore`) |
| 9 | `apply.sh plan-destroy` | completes with no error (nothing blocks a later `destroy`: RDS `skip_final_snapshot`, ECR `force_delete`, S3 `force_destroy`) — **not applied** |

## 4. Code map
| File | Owns |
|---|---|
| `infra/terraform/bootstrap/main.tf` (new) | S3 state bucket (versioning, SSE, public access block, `prevent_destroy`); local state (gitignored) |
| `infra/terraform/versions.tf` · `providers.tf` · `backend.tf` (new) | Terraform ≥ 1.11, providers (P2), `default_tags`, S3 backend `key = "dev/terraform.tfstate"`, `use_lockfile = true` |
| `infra/terraform/variables.tf` · `outputs.tf` (new) | inputs (P8) incl. `sensitive` secret vars; outputs for AC2 and BRIEF-080 |
| `infra/terraform/network.tf` (new) | VPC `10.0.0.0/16`, 2 public + 2 data subnets (AZ a/b), IGW, route tables, S3 gateway endpoint |
| `infra/terraform/security.tf` (new) | SGs: `alb` (80/443 in — used in 080), `app` (8080 from `alb` only; all egress), `rds` (5432 from `app`), `redis` (6379 from `app`) |
| `infra/terraform/data.tf` (new) | RDS (P4) + parameter group, ElastiCache (P5), subnet groups |
| `infra/terraform/storage.tf` (new) | app S3 bucket (P6), `tmp/` 1-day lifecycle |
| `infra/terraform/ecr.tf` (new) | `bar-dev-api`, `bar-dev-web` repos, keep last 10 images, `force_delete` |
| `infra/terraform/secrets.tf` (new) | `bar-dev/app` secret JSON (P7), `random_password` JWT |
| `infra/terraform/ecs.tf` (new) | cluster, log group, execution role, task role (S3 bucket only), `ops` task definition (api image, ARM64), shared app env `locals` for 080 |
| `infra/terraform/scripts/apply.sh` · `push-api.sh` · `run-task.sh` (new) | `apply.sh <init\|apply\|plan\|plan-destroy>`: backend partial config + `TF_VAR_*` from `app/backend/.env` and `DOMAIN_NAME`, never printing values · ECR login + `--platform linux/arm64` build + tags `<sha>` and `dev` + push · `aws ecs run-task` with command/env override, poll until `STOPPED`, print exit code + log tail |
| `infra/terraform/README.md` | replace the proposal with: prerequisites, bootstrap once, apply, push, run-task, plan-destroy |
| `infra/README.md` | `infra/terraform/` row: status + DR-037 |
| `docs/infra.md` | DR-037 + this brief's decisions (§9 *Docs*) |
| `CLAUDE.md` · `AGENTS.md` | Stack → Infra row only (exact text in §9) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/infra.md` | *Workloads (DR-033)* · *Public Subnet Fargate (No NAT)* · *Traffic Flows → Data* · *Route Table Summary* · *Terraform Rollout Plan* 0–6, 9 · *Component Breakdown* (sizes) | what to build and why public-subnet Fargate |
| `docs/decisions/DR-037-dns-route53.md` | Decision + Locks | docs to update; zone outside the stack (080) |
| `docs/decisions/DR-038-demo-login-on-aws-demo.md` | Locks | env keys BRIEF-081 adds — keep `ecs.tf` env `locals` open for them |
| `infra/terraform/.gitignore` | whole | already ignores state / tfvars; keep `.terraform.lock.hcl` committed |
| `infra/docker/api.Dockerfile` | whole | image built by `push-api.sh`; WORKDIR + migration command |
| `app/backend/.env.example` | all keys | full env list for the `ops` task and 080 services |
| `app/backend/src/providers/database/database-options.ts:24-28` | `postgresSsl` | `production` → SSL on; `local` → off (P4 parameter group) |
| `app/backend/src/providers/queue/bull-connection.ts:8-16` | `bullConnection` | drops `rediss://` TLS → Redis without in-transit encryption (P5) |
| `app/backend/src/providers/config/storage/configuration.ts:8,20` | blank → undefined keys | empty `AWS_ACCESS_KEY_ID` → SDK uses the task role |
| `app/backend/src/cli/demo-history.ts:47-50` · `seed-roster.ts:8-10` · `seed-staff.ts` usage | refusal in production · `DEV_OWNER_LINE_SUBS` | why history runs with `NODE_ENV=local`; owner seed source |
| `app/backend/package.json` | `seed:*` scripts | compiled entry paths `dist/cli/<name>.js` |

## 5. Gates
```bash
terraform -chdir=infra/terraform/bootstrap fmt -check && terraform -chdir=infra/terraform/bootstrap init -backend=false && terraform -chdir=infra/terraform/bootstrap validate
terraform -chdir=infra/terraform fmt -check -recursive && terraform -chdir=infra/terraform init -backend=false && terraform -chdir=infra/terraform validate
bash -n infra/terraform/scripts/*.sh
```
Terraform gates run **on Field's Mac only** (Terraform is not installed in VM shells); `bash -n` runs anywhere. No `app/` change → no pnpm gates.

## 7. Run proof
Prerequisites (Field, before `execute` — outside the build): AWS account; AWS CLI v2 profile **`bar-dev`** in `ap-southeast-1` = IAM user `bar-dev-terraform` (access key) with **`PowerUserAccess` + inline `bar-dev-iam`** (role management on `arn:aws:iam::*:role/bar-dev-*` only) or `AdministratorAccess`; an `AccessDenied` during apply → report the exact action in the handoff, Field adds it, re-run; Terraform ≥ 1.11; Docker (OrbStack) running; the domain name chosen (the purchase may still be pending — this brief only uses the string). New account: if `run-task` / cluster creation fails on a quota or a missing service-linked role, retry once (the ECS role is created on first use), then `BLOCKED` with the exact error.
```bash
export AWS_PROFILE=bar-dev AWS_REGION=ap-southeast-1
terraform -chdir=infra/terraform/bootstrap init && terraform -chdir=infra/terraform/bootstrap apply          # AC1 (once)
export DOMAIN_NAME=<domain>   # the Route 53 name Field chose (purchase may still be pending)
infra/terraform/scripts/apply.sh init && infra/terraform/scripts/apply.sh apply                            # AC2
infra/terraform/scripts/apply.sh plan                                                                      # AC3 → "No changes" (repeat after the step-10 commit)
infra/terraform/scripts/push-api.sh                                                                        # AC4
infra/terraform/scripts/run-task.sh -- node node_modules/typeorm/cli.js migration:run -d dist/providers/database/data-source.js   # AC5
infra/terraform/scripts/run-task.sh -- node dist/cli/seed-venue-main.js                                    # AC6
infra/terraform/scripts/run-task.sh -- node dist/cli/seed-menu.js
infra/terraform/scripts/run-task.sh -- node dist/cli/seed-roster.js
infra/terraform/scripts/run-task.sh --env NODE_ENV=local -- node dist/cli/seed-demo-history.js
aws rds describe-db-instances --db-instance-identifier bar-dev-db --query 'DBInstances[0].[PubliclyAccessible,DBSubnetGroup.Subnets[].SubnetIdentifier]'   # AC7
aws s3api get-public-access-block --bucket "$(terraform -chdir=infra/terraform output -raw app_bucket)"
aws ec2 describe-route-tables --filters Name=tag:Name,Values=bar-dev-data   # no 0.0.0.0/0
infra/terraform/scripts/apply.sh plan-destroy                                                             # AC9 (not applied)
# AC8 — count-only, prints no value; exit 1 = no secret value found in tracked files
git grep -q -F -f <(grep -E '^(LINE_CHANNEL_ID|LINE_CHANNEL_SECRET|EASYSLIP_API_KEY|EXPO_ACCESS_TOKEN|DEV_OWNER_LINE_SUBS)=' app/backend/.env | cut -d= -f2- | grep -v '^$'); echo "secret-grep exit $?"

```
Record in the handoff: resource count from the apply, each command's exit, task ARNs + exit codes, the migration/seed log lines, AC7/AC8 outputs (IDs only, no values), and the AWS cost estimate per day (RDS + Redis, nothing else running).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** everything new under `infra/terraform/**` (incl. `bootstrap/`, `scripts/`, `.terraform.lock.hcl`) · `infra/terraform/README.md` (rewrite) · `infra/README.md` (`infra/terraform/` row only) · `CLAUDE.md` + `AGENTS.md`: Stack table **Infra** row only, exact new text: `| Infra | AWS ECS: \`web\` + \`api\` + \`worker\` services + \`ml\` scheduled task, one ALB (DR-033) · RDS · ElastiCache · S3 · ECR · Terraform for AWS (\`infra/terraform/\`, DR-001) · domain + DNS on Route 53 (DR-037) — \`docs/infra.md\` |`. Nothing in `.github/**`, `docs/rules/**`, `infra/docker/**`, root config.
- **Pre-decided** — *Source: Field, /new-brief session (explicit OK on P1–P12 + Docs as written), 2026-12-09* — items marked with their own Source were also stated earlier in the session:
  - **P1 Layout:** one root module, one environment **`dev`**, name prefix `bar-dev` (Field: "this is actually dev environment", 2026-12-09); no modules, no workspaces. Bootstrap is a separate root with local state, applied once, never destroyed.
  - **P2 Versions:** Terraform `>= 1.11` (S3-native locking `use_lockfile` is GA from 1.11); providers `hashicorp/aws ~> 6.0`, `hashicorp/random ~> 3.6` (pinned by the committed `.terraform.lock.hcl`). No other provider (DR-037: no Cloudflare).
  - **P3 Region / auth:** `ap-southeast-1`; AWS CLI profile `bar-dev` (provider reads `AWS_PROFILE`; no keys in code). AZs `ap-southeast-1a` / `1b`.
  - **P4 RDS:** PostgreSQL `engine_version = "16"` (major only — no minor-upgrade drift), `db.t3.micro`, 20 GB gp3, single-AZ, `publicly_accessible = false`, data subnets, `manage_master_user_password = true` (RDS keeps the password in its own secret — never in state). Its 7-day rotation lands ~16–17 Dec, after the exam; running tasks keep the old password → accepted because the stack is destroyed after 14 Dec; if kept longer, restart the services after a rotation (note for 080), username `bar`, DB `bar`, `backup_retention_period = 1`, `skip_final_snapshot = true`, `deletion_protection = false`. Custom parameter group with **`rds.force_ssl = 0`** so the `NODE_ENV=local` history seed can connect (Source: Field, this session, 2026-12-09 — "Venue + menu + history"); the app itself runs `production` → SSL.
  - **P5 Redis:** ElastiCache Redis 7, `cache.t4g.micro`, one node, data subnets, **no in-transit encryption, no AUTH** — `bull-connection.ts:8-16` drops `rediss://` (BACKLOG BRIEF-013 S2); reachable only from the `app` SG. `REDIS_URL = redis://<endpoint>:6379`.
  - **P6 S3:** private bucket `bar-dev-app-<account_id>`, Block Public Access all on, SSE-S3, `force_destroy = true`, lifecycle `tmp/` expire 1 day (DR-020). Task role gets `s3:GetObject/PutObject/DeleteObject` on that bucket + `s3:ListBucket`. CORS for the web origin → BRIEF-080.
  - **P7 Secrets:** one secret `bar-dev/app` (JSON) with `JWT_ACCESS_SECRET` (`random_password`, 48 chars), `LINE_CHANNEL_ID`, `LINE_CHANNEL_SECRET`, `EASYSLIP_API_KEY`, `EXPO_ACCESS_TOKEN`, `DEV_OWNER_LINE_SUBS`. Values reach Terraform as `sensitive` variables exported by `scripts/apply.sh` from `app/backend/.env` (Source: Field, this session, 2026-12-09 — "From .env at apply"); they are in the state file (private, encrypted, versioned bucket) — accepted. ECS gets them via `secrets` `valueFrom = "<arn>:<KEY>::"`; DB password via the RDS-managed secret `:password::`. Execution role: `secretsmanager:GetSecretValue` on `bar-dev/app` **and** `aws_db_instance.<db>.master_user_secret[0].secret_arn` (default `aws/secretsmanager` key — no KMS grant). `recovery_window_in_days = 0` on `bar-dev/app` so destroy → apply can reuse the name. Missing keys in `.env`: only `EXPO_ACCESS_TOKEN` and `EASYSLIP_API_KEY` may be absent/empty → `""` (`EXPO_ACCESS_TOKEN` is not in today's `.env`; `expo/configuration.ts` accepts empty); any other missing P7 key → `apply.sh` fails naming the key, never the value.
  - **P8 Variables:** `domain_name` (required, no default) → `FRONTEND_URL = https://pos.<domain>`, `LINE_CALLBACK_URL = https://api.<domain>/api/auth/line/callback`; `domain_name` comes from the shell variable `DOMAIN_NAME` (`apply.sh` fails if unset); secret vars from P7. No defaults for required inputs. No image-tag variable (P12).
  - **P9 Compute:** Fargate **ARM64** (`runtime_platform.cpu_architecture = "ARM64"`, Linux) — Field's Mac is Apple Silicon, so `push-api.sh` builds native `linux/arm64` (BRIEF-082 must build arm64 too). `ops` task 0.25 vCPU / 0.5 GB, `assign_public_ip = true` in a public subnet + `app` SG (docs/infra.md *Public Subnet Fargate*), logs to `/ecs/bar-dev` (14-day retention). App env (non-secret): `NODE_ENV=production`, `PORT=8080`, `OPENAPI_ENABLED=true` (dev), `PGHOST = aws_db_instance.<db>.address` (not `.endpoint`, which carries `:port`), `PGPORT=5432`, `PGUSER=bar`, `PGDATABASE=bar` (`PGPASSWORD` = secret, P7), `REDIS_URL`, `AWS_REGION`, `S3_BUCKET`, `FRONTEND_URL`, `LINE_CALLBACK_URL`, `JWT_ACCESS_TTL=15m`, `REFRESH_TTL_DAYS=7`, `MOBILE_REFRESH_TTL_DAYS=30`, `PAYMENT_QR_TTL_SECONDS=900`, `EASYSLIP_BASE_URL=https://api.easyslip.com/v2`; no `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (task role).
  - **P10 Seeds on AWS:** venue → menu → roster (owner = `DEV_OWNER_LINE_SUBS`) → demo history with `NODE_ENV=local` override (Source: Field, this session, 2026-12-09). Demo login users are created by the endpoint itself in BRIEF-081/080.
  - **P11 Scripts:** bash, `set -euo pipefail`; `apply.sh <init|apply|plan|plan-destroy>` — `init` passes the backend bucket by partial config (`-backend-config=bucket=bar-tfstate-$(aws sts get-caller-identity --query Account --output text)`, so no account id in Git); the other modes export the same `TF_VAR_*`; reads only the P7 keys from `app/backend/.env` (plain `KEY=value`, split on the first `=` — the file has no quotes, `export`, inline comments or CRLF) and never prints values (no `set -x`); `run-task.sh` usage `run-task.sh [--env K=V]... -- <command...>`, uses the `ops` task definition + outputs for subnets/SG, waits for `STOPPED`, exits with the container's exit code.
  - **P12 Image tags:** `push-api.sh` tags each build `<git short sha>` (traceable) **and** `dev` (moving tag); task definitions use `bar-dev-api:dev`, so `plan` never depends on the current commit. Run the `ops` task after a push to use the new image; BRIEF-080 services redeploy with `--force-new-deployment`. BRIEF-082 (CI) may switch to immutable sha tags.
  - **Docs (DR-037 Locks + this brief):** `docs/infra.md` — Cloudflare → Route 53 everywhere it appears (`:4` status line, *Routing* bullet `:16`, rollout bullet `:19`, diagram node, *Inbound* flow, cost rows "DNS / edge" + "IaC" `:156-157` → Route 53 ~$0.50/mo + domain, rollout step 11), *Demo / Presentation strategy* `:161-163` → "stack stays up 10–14 Dec, destroyed after the exam (Field, 2026-12-09)", environment `dev`, Redis without TLS (why), RDS `force_ssl = 0` (why), secrets path (P7), ARM64. `infra/README.md` row: "`infra/terraform/` — dev stack (DR-037); see its README". DR-001 / DR-033 files are **not** edited (DR-037 records the supersede).

## 10. Dry Run — walk the build steps (before Ready)
Walked 2026-12-09 by a fresh agent with only this brief and the repo (read-only; no Terraform / Docker / AWS CLI in its shell). 16 gaps → all closed below.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 1 | new `bootstrap/main.tf` | `*.tfstate` gitignored also under `bootstrap/` (`infra/terraform/.gitignore`) ✓ | account id in bucket name → **Builder's choice** (`aws_caller_identity`) · local bootstrap state lost if the Mac dies → accepted (bucket has `prevent_destroy`; re-import if ever needed) |
| 2 | new `versions.tf` … `outputs.tf` | bucket from step 1 | backend block can't use variables → **P11** partial config in `apply.sh init` · `use_lockfile` GA from 1.11 → **P2 `>= 1.11`** |
| 3 | new `network.tf`, `security.tf` | `docs/infra.md:167-183` route tables ✓ | `plan` needs all vars before `apply.sh` exists → **Done-when = `validate`** |
| 4 | new `data.tf`, `storage.tf`, `ecr.tf` | `rds.force_ssl` defaults to 1 on PG 15+ → custom `postgres16` group needed ✓ | exact minor drifts on auto-upgrade → **P4 `engine_version = "16"`** |
| 5 | new `secrets.tf`, `ecs.tf` | config schemas: app `configuration.ts:4-8`, database, line, jwt, storage, easyslip, redis — P7 + P9 cover every `.env.example` key except the AWS keys (intended) ✓ | `PGHOST` = `.address` not `.endpoint`, `PGUSER` source → **P9** · execution-role secret ARNs, recovery window → **P7** · container name / log prefix → **Builder's choice** |
| 6 | new `scripts/apply.sh` | `.env` format: no quotes, `export`, inline `#`, CRLF or `=` in values ✓ | `EXPO_ACCESS_TOKEN` absent from `.env` → **P7** optional keys · `domain_name` source → **P8 `DOMAIN_NAME`** · plain `terraform plan` lacks vars → **P11 modes**, AC3/AC9 use `apply.sh` |
| 7 | new `scripts/push-api.sh` | `api.Dockerfile` WORKDIR `/repo/app/backend` ✓, BuildKit cache mounts (OrbStack) ✓, `.dockerignore` `**/.env*` ✓ | task-def tag = HEAD breaks after every commit → **P12 moving `dev` tag** · platform → `--platform linux/arm64` (Code map) |
| 8 | new `scripts/run-task.sh` | `dist/cli/*.js` compiled (tsconfig.build includes `src`) ✓ · CLIs load app + database config via `data-source.ts:8-10`; roster also `REDIS_URL` (`iam-version-bump.ts:7`) + `DEV_OWNER_LINE_SUBS` (`seed-roster.ts:8`) ✓ · history needs venue + staff (`demo-history.ts:78,95`) → order venue → menu → roster → history ✓ · `NODE_ENV=local` changes only SSL (`database-options.ts:27`) ✓ | Redis failure only warns (`iam-version-bump.ts:20`) → **AC6 log check** · `aws ecs wait` gives up at 10 min → **Builder's choice** poll ≤ 20 min |
| 9 | none | §7 commands | secret grep must not print values → **AC8 count-only command (§7)** |
| 10 | `infra/terraform/README.md`, `infra/README.md:9`, `docs/infra.md`, `CLAUDE.md:29`, `AGENTS.md:27` | Infra row text matches §9 in both files ✓ · `docs/infra.md` not protected (`agent-boundaries.md:23-56`) ✓ | Cloudflare also at `infra.md:4, :19, :156-157`, demo strategy `:161-163` conflicts with "stays up" → **§9 Docs list extended** |

**Builder's choice**
| Item | Bound |
|---|---|
| File split inside `infra/terraform/` beyond the Code map | same root module; no child modules |
| Resource names / tags | prefix `bar-dev-` — **every IAM role name must start with `bar-dev-`** (the `bar-dev-iam` policy only allows those); `default_tags { Project = "bar", Env = "dev", ManagedBy = "terraform" }` |
| CIDRs of the four subnets | inside `10.0.0.0/16`, non-overlapping |
| Exact RDS minor / ElastiCache engine patch | latest available in the region for the P4/P5 major |
| Engine-version drift (scan gap) | prefer the provider's prefix forms (RDS `"16"`, ElastiCache `"7.1"`, actual version read from `engine_version_actual`); if `apply.sh plan` still shows a change **only** on `engine_version`, add `lifecycle { ignore_changes = [engine_version] }` to that resource — nothing else may be ignored; AC3 must pass |
| Script internals (helpers, wait loop, log tail length) | P11 interface unchanged; never print a secret value |
| State bucket name source in `bootstrap/` | `bar-tfstate-<account_id>` via `data "aws_caller_identity"` |
| ECS container name, `awslogs-stream-prefix` | fixed in `ecs.tf`, exposed as outputs `run-task.sh` reads |
| `run-task.sh` wait | own poll loop on `describe-tasks`, max 20 min, then exit non-zero with the task ARN |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate commands in §5 runnable | well-formed; Terraform only on Field's Mac (stated in §5) · `bash -n` anywhere | PASS (host only) |
| B | Depends-on merged · no overlap with briefs in flight | BRIEF-078 merged `237ac41` (#137) · `.worktrees` empty · branches 059/060/062/065 don't touch `CLAUDE.md`, `AGENTS.md`, `docs/infra.md`, `infra/` · DR-037/038 uncommitted → ride in the seed commit (header) | PASS |
| D | Run proof feasible | prerequisites in §7 (account, `bar-dev` profile, Terraform ≥ 1.11, OrbStack, `DOMAIN_NAME`) · service-linked-role retry + quota → `BLOCKED` rule in §7 · ECR login in `push-api.sh` | PASS once Field's prerequisites exist |
| E | Every Read list section exists and names the exact rows | `docs/infra.md` :6 :23 :65 :145 :167 :185 · DR-037 Locks :40 · DR-038 Locks :49 · code lines as cited | PASS |

**Executor scan:** `scan BRIEF-079` by Claude Code, 2026-12-09 (`.field-kit/state/kj-scan-BRIEF-079.md`) — 0 blocking, 1 medium + 2 minor, all resolved above: engine-version drift → Builder's choice bound; AC8 false positive → inspect rule in AC8; `NODE_ENV` override → proven by AC6 exit 0. Baseline: §5 Terraform gates cannot run on `main` (files are new — expected); host has Terraform 1.17.3, profile `bar-dev` reaches the account, Docker daemon running, `.env` keys present.

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 1 | `bootstrap/` (state bucket) — write, validate, apply once | AC1 |
| 2 | Root skeleton: `versions.tf`, `providers.tf`, `backend.tf`, `variables.tf`, `outputs.tf` | `init` against the bucket + `validate` green |
| 3 | `network.tf` + `security.tf` | `validate` green |
| 4 | `data.tf` (RDS + parameter group, Redis) + `storage.tf` + `ecr.tf` | `validate` green |
| 5 | `secrets.tf` + `ecs.tf` (cluster, roles, log group, `ops` task def, env `locals`) | `validate` green |
| 6 | `scripts/apply.sh` (all four modes) → `init`, `apply`, `plan` | AC2, AC3 (first run), AC8 (secrets part) |
| 7 | `scripts/push-api.sh` | AC4 |
| 8 | `scripts/run-task.sh` → migration, then the four seeds | AC5, AC6 |
| 9 | AWS read-only checks + `plan -destroy` | AC7, AC8, AC9 |
| 10 | Docs: `infra/terraform/README.md`, `infra/README.md`, `docs/infra.md`, `CLAUDE.md` + `AGENTS.md` Infra row; gates + run proof recorded; `apply.sh plan` once more after this commit | §5 green, AC3 second run "No changes", proof in handoff |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-09 | Initial draft — triage: AWS split 079 foundation · 080 edge + services · 081 DR-038 flag · 082 deploy CI; DR-037 (Route 53) + DR-038 (demo login, all roles) approved by Field in session |
| 1 | 2026-12-09 | Dry Run by fresh agent: 16 gaps closed (backend partial config, Terraform ≥ 1.11, `apply.sh` modes + `DOMAIN_NAME`, moving `dev` image tag, PG env from `.address`, optional `.env` keys, recovery window, Redis log check, count-only secret grep, extra `infra.md` lines) · Field OK on P1–P12 + Docs |
| 1 | 2026-12-09 | Prerequisite: IAM user `bar-dev-terraform` with `PowerUserAccess` + `bar-dev-iam` (or Admin); IAM role names must start with `bar-dev-` |
| 1 | 2026-12-09 | Executor scan closed (engine-version drift bound, AC8 inspect rule, AC6 override proof) |
| 1 | 2026-12-09 | Ready — Field explicit OK in /new-brief session |
