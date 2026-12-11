# BRIEF-080 — AWS edge + services: the POS live at https://pos.<domain> (dev stack)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Chore |
| **Link** | `standalone` — `docs/infra.md` (*Workloads*, *Routing*, *Traffic Flows → Inbound*, *Dev stack (BRIEF-079)*, *Terraform Rollout Plan* steps 7, 8, 11); DR-033, DR-037 (Route 53), DR-038 (demo login on AWS) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-079 — merged (#139) · BRIEF-081 — merged (#141, `origin/main` `69e3a78`) · domain `loftbar-pos.com` registered in Route 53 — **Successful** (Field, 2026-12-09) · LINE callback URL added (Field, 2026-12-09) · **Unblocks** S1 final demo (14 Dec), BRIEF-082 (deploy workflow) |
| **Sections on** | `runproof` `guard` |
| **Flags** | **integration** (AWS + LINE login over real HTTPS — hard) · SEC-6 added as a criterion (cross-origin + socket access limited to the POS origin) |
| **Run with** | Claude Code · Opus-class build model · effort high |

## 1. Goal
Field opens `https://pos.loftbar-pos.com`, signs in with LINE as owner (or a demo role, DR-038), and uses the POS with live updates and menu photos — served by the `web` and `api` ECS services behind one ALB, with HTTPS from ACM and DNS on Route 53. This is the system shown at the S1 final on 14 Dec.

## 2. Scope
**In:** Terraform for the ACM certificate, Route 53 records, ALB (listeners, host rules, two target groups), ECS task definitions + services for `api` and `web`, S3 CORS for the POS origin, `DEMO_LOGIN_ENABLED=true` in the app env; scripts `push-web.sh` and `redeploy.sh`; switching the stack from the provisional `DOMAIN_NAME=kj-barpos.com` to `loftbar-pos.com`; docs (`docs/infra.md`, `infra/terraform/README.md`, `CLAUDE.md` + `AGENTS.md` *Deployment* bullet).
**Out:** `worker` split — BullMQ processors keep running inside `api` (DR-033 fallback) · `ml` task + EventBridge · GitHub Actions / OIDC (BRIEF-082) · payment-gateway webhook (no webhook route exists yet) · any `app/` change · the LINE Developers console change (Field, manual — §7 prerequisites) · `terraform destroy` (after 14 Dec).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `DOMAIN_NAME=loftbar-pos.com apply.sh apply` after the image pushes (§7) | exit 0; `apply.sh plan` right after → "No changes" |
| 2 | `curl -sI http://pos.loftbar-pos.com/login` · `curl -s https://api.loftbar-pos.com/api/health` · `curl -sI https://pos.loftbar-pos.com/login` | `301` to `https://…` · `200` with data `{status:"ok",db:"up"}` · `200` — certificate valid without `-k` (ACM, both names) |
| 3 | `curl -skI https://<alb_dns_name>/` (a host the ALB has no rule for) | `404` from the ALB default action — only `pos.` / `api.` are routed |
| 4 | Browser: `https://pos.loftbar-pos.com/login` → demo login **owner**, then **manager**, then **staff** (DR-038) | each lands in the POS as that role; tables page shows the seeded data (14 tables) |
| 5 | Browser: "เข้าสู่ระบบด้วย LINE" with Field's LINE account | LINE consent → back to `https://pos.loftbar-pos.com` signed in as **Field (owner)** (seeded by BRIEF-079's `seed-roster`) |
| 6 | Two browser tabs on the POS (owner): open a table and send one order in tab A | tab B's orders board / bell shows it without a reload (WebSocket via ALB); DevTools console has no failed socket or CORS errors |
| 7 | Menu editor: upload a JPEG photo to one item and save | upload succeeds (S3 presigned POST from `https://pos.…` — CORS), the item shows the photo after a reload (presigned GET via task role) |
| 8 | AWS read-only checks (§7) | `api` / `web` services `runningCount=1`, ARM64, public IP, `app` SG; both target groups `healthy`; task env has `DEMO_LOGIN_ENABLED=true`, `FRONTEND_URL=https://pos.loftbar-pos.com`; S3 CORS allows only `https://pos.loftbar-pos.com` |
| 9 | `apply.sh plan-destroy` | completes, no error — not applied |

