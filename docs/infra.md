# Infrastructure Design — AI-Powered Bar Management System

**Last updated:** 2026-12-09 — DR-037 (domain + DNS on Route 53, Cloudflare dropped) + BRIEF-079 (dev stack foundation). Earlier: DR-033 (all workloads on ECS, Vercel dropped), DR-032 (Python ML batch task, no LLM API)
**Status:** Architecture locked. Built via Terraform (DR-001 — AWS only since DR-037) as one environment, `dev`: BRIEF-079 (network, data, ECR, ECS cluster) → BRIEF-080 (ALB, ACM, Route 53, services). Files: `infra/terraform/` — see *Dev stack (BRIEF-079 · 080)*.

## Workloads (DR-033)
One ECS cluster, one ALB, four workloads — still one NestJS codebase (modular monolith), not microservices. **Running today:** `web` + `api` (BRIEF-080); `worker` and `ml` are planned — BullMQ processors run inside `api` until the worker split (DR-033 fallback).

| Workload | What | ECS type | Size |
|---|---|---|---|
| `web` | Next.js `output: "standalone"` image | service | 0.25 vCPU / 0.5 GB |
| `api` | NestJS — REST + WebSocket Gateway + webhooks | service | 0.25 vCPU / 0.5 GB |
| `worker` *(planned)* | same NestJS image, BullMQ processors only (`WORKER=1`, no HTTP) | service | 0.25 vCPU / 0.5 GB |
| `ml` *(planned)* | Python image (`app/ml/`, DR-032) | scheduled task — EventBridge, daily after the 06:00 business-day cut-off | 0.5 vCPU / 1 GB, minutes per day |

- **Routing:** host rules on one ALB — `pos.<domain>` → `web`, `api.<domain>` → `api`. Route 53 alias records point both names at the ALB (DR-037); TLS ends at the ALB with an ACM cert (DNS-validated in the same zone). No proxy in front, so no free WAF — the ALB has AWS Shield Standard only. Same site → `lax` host-only cookies work.
- **Client IP (BRIEF-101):** `api` sets Express `trust proxy` to 1 hop, the ALB (X-Forwarded-For mode `append`), so `request.ip` is the address the ALB appended and the public rate limits count per real client. Adding CloudFront or another proxy, or changing the ALB's X-Forwarded-For mode, requires changing `trust proxy` in `configure-app.ts`.
- **`worker` → POS events:** `worker` emits through the existing `@socket.io/redis-adapter`; `api` delivers to sockets. Check this first in the worker-split brief — if it cannot emit without an HTTP server, raise a small DR (`@socket.io/redis-emitter`).
- **`ml` DB role:** read app tables, write `ml_*` tables only.
- **Rollout (smallest first):** `api` alone → `web` + host routing + Route 53 → `worker` split → `ml` stub task (writes one `ml_model_run` row) until the models exist. Short on time → `worker` stays inside `api` behind a flag.

---

## Architecture Decision: Public Subnet Fargate (No NAT)

### Final choice
Fargate tasks run in **public subnet** with `assignPublicIp: ENABLED`.

### Defense

**Why assign public IP to Fargate:**
1. **Cost** — NAT Gateway costs ~$32/month base + $0.045/GB transfer. Overkill for a senior project.
2. **No IP whitelisting required** — LINE SSO, the slip-verification API (EasySlip), Cloudflare Turnstile and any external API used do not require a fixed outbound IP.
3. **Inbound controlled by Security Group** — only ALB security group can reach Fargate on port 8080. The public IP is never directly reachable.
4. **Outbound routes through IGW natively** — public subnet route table handles egress directly. No extra component needed.
5. **ECR image pull** — Fargate pulls images from ECR via IGW on task startup. Same region = no data transfer cost.

> "I assign a public IP to Fargate for outbound internet access — calling LINE SSO, the slip-verification API and Turnstile, and pulling ECR images. For inbound, all traffic enters through ALB and the security group locks Fargate to only accept connections from ALB on port 8080. The public IP is never directly exposed or reachable. NAT Gateway adds $32/month to solve a problem I don't have — none of those APIs require IP whitelisting, and my security boundary is already enforced at the SG level."

### When NAT would be justified
- Containers must run in private subnet (compliance / enterprise policy)
- External API requires fixed outbound IP (whitelisting)
- Need centralized egress logging

None of these apply to this project.

---

## Traffic Flows

### Inbound (API calls)
```
User  (no payment gateway webhook — DR-047; slip checks go out to EasySlip)
  → Route 53 resolves pos.<domain> · api.<domain> (alias → ALB)
  → Internet Gateway
  → ALB (HTTPS :443 → HTTP :8080, host rules)
  → Fargate `web` (Next.js) or `api` (NestJS) — SG: port 8080 from ALB only
```

### Outbound (external APIs)
```
Fargate → Internet Gateway → LINE SSO / EasySlip / Cloudflare Turnstile (siteverify) / ECR   (no payment gateway — DR-047)
```
Direct via route table. ALB is not in this path.

