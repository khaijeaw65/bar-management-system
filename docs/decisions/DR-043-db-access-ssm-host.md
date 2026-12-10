# DR-043 — Reach RDS from a laptop (DataGrip) through an SSM-only EC2 host

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork · 2026-12-10 |
| **Brief / Feature** | `docs/features/ml-insight/design.md` (seed to RDS, review #8) · infra brief (P4) |
| **Category** | Flow/Architecture · Sensitive |

## Context
RDS is private (`publicly_accessible = false`, data subnets — `infra/terraform/data.tf:39`). There is no bastion, no SSM, and ECS Exec is off. Field wants to open the production / demo database from his own machine with DataGrip, and the demo seed (`app/ml/scripts/seed-demo.sh`) must be able to run against RDS. Any path in is a new way to read personal data, so it needs a decision.

## Options

### Option A — SSM port-forward through the running `api` ECS task
- **Pros / Cons:** no extra cost, no new machine / tunnel drops on every deploy, needs `api` running, a production container doubles as the jump point.
- **Under the hood:**
  1. `enable_execute_command = true` on the `api` service; task role gets `ssmmessages:*`.
  2. `scripts/db-tunnel.sh` looks up the task id → `aws ssm start-session --document-name AWS-StartPortForwardingSessionToRemoteHost` to the RDS endpoint → `localhost:15432`.
  - **Transaction boundary:** n/a (network path only).
  - **Failure & cleanup:** task replaced → session ends; rerun the script.

### Option B — SSM-only EC2 host (`t4g.nano`) *[new to Field]*
- **Pros / Cons:** stable tunnel, independent of deploys, works before the ECS services exist / about USD 6–7 per month (instance + public IPv4), one more machine to patch (Amazon Linux auto-updates).
- **Under the hood:**
  1. Terraform: `t4g.nano` Amazon Linux 2023 in a public subnet (no NAT in this VPC; SSM agent needs outbound HTTPS), instance profile `AmazonSSMManagedInstanceCore`, security group with **no inbound rules**; RDS SG allows 5432 from this SG only.
  2. `scripts/db-tunnel.sh` → `aws ssm start-session --target <instance-id> --document-name AWS-StartPortForwardingSessionToRemoteHost --parameters host=<rds-endpoint>,portNumber=5432,localPortNumber=15432`.
  3. DataGrip connects to `localhost:15432`; `seed-demo.sh` runs with `DATABASE_URL` pointing at the tunnel.
  - **Transaction boundary:** n/a.
  - **Failure & cleanup:** host stopped → no DB access from laptops; the app is unaffected. Access is IAM-gated and logged in CloudTrail.

### Option C — classic SSH bastion *[familiar baseline]*
- **Pros / Cons:** DataGrip's built-in SSH tunnel works directly / port 22 open to the internet, SSH keys to manage.

## Recommendation
Option A was recommended for cost. Field chose Option B for a stable DataGrip workflow that also works before the ECS services are live.

## If Approved — Locks
- One `t4g.nano` SSM-only host, no inbound rules, public subnet; RDS SG accepts 5432 from that host's SG only — built in the infra brief (`infra/**` unlock), not before.
- No SSH bastion, no public RDS.

---

## Decision — Field only
**Decision:** Approved: Option B
**Why:** use DataGrip from his own machine; seed and inspection can reach RDS without depending on the `api` task
**Date:** 2026-12-10 (Field, in session — recorded by Cowork)
