# Handoff — BRIEF-138 QA pass: expenses + P&L end to end on a live stack

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 1 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-138-expenses-pnl-qa-pass` (worktree `.worktrees/BRIEF-138`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `6f163b2` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49113504107 (green on attempt 2). Attempt 1 failed in `@bar/mobile` `src/__tests__/app/tables.test.tsx:99` ("AC-2: loading skeleton, then the grid": the grid had already loaded when the test looked for the skeleton). That's a timing flake: this branch changes only docs, the test passed on `main` `0657a6e`, and the re-run of the failed job passed.

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Diff scope (brief §5) | `git diff --stat origin/main...HEAD` | 0 | `docs/briefs/BRIEF-138-expenses-pnl-qa-pass.md` (seed commit) · `docs/quality/qa/QA-BRIEF-138-expenses-pnl.md` · `docs/handoffs/BRIEF-138.md`. See AC 4 |
| Build gates | — | — | none in brief §5: no app, test or spec file was touched, so nothing compiles a change |

## Acceptance lock
n/a. Sections on: `runproof` only, so there is no `e2e` / `repro` section and no Step 0 lock (execute §3). The QA run is the run proof (brief §7).

## Owner approvals
none

## Pre-handoff review
self-review · skipped, docs-only diff: 0 runtime files changed, so execute §5.7 does not apply · 0 Must · 2026-12-13

## Brief check
pass · 2026-12-13 (execute §1b): `check-brief.sh` passed · gaps 0. The scripts (`migration:run`, `seed:venue`, `seed:menu`, `start:dev`), `PUT /me/pin` and the four finance controllers exist as §6 says. AC 4 note: the seed commit adds the brief file to the diff, as in BRIEF-118 / BRIEF-127. Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49110825085 (`0657a6e`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Order line ids (P3–P5) | `order_item.line_no` via `psql` (`order_item` ⋈ `order_ticket`) | the order response has no `lineNo` field (O-6); `line_no` matched the order sent, 1…7 |
| Role for P1–P6 API calls | Owner | §6 names no role for those rows; Owner holds every permission they need |
| How C-10's ฿500 expense and ฿300 template were made | through the expense and recurring dialogs (not the API) | exercises the category in both pickers before the delete |
| Findings repro dataset | second DB `bar_qa_138_repro` in this run's own Postgres container, API restarted on it, this run's Redis (56138) flushed; minimal data (one ช้างดราฟต์ + one ค่าเปิดขวด) | §8 "fresh DB `bar_qa_138_repro` in the same container, or minimal steps" |
| Result for the items footer (X-01) | SPEC, not FAIL | the code copies the board's text exactly and follows BRIEF-131 O-2; the two decisions conflict (§8 SPEC rule) |
| 390 document width 610 | not a new finding; cited as DEFECT-023 | DEFECT-023 already owns the shell header overflow; F-1 is inside the correctly sized 302 px `<main>` |

## Questions the brief did not answer
- **§6 *Ids* says lines are told apart "by `lineNo` in the order response".** The response carries no `lineNo`. I used `order_item.line_no` (O-6). A future brief can name the column instead.
- **C-03 "months after M empty":** M = ธ.ค. is the last month of 2569, so no month after M exists on the year view. A future month queried by URL returns no recurring and `partial false` (O-1). The screen can't reach it.
- **C-02 hero Δ % against a negative previous** ("-1081.2 %"): no spec covers a negative base. Reported as O-4, not judged.

## Read beyond the Read list
- `docs/quality/qa/QA-BRIEF-127-purchasing.md` and `docs/handoffs/BRIEF-127.md`: report and handoff shape (Read list names the report).
- `docs/defects/DEFECT-023-pos-header-overflows-390.md` (main checkout, untracked, read only): whether the 390 document width is already owned.
- `docs/features/expenses-pnl/design-source/CD-22/project/Screen.dc.html` (grep only): source of the items footer (F-2) and the day hero caption (O-2).
- `docs/briefs/BRIEF-131-finance-pnl-core.md` O-2 / P-3 lines: why charges are in revenue but not in items (F-2).
- `docs/briefs/BRIEF-122-finance-expenses.md` §2 *Out*: whether expense edits should write an audit row (O-7).
- Code, read only:
  - frontend e2e `finance-*.spec.ts`, for selectors;
  - `YearChart.tsx`, `PnlHero.tsx`, `ItemsReport.tsx`, `ItemsTable.tsx`, to name F-1 / F-2's files and check the dashed bar;
  - `pnl.service.ts:87`, for O-1;
  - finance controllers, for the full route list in C-01.

## Run proof
The QA run is the run proof (brief §7). Full report: `docs/quality/qa/QA-BRIEF-138-expenses-pnl.md`.

**Stack:**
- Own containers `bar-qa-138-pg` (`postgres:16-alpine`, host 55138, DB `bar_qa_138`) and `bar-qa-138-redis` (`redis:7-alpine`, host 56138), started with the brief §6 `docker run` lines.
- Env: `export PGHOST=localhost PGPORT=55138 PGUSER=bar PGPASSWORD=bar PGDATABASE=bar_qa_138 REDIS_URL=redis://localhost:56138 PORT=3381 FRONTEND_URL=http://localhost:3380 DEMO_LOGIN_ENABLED=true` (`.field-kit/proof/qa/env.sh`; `QADB` picks the DB).
- Setup: `pnpm install --frozen-lockfile`, `pnpm --filter @bar/contracts build`, then `migration:run` (27 migrations), `seed:venue`, `seed:menu` (`.field-kit/logs/qa-setup.log`).
- `pnpm --filter @bar/backend start:dev` on 3381: `curl -s localhost:3381/api/health` → `{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}`.
- Web: `NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3381/api pnpm --filter @bar/frontend exec next dev -p 3380`.

