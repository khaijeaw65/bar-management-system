# Handoff — BRIEF-079 Terraform foundation: network, data and migrations on AWS (dev stack)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 1 · **Date** 2026-12-09 |
| **Branch** | `feat/BRIEF-079-terraform-foundation` (worktree `.worktrees/BRIEF-079`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `92cff46` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48263109061 (success)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| bootstrap | `terraform -chdir=infra/terraform/bootstrap fmt -check && … init -backend=false && … validate` | 0 | valid |
| root | `terraform -chdir=infra/terraform fmt -check -recursive && … init -backend=false && … validate` | 0 | valid |
| scripts | `bash -n infra/terraform/scripts/*.sh` | 0 | — |
Run on Field's Mac (Terraform 1.17.3, AWS CLI 2.43.4, Docker 29.6.1 arm64) after the step-10 commit. No `app/` change → no pnpm gates. No `--no-verify`.

## Acceptance lock
None — the brief has no `e2e` / `repro` sections (`runproof` `guard` only), so there is no Step 0 lock commit. The ACs are proven by the run proof below.

## Owner approvals
none — protected files changed only inside the brief §9 unlock (no `Approved-by:` commits).

## Pre-handoff review
subagent (fresh, read-only `/review` on `main...HEAD`) · Must 0 · Should 3 · Nit 5 · fixed in `be3b572`: #2 log-tail fallback message (CORE-02) · #6 push warning now covers untracked files + README · #7 infra.md timeline · #8 Mermaid `CF` → `R53`. Not changed: #1 (`apply -input=false` cancels the approval) — **refuted** by a local probe on Terraform 1.17.3: the prompt still shows, `yes` → `Apply complete`, exit 0 (my AC2 run used a saved plan, `apply.sh apply <plan>`) · #3 Deployment bullet → *Out-of-scope items* below · #4 tail length → *Spec vs reality* below · #5 → *Questions* below.

## Brief check
`pass · 2026-12-09` (`check-brief.sh` pass; ACs, steps and the Read list walked; the executor scan closed before Ready).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split | Code map files only (`versions/providers/backend/variables/outputs/network/security/data/storage/ecr/secrets/ecs.tf`); no child modules | one root module (P1) |
| Names / tags | prefix `bar-dev-`; IAM roles `bar-dev-ecs-execution`, `bar-dev-ecs-task`; `default_tags { Project=bar, Env=dev, ManagedBy=terraform }` | bound: every IAM role starts `bar-dev-` |
| Subnet CIDRs | public `10.0.0.0/24` (a), `10.0.1.0/24` (b) · data `10.0.10.0/24` (a), `10.0.11.0/24` (b) | inside `10.0.0.0/16`, non-overlapping |
| Engine versions | RDS `"16"` → actual `16.13` (exposed as `rds_engine_version`); ElastiCache `"7.1"`, `default.redis7` | prefix forms; AC3 passed twice with **no** `ignore_changes` needed |
| State bucket name | `bar-tfstate-<account_id>` via `data "aws_caller_identity"` | bound |
| ECS container / log prefix | container `api`, stream prefix `ops` (outputs `ops_container_name`, `log_stream_prefix`) | bound |
| `run-task.sh` wait | own `describe-tasks` poll every 10 s, max 20 min, then exit 1 naming the task ARN; log tail = last 100 events | bound |
| `push-api.sh` build context | `git archive HEAD \| docker build … -` instead of the working directory | script internals: the two `.terraform/` provider caches are ~1.5 GB and `.dockerignore` (protected root config) does not exclude them; archiving HEAD keeps them and any `.env` out and makes the `<sha>` tag exactly what was built. Uncommitted changes are not in the image — the script warns on stderr |
| Provider lock | `.terraform.lock.hcl` hashes for `darwin_arm64`, `linux_amd64`, `linux_arm64` (both roots) | committed per Read list; extra platforms so BRIEF-082 CI can `init` without rewriting it |
| `apply.sh` extra args | everything after the mode passes through to Terraform (e.g. `-auto-approve`, a saved plan, `-out=`) | P11 interface unchanged |
| SG rules | separate `aws_vpc_security_group_{ingress,egress}_rule` resources; ALB egress only to the app SG on 8080 | avoids the alb↔app cycle; no allow-all egress anywhere except `app` (P9: all egress) |

## Questions the brief did not answer
- **RDS `storage_encrypted = true`** and **`apply_immediately = true`** (RDS + ElastiCache) — not in the P4/P5 wording. Encryption: no cost on db.t3.micro, no app behaviour change. `apply_immediately`: changes (e.g. the parameter group) apply now, not in the next maintenance window — a dev stack has no window to protect. Neither is a Guard trigger. Auditor: flag if either should have stayed default.
- **Domain** — Field gave `DOMAIN_NAME=kj-barpos.com` in session as a **provisional** name (not purchased yet; Route 53 domain registration is refused on this account plan: `route53domains list-domains` → "Free Tier accounts are not supported for this service"). Only `FRONTEND_URL` / `LINE_CALLBACK_URL` in the `ops` task definition depend on it. If the final name differs → `DOMAIN_NAME=<new> apply.sh apply` (in-place task-definition revision) and record both here. **Blocks BRIEF-080** until the purchase works.

## Read beyond the Read list
- `.dockerignore` — to see whether `.terraform/` caches would enter the `push-api.sh` build context (they would → `git archive` choice above).
- `docs/handoffs/BRIEF-078.md` (format only).

## Run proof
All against account `bar-dev` (IAM user `bar-dev-terraform`), `ap-southeast-1`, `DOMAIN_NAME=kj-barpos.com`.

| # | Command | Exit | Result |
|---|---|---|---|
| AC1 | `terraform -chdir=infra/terraform/bootstrap apply` | 0 | 4 added: bucket `bar-tfstate-<acct>` — versioning `Enabled`, SSE `AES256`, public access block `True ×4`, `prevent_destroy` |
| AC2 | `apply.sh init` · `apply.sh plan -out` · `apply.sh apply <plan>` | 0 · 0 · 0 | **48 added**, 0 changed, 0 destroyed. State in `s3://bar-tfstate-<acct>/dev/terraform.tfstate`, `use_lockfile = true` |
| AC3 (1) | `apply.sh plan -detailed-exitcode` right after AC2 | 0 | "No changes" |
| AC4 | `push-api.sh` (HEAD `3a5fccb`) | 0 | ECR `bar-dev-api`: one image index tagged `3a5fccb` + `dev`, platform `linux/arm64` (other two entries = its arm64 manifest + build attestation) |
| AC5 | `run-task.sh -- node node_modules/typeorm/cli.js migration:run -d dist/providers/database/data-source.js` | 0 | task `bar-dev/8bfa0b5ea9af45f7ade41e85ca7b555b` exit 0; CloudWatch `filter-log-events "has been executed successfully"` = **20** (InitExtensions1758662400000 … OrderItemAdjustment1763600000000) |
| AC6 | `run-task.sh -- node dist/cli/seed-venue-main.js` | 0 | task `d75603aaf9764c86b49a2e0841b29aea` — `venue seeded` |
| AC6 | `run-task.sh -- node dist/cli/seed-menu.js` | 0 | task `b11c6e22030a49c1ab3ad150be9caad0` — `menu seeded` |
| AC6 | `run-task.sh -- node dist/cli/seed-roster.js` | 0 | task `87ac4224ba25496a81054905b7e51eaa` — `Field → เจ้าของ`, `Demo ผู้จัดการ → ผู้จัดการ`, `Demo พนักงาน → พนักงาน`; `could not bump` in the full stream = **0** (Redis reachable) |
| AC6 | `run-task.sh --env NODE_ENV=local -- node dist/cli/seed-demo-history.js` | 0 | task `02f9a7c170284b2d8de244c113ba4795` — `demo history seeded: 30 days, 593 bills, 592 payments` (exit 0 ⇒ `NODE_ENV=local` replaced `production`) |
| AC7 | `aws rds describe-db-instances …` | 0 | `PubliclyAccessible=false`; subnets `subnet-00f6d2a92abcac060`, `subnet-06e86d92dd01e546f` (= `data_subnet_ids`); SG `sg-040e8cba9aadb2eff` |
| AC7 | `aws elasticache describe-cache-clusters` / `describe-cache-subnet-groups` | 0 | subnet group `bar-dev-redis` = the same two data subnets; SG `sg-0b7f0c68d2a0cfe3f`; `TransitEncryptionEnabled=false` (P5) |
| AC7 | `aws ec2 describe-security-group-rules` (rds, redis) | 0 | rds: one rule, ingress 5432 from `sg-0ed10a37ffad1d228` (app) · redis: one rule, ingress 6379 from app · no egress rules |
| AC7 | `aws s3api get-public-access-block --bucket <app_bucket>` | 0 | `BlockPublicAcls/IgnorePublicAcls/BlockPublicPolicy/RestrictPublicBuckets = true` |
| AC7 | `aws ec2 describe-route-tables --filters Name=tag:Name,Values=bar-dev-data` | 0 | routes: `10.0.0.0/16 → local` only |
| AC8 | §7 count-only `git grep -q -F -f <(…)` | **1** | no P7 value in tracked files (4 non-empty values checked; `EXPO_ACCESS_TOKEN` absent from `.env`) |
| AC8 | count-only grep of the same values over apply/plan output, `push-api.sh` output, all `run-task.sh` output and the full CloudWatch streams of the 5 tasks | — | 0 matches everywhere |
| AC8 | `git check-ignore -v` | 0 | `.terraform/` (both roots), `bootstrap/terraform.tfstate`, `*.tfvars` ignored by `infra/terraform/.gitignore`; `.terraform.lock.hcl` committed |
| AC9 | `apply.sh plan-destroy` | 0 | `Plan: 0 to add, 0 to change, 48 to destroy.` — **not applied** |
| AC3 (2) | `apply.sh plan -detailed-exitcode` after the step-10 commit `e627ac6` | 0 | "No changes" |
| re-run after review fixes `be3b572` | `push-api.sh` · `run-task.sh -- node -e "console.log('ops ok')"` · `run-task.sh -- node -e "process.exit(3)"` · `apply.sh plan -detailed-exitcode` | 0 · 0 · **3** · 0 | push warned (untracked handoff file) and pushed `be3b572` + `dev` (`dev` now = `be3b572`; app content identical to `3a5fccb`) · log shows `ops ok` · container exit code passed through · "No changes" |
| §5 gates | the three gate commands after `be3b572` | 0 · 0 · 0 | valid · valid · syntax ok |

**Cost while running (BRIEF-079 only, nothing else up):** RDS db.t3.micro ≈ $0.62/day + 20 GB gp3 ≈ $0.09/day · ElastiCache cache.t4g.micro ≈ $0.58/day · 2 secrets ≈ $0.03/day · S3/ECR/logs ≈ cents → **≈ $1.30/day** list price (free-tier credits on this account may cover part of it).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | Run proof AC1 (step 1, `b17ff71`) | n/a (no screen) |
| 2 | ✅ | Run proof AC2 — 48 added, outputs: `rds_endpoint`, `redis_endpoint`, `ecr_api_url`, `ecr_web_url`, `app_bucket`, `cluster_name`, `public_subnet_ids`, `data_subnet_ids`, `security_group_ids` (+ task/role/log outputs for 080) | n/a |
| 3 | ✅ | "No changes" after AC2 and after `e627ac6` | n/a |
| 4 | ✅ | Run proof AC4 | n/a |
| 5 | ✅ | Run proof AC5 — 20 migrations | n/a |
| 6 | ✅ | Run proof AC6 — 4 tasks exit 0, history 30 days, no `could not bump` | n/a |
| 7 | ✅ | Run proof AC7 | n/a |
| 8 | ✅ | Run proof AC8 | n/a |
| 9 | ✅ | Run proof AC9 | n/a |

## Disclosures
- **Spec vs reality gaps:** `run-task.sh` log tail shows the last 100 events; TypeORM logs every query, so the tail of the migration task shows only the last 5 "executed" lines — the 20 were counted over the full stream with `aws logs filter-log-events`.
- **Compromises:** bootstrap state is local in this worktree (`infra/terraform/bootstrap/terraform.tfstate`) and disappears when the worktree is removed after merge — accepted in the Dry Run (step 1: `prevent_destroy`, re-import if ever needed). Copy it somewhere private first if you want to keep it.
- **Fix attempts:** `run-task.sh` first run exited 2 — `jq --args` parsed the migration's `-d` flag as its own option; fixed with `--args --` (`fix(BRIEF-079): run-task.sh — stop jq option parsing…`), 1 attempt.
- **Callers affected:** none (no `app/` change).
- **Files outside the code map:** `docs/handoffs/BRIEF-079.md` (this file) · `infra/terraform/bootstrap/.terraform.lock.hcl` (under the §9 "everything new under `infra/terraform/**`" unlock).
- **Out-of-scope items found (not fixed):** `CLAUDE.md` / `AGENTS.md` *Architecture → Deployment* bullet still says "IaC Terraform for AWS + Cloudflare" — outside the §9 Infra-row unlock; needs its own OK. `.dockerignore` does not exclude `**/.terraform` — worth adding (root config, protected) before BRIEF-082 CI builds.
- **AWS resources live now:** the full BRIEF-079 stack (48 resources) + bootstrap bucket, up until after 14 Dec per Field. Data seeded: venue, menu, roster (Field owner + 2 demo users), 30 days of demo history.
- **Living docs updated / env keys / migrations to run:** `docs/infra.md` (DR-037 + *Dev stack (BRIEF-079)*), `infra/README.md`, `infra/terraform/README.md`, `CLAUDE.md` + `AGENTS.md` Infra row. No new app env keys. Migrations already applied on RDS.
- **For BRIEF-080:** reuse `local.app_environment` / `local.app_secrets` in `ecs.tf`; `alb` SG already exists; services must `--force-new-deployment` after a push (moving `dev` tag); RDS-managed password rotates ~16–17 Dec.
