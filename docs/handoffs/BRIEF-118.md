# Handoff — BRIEF-118 QA pass: stock module end to end on a live stack

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 4 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-118-stock-qa-pass` (worktree `.worktrees/BRIEF-118`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `927583a` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48970456764 (green)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Diff scope (brief §5) | `git diff --stat origin/main...HEAD` | 0 | `docs/briefs/BRIEF-118-stock-qa-pass.md` (seed commit) · `docs/handoffs/BRIEF-118.md` · `docs/quality/qa/QA-BRIEF-118-stock.md` — see AC 4 |
| Build gates | — | — | none in brief §5 (nothing compiles a change; no app, test or spec file touched) |

## Acceptance lock
n/a. Sections on: `runproof` only, so there's no `e2e` / `repro` section and no Step 0 lock (execute §3). The QA run is the run proof (brief §7).

## Owner approvals
none

## Pre-handoff review
self-review · skipped, docs-only diff: 0 runtime files changed, so execute §5.7 doesn't apply · 0 Must · 2026-12-12

## Brief check
pass · 2026-12-12 (execute §1b): `check-brief.sh` passed · gaps 1, closed by the brief's own text (no edit). §7 names `.field-kit/qa/` while §4 and the §10 Dry Run fix the folder as `.field-kit/proof/qa/` (gitignored); I used `.field-kit/proof/qa/`. Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/48965078421 (`11ef078`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| How Rum is created (phase 2) | `POST /inventory/items` via API with the brief's exact values | the editor create path was already exercised in D1; §8 allows data changes through the API |
| C-11 no-toggle policy edit | `PUT /policies/<งานพนักงาน>/permissions` without `menu:toggle_availability`, then restore of the saved 14 codes | §8: "through the app or its API"; restore checked (`toggle` index back, ยังมีของ back on the tile) |
| C-14 paging data | 50 `in` adjustments (+1 ml, reason `other`) on a separate long-name B item | keeps Gin / Syrup / Rum numbers intact; the same item serves the C-02 long-name check |
| Findings repro dataset | second DB `bar_qa_118_repro` in this run's own Postgres container, API restarted on it, this run's Redis (56118) flushed | §8 "re-run on a fresh DB, or the minimal steps"; shared services never touched |
| Phase 2 order | C-07 double tap → C-05 → C-07 undo / late undo → C-16 + C-11 → C-10 receive → C-07 claims-reopen → C-06 manual 86 → C-01 archive (last) | each side check runs in a state that doesn't hide another (e.g. receive before the open that settles the claim; manual 86 only after the waiting tickets were accepted, so the auto-void couldn't return stock) |

## Questions the brief did not answer
- **AC 4 vs the seed step:** execute §2.2 commits the brief file into the branch, so `git diff --stat origin/main...HEAD` also lists `docs/briefs/BRIEF-118-stock-qa-pass.md`.
- **C-10 "average cost recomputed":** the brief's exact receive (1 unit, ฿700) has the same unit cost as the opening (1.0000), so a recompute can't be observed. Marked C-10b BLOCKED.
- **C-12 "≤ 200":** two claims exist. Marked C-12b BLOCKED.
- **C-07 "claims reopened":** a claim exists only at stock ≤ 0, and BRIEF-102 P-4 hides เปิดของใหม่ at status `out`. I tested it after the C-10 receive (stock 650) and logged the conflict as F-2.
- **C-11 staff "cart line after a 409":** the socket voids the line live before send (G2 R12, first source), so the staff send-409 path wasn't hit. The guest send-409 path was tested.

## Read beyond the Read list
- `docs/briefs/BRIEF-102-stock-bar-open.md` §9 P-4 / P-7 and AC rows: whether "ขายไป" and no button at `out` were pre-decided (they were).
- `docs/briefs/BRIEF-106-stock-loss-screens.md` §9 P-5 / P-8: detail header value and adjust Toast format, to rule out findings.
- `docs/briefs/BRIEF-108` P-9 and `BRIEF-114` P-6 / P-7: history columns, modal width and copy.
- `ui.md` G2 *Action table* and *Strings*: claim copy.
- `docs/features/stock/design-source/CD-16/project/Screen.dc.html`: board label "B · นับคร่าว ๆ".
- Code, read only:
  - `UnitSelect.tsx` (P-14);
  - `StockClaimModal.tsx` (`w-105`);
  - `order-adjustment.service.ts:141-146`;
  - `stock-deduction.service.ts:193-216`;
  - `stock-loss.query.ts:91-98`;
  - contracts `orders.ts`, `stock.ts`, `visits.ts`;
  - the controllers, for routes;
  - frontend mock e2e specs, for selectors.

## Run proof
The QA run is the run proof (brief §7). Full report: `docs/quality/qa/QA-BRIEF-118-stock.md`.

**Stack:**
- Own containers `bar-qa-118-pg` (`postgres:16-alpine`, host 55118, DB `bar_qa_118`) and `bar-qa-118-redis` (`redis:7-alpine`, host 56118).
- Setup: `pnpm install --frozen-lockfile`, `pnpm --filter @bar/contracts build`, then `migration:run` (25 migrations), `seed:venue`, `seed:menu`.
- `start:dev` on 3181: `curl -s localhost:3181/api/health` → `{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}`.
- Web `next dev -p 3180` with `NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3181/api`.

**Isolation checks (AC 5):**
- `docker ps --filter name=bar-qa-118` → `bar-qa-118-redis 0.0.0.0:56118->6379/tcp`, `bar-qa-118-pg 0.0.0.0:55118->5432/tcp`.
- `select count(*) from venue` on 55118 → `1`.
- `redis-cli dbsize` after the first demo logins → `25`.
- health → db up.
- No command used 5432 / 6379 / 3010 / 3011.

**Commands:**
- Playwright: `NODE_PATH=app/frontend/node_modules node .field-kit/proof/qa/<script>.cjs`. The full script list is in the report's *Run commands*.
- curl: `.field-kit/proof/qa/api.sh <role> <METHOD> <path> [json]`. Every request and raw response line is in `.field-kit/proof/qa/calls.log`.

**Result:** 38 rows: 33 PASS, 3 FAIL (F-1 S2, F-2 S2, F-3 S3), 2 BLOCKED (data). Phase 1 numbers all matched; C-17 ledger Gin 50 / Syrup 760. All three findings reproduced on fresh `bar_qa_118_repro`.

**Teardown:**
- API (PID 32132 tree) and web (PID 14669 tree) stopped by PID; nothing listens on 3180 / 3181.
- `docker rm -f bar-qa-118-pg bar-qa-118-redis`.
- `docker ps --filter name=bar-qa-118` → empty.

Screenshots (untracked, `.field-kit/proof/qa/shots/`, 105 files). The ones the ACs rest on:
- `.field-kit/proof/qa/shots/D14-loss-list.png` — loss list after the count: ฿570.00 with "รวม ยังมีของ ไม่ตรง ฿450.00", ต้องตรวจ 1
- `.field-kit/proof/qa/shots/D12-variance.png` — count variance Gin +270 ml / +฿270.00, Syrup ตรง
- `.field-kit/proof/qa/shots/D8-pos-1024.png` — both tiles หมด + ยังมีของ, manual ยำหมูยอ หมด without a button
- `.field-kit/proof/qa/shots/C02-list-1024.png` — F-1: owner list at 1024 with no names
- `.field-kit/proof/qa/shots/REPRO-F1-owner-390.png` — F-1 repro: 390 overflow
- `.field-kit/proof/qa/shots/REPRO-F2-staff-1280.png` — F-2 / F-3 repro: "-20 ml หมด — รอรับของ (ปิดขายอัตโนมัติอยู่)", no เปิดของใหม่

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `docs/quality/qa/QA-BRIEF-118-stock.md`: every §6 row (D0–D16, C-01–C-17) with ID · steps · expected + source · actual · result · evidence, plus a summary count | n/a (no screen built; the report cites 105 run shots) |
| 2 | ✅ | *Findings* F-1, F-2, F-3: severity, clean-DB repro steps, expected vs actual, evidence paths + API lines, suspected file | `.field-kit/proof/qa/shots/REPRO-F2-staff-1280.png` — F-2 / F-3 repro |
| 3 | ✅ | C-10b and C-12b marked BLOCKED with the data reason; nothing that didn't run is marked PASS | n/a |
| 4 | ✅ (note) | `git diff --stat origin/main...HEAD`: the report, this handoff, and `docs/briefs/BRIEF-118-stock-qa-pass.md` from the execute seed commit. No `app/**`, `infra/**`, `.github/**` or `docs/features/**` file | n/a |
| 5 | ✅ | *Run proof* isolation outputs and teardown → `docker ps --filter name=bar-qa-118` empty. The only flush hit this run's own Redis on 56118 | n/a |

## Disclosures
- **Spec vs reality gaps:**
  - F-2 is a spec conflict, not just a bug: BRIEF-102 P-4 (no เปิดของใหม่ at `out`) vs design L2 / G2 R5 ("ระบบตรวจตอนเปิดขวดใหม่"). Field decides which rule wins.
  - Observation: BRIEF-106 P-5 maps `open → รอตรวจ`, but BRIEF-094 P-6 sends only settled claims, so that label can't appear.
- **Compromises:**
  - The staff POS send-409 path isn't hit (live void preempts it); the guest send-409 path was tested.
  - C-10b and C-12b are BLOCKED (data).
  - `F-names-owner-1024.png` / `F-names-owner-1280.png` were overwritten by the repro run, so they show the repro DB. The main-run 1024 evidence is `C02-list-1024.png` and `D5-list-owner-1024.png`.
- **Callers affected:** none (no code change).
- **Files outside the code map:** `docs/briefs/BRIEF-118-stock-qa-pass.md` — the brief itself, moved into the branch by the execute seed step (§2.2).
- **Out-of-scope defects found:** none logged by me (brief §8); F-1…F-3 are the input for Cowork's `DEFECT-###` files.
- **Living docs updated / env keys / migrations to run:** none.