## 4. Code map
| File | Owns |
|---|---|
| `infra/terraform/dns.tf` (new) | `data "aws_route53_zone"` for `var.domain_name` · ACM certificate (`pos.` + `api.`) + validation records + `aws_acm_certificate_validation` · alias A records `pos.` / `api.` → ALB |
| `infra/terraform/alb.tf` (new) | ALB (internet-facing, public subnets, `alb` SG) · target groups `api` / `web` (type `ip`, :8080) · listener :80 → 301 to :443 · listener :443 (TLS policy P5, cert) default `404` · host rules `pos.` → `web`, `api.` → `api` |
| `infra/terraform/services.tf` (new) | task definitions `api` (P6) and `web` (P7) · services `bar-dev-api` / `bar-dev-web` (P8) |
| `infra/terraform/ecs.tf` | add `DEMO_LOGIN_ENABLED=true` to `local.app_environment`; fix the `:9` comment (says BRIEF-081) |
| `infra/terraform/storage.tf` | `aws_s3_bucket_cors_configuration` for the POS origin (P9) |
| `infra/terraform/outputs.tf` | `alb_dns_name`, `pos_url`, `api_url`, service names |
| `infra/terraform/scripts/push-web.sh` (new) | like `push-api.sh`: `git archive HEAD` → `docker build --platform linux/arm64` with build args from `DOMAIN_NAME` (P10) → tags `<sha>` + `dev` → push to `bar-dev-web` |
| `infra/terraform/scripts/redeploy.sh` (new) | `redeploy.sh <api\|web\|all>` → `aws ecs update-service --force-new-deployment` + `aws ecs wait services-stable` (P11) |
| `infra/terraform/README.md` | sections: push web, redeploy, LINE callback prerequisite, URLs |
| `docs/infra.md` | *Dev stack* section: services, ALB, DNS/cert, worker-inside-api note, redeploy flow; cost line |
| `CLAUDE.md` · `AGENTS.md` | *Architecture → Deployment* bullet only (exact text §9) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/infra.md` | *Workloads (DR-033)* · *Routing* bullet · *Traffic Flows → Inbound* · *Dev stack (BRIEF-079)* · *Route Table Summary* | what to build, sizes, worker fallback |
| `docs/decisions/DR-037-dns-route53.md` | Option B *Under the hood* + Locks | zone read with a `data` source, never destroyed |
| `docs/decisions/DR-038-demo-login-on-aws-demo.md` | Decision + Locks | which flags go on AWS |
| `infra/terraform/ecs.tf` | `locals` (`:4-43`) · `aws_ecs_task_definition.ops` (`:118-147`) | env + secrets to reuse; task-def shape (ARM64, logs) |
| `infra/terraform/security.tf` | `alb` / `app` SGs | ALB → app :8080 already allowed |
| `infra/terraform/scripts/push-api.sh` · `apply.sh` · `README.md` | whole | pattern for `push-web.sh`; how `DOMAIN_NAME` flows |
| `infra/docker/web.Dockerfile` | `ARG` lines | build args `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_DEMO_LOGIN` (BRIEF-081), `NEXT_PUBLIC_SCAN_BASE_URL` |
| `app/backend/src/bootstrap/configure-app.ts:55-79` · `modules/notifications/redis-io.adapter.ts:33-53` | CORS + socket origin | allows exactly `FRONTEND_URL` with credentials (SEC-6) |
| `app/backend/src/modules/auth/infrastructure/http/auth-cookies.ts` | cookie options | host-only, `lax`, `secure` in production — why `pos.` ↔ `api.` works over HTTPS |
| `app/backend/src/modules/health/health.controller.ts` | `GET /api/health` | `api` target-group health check |
| `app/backend/src/common/storage/storage.service.ts:45-86` · `app/frontend/src/lib/api/menu.ts:64-73` | presigned POST (browser `axios.post`, no credentials) / GET (`<img src>`) | what S3 CORS must allow |

## 5. Gates
```bash
terraform -chdir=infra/terraform fmt -check -recursive && terraform -chdir=infra/terraform init -backend=false && terraform -chdir=infra/terraform validate
bash -n infra/terraform/scripts/*.sh
```
Terraform gates on Field's Mac only. No `app/` change → no pnpm gates.

## 7. Run proof
**Prerequisites (Field, before `execute`):**
0. Account on the **Paid** plan (upgraded 2026-12-09 — Route 53 domains worked after it). Some accounts are refused "This AWS account currently does not support creating load balancers": if `apply` hits it → `BLOCKED` with the exact error; Field opens a support case (Account and billing).
1. `loftbar-pos.com` registration **Successful** and `aws route53 list-hosted-zones --profile bar-dev --no-cli-pager` lists `loftbar-pos.com.`.
2. BRIEF-081 merged ✓ (#141). Pull the main checkout first (`git pull` — local `main` was behind `origin/main` at scan time).
3. LINE Developers console → the LINE Login channel → **Callback URL**: add `https://api.loftbar-pos.com/api/auth/line/callback` (keep the local one). Channel stays in *Developing* — Field's own account (channel admin) can sign in.
```bash
export AWS_PROFILE=bar-dev AWS_REGION=ap-southeast-1 DOMAIN_NAME=loftbar-pos.com
infra/terraform/scripts/apply.sh init
infra/terraform/scripts/push-api.sh                      # api image with BRIEF-081's flag code
infra/terraform/scripts/run-task.sh -- node node_modules/typeorm/cli.js migration:run -d dist/providers/database/data-source.js   # expect "No migrations are pending" (DB migrated + seeded by BRIEF-079; no new migrations since)
infra/terraform/scripts/push-web.sh                      # web image: https://api.loftbar-pos.com/api + demo login on
infra/terraform/scripts/apply.sh plan -out=080.tfplan && infra/terraform/scripts/apply.sh apply 080.tfplan   # AC1
rm infra/terraform/080.tfplan                             # the saved plan holds secret values (gitignored by *.tfplan, but do not keep it)
infra/terraform/scripts/apply.sh plan -detailed-exitcode                                                    # AC1 → "No changes"
curl -sI http://pos.$DOMAIN_NAME/login | head -3                                         # AC2 → 301
curl -s  https://api.$DOMAIN_NAME/api/health                                             # AC2 → 200 ok/up
curl -sI https://pos.$DOMAIN_NAME/login | head -1                                        # AC2 → 200
curl -sI "https://$(terraform -chdir=infra/terraform output -raw alb_dns_name)/" -k | head -1   # AC3 → 404
# AC4–AC7 in the browser; screenshots → .field-kit/proof/BRIEF-080/
aws ecs describe-services --cluster bar-dev --services bar-dev-api bar-dev-web --query 'services[].[serviceName,runningCount]'   # AC8
aws elbv2 describe-target-health --target-group-arn "$(terraform -chdir=infra/terraform output -raw api_target_group_arn)"   # healthy
aws elbv2 describe-target-health --target-group-arn "$(terraform -chdir=infra/terraform output -raw web_target_group_arn)"
aws ecs describe-task-definition --task-definition bar-dev-api --query 'taskDefinition.[runtimePlatform.cpuArchitecture, containerDefinitions[0].environment[?name==`DEMO_LOGIN_ENABLED`||name==`FRONTEND_URL`]]'
aws ecs describe-tasks --cluster bar-dev --tasks $(aws ecs list-tasks --cluster bar-dev --service-name bar-dev-api --query 'taskArns[0]' --output text) --query 'tasks[0].attachments[0].details'   # subnet, ENI; public IP via describe-network-interfaces
aws s3api get-bucket-cors --bucket "$(terraform -chdir=infra/terraform output -raw app_bucket)"
infra/terraform/scripts/apply.sh plan-destroy                                            # AC9 (not applied)
```
**Data for AC4 / AC5:** no seeding step — BRIEF-079 already migrated the RDS and ran `seed-venue-main`, `seed-menu`, `seed-roster` (Field = owner via `DEV_OWNER_LINE_SUBS`) and `seed-demo-history` (079 handoff, *Run proof*); demo users are created by the demo-login endpoint itself. If AC4 shows no tables, run the 079 seed commands (`infra/terraform/README.md` *Migrate and seed*) and report it. **S3 (AC7):** the client is regional (`storage.service.ts:23`), so presigned POSTs target `<bucket>.s3.ap-southeast-1.amazonaws.com` — no redirect that would break CORS. DNS for a newly registered zone can take a few minutes to resolve; if `curl` fails on name resolution, wait and retry before calling it a failure. Screenshots: `ac4-demo-owner.png`, `ac4-demo-staff.png`, `ac5-line-owner.png`, `ac6-live-order.png` (both tabs), `ac7-menu-photo.png`. Record the cost per day for the full stack.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** new `infra/terraform/dns.tf`, `alb.tf`, `services.tf`, `scripts/push-web.sh`, `scripts/redeploy.sh` · edits to `infra/terraform/ecs.tf` (env line + comment only), `storage.tf` (CORS only), `outputs.tf`, `README.md` · `CLAUDE.md` + `AGENTS.md` *Architecture → Deployment* bullet only, exact new text: `- **Deployment:** web, api, worker and ml all on one AWS ECS cluster behind one ALB (\`pos.\` / \`api.\` host rules, DR-033); IaC Terraform for AWS, domain + DNS on Route 53 (DR-037). EKS is a stretch goal only after ECS is solid.` The `CLAUDE.md` / `AGENTS.md` edit additionally carries `Approved-by: Field (session)` on its commit — Field OK'd that exact text in the /new-brief session, 2026-12-09 (agent-boundaries.md:20-21). Nothing in `.github/**`, `docs/rules/**`, `infra/docker/**`, root config.
- **Pre-decided** — *Source: Field, /new-brief session (explicit OK on P1–P12 as written), 2026-12-09*:
  - **P1 Domain:** `loftbar-pos.com` (Field, 2026-12-09); hosts `pos.` (web) and `api.` (api). The provisional `kj-barpos.com` from BRIEF-079 is replaced by re-applying with the final `DOMAIN_NAME` (in-place task-definition revision).
  - **P2 Zone:** read with `data "aws_route53_zone"` (created by the purchase, outside the stack — `destroy` never touches it, DR-037).
  - **P3 Certificate:** one ACM certificate in `ap-southeast-1` for `pos.<domain>` with SAN `api.<domain>` (no wildcard), DNS validation records in the zone, `aws_acm_certificate_validation` before the :443 listener.
  - **P4 DNS records:** alias A records `pos.` and `api.` → the ALB (`evaluate_target_health = true`).
  - **P5 ALB:** internet-facing, both public subnets, `alb` SG (BRIEF-079), idle timeout 60 s (socket.io pings every 25 s). Listener :80 → `redirect` HTTPS 301. Listener :443 `ssl_policy = "ELBSecurityPolicy-TLS13-1-2-2021-06"`, default action fixed `404`. Host-header rules: `pos.<domain>` → `web`, `api.<domain>` → `api`. Target groups `bar-dev-api` / `bar-dev-web`: `target_type = "ip"`, HTTP :8080, `deregistration_delay = 30`; health checks `api` → `/api/health` (matcher `200`), `web` → `/login` (matcher `200`). No stickiness (one task each; socket.io uses the Redis adapter).
  - **P6 `api` task definition:** api image `bar-dev-api:dev`, ARM64, 0.25 vCPU / 0.5 GB, container port 8080, `environment = local.app_environment` (now incl. `DEMO_LOGIN_ENABLED=true` — DR-038; the shared local also gives it to the `ops` task — accepted, harmless), `secrets = local.app_secrets`, execution + task roles from BRIEF-079, container name `api`, logs `/ecs/bar-dev` prefix `api`. Default command (`node dist/main`). BullMQ processors run in this process (no `WORKER` split — DR-033 fallback).
  - **P7 `web` task definition:** web image `bar-dev-web:dev`, ARM64, 0.25 vCPU / 0.5 GB, port 8080, no secrets, no env beyond the image's own (`PORT=8080`, `HOSTNAME=0.0.0.0` set in `web.Dockerfile:19`; `NEXT_PUBLIC_*` baked at build), execution role only (no task role; `AmazonECSTaskExecutionRolePolicy` covers pulls from any repo in the account), container name `web`, logs prefix `web`.
  - **P8 Services:** `bar-dev-api`, `bar-dev-web`; `desired_count = 1`, Fargate, public subnets + `app` SG + `assign_public_ip = true` (infra.md *Public Subnet Fargate*); `health_check_grace_period_seconds = 60`; deployment circuit breaker **on with rollback**; default min/max healthy percent (100 / 200); `wait_for_steady_state = true` so `apply` fails if a service never becomes healthy; each service `depends_on` its **`aws_lb_listener_rule`** (the target groups are attached only through host rules — the :443 default action is the 404 — so ECS would otherwise fail with "target group does not have an associated load balancer"). Moving `:dev` tag (BRIEF-079 P12) → `redeploy.sh` after each push.
  - **P9 S3 CORS:** `AllowedOrigins = ["https://pos.<domain>"]`, `AllowedMethods = ["POST", "GET"]`, `AllowedHeaders = ["*"]`, `MaxAgeSeconds = 3000`. No other origin (SEC-6).
  - **P10 `push-web.sh`:** build args `NEXT_PUBLIC_API_URL=https://api.$DOMAIN_NAME/api`, `NEXT_PUBLIC_DEMO_LOGIN=enabled` (DR-038); `NEXT_PUBLIC_SCAN_BASE_URL` not set (the QR falls back to the page origin = `https://pos.<domain>`); fails if `DOMAIN_NAME` is unset; same `git archive HEAD` context, platform, tagging and "uncommitted files are not in the image" warning as `push-api.sh`.
  - **P11 `redeploy.sh`:** `redeploy.sh api|web|all` → `update-service --force-new-deployment` then `aws ecs wait services-stable` (its 10-min limit is fine for one task); exits non-zero naming the service on failure.
  - **P12 Order inside one `apply`:** Terraform creates certificate → validation → ALB/listeners → services; services need the images already pushed (`push-*.sh` before `apply`, §7).

## 10. Dry Run — walk the build steps (before Ready)
Walked 2026-12-09 by a fresh agent with only this brief and the repo (read-only; no Terraform / AWS CLI in its shell). App code needs **no** change: cookies host-only `lax` / `secure` in production, refresh path `/api/auth` (`auth-cookies.ts:4-29`) — `pos.` and `api.` are the same site; no Next middleware / `next/headers` / server fetch reads an api-host cookie; CORS + socket origin = exactly `FRONTEND_URL` (`configure-app.ts:55-79`, `redis-io.adapter.ts:33-53`); LINE callback redirects to `FRONTEND_URL/` (`auth.service.ts:213, :335`); `/login` is a static page (`app/login/page.tsx:1-12`); `/api/health` is `@Public`, 503 when DB is down; `localhost:3011` appears only as env fallbacks. 14 gaps → closed below.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 1 | `ecs.tf:9`, `:27` · `storage.tf:2` + new CORS resource | `local.app_environment` `ecs.tf:10-28` ✓ · bucket `storage.tf:4` ✓ | flag also reaches the `ops` task → **P6 accepted** |
| 2 | new `dns.tf` | provider `~> 6.0` ✓ · `var.domain_name` ✓ | alias records need `aws_lb` → `validate` fails alone → **steps 2 / 3 reordered** · validation `for_each` → **Builder's choice** |
| 3 | new `alb.tf` (+ aliases) | `alb` SG in 80/443, out 8080 → `app` (`security.tf:12-34`) · `app` in 8080 from `alb` (`:44-50`) ✓ | health timing, TG naming → **Builder's choice** |
| 4 | new `services.tf`, `outputs.tf` | execution role covers any ECR repo + logs (`ecs.tf:66-90`) · task role `:93-114` · log group `:49` ✓ | **`depends_on` the listener rules** → **P8** · container names → **P6 / P7** · TG ARN outputs → **Builder's choice** · web `HOSTNAME` → image (`web.Dockerfile:19`), **P7** |
| 5 | new `push-web.sh`, `redeploy.sh` | `push-api.sh:1-30` pattern ✓ · `NEXT_PUBLIC_DEMO_LOGIN` ARG only on the 081 branch | **081 merged first** (Depends on) |
| 6 | AWS | zone ✓ (Field) · LINE callback ✓ (Field) · 081 merge | account plan / ALB refusal → **prerequisite 0** |
| 7 | proof | — | AC8 commands missing → **§7 added** |
| 8 | `README.md:9, :17-18`, `infra.md:161-174`, `CLAUDE.md:47`, `AGENTS.md:45` | current bullet = "Terraform for AWS + Cloudflare" → §9 text replaces it ✓ | `agent-boundaries.md:20-21` says `CLAUDE.md` / `AGENTS.md` are never brief-unlockable → **Field OKs the exact diff in session; commit carries `Approved-by: Field (session)`** (§9) |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate commands runnable | Terraform on Field's Mac only (§5) · `check-brief.sh` pass | PASS (host only) |
| B | Depends-on merged · overlap | BRIEF-079 merged · **BRIEF-081 in progress** (`.worktrees/BRIEF-081`, flag names match 081 P1/P3/P4) — Ready waits for its merge · 059/060/062/065 touch none of these files | GAP until 081 merges |
| D | Run proof feasible | Paid plan ✓ · zone ✓ · LINE callback ✓ · ACM DNS validation minutes · `services-stable` 10 min · ALB refusal → `BLOCKED` rule (prereq 0) · ~$2.50/day (`infra.md:164`) | PASS |
| E | Read list rows | lines corrected (`ecs.tf:4-43`, `:118-147`, `configure-app.ts:55-79`, `storage.service.ts:45-86`) | PASS |

**Builder's choice**
| Item | Bound |
|---|---|
| File split among `dns.tf` / `alb.tf` / `services.tf` | same root module, no child modules |
| Resource names | prefix `bar-dev-`; ALB names ≤ 32 chars |
| Script internals | P10 / P11 interfaces; never print a secret value |
| Target-group health-check timing | interval 15 s, healthy 2, unhealthy 3, timeout 5 s — or AWS defaults if those fail validation; report which |
| Target-group naming | `name_prefix` or fixed `bar-dev-api` / `bar-dev-web` (≤ 32 chars); with a fixed name use `create_before_destroy = false` semantics (no replace clash) |
| ACM validation records | `for_each` over `domain_validation_options`, `allow_overwrite = true` |
| `ecs.tf:9` comment | reword to say BRIEF-080 sets `DEMO_LOGIN_ENABLED` (DR-038) — comment only |
| Extra outputs | `api_target_group_arn`, `web_target_group_arn`, service names (used by §7 and `redeploy.sh`) |
| README / `infra.md` wording | update `infra/terraform/README.md:9`, `:17-18` ("only uses it as a string") and the `infra.md` *Dev stack (BRIEF-079)* heading to cover 080 — within §9 files |

**Executor scan:** `scan BRIEF-080` by Claude Code, 2026-12-09 (`.field-kit/state/kj-scan-BRIEF-080.md`) — baseline on `main`: `terraform fmt -check` / `init -backend=false` / `validate` exit 0, `bash -n` exit 0, `check-brief.sh` pass. Gaps closed: stale "081 not merged" → Depends-on updated · no migrate/seed step before AC4/AC5 → §7 migration check + data note (079 seeded the DB; no new migrations since `48b5f87`) · `*.tfplan` holds secrets → §7 `rm` after apply (gitignored, `infra/terraform/.gitignore:5`) · presigned-POST endpoint → code answers (regional client) · `ecs.tf:9` comment wording → Builder's choice.

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 1 | `ecs.tf` env (`DEMO_LOGIN_ENABLED=true`) + comment · `storage.tf` CORS (P9) | `validate` green |
| 2 | `dns.tf`: zone data, certificate, validation records, `aws_acm_certificate_validation` (no alias records yet) | `validate` green |
| 3 | `alb.tf` (P5) + the `pos.` / `api.` alias records (P4) in `dns.tf` | `validate` green |
| 4 | `services.tf` (P6–P8) + `outputs.tf` | `validate` green |
| 5 | `scripts/push-web.sh` (P10) + `scripts/redeploy.sh` (P11) | `bash -n` green |
| 6 | Push both images, `apply` with `DOMAIN_NAME=loftbar-pos.com`, `plan` again | AC1 |
| 7 | curl checks + browser checks + AWS read-only checks + `plan-destroy` | AC2–AC9, screenshots |
| 8 | Docs: `infra/terraform/README.md`, `docs/infra.md`, `CLAUDE.md` + `AGENTS.md` Deployment bullet; gates + run proof recorded; `apply.sh plan` once more | §5 green, "No changes", proof in handoff |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-09 | Initial draft |
| 1 | 2026-12-09 | Field OK on P1–P12; domain Successful + LINE callback added (Field) |
| 1 | 2026-12-09 | Dry Run by fresh agent: 14 gaps closed — steps 2/3 reordered, services `depends_on` listener rules, container names, AC8 commands, prereq 0 (Paid plan / ALB refusal), read-list lines, builder bounds |
| 1 | 2026-12-09 | Field OK on the exact `CLAUDE.md` / `AGENTS.md` Deployment-bullet diff (`Approved-by: Field (session)`) |
| 1 | 2026-12-09 | Executor scan closed (081 merged, migration check + data note, `*.tfplan` cleanup, S3 endpoint confirmed) |
| 1 | 2026-12-09 | Ready — Field explicit OK in /new-brief session |
