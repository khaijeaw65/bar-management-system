# Audit — BRIEF-079 Terraform foundation: network, data and migrations on AWS (dev stack)

| | |
|---|---|
| **Auditor** | Claude / Cowork (separate tool from the implementer Claude Code; assigned by the brief header) · **Date** 2026-12-09 |
| **Context** | Main checkout on `main` (= `origin/main`); read through git refs (`git diff main...feat/BRIEF-079-terraform-foundation`) + the handoff. Live AWS state taken from the handoff's run proof (no AWS access from the audit shell). |
| **Brief revision** | 1 · **Audited S** `92cff46` · **Lock commit** none (no `e2e` / `repro` section) |
| **Flags** | **integration** (hard) → INT-1…INT-5 · new pattern · SEC-5 added by the brief (AC8) |
| **Recommendation** | **PASS** |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `bootstrap/main.tf`: bucket `bar-tfstate-<account_id>` via `aws_caller_identity`, versioning, SSE AES256, public-access block ×4, `prevent_destroy`; run proof AC1: 4 added |
| A2 | pass | `backend.tf` `use_lockfile = true`, key `dev/terraform.tfstate`, bucket by partial config (`apply.sh` `init`); run proof: 48 added, exit 0; `outputs.tf` lists every AC2 output (+ 080 inputs) |
| A3 | pass | run proof: `apply.sh plan -detailed-exitcode` exit 0 "No changes" after AC2, after `e627ac6`, and after `be3b572`; `engine_version` prefix forms (`data.tf` `"16"`, `"7.1"`) — no `ignore_changes` needed |
| A4 | pass | `push-api.sh`: `--platform linux/arm64`, tags `<sha>` + `dev`; run proof: image index `3a5fccb` + `dev`, `linux/arm64` |
| A5 | pass | run proof: task `8bfa0b5…` exit 0; 20 "executed successfully" lines counted over the full stream (`filter-log-events`) — tail limit disclosed |
| A6 | pass | run proof: venue / menu / roster / history tasks exit 0; history "30 days, 593 bills"; roster stream `could not bump` = 0; history exit 0 proves `--env NODE_ENV=local` replaced `production` (`demo-history.ts:47-50`) |
| A7 | pass | `network.tf` data route table has no route block (local only); `security.tf` rds 5432 / redis 6379 from `app` SG only; `data.tf` `publicly_accessible = false`; `storage.tf` public-access block ×4; run proof AC7 matches (IDs only) |
| A8 | pass | run proof: count-only `git grep` exit 1; 0 matches in apply/plan/push/run-task output and all 5 CloudWatch streams; `git check-ignore` covers `.terraform/`, `bootstrap/terraform.tfstate`, `*.tfvars`; `.terraform.lock.hcl` committed |
| A9 | pass | run proof: `apply.sh plan-destroy` → "0 to add, 0 to change, 48 to destroy", not applied; `skip_final_snapshot`, ECR `force_delete`, S3 `force_destroy`, secret `recovery_window_in_days = 0` |
| T1 · T2 | n/a | no Acceptance test plan / lock (sections off) |
| P1 | pass | protected paths in the diff: `CLAUDE.md:29` + `AGENTS.md:27` — Infra row only, text equals brief §9 exactly · `infra/README.md` — `infra/terraform/` row only · `infra/terraform/**` — all new or the README rewrite (§9 unlock) · `docs/briefs`, `docs/decisions` DR-037/038 — unchanged since the seed commit `6b5c27b` (planner files; decisions recorded by Cowork on Field's explicit statement) · `docs/handoffs/BRIEF-079.md` (executor's own). No `Approved-by` needed |
| P2 | pass | no `app/` change; infra + docs only ↔ `runproof` `guard` |
| P3 | pass | outside the code map: handoff, `bootstrap/.terraform.lock.hcl` — both disclosed |
| F: INT-1 | pass | outbound waits bounded: `run-task.sh` polls ≤ 20 min then exits 1 naming the task ARN; failed `run-task` → prints `.failures`, exit 1; missing exit code → `stoppedReason`, exit 1 |
| F: INT-2 | n/a | no incoming callbacks / webhooks in this brief (ALB + webhook path arrive in BRIEF-080) |
| F: INT-3 | n/a | no vendor errors reach a client (no service exposed yet) |
| F: INT-4 | pass | bounded stores: log group `retention_in_days = 14` (`ecs.tf`), ECR keep last 10 (`ecr.tf`), S3 `tmp/` expires after 1 day (`storage.tf`), state bucket versioned (cost negligible) |
| F: INT-5 | n/a | no app DB transactions touched |
| F: SEC-5 (brief-added) | pass | no secret in Git, scripts or logs (A8); secrets reach ECS only via `secrets.valueFrom` (`ecs.tf` `app_secrets`); DB password in the RDS-managed secret (`manage_master_user_password = true`), not in state; P7 values in state accepted by Field |
| U1 · U2 | n/a | `ui` off |
| R1 | pass | CORE-02: optional keys default to `""` only for `EASYSLIP_API_KEY` / `EXPO_ACCESS_TOKEN` (P7), required keys `die` naming the key; log-tail failure is reported, not swallowed (`run-task.sh` `|| echo … >&2`) · CORE-04: no dead code — 080-facing outputs are documented consumers · CORE-01/03/05/06/07: n/a (no TypeScript, no tests) |
| D1 | pass | `docs/infra.md`: every Cloudflare reference the brief listed → Route 53 (`:4`, *Routing*, rollout bullet, diagram `R53`, *Inbound*, cost rows, step 11), demo strategy → "stays up 10–14 Dec", new *Dev stack (BRIEF-079)* section · `infra/terraform/README.md` rewritten (prereqs, bootstrap, apply, push, run-task, tear-down) · `infra/README.md` row |
| D2 | pass | handoff has gates with exits, full run proof with task ARNs, Builder's choices (all inside §10 bounds; `git archive` build context reported with reason), questions, read-beyond, disclosures, cost per day, notes for 080 |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The bootstrap state file lives only in this worktree (`.worktrees/BRIEF-079/infra/terraform/bootstrap/terraform.tfstate`, gitignored). `approve merge` removes the worktree → the file is gone. Impact is low (bucket has `prevent_destroy`, never changes again, re-importable), but copying it first costs nothing: e.g. `cp …/bootstrap/terraform.tfstate ~/bar-tfstate-bootstrap.tfstate` before the merge | handoff *Compromises* | fix now (copy before merge) · accept |
| 2 | `risk` | `CLAUDE.md:47` / `AGENTS.md` *Architecture → Deployment* bullet still says "IaC Terraform for AWS + Cloudflare". Outside this brief's unlock (the executor correctly left it); DR-037's Locks listed only the Infra row — a planning gap. Proposed text: "IaC Terraform for AWS; domain + DNS on Route 53 (DR-037)". Needs Field's OK on the exact diff (docs branch) | `CLAUDE.md:47` | fix now (docs line) · accept |
| 3 | `risk` | `.dockerignore` has no `**/.terraform`: a plain `docker build … .` from the repo root (BRIEF-078's documented command) now sends ~1.5 GB of provider caches in the context. `push-api.sh` avoids it with `git archive`; BRIEF-082 CI is unaffected (no caches on a runner) but local builds slow down. Root config → protected | `.dockerignore` | fix now (one line, Field OK) · fold into 080/082 · accept |
| 4 | `taste` | `storage_encrypted = true` and `apply_immediately = true` were not in P4/P5 wording (asked in the handoff). Both are harmless for a dev stack: encryption is free on gp3/db.t3.micro, immediate apply avoids waiting for a maintenance window. No change suggested | `data.tf` | — |
| 5 | `taste` | The stack was applied with the provisional `DOMAIN_NAME=kj-barpos.com`; only `FRONTEND_URL` / `LINE_CALLBACK_URL` depend on it. BRIEF-080 must start with `DOMAIN_NAME=<final>` → `apply.sh apply` (in-place task-definition revision) before adding Route 53 records | `ecs.tf` `app_environment` | — |

## FIX
None — PASS.

## Next
`Next → in Claude Code: ship BRIEF-079`