### Data
```
api / worker → RDS PostgreSQL    (TypeORM)
api / worker → ElastiCache Redis (ioredis) — ACL · Session · BullMQ · WS pub/sub
ml (daily)   → RDS PostgreSQL    (read app tables, write ml_* only)
Fargate → S3                (via S3 Gateway Endpoint — free, stays in AWS backbone)
```

### CI/CD
```
GitHub Actions → docker push → ECR (web · api · ml images; worker = api image)
GitHub Actions → ecs update-service → ECS (on release tags only — merging never deploys)
ECS → pull image from ECR (on task start)
```
**Until BRIEF-082:** images are pushed from Field's laptop (`infra/terraform/scripts/push-api.sh` / `push-web.sh`, linux/arm64, tags `<sha>` + `dev`) and rolled out with `redeploy.sh` — from merged `main` only.

---

## Infrastructure Diagram

```mermaid
flowchart TD

    subgraph EXT["🌐  Internet"]
        Users(["👥  Guests · Staff · Owner"])
        Slip["🧾  EasySlip\nslip verify"]
        TS["🛡️  Cloudflare Turnstile\nbot check (DR-040)"]
        LINE["📱  LINE SSO"]
        GHA["⚙️  GitHub Actions\nCI/CD"]
    end

    R53["🧭  Route 53\npos.<domain> · api.<domain>\ndomain · DNS · ACM validation"]

    subgraph AWS["☁️  AWS Cloud"]
        ECR["📦  ECR\nweb · api · ml"]
        S3["🗂️  S3\nPhotos · Receipts"]
        SSM["🔐  Secrets Manager\nDB creds · API keys"]
        EB["⏰  EventBridge\ndaily after 06:00"]

        subgraph VPC["VPC  10.0.0.0/16"]
            IGW["🌐  Internet Gateway"]

            subgraph PUB["Public Subnets  (AZ-a / AZ-b)"]
                ALB["⚖️  ALB\nHTTPS :443 → :8080\nhost rules pos. / api."]
                WEB["🐳  ECS web\nNext.js standalone"]
                API["🐳  ECS api\nNestJS REST · WebSocket · webhooks"]
                WRK["🐳  ECS worker\nsame NestJS image · BullMQ"]
                ML["🐍  ECS ml task\nPython batch · no API"]
            end

            subgraph DATA["Data Subnets  (Private)"]
                RDS[("🐘  RDS PostgreSQL 16\nSingle-AZ (demo)")]
                REDIS[("⚡  ElastiCache Redis\nACL · Session · BullMQ · WS pub/sub")]
            end
        end
    end

    Users      -.->|DNS lookup| R53
    Users      -->|HTTPS| IGW
    IGW        --> ALB
    ALB        -->|pos.| WEB
    ALB        -->|api.| API

    API        --> RDS
    API        --> REDIS
    WRK        --> RDS
    WRK        -->|jobs + WS emit via Redis adapter| REDIS
    API        --> S3
    EB         -->|run task| ML
    ML         -->|read app · write ml_*| RDS
    SSM        -.->|env at startup| API

    API        -->|HTTPS egress| LINE
    API        -->|HTTPS egress| Slip
    API        -->|HTTPS egress — siteverify| TS

    GHA        -->|docker push| ECR
    GHA        -->|ecs update-service| API
```

---

## Component Breakdown

| Component | Service | Cost/mo | Notes |
|---|---|---|---|
| Web | ECS Fargate `web` (0.25 vCPU / 0.5 GB) | ~$9 | Next.js standalone (DR-033 — no Vercel, no PR preview deploys) |
| Backend | ECS Fargate `api` + `worker` (2 × 0.25 vCPU / 0.5 GB) | ~$18 | same NestJS image, two entrypoints |
| ML | ECS scheduled task `ml` (0.5 vCPU / 1 GB) | < $1 | daily batch, minutes per run (DR-032) |
| Database | RDS PostgreSQL 16 db.t3.micro | ~$15 | Single-AZ for demo, multi-AZ for prod |
| Cache/Queue | ElastiCache cache.t4g.micro | ~$13 | ACL · Session · BullMQ · WS pub/sub |
| Load Balancer | ALB (one, host rules) | ~$16 | `pos.` → web · `api.` → api · ACM cert |
| Storage | S3 | ~$1 | Photos, receipts |
| DNS | Route 53 hosted zone + domain (DR-037) | ~$0.50 + domain (~$14/yr `.com`) | zone made by the domain purchase, outside the stack — `destroy` never touches it · no WAF |
| IaC | Terraform (`infra/terraform/`) | ~$0 | AWS only · state in S3 (native lock, bootstrap bucket) |
| CI/CD | GitHub Actions | Free | Build → push ECR → deploy ECS |
| Bot check | Cloudflare Turnstile | Free | Bot check on public forms (bookings, tickets) — standalone, no DNS dependency; verified before any transaction, fail closed (DR-040) |
| **Total** | | **~$74/mo** (while running) | |

