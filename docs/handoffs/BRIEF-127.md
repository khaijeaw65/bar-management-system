# Handoff — BRIEF-127 QA pass: purchasing module end to end on a live stack

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-127-purchasing-qa-pass` (worktree `.worktrees/BRIEF-127`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `e09ce90` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48976996031 (green)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Diff scope (brief §5) | `git diff --stat origin/main...HEAD` | 0 | `docs/briefs/BRIEF-127-purchasing-qa-pass.md` (seed commit) · `docs/quality/qa/QA-BRIEF-127-purchasing.md` · `docs/handoffs/BRIEF-127.md`. See AC 4 |
| Build gates | — | — | none in brief §5: nothing compiles a change, and no app, test or spec file was touched |

## Acceptance lock
n/a. Sections on: `runproof` only, so there's no `e2e` / `repro` section and no Step 0 lock (execute §3). The QA run is the run proof (brief §7).

## Owner approvals
none

## Pre-handoff review
self-review · skipped, docs-only diff: 0 runtime files changed, so execute §5.7 doesn't apply · 0 Must · 2026-12-12

## Brief check
pass · 2026-12-12 (execute §1b): `check-brief.sh` passed · gaps 0. One AC 4 note, handled by the brief's own text: the seed commit adds the brief file to the diff, as in BRIEF-118. Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/48972252067 (`cef6892`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| How Rum, ร้านทดสอบ and Lime are created (phase 2) | `POST /inventory/items` and `POST /purchasing/suppliers` via the API, with the brief's values | the editor and drawer create paths were already exercised in P0 / P2; §8 allows data changes through the API |
| Restock request for the category C check (C-11) | second `psql` insert, on Lime (C), same form as P1 | no creating screen exists (brief §6); throwaway DB |
| Manual 86 control for C-14 | `POST /menu/items/<สิงห์ดราฟต์>/mark-unavailable` before P8 | C-14 needs "a manual 86 on another item"; the brief names no item |
| `PO_NOT_OPEN` screens (C-04, C-05 PG1) | stale editor and receive pages opened on PO-0002 before the C-16 API receive, then submitted | reaches both screens without new data, inside the C-16 step that the brief already runs |
| P9 viewport | a plain 390 × 844 viewport, after the first try under phone emulation (`isMobile`) hit the F-2 tap artefact | P9's numbers don't depend on the device; the emulation result is reported under F-2 |
| P14 midpoint | replayed on `bar_qa_127_repro` (Soda only, same numbers) | the live run read Soda only after both cancels; §8 allows a clean-DB replay |
| Findings repro dataset | second DB `bar_qa_127_repro` in this run's own Postgres container, API restarted on it, this run's Redis (56127) flushed | §8 "fresh DB `bar_qa_127_repro` in the same container" |

## Questions the brief did not answer
- **C-04 "share button only where `navigator.share` exists":** headless Chromium has no `navigator.share`, so only the "absent" half ran. The "present" half is C-04b BLOCKED (env). Stubbing `navigator.share` in the page would have tested it, but that would no longer be the plain build.
- **C-07 photo:** the dev bucket's CORS refuses `http://localhost:3270` (and 3010), so C-07a is BLOCKED (env), as §6 says. Field may want the bucket's CORS to list the dev origins before the next photo QA.
- **C-13 at 390:** the brief lists the stock-list overflow as known (DEFECT-019/020/021). The purchasing pages overflow too, from the shell header that DEFECT-019 mentions in passing. Nothing owns that cause, so I reported it as F-2 rather than "known".

## Read beyond the Read list
- `docs/briefs/BRIEF-091-purchasing-suppliers-po.md` §9 (message line 1): the source of F-1's template.
- `docs/features/purchasing/design-source/CD-18/project/Screen.dc.html:379, :470`: the board's contact value and message, for F-1.
- `docs/briefs/BRIEF-108-*.md` §9 P-9: history labels, to rule out a finding for O-2.
- DEFECT-019 (read from the BRIEF-126 worktree, read only): whether the 390 header overflow is already owned.
- Code, read only:
  - `po-message.ts`;
  - the purchasing controllers, for routes;
  - `menu-availability.controller.ts`;
  - contracts `schemas/stock.ts`;
  - the stock editor, supplier drawer and photo components, for labels;
  - `PosTopBar.tsx` / `ThemeToggle.tsx`, to name F-2's file;
  - frontend e2e specs, for selectors.

## Run proof
The QA run is the run proof (brief §7). Full report: `docs/quality/qa/QA-BRIEF-127-purchasing.md`.

**Stack:**
- Own containers `bar-qa-127-pg` (`postgres:16-alpine`, host 55127, DB `bar_qa_127`) and `bar-qa-127-redis` (`redis:7-alpine`, host 56127).
- Env: `export PGHOST=localhost PGPORT=55127 PGDATABASE=bar_qa_127 REDIS_URL=redis://localhost:56127 PORT=3271 FRONTEND_URL=http://localhost:3270 DEMO_LOGIN_ENABLED=true` (`.field-kit/proof/qa/env.sh`).
- Setup: `pnpm install --frozen-lockfile`, `pnpm --filter @bar/contracts build`, then `migration:run` (25 migrations), `seed:venue`, `seed:menu` (`.field-kit/logs/qa-setup.log`).
- `start:dev` on 3271: `curl -s localhost:3271/api/health` → `{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}`.
- Web `next dev -p 3270` with `NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3271/api`.

