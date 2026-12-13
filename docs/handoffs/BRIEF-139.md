# Handoff — BRIEF-139 QA pass: events + bookings end to end on a live stack

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 2a · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-139-events-qa-pass` (worktree `.claude/worktrees/brief-139-ce0458`; the run itself used `.worktrees/BRIEF-139` — see *Builder's choices*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `42cfa01` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49119253371 (green)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Diff scope (brief §5) | `git diff --stat origin/main...HEAD` | 0 | `docs/briefs/BRIEF-139-events-qa-pass.md` (seed commit) · `docs/quality/qa/QA-BRIEF-139-events.md` · `docs/handoffs/BRIEF-139.md`. See AC 4 |
| Build gates | — | — | none in brief §5: no app, test or spec file was touched, so nothing compiles a change |

## Acceptance lock
n/a. Sections on: `runproof` only, so there is no `e2e` / `repro` section and no Step 0 lock (execute §3). The QA run is the run proof (brief §7).

## Owner approvals
none (no `Approved-by:` commit). The brief's Rev 2a time change was Field's own edit, recorded in the brief changelog.

## Pre-handoff review
self-review · skipped, docs-only diff: 0 runtime files changed, so execute §5.7 does not apply · 0 Must · 2026-12-13

## Brief check
pass · 2026-12-13 (execute §1b): `check-brief.sh` passed; every *Depends on* merged (`cd4f304` is an ancestor of `origin/main`); every Read-list brief exists; ports 55139 / 56139 / 3390 / 3391 free. **Gaps 1, closed by Field (Rev 2a):** §6 *Dates* said "Run between 12:00 and 20:30" but the run was starting at 20:23. Field made every time relative to the run (S / Q / P anchors, event end 05:30 next day, window 12:00–01:00) — brief changelog row "2a · Field, in session, 20:23". AC 4 note: the seed commit adds the brief file to the diff, as in BRIEF-118 / 127 / 138. Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49114065646 (`4477826`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Browser tooling | one persistent Playwright Chromium (`driver.mjs`) taking JS snippets over 127.0.0.1:39139, contexts per role (demo login by `context.request`) and per size | keeps each screen's state between steps and saves shots straight to `.field-kit/proof/qa/shots/` (§4 "throwaway Playwright / curl scripts") |
| `NEXT_PUBLIC_SCAN_BASE_URL=http://localhost:3390` on the web | added to the §6 web command | the copied `.env.local` would point QR links elsewhere; the shell value keeps the guest flow on this run's web (AC 5) |
| C-08 AC 4 / 6 / 10 and C-14 checkout sizes | run in phase 2 on two fresh deposit tables (two C-13 requests confirmed to T5 / T6 by API, deposit 200 each recorded cash, arrived, ordered) with no payment made | P12 / P13 had already paid T1 and C2, so the short-cash, empty-note and guest checks needed another deposit table; doing it after phase 1's numbers were recorded keeps them untouched (§6 *Order of work*) |
| C-15 | split: C-15a PASS, C-15b SPEC | the P&L value matches; only the brief's JSON path is wrong (§8 SPEC rule) |
| Findings repro dataset | second DB `bar_qa_139_repro` in this run's container, API restarted on it, no Redis flush | §8 "fresh DB `bar_qa_139_repro` in the same container" |
| Worktree | ran in `.worktrees/BRIEF-139` (seeded there per execute §2); for the report and handoff commits the branch moved to this session's app worktree `.claude/worktrees/brief-139-ce0458` (`.worktrees/BRIEF-139` detached, proof folder copied) | the desktop app's write guard refuses file edits outside the session's own worktree; same branch and history, no rewrite |

