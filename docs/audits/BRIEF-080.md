# Audit — BRIEF-080 AWS edge + services: the POS live at https://pos.loftbar-pos.com (dev stack)

| | |
|---|---|
| **Auditor** | Claude / Cowork (separate tool from the implementer Claude Code; assigned by the brief header) · **Date** 2026-12-10 |
| **Context** | Main checkout on `main` (= `origin/main`); read through git refs (`git diff main...feat/BRIEF-080-aws-edge-services`) + the handoff. Live AWS state taken from the handoff (no AWS access from the audit shell). Brief unchanged since the seed commit `420f739`. |
| **Brief revision** | 1 · **Audited S** `e3dfc51` · **Lock commit** none (no `e2e` / `repro` section) |
| **Flags** | **integration** (hard) → INT-1…INT-5 · SEC-6 added by the brief |
| **Recommendation** | **CHANGES REQUIRED** — one evidence gap (screenshots), no code finding · **round 1 re-audit: PASS** (see end) |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | handoff: `apply 080.tfplan` — 19 add, 1 replace (`ops` task def, new `DEMO_LOGIN_ENABLED` revision); `apply.sh plan` "No changes", re-run after the docs commits |
| A2 | pass | handoff curl results: `http://pos…/login` 301 · `https://api…/api/health` `{"status":"ok","db":"up"}` · `https://pos…/login` `HTTP/2 200` without `-k` · `alb.tf` :80 redirect 301, :443 `ELBSecurityPolicy-TLS13-1-2-2021-06`, cert from `aws_acm_certificate_validation` |
| A3 | pass | handoff: `curl -skI https://<alb_dns_name>/` → 404 · `alb.tf` :443 default `fixed-response` 404 |
| A4 | **fail** → #1 | behaviour reported by the executor (owner → "ว่าง 14", manager, staff) but **no screenshot files** (`ac4-demo-owner.png`, `ac4-demo-staff.png` required by brief §7) |
| A5 | **fail** → #1 | LINE owner sign-in run and reported by Field (callback added to the existing channel); **no `ac5-line-owner.png`** (brief §7) |
| A6 | **fail** → #1 | run by Field with a customer QR order (phone) → live update + chime on the iPad — a stronger path than the brief's two-tab check; agent check: `wss://api…/staff` connected through the ALB with the POS origin. **No `ac6-live-order.png`** (brief §7) |
| A7 | **fail** → #1 | photo upload done by Field (screenshot only in chat); agent check: S3 preflight from `https://pos…` 200 + `Access-Control-Allow-Origin`, `https://evil.example` 403. **No `ac7-menu-photo.png` in the proof folder** (brief §7) |
| A8 | pass | handoff: running 1 / 1, both target groups healthy, ARM64, `DEMO_LOGIN_ENABLED=true`, `FRONTEND_URL=https://pos.loftbar-pos.com`, public IPs, SG `bar-dev-app`, bucket CORS `["https://pos.loftbar-pos.com"]` / `POST, GET` |
| A9 | pass | handoff: `plan-destroy` "0 to add, 0 to change, 66 to destroy" — not applied |
| T1 · T2 | n/a | no Acceptance test plan / lock |
| P1 | pass | protected paths: `infra/terraform/**` (new `dns.tf`, `alb.tf`, `services.tf`, `push-web.sh`, `redeploy.sh`; edits to `ecs.tf` env + comments, `storage.tf` CORS + header comment, `outputs.tf`, `README.md` — all §9) · `CLAUDE.md` / `AGENTS.md` *Deployment* bullet = §9 text exactly, commit `9095c1d` carries `Approved-by: Field (session)` with an *Owner approvals* row |
| P2 | pass | infra + docs only ↔ `runproof` `guard` |
| P3 | pass | no files outside the code map |
| F: INT-1 | pass | waits bounded: `wait_for_steady_state` + circuit breaker with rollback (`services.tf`), `redeploy.sh` `aws ecs wait services-stable` exits non-zero naming the service |
| F: INT-2 | n/a | no new inbound callback code; the LINE OAuth callback path and its `state` check are unchanged app code |
| F: INT-3 | n/a | no vendor error mapping touched |
| F: INT-4 | pass | no new unbounded store: ALB/ECS logs go to the 14-day log group; ECR keep-10 policy applies to `bar-dev-web` |
| F: INT-5 | n/a | no DB transaction code |
| F: SEC-6 (brief-added) | pass | S3 CORS only `https://pos.<domain>` (`storage.tf`), verified by preflight (allowed 200 / other origin 403); app CORS + socket origin stay exactly `FRONTEND_URL` (unchanged code, now `https://pos.loftbar-pos.com`) |
| U1 · U2 | n/a | `ui` off (screenshots belong to the run proof — A4–A7) |
| R1 | pass | no TypeScript; scripts `set -euo pipefail`, no secret printed, failures named (CORE-02) |
| D1 | pass | `docs/infra.md` (services, ALB, DNS/cert, worker-inside-api, redeploy), `infra/terraform/README.md` (push web, redeploy, LINE callback, URLs), *Deployment* bullet |
| D2 | **fail** → #1 | handoff complete except the run-proof screenshots the brief lists; cost/day given as the `infra.md` estimate (not measured — acceptable, billing lags a day) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A4–A7, D2 | brief §7 (*Screenshots: `ac4-demo-owner.png`, `ac4-demo-staff.png`, `ac5-line-owner.png`, `ac6-live-order.png`, `ac7-menu-photo.png`*) | Must fix | `.worktrees/BRIEF-080/.field-kit/proof/BRIEF-080/` (missing) · `docs/handoffs/BRIEF-080.md` *AC check* | Current: no proof folder; AC5–AC7 rest on Field's report in chat, AC4 on images the browser pane did not save. → Updated: the five files exist in the proof folder (AC4 re-captured as files — e.g. a Playwright / headless screenshot against the live site; AC5–AC7 = Field's own phone / iPad / chat screenshots copied in), each listed in the handoff *AC check* with one line on what it shows. No code or infra change. |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | **Demo risk for 14 Dec:** as demo **manager** the POS shows one `403 ไม่มีสิทธิ์ทำรายการนี้` toast (handoff AC4). Not infra — some screen calls an endpoint the manager group lacks. An error toast during the presentation is worth 15 minutes to find (DevTools → which request 403s) and either fix the permission/UI gate or avoid that screen in the demo script | handoff AC4 | fix now (small defect brief) · accept (avoid in demo) |
| 2 | `taste` | AC6 was proven with a guest QR order (phone → iPad chime) instead of the brief's two staff tabs. It covers the WebSocket path through the ALB at least as well; noted so the brief's wording is not read as unmet | handoff AC6 | — |
| 3 | `taste` | Cost per day reported as the documented estimate (~$2.50) — measure from Cost Explorer after a full day if the number goes on a slide | handoff *Run proof* | — |
| 4 | `taste` | First `git push` needed `pnpm install` in the worktree for the pre-push hook (~15 min) — same kit friction as BRIEF-081 #3; infra-only briefs could skip turbo in pre-push | `.githooks/pre-push` | — |

