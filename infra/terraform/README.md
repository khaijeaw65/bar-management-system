# infra/terraform/

The AWS **dev** stack (one environment, prefix `bar-dev-`, `ap-southeast-1`). Terraform manages AWS only; domain + DNS live on Route 53 (DR-037). Design and the why: `docs/infra.md`.

| Part | What | Brief |
|---|---|---|
| `bootstrap/` | S3 state bucket `bar-tfstate-<account_id>` — local state, applied once, never destroyed | BRIEF-079 |
| `*.tf` (root) | VPC, subnets, SGs, RDS, Redis, app S3 bucket, ECR, Secrets Manager, ECS cluster + `ops` task | BRIEF-079 |
| `dns.tf` `alb.tf` `services.tf` | Route 53 zone (read), ACM certificate, ALB + host rules, `api` / `web` services, S3 CORS | BRIEF-080 |
| `scripts/` | `apply.sh` (Terraform with inputs), `push-api.sh` / `push-web.sh` (image → ECR), `redeploy.sh` (new deployment), `run-task.sh` (one-off ECS task) | BRIEF-079 · 080 |

## Prerequisites
- AWS CLI v2 profile `bar-dev` (IAM user `bar-dev-terraform`: `PowerUserAccess` + inline `bar-dev-iam` for `bar-dev-*` roles, or `AdministratorAccess`).
- Terraform ≥ 1.11 (S3-native state lock), Docker (builds `linux/arm64`), `jq`, `git`.
- `app/backend/.env` with `LINE_CHANNEL_ID`, `LINE_CHANNEL_SECRET`, `DEV_OWNER_LINE_SUBS` set (`EASYSLIP_API_KEY`, `EXPO_ACCESS_TOKEN` may be empty). The scripts never print these values.
- The domain name (`DOMAIN_NAME`) — a Route 53 domain whose hosted zone already exists (`loftbar-pos.com`): Terraform reads the zone, builds `pos.` / `api.` records and the ACM certificate on it, and never destroys it (DR-037).
- LINE Developers console → the LINE Login channel → Callback URL must list `https://api.<domain>/api/auth/line/callback` (manual, once).

```bash
export AWS_PROFILE=bar-dev AWS_REGION=ap-southeast-1
export DOMAIN_NAME=<domain>
```

## Bootstrap (once per AWS account)
```bash
terraform -chdir=infra/terraform/bootstrap init
terraform -chdir=infra/terraform/bootstrap apply
```
Its state is local (`bootstrap/terraform.tfstate`, gitignored). Losing it is harmless: the bucket has `prevent_destroy` and is never changed again; re-import it if ever needed.

## Apply the stack
```bash
infra/terraform/scripts/apply.sh init     # backend = bar-tfstate-<account_id> (partial config, no account id in Git)
infra/terraform/scripts/apply.sh plan
infra/terraform/scripts/apply.sh apply
```
`apply.sh` exports `TF_VAR_*` from `DOMAIN_NAME` and the keys above, then runs Terraform; extra arguments pass through (e.g. `apply -auto-approve`). Run plain `terraform output` for endpoints and IDs.

## Push the api image
```bash
infra/terraform/scripts/push-api.sh
```
Builds the **committed** tree at `HEAD` (`git archive`: uncommitted edits and new untracked files — e.g. a new migration — are not in the image; commit first) for `linux/arm64` and pushes `bar-dev-api:<git short sha>` and `bar-dev-api:dev`. Task definitions use `:dev`.

## Push the web image, redeploy
```bash
DOMAIN_NAME=<domain> infra/terraform/scripts/push-web.sh     # NEXT_PUBLIC_API_URL=https://api.<domain>/api, demo login on
infra/terraform/scripts/redeploy.sh api|web|all              # force-new-deployment of the :dev image, waits until stable
```
Order for a first apply: `push-api.sh` + `push-web.sh` → `apply.sh apply` (the services need the images). Later pushes need `redeploy.sh`, because the `:dev` tag moves but the task definition does not change. The stack is served at `https://pos.<domain>` (web) and `https://api.<domain>` (api); `terraform output` shows `pos_url`, `api_url`, `alb_dns_name`. BullMQ processors run inside `api` (no `worker` service yet).

## Migrate and seed (one-off `ops` tasks)
```bash
infra/terraform/scripts/run-task.sh -- node node_modules/typeorm/cli.js migration:run -d dist/providers/database/data-source.js
infra/terraform/scripts/run-task.sh -- node dist/cli/seed-venue-main.js
infra/terraform/scripts/run-task.sh -- node dist/cli/seed-menu.js
infra/terraform/scripts/run-task.sh -- node dist/cli/seed-roster.js
infra/terraform/scripts/run-task.sh --env NODE_ENV=local -- node dist/cli/seed-demo-history.js
```
Each waits until the task stops (max 20 min), prints the log tail and exits with the container's exit code. The history seed refuses `production`, so it runs with `NODE_ENV=local` (RDS has `rds.force_ssl = 0` for it).

## Tear down
```bash
infra/terraform/scripts/apply.sh plan-destroy                     # check: nothing blocks destroy
# when it is time (after 14 Dec):
infra/terraform/scripts/apply.sh plan-destroy -out=destroy.tfplan
terraform -chdir=infra/terraform apply destroy.tfplan
```
The stack stays up 10–14 Dec and is destroyed after the exam (Field, 2026-12-09). The bootstrap bucket and the Route 53 zone are not part of it.

## Notes
- `.terraform.lock.hcl` is committed (hashes for darwin_arm64, linux_amd64, linux_arm64); state, plans, `.terraform/` and `*.tfvars` are gitignored.
- RDS rotates its managed master password every 7 days; running services keep the old one — restart them after a rotation if the stack lives longer than planned.