## Questions the brief did not answer
- **C-08 needs a deposit table that is still open** for BRIEF-137 AC 4 (short cash), AC 6 (empty refund note) and AC 10 (guest sheet), but P12 / P13 settle both deposit tables first. I added two deposit tables in phase 2 (*Builder's choices*). A future brief can schedule those checks before P12 / P13.
- **API cookies expire mid-run** (≈ 15 min access token): curl jars had to log in again before C-08's setup calls (`401 UNAUTHORIZED` in `calls.log`). Browser contexts refresh by themselves. Not a defect; worth a line in the next QA brief.
- **`POST …/deposit/record` with `"note": null`** → `400 "expected string, received null"`; the screen sends a string. Setup-only, noted for scripts.

## Read beyond the Read list
- `docs/handoffs/BRIEF-138.md` (from `origin/main`): handoff shape.
- `docs/briefs/BRIEF-137-pos-checkout-deposit.md` AC table (§3): the exact AC 2 / 4 / 5 / 6 / 10 copy C-08 names.
- `docs/briefs/BRIEF-116-pos-bookings.md` P-4 / P-5 / P-7 and `docs/briefs/BRIEF-112-venue-page-settings.md` P-7: to judge O-1, O-3, O-4 as by design.
- `docs/features/expenses-pnl/design.md` slice table (F①–F③) and requirements R1: O-7 (performer fee not in P&L yet).
- `app/packages/contracts/src/schemas/reservations.ts` (`ReservationRequestWriteSchema`) and `events.ts` (`VenueProfileWriteSchema`): request bodies and C-03 messages.
- Code, read only: events controllers (route + permission list for C-01); `reservation-payment.service.ts:80` (O-8); frontend `app/pos/tables/[visitId]/order/catalog.ts`, `_components/MenuResults.tsx` (F-1); `lib/reservations/form.ts`, `components/reservations/dialog/TableChips.tsx` (O-4).

## Run proof
The QA run is the run proof (brief §7). Full report: `docs/quality/qa/QA-BRIEF-139-events.md`.

**Stack:**
- Own containers `bar-qa-139-pg` (`postgres:16-alpine`, host 55139, DB `bar_qa_139`) and `bar-qa-139-redis` (`redis:7-alpine`, host 56139), started with the brief §6 `docker run` lines.
- Env: `export PGHOST=localhost PGPORT=55139 PGUSER=bar PGPASSWORD=bar PGDATABASE=bar_qa_139 REDIS_URL=redis://localhost:56139 PORT=3391 FRONTEND_URL=http://localhost:3390 DEMO_LOGIN_ENABLED=true TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA EASYSLIP_API_KEY=` (`.field-kit/proof/qa/env.sh`).
- Setup (each through `scripts/field-kit/run.sh`): `pnpm install --frozen-lockfile` (exit 0), `pnpm --filter @bar/contracts build` (0), `migration:run` (0, 28 migrations), `seed:venue` (0), `seed:menu` (0, "menu seeded").
- `pnpm --filter @bar/backend start:dev` on 3391: `curl -s 'localhost:3391/api/health'` → `{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}`.
- Web: `NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3391/api NEXT_PUBLIC_SCAN_BASE_URL=http://localhost:3390 pnpm --filter @bar/frontend exec next dev -p 3390`.
- Anchors: S = 20:00, Q = 21:00 (P3 at 20:29:39), P = 21:00 (C-13 at 20:44, R-E at 20:56:45).

**Isolation checks (AC 5)**, recorded in `.field-kit/proof/qa/isolation.txt`:
- `docker ps --filter name=bar-qa-139` → `bar-qa-139-redis … 0.0.0.0:56139->6379/tcp`, `bar-qa-139-pg … 0.0.0.0:55139->5432/tcp`.
- `docker exec bar-qa-139-pg psql -U bar -d bar_qa_139 -c 'select count(*) from event_category'` → `4`.
- After P3, `docker exec bar-qa-139-redis redis-cli --scan --pattern 'public:*'` → `public:post:ip:198.51.100.10`, three `public:post:phone:<hash>`, `public:get:ip:::1`.
- health → `{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}`.
- `lsof` on the API process: TCP only to `:55139` (Postgres) and `:56139` (Redis); the same after the repro restart.
- Browser network log (`.field-kit/proof/qa/net.log`, every request of every page): `104 localhost:3390`, `1048 localhost:3391`; no request to `:3010`, `:3011`, `:3380` or `:3381`.
- No command used 5432, 6379, 3010, 3011, 3380, 3381, 55138 or 56138; nothing flushed or dropped. Shared `infra-postgres-1` / `infra-redis-1` "Up 45 hours" at teardown.

**Commands:**
- curl: `.field-kit/proof/qa/api.sh <role|public> <METHOD> <path> [json] [curl args]`, one jar per role; every request and raw response line in `.field-kit/proof/qa/calls.log` (109 calls). psql: `.field-kit/proof/qa/q.sh "<sql>"`.
- Playwright: `node .field-kit/proof/qa/driver.mjs`, snippets via `.field-kit/proof/qa/pw '<js>'` (`c14.js`, `c14b.js` for sizes).

**Result:** 33 rows: 31 PASS, 1 FAIL (F-1 S3), 1 SPEC (S-1), 0 BLOCKED. Every §6 number matched (bills 320 / 440 / 120, refund 80, change 60, report 880 / 1500 / 8 skipped weeks / `openBills 3`, payments today and P&L 880). F-1 reproduced on fresh `bar_qa_139_repro`. Run time ≈ 36 min, inside the 4 h box.

**Teardown:**
- API (`start:dev` tree, then the repro tree), web (`next dev` tree) and the Playwright driver stopped by their task ids; nothing listens on 3390 / 3391 / 39139.
- `docker rm -f bar-qa-139-pg bar-qa-139-redis`.
- `docker ps --filter name=bar-qa-139` → empty.

Screenshots (untracked, `.field-kit/proof/qa/shots/`, 104 files). The ones the ACs rest on:
- `.field-kit/proof/qa/shots/P12-checkout-T1-filled.png` — T1 checkout: หักมัดจำ −฿400.00, คืนลูกค้า ฿80.00, refund panel
- `.field-kit/proof/qa/shots/P13-checkout-C2-change.png` — C2: หักมัดจำ −฿200.00, ชำระเพิ่ม ฿240.00, เงินทอน ฿60.00
- `.field-kit/proof/qa/shots/C16-report-1280.png` — event report: ฿880.00, alerts, 8 skipped weeks
- `.field-kit/proof/qa/shots/C05-soon-badge-2.png` — "อีก 5 นาที" on คุณซี at 20:56
- `.field-kit/proof/qa/shots/C10-cancel-dialog.png` — ยกเลิกเหมาร้าน dialog copy
- `.field-kit/proof/qa/shots/C11-forfeited.png` — fee forfeited, chip gone
- `.field-kit/proof/qa/shots/C14-checkout-refund-390.png` — checkout inside 390
- `.field-kit/proof/qa/shots/REPRO-F1-charge-tab.png` — F-1 repro: empty "ค่าบริการ" tab

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `docs/quality/qa/QA-BRIEF-139-events.md`: every §6 row (P0–P14, C-01–C-16) plus X-01, each with ID · steps · expected + source · actual · result · evidence, plus a summary count, in the QA-127 shape | n/a (no screen built; the report cites the run shots) |
| 2 | ✅ | *Findings* F-1: severity, clean-DB repro steps, expected vs actual, evidence (shots), suspected file; S-1 recorded as SPEC with the raw response | `.field-kit/proof/qa/shots/REPRO-F1-charge-tab.png` — F-1 repro |
| 3 | ✅ | no case was blocked; nothing that did not run is marked PASS | n/a |
| 4 | ✅ (note) | `git diff --stat origin/main...HEAD`: the report, this handoff, and `docs/briefs/BRIEF-139-events-qa-pass.md` from the execute seed commit. No `app/**`, `infra/**`, `.github/**` or `docs/features/**` file | n/a |
| 5 | ✅ | *Run proof* isolation outputs, the `lsof` ports, the `:3011` / `:3381`-free network log and teardown → `docker ps --filter name=bar-qa-139` empty; shared containers untouched | n/a |

## Disclosures
- **Spec vs reality gaps:**
  - S-1: `GET /api/pnl` puts the day under `data.current`; the brief read `data.revenue`.
  - O-7: the event editor says the performer fee counts as an expense, but expenses-pnl F③ (performer fee and forfeited fee into P&L) is not built, so P&L shows neither.
  - O-9: four brief wordings differ from the screens (button labels, decline body, weekday in the alert). None is a defect.
- **Compromises:** C-08's AC 4 / 6 / 10 and C-14's checkout sizes ran on two extra deposit tables added in phase 2 (*Questions*). The 390 checks used a plain 390 × 844 viewport for the POS and a 390 × 844 context for the guest.
- **Callers affected:** none (no code change).
- **Files outside the code map:** `docs/briefs/BRIEF-139-events-qa-pass.md` — the brief itself, moved into the branch by the execute seed step (§2.2).
- **Out-of-scope defects found:** none logged by me (brief §8); F-1 is the input for Cowork's `DEFECT-###` file.
- **Living docs updated / env keys / migrations to run:** none.