## FIX
- #1 [A4–A7, D2] `.field-kit/proof/BRIEF-080/` holds `ac4-demo-owner.png`, `ac4-demo-staff.png`, `ac5-line-owner.png`, `ac6-live-order.png`, `ac7-menu-photo.png` (AC4 captured from the live site; AC5–AC7 from Field), each named in the handoff *AC check* with what it shows.

## Next
`Next → in Claude Code: fix BRIEF-080 — audit round 1`

## Re-audit — 2026-12-10 · `83dccab` · round 1
**Auditor:** Claude / Cowork (separate tool; same assignment). Scope: finding #1 and the fix commit's diff only (`git diff e3dfc51 83dccab` = `docs/handoffs/BRIEF-080.md` only — no code or infra change; nothing from round 1 re-opened).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | A4–A7, D2 | **fixed** | `.field-kit/proof/BRIEF-080/` holds all five files, each opened: `ac4-demo-owner.png` — POS "โต๊ะ" as **Demo เจ้าของ**, full owner nav, 14 tables (ใช้งาน 1 · ว่าง 13) · `ac4-demo-staff.png` — same page as **Demo พนักงาน**, nav limited to โต๊ะ / ออเดอร์ / ชำระเงิน / เมนู · `ac5-line-owner.png` — iPad browser at `pos.loftbar-pos.com`, signed in as **Field** (LINE), owner nav incl. แขก / รายงาน / ตั้งค่า · `ac6-live-order.png` — iPad orders board with the live toast "ออเดอร์ใหม่ T1" and orders #0001–#0005 from the guest QR · `ac7-menu-photo.png` — menu row "ลีโอ 4 ขวด + ถังน้ำแข็ง" with its uploaded photo, ฿390.00. Handoff *Fix round 1* names each file and its source (AC4 agent-captured via Playwright on the live site; AC5–AC7 Field's own captures). |

Rows A4–A7 and D2 → **pass**. Outside-the-checklist items from round 1 stand as written (owner decisions; #1 the manager 403 toast is still worth checking before 14 Dec).

**Recommendation: PASS** · `Next → in Claude Code: ship BRIEF-080`
