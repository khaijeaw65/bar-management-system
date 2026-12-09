# Handoff — BRIEF-080 AWS edge + services: the POS live at https://pos.loftbar-pos.com (dev stack)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Sonnet 5.5) · **Brief revision** 1 · **Date** 2026-12-09 |
| **Branch** | `feat/BRIEF-080-aws-edge-services` (worktree `.worktrees/BRIEF-080`) |
| **Status** | Implemented — AC1–AC9 run against the live stack; AC5–AC7 were run by Field in their own browser / iPad (see below). |

> Committed as S. After the push, **Work commit** and **CI run** are appended below (uncommitted — they land in H).

Brief check: pass · 2026-12-09 (scan closed, brief unchanged since).

## Gates
| Gate | Command | Exit |
|---|---|---|
| fmt | `terraform -chdir=infra/terraform fmt -check -recursive` | 0 |
| init + validate | `init -backend=false` · `validate` | 0 · 0 |
| shell | `bash -n infra/terraform/scripts/*.sh` | 0 |
No `app/` change → no pnpm gates. `pnpm install` was only needed for the pre-push hook.

## AC check
| AC | Result | Evidence |
|---|---|---|
| 1 | ✓ | `apply.sh apply 080.tfplan` (19 add, 1 replace = `ops` task def, new revision with `DEMO_LOGIN_ENABLED`) → success; `apply.sh plan` → "No changes" (re-run after docs commits too) |
| 2 | ✓ | `http://pos…/login` → `301`; `https://api…/api/health` → `{"status":"ok","db":"up"}`; `https://pos…/login` → `HTTP/2 200`, no `-k` |
| 3 | ✓ | `curl -skI https://<alb_dns_name>/` → `404` |
| 4 | ✓ | Browser pane: demo **owner** → `/pos/tables`, "ว่าง 14" (14 tables); switched to **manager** → in POS (one `403` "ไม่มีสิทธิ์ทำรายการนี้" toast on a resource the manager role lacks — app permission, not infra; not investigated); switched to **staff** → nav loses reports/settings. **No screenshot files saved** (the browser pane returns images, not files). |
| 5 | ✓ (Field) | Signed in with LINE as owner. First attempt failed because the LINE channel was not the new one; fixed in the LINE console by listing both callback URLs on the one channel (local + `https://api.loftbar-pos.com/api/auth/line/callback`) — no secret change, no `apply`, no ECS roll. Reported by Field; not verified by the agent (an agent cannot sign in as Field). |
| 6 | ✓ (Field) | iPad on the POS, a phone scanned the customer QR and placed an order → live update and chime on the iPad. Reported by Field. Earlier failed attempts were test method, not infra: a **staff-entered** order does not chime by design (`isGuestOrder`: only `created_by = NULL`), the web POS asks for no browser-notification permission by design (in-page Web Audio chime + toast), and audio needs one tap first. Agent check: a `wss://api…/staff` connection with a demo-owner cookie and the POS origin connected through the ALB. |
| 7 | ✓ (Field) | Menu editor: JPEG uploaded on an item and shown (Field's screenshot, in chat). Agent check: S3 preflight from `https://pos…` → 200 + `Access-Control-Allow-Origin: https://pos.loftbar-pos.com`; `https://evil.example` → 403. |
| 8 | ✓ | `api` / `web` `runningCount` 1 / 1; both target groups `healthy`; task def ARM64, `DEMO_LOGIN_ENABLED=true`, `FRONTEND_URL=https://pos.loftbar-pos.com`; tasks have public IPs (api `52.221.245.81`, web `3.1.201.181`) and SG `bar-dev-app`; bucket CORS = `[["https://pos.loftbar-pos.com"],["POST","GET"]]` |
| 9 | ✓ | `apply.sh plan-destroy` → "Plan: 0 to add, 0 to change, 66 to destroy" (not applied) |

**Screenshots:** AC4 (demo owner, manager, staff) was exercised in the in-app browser, which returns images and not files; AC5–AC7 are Field's own. None are saved under `.field-kit/proof/BRIEF-080/` — the auditor should rely on Field's chat screenshot for AC7 and ask Field for AC5/AC6 if wanted.

## Run proof
Images: `push-api.sh` + `push-web.sh` at `b53c765` (both `:b53c765` and `:dev`). `DOMAIN_NAME=loftbar-pos.com`. Cost per day for the full stack: **not measured** (no billing data in the session); `docs/infra.md` estimate ~$2.50/day.

## Builder's choices
- Target-group health checks: interval 15 s, healthy 2, unhealthy 3, timeout 5 s — accepted by AWS as-is.
- Fixed TG names `bar-dev-api` / `bar-dev-web`; ACM validation `for_each` over `domain_validation_options` with `allow_overwrite = true`; alias records as one `for_each` over `pos`/`api`.
- `ecs.tf:9` comment reworded; `storage.tf` header comment reworded (CORS now present).
- Extra outputs: `api_target_group_arn`, `web_target_group_arn`, `api_service_name`, `web_service_name`, `pos_url`, `api_url`, `alb_dns_name`.

## Files outside the code map
None.

## Owner approvals
| Commit | Approval |
|---|---|
| `docs(BRIEF-080): Deployment bullet…` (`CLAUDE.md`, `AGENTS.md`) | `Approved-by: Field (session)` — exact text from brief §9 |

## Questions the brief did not answer
None blocking. The first `git push` failed in the pre-push hook until `pnpm install` ran in the worktree (turbo missing); install took ~15 min.

## Pre-handoff review
Self-review (no subagent run): reviewer self · diff is Terraform + shell + docs only; no `core.md` bans apply · findings 0 · fixed 0.

## Not touched / follow-ups
- BullMQ runs inside `api` (no `worker` service) as the brief says.
- The 403 toast for the demo manager is worth a look by the app owner.