**Isolation checks (AC 5)**, recorded before P0 in `.field-kit/proof/qa/isolation.txt`:
- `docker ps --filter name=bar-qa-127` → `bar-qa-127-redis 0.0.0.0:56127->6379/tcp`, `bar-qa-127-pg 0.0.0.0:55127->5432/tcp`.
- `docker exec bar-qa-127-pg psql -U bar -d bar_qa_127 -c 'select count(*) from venue'` → `1`.
- `docker exec bar-qa-127-redis redis-cli dbsize` after the first demo logins → `27`.
- health → db up.
- No command used 5432 / 6379 / 3010 / 3011. The only `flushdb` hit 56127. The shared `infra-postgres-1` / `infra-redis-1` were still running at teardown.

**S3 keys (dev bucket `bar-app-dev`, outside the isolation):** one presigned key issued, `tmp/0ec317eb-00e7-426e-9c16-87edbc1345d1.png`. The browser POST was refused by CORS (preflight 403), so no object was written and no `receipts/<id>/…` key exists.

**Commands:**
- Playwright: `NODE_PATH=app/frontend/node_modules node .field-kit/proof/qa/<script>.cjs`. The script list is in the report's *Run commands*.
- curl: `.field-kit/proof/qa/api.sh <role> <METHOD> <path> [json] [curl args]`. psql: `.field-kit/proof/qa/psql.sh "<sql>"`.
- Every request and raw response line is in `.field-kit/proof/qa/calls.log`; browser write requests are in `p*-net.json`.

**Result:** 36 rows: 32 PASS, 2 FAIL (F-1 S3, F-2 S3), 2 BLOCKED (env: C-04b, C-07a). Every phase 1 number matched; C-17 ledger Gin 9,100 / Jim Beam 4,200 / Soda 24. Both findings and the P14 midpoint reproduced on fresh `bar_qa_127_repro`.

**Teardown:**
- API (PID 54081 tree, then the repro run's 63927 tree) and web (PID 54082 tree) stopped by PID; nothing listens on 3270 / 3271.
- `docker rm -f bar-qa-127-pg bar-qa-127-redis`.
- `docker ps --filter name=bar-qa-127` → empty.

Screenshots (untracked, `.field-kit/proof/qa/shots/`, 89 files). The ones the ACs rest on:
- `.field-kit/proof/qa/shots/P8-receive-filled.png` — receive PO-0001: "ขาด 1 ลัง", "+฿240.00 จากราคาที่สั่ง", photo fallback
- `.field-kit/proof/qa/shots/P8-receipts-highlight.png` — lands on receipts with the PO-0001 row highlighted, ค้างจ่าย ครบกำหนด 11 ม.ค.
- `.field-kit/proof/qa/shots/P13-blocked.png` — "ยกเลิกใบรับ PO-0002 ไม่ได้" with the API message
- `.field-kit/proof/qa/shots/P14-after-both.png` — both cancelled rows kept with ยกเลิก
- `.field-kit/proof/qa/shots/P5-created-toast.png` — "สร้างร่างใบสั่งซื้อ 2 ใบ · PO-0001 เจริญผล ลิคเคอร์ · PO-0002 ช้างทอง ดิสทริบิวชั่น"
- `.field-kit/proof/qa/shots/REPRO-F2-receive-390-desktop.png` — F-2 repro: 610 px page at 390

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `docs/quality/qa/QA-BRIEF-127-purchasing.md`: every §6 row (P0–P15, C-01–C-17) with ID · steps · expected + source · actual · result · evidence, plus a summary count, in the QA-118 shape | n/a (no screen built; the report cites 89 run shots) |
| 2 | ✅ | *Findings* F-1, F-2: severity, clean-DB repro steps, expected vs actual, evidence (shots + raw API lines), suspected file | `.field-kit/proof/qa/shots/REPRO-F2-receive-390-desktop.png` — F-2 repro |
| 3 | ✅ | C-04b and C-07a marked BLOCKED (env) with the reason; nothing that didn't run is marked PASS (the P14 midpoint is marked as replayed) | n/a |
| 4 | ✅ (note) | `git diff --stat origin/main...HEAD`: the report, this handoff, and `docs/briefs/BRIEF-127-purchasing-qa-pass.md` from the execute seed commit. No `app/**`, `infra/**`, `.github/**` or `docs/features/**` file | n/a |
| 5 | ✅ | *Run proof* isolation outputs and teardown → `docker ps --filter name=bar-qa-127` empty. The only flush hit this run's own Redis on 56127 | n/a |

## Disclosures
- **Spec vs reality gaps:**
  - F-1 is a spec conflict: BRIEF-091's template `สวัสดีครับ คุณ{contactName}` vs the board's contact "คุณเอ็ม" with message "สวัสดีครับ คุณเอ็ม". Field decides.
  - O-1: supplier list order follows the API (code point) per BRIEF-107 P-3, while reorder uses Thai order.
  - O-2: BRIEF-108 has no history label for `receipt_cancel`.
- **Compromises:**
  - C-04b and C-07a are BLOCKED (env).
  - The P14 midpoint was replayed on the repro DB, not read live.
  - Under phone emulation Playwright couldn't tap the receive save button. Reported under F-2 as a likely artefact, not a bug; no real device was tested.
- **Callers affected:** none (no code change).
- **Files outside the code map:** `docs/briefs/BRIEF-127-purchasing-qa-pass.md` — the brief itself, moved into the branch by the execute seed step (§2.2).
- **Out-of-scope defects found:** none logged by me (brief §8); F-1 and F-2 are the input for Cowork's `DEFECT-###` files.
- **Living docs updated / env keys / migrations to run:** none.