**Measured shape of the running dev stack (BRIEF-080):** `web` + `api` only (no `worker` / `ml` yet) ≈ **$2.50 / day** while up · domain `loftbar-pos.com` $16 / year + hosted zone $0.50 / month (card — credits do not cover domains).

### Demo / Presentation strategy
The `dev` stack stays up 10–14 Dec and is destroyed after the exam (Field, 2026-12-09) — `apply.sh plan-destroy` shows nothing blocks it (`skip_final_snapshot`, ECR `force_delete`, S3 `force_destroy`). BRIEF-079 alone (RDS + Redis, no services yet) runs ~$1/day; the full stack ~$2.50/day.

### Dev stack (BRIEF-079 · 080)
- **One environment `dev`**, names prefixed `bar-dev-`, region `ap-southeast-1` (AZ a/b). One root module; the state bucket `bar-tfstate-<account_id>` comes from `infra/terraform/bootstrap/` (applied once, never destroyed). How to run: `infra/terraform/README.md`.
- **Fargate ARM64** — images are built `linux/arm64` (Field's Mac is Apple Silicon; CI must build arm64 too). Task definitions use the moving tag `bar-dev-api:dev`; each push also tags the git short sha.
- **Redis without TLS or AUTH** — `bull-connection.ts` drops `rediss://` TLS (BACKLOG BRIEF-013 S2), so in-transit encryption would break BullMQ. The `redis` SG admits only the `app` SG and the data subnets have no internet route.
- **RDS `rds.force_ssl = 0`** (custom `postgres16` parameter group) — the `NODE_ENV=local` demo-history seed connects without SSL (the history CLI refuses `production`). The app itself runs `production` → SSL on.
- **Secrets** — one Secrets Manager secret `bar-dev/app` (JSON: `JWT_ACCESS_SECRET` generated by Terraform; LINE, EasySlip, Expo, dev-owner keys from `app/backend/.env` at apply time). The DB password stays in the RDS-managed secret (7-day rotation; restart services after one if the stack outlives 14 Dec). ECS injects both through `secrets` / `valueFrom`; the task role (S3 bucket only) replaces access keys.
- **Migrations and seeds** run as one-off `ops` tasks (`scripts/run-task.sh`) with the api image.
- **Services (BRIEF-080)** — `bar-dev-api` and `bar-dev-web`, one Fargate ARM64 task each (0.25 vCPU / 0.5 GB) in the public subnets with a public IP and the `app` SG; circuit breaker with rollback. BullMQ processors run **inside `api`** (DR-033 fallback — no `worker` service yet; `ml` task and EventBridge are later briefs). Images use the moving `:dev` tag: `push-*.sh`, then `redeploy.sh`.
- **ALB + DNS** — one internet-facing ALB: :80 → 301 to :443; :443 default `404`; host rules `pos.<domain>` → `web`, `api.<domain>` → `api` (health checks `/login`, `/api/health`). The Route 53 zone is read with a `data` source (never destroyed, DR-037); one ACM certificate covers `pos.` + `api.` (DNS validation); alias A records point at the ALB.
- **Demo login (DR-038)** — `DEMO_LOGIN_ENABLED=true` in the app env and `NEXT_PUBLIC_DEMO_LOGIN=enabled` in the web build.
- **S3 CORS** — only `https://pos.<domain>` (presigned POST / GET from the browser).
- **Cost** — the full stack runs ~$2.50/day.

---

## Route Table Summary

**Public subnet route table:**
```
Destination     Target
10.0.0.0/16 →  local       (VPC internal)
0.0.0.0/0   →  IGW         (internet — inbound + outbound)
pl-xxxxxxxx →  S3 Endpoint  (S3 Gateway Endpoint — free)
```

**Data subnet route table:**
```
Destination     Target
10.0.0.0/16 →  local       (VPC internal only — no internet route)
```

---

## Terraform Rollout Plan
**Timeline:** BRIEF-079 (steps 0–6, 9) on 9 Dec · BRIEF-080 (7–8, 11) next · 8a / 10 later. **Files:** `infra/terraform/`.

0. Bootstrap (once, outside the demo stack): S3 state bucket (versioned) — never destroyed by `terraform destroy`

Resources to provision (in order):
1. VPC + subnets + IGW + route tables
2. Security groups (ALB SG, Fargate SG, RDS SG, Redis SG)
3. S3 bucket + S3 Gateway Endpoint
4. RDS PostgreSQL
5. ElastiCache Redis
6. ECR repositories (`web`, `api`, `ml`)
7. ECS cluster + task definitions + services (`web`, `api`, `worker`)
8. ALB + two target groups (`web`, `api`) + HTTPS listener with host rules
8a. EventBridge rule + ECS scheduled task (`ml`) + ML DB role (read app, write `ml_*`)
9. Secrets Manager entries
10. GitHub Actions OIDC role (for CI/CD — no long-lived keys)
11. Route 53 (DR-037): `data "aws_route53_zone"` (zone from the domain purchase) → ACM certificate + DNS validation records → alias records `pos.` / `api.` → ALB