**Isolation checks (AC 5)**, recorded in `.field-kit/proof/qa/isolation.txt`:
- `docker ps --filter name=bar-qa-138` → `bar-qa-138-redis 0.0.0.0:56138->6379/tcp`, `bar-qa-138-pg 0.0.0.0:55138->5432/tcp`.
- `docker exec bar-qa-138-pg psql -U bar -d bar_qa_138 -c 'select count(*) from expense_category'` → `7`.
- `docker exec bar-qa-138-redis redis-cli dbsize` after P3 → `49`.
- health → `{"status":"ok","db":"up"}` (above).
- Browser network log (`net-hosts.log`, every request of every Playwright page): `1997 localhost:3380`, `694 localhost:3381`. No request to `:3011`.
- No command used 5432 / 6379 / 3010 / 3011. The only `flushdb` hit 56138. The shared `infra-postgres-1` / `infra-redis-1` were still "Up 44 hours" at teardown.

**Commands:**
- Playwright: `NODE_PATH=app/frontend/node_modules node .field-kit/proof/qa/<script>.cjs`. The script list is in the report's *Run commands*.
- curl: `.field-kit/proof/qa/api.sh <role> <METHOD> <path> [json]`. psql: `.field-kit/proof/qa/psql.sh "<sql>"`.
- Every request and raw response line is in `.field-kit/proof/qa/calls.log`; Playwright writes are echoed in each script's output (`net …` lines).

**Result:** 28 rows: 26 PASS, 1 FAIL (F-1 S3), 1 SPEC (F-2 S3), 0 BLOCKED. Every §6 number matched (P1–P12, C-14 ledger 200.00 / loss 100.00). Both findings reproduced on fresh `bar_qa_138_repro`.

**Teardown:**
- API (`start:dev` tree, then the repro run's tree) and web (`next dev` tree) stopped by PID; nothing listens on 3380 / 3381.
- `docker rm -f bar-qa-138-pg bar-qa-138-redis`.
- `docker ps --filter name=bar-qa-138` → empty.

Screenshots (untracked, `.field-kit/proof/qa/shots/`). The ones the ACs rest on:
- `.field-kit/proof/qa/shots/C02-pnl-month-1280.png` — P&L month: hero −฿28,230 vs พ.ย. 1–13, cards, statement, buckets, loss
- `.field-kit/proof/qa/shots/C03-pnl-year-1280.png` — year: 12 months, ธ.ค. dashed
- `.field-kit/proof/qa/shots/C05-items-1280.png` — กำไรต่อเมนู with the P12 rows
- `.field-kit/proof/qa/shots/C08-wrong-pin.png` — "PIN ไม่ถูกต้อง — ลองอีกครั้ง"
- `.field-kit/proof/qa/shots/C10-delete-confirm.png` — ลบหมวด ทดสอบQA lists the expense and the template
- `.field-kit/proof/qa/shots/REPRO-items-390.png` — F-1 repro: no menu name at 390
- `.field-kit/proof/qa/shots/REPRO-items-1280.png` — F-2 repro: footer claims equality, items ฿120.00
- `.field-kit/proof/qa/shots/REPRO-pnl-1280.png` — F-2 repro: P&L revenue ฿420

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `docs/quality/qa/QA-BRIEF-138-expenses-pnl.md`: every §6 row (P0–P12, C-01–C-14) plus X-01, each with ID · steps · expected + source · actual · result · evidence, plus a summary count, in the QA-127 shape | n/a (no screen built; the report cites the run shots) |
| 2 | ✅ | *Findings* F-1, F-2: severity, clean-DB repro steps, expected vs actual, evidence (shots + raw API lines), suspected file | `.field-kit/proof/qa/shots/REPRO-items-390.png` — F-1 repro |
| 3 | ✅ | no case was blocked; nothing that did not run is marked PASS | n/a |
| 4 | ✅ (note) | `git diff --stat origin/main...HEAD`: the report, this handoff, and `docs/briefs/BRIEF-138-expenses-pnl-qa-pass.md` from the execute seed commit. No `app/**`, `infra/**`, `.github/**` or `docs/features/**` file | n/a |
| 5 | ✅ | *Run proof* isolation outputs, the `:3011`-free network log and teardown → `docker ps --filter name=bar-qa-138` empty. The only flush hit this run's own Redis on 56138 | n/a |

## Disclosures
- **Spec vs reality gaps:**
  - F-2 is a spec conflict: the board's items footer "รวมทุกเมนู = รายได้และต้นทุนขายในหน้า P&L ช่วงเดียวกัน" vs BRIEF-131 O-2 (charges in revenue, not in items). Field decides.
  - O-2: the day hero caption (board copy) leaves สูญหาย out of the gross-profit formula.
  - O-3: "ต้นทุนขาย" labels both the card (cost sold) and the statement group (cost sold + comps + waste + loss).
  - O-4: mixed minus glyphs; Δ % against a negative base is unspecified.
- **Compromises:** none. Every case ran. The 390 checks used a plain 390 × 844 viewport, not phone emulation.
- **Callers affected:** none (no code change).
- **Files outside the code map:** `docs/briefs/BRIEF-138-expenses-pnl-qa-pass.md` — the brief itself, moved into the branch by the execute seed step (§2.2).
- **Out-of-scope defects found:** none logged by me (brief §8); F-1 and F-2 are the input for Cowork's `DEFECT-###` files.
- **Living docs updated / env keys / migrations to run:** none.
