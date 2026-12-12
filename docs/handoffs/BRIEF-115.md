# Handoff — BRIEF-115 Event night report screen (events W8)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Sonnet 5.5) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-115-event-report-web` (worktree `.worktrees/BRIEF-115`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `d3247d9` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48957520602 (green)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/frontend lint` | 0 | pass |
| Typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | pass |
| Unit | `pnpm --filter @bar/frontend test` | 0 | 549 passed |
| e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 263 passed |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | pass |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | pass |

All through `run.sh`. Lint, typecheck, unit and e2e on `2877cba`; contracts and backend typecheck on `192480d` (the one later commit touches only a web mock). `origin/main` had no new commit since the seed. No `--no-verify`.

Three earlier full e2e runs on `192480d` failed while other worktrees loaded the machine (load 19–50): 12, then 2, then 1 case, all click-then-navigate or visibility timeouts in stock, purchasing and settings specs this branch does not touch (`stock-items` AC-8 was in all three). The run above passed all 263 after waiting for the load to drop.

## Acceptance lock
Lock commit `02deb52` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48952856089 (green: CI does not run the web e2e). Local red run: 18 of 18 failed on assertions, none already true:
```text
AC 1 — รายงาน button › 18:00: only the ended published events have it, on rows
Error: expect(locator).toHaveCount(expected) failed
Locator:  getByRole('table', { name: 'อีเวนต์' }).getByLabel(/^รายงาน /)
Expected: 1
Received: 0
```
The locked file has not changed since.

## Owner approvals
none

## Pre-handoff review
subagent · haiku (fresh context, reviews.md §5 CODE-1…4) · 1 Must fixed (`2877cba`: the report mock invented 0.00 for a night with no fixture, CORE-02) · 3 Suggest open (FE-03 ×2: `Amount`, `ReportContent` share a file; "−฿0.00" on a zero fee) · 2026-12-12

## Brief check
pass · 2026-12-12 (execute §1b) — gaps found: 3 · closed in session (brief Rev 3): no "+" on the net after the fee · copy for 0 usable weeks · title before the report loads. Gate baseline on `main`: green (CI on `7b7f07d`, run 48951074447).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component / hook split, query key | `[id]/report/_components/` (ReportScreen, ReportHeader, ReportBody, ReportAlerts, ReportTiles, ReportTile, WeeksCard, SummaryCard, ReportRefusal, ReportSkeleton) · `_hooks/useEventReport` · `_lib/report-view` · key `["events","report",id]` | inside `[id]/report/**`, under `["events", …]`; largest component file 34 lines |
| Skeleton shape | 4 tile blocks + 1 card block, `aria-busy="true"` on the container | as bounded |
| Tile grid breakpoint | 2 columns below `md`, 4 from `md` | the 768 px boundary the events list already switches on (`useIsPhone`) |

## Questions the brief did not answer
- A performer fee of 0.00 in the summary: shown "−฿0.00", as the board formula builds that row.
- The mock's answer for a started, published event with no fixture (one created inside the mock, or a seed event after its start on the real clock): a 500, so no takings are invented.
- Board phone frames have no POS rail; the app keeps it, so the content is about 254 px wide at 390. The title wraps there instead of truncating as the board does, so the date stays visible.
- §7 does not list `seed:staff`; `seed:demo-history` refuses without it.

## Read beyond the Read list
- `lib/api/{client,errors}.ts`, `components/ui/LoadError.tsx`, `mocks/events.test.ts` — error and mock-test patterns.
- `reports/_components/StatTile.tsx`, `stock/purchasing/_components/PageHeader.tsx` — the shapes P-2 / P-3 name.
- `app/pos/layout.tsx`, `PosRail.tsx`, `stock/_hooks/useIsPhone.ts`, `globals.css`, HeroUI `button.css` — layout widths and sizes.
- `docs/briefs/BRIEF-099*.md` §7 — the run-proof recipe §7 points to.
- `modules/auth` (`jwt.strategy`, `token.service`) — only to explain a dropped session during the run proof.

## Run proof
Run on `192480d`. Throwaway database `bar_proof_115` (migrations, `seed:venue`, `seed:menu`, `seed:staff`, `seed:demo-history` → 30 days, 613 bills), API `:3011` with demo login, web `:3010` with mocks off; `GET /api/health` 200. Database and throwaway Redis removed afterwards, servers stopped by id.
- Latest Friday the seed covers: 11 Dec. `POST /events` "Proof night" 21:00–02:00, fee 3000.00, then publish (200).
- `GET /events/:id/report`:
```text
{"revenue":"33940.00","baseline":"29712.50","weeksUsed":4,"vsBaselinePercent":"14.2","netAfterPerformer":"1227.50","final":true}
performerFee 3000.00 · vsBaseline 4227.50 · openBills 0 · weeks 4 Dec 24430.00 · 27 Nov 33150.00 · 20 Nov 32780.00 · 13 Nov 28490.00
```
- Browser (demo owner): การจอง › จบแล้ว → รายงาน Proof night → tiles ฿33,940.00 · ฿29,712.50 · +14.2 % (+฿4,227.50) · ฿1,227.50; weeks oldest first. Screenshot `.field-kit/proof/live-AC2-event-report.png`.
- On Redis db 5 of the shared instance the session was dropped twice (401, then the session-expired dialog) while other worktrees' backend tests ran; those suites call `flushdb`, so that is the likely cause (not proven). The walk passed on a throwaway Redis container.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `events-report` AC 1 (4 cases) · `row.test.ts` (started private event) | `.field-kit/proof/AC1-events-report-button-1280.png` · `.field-kit/proof/AC1-events-report-button-390.png` · `.field-kit/proof/AC1-events-running-row.png` |
| 2 | ✅ | `events-report` AC 2–3 · live walk | `.field-kit/proof/AC2-event-report-ended-1280.png` · `.field-kit/proof/live-AC2-event-report.png` |
| 3 | ✅ | `events-report` AC 2–3 · `report-view.test.ts` | `.field-kit/proof/AC3-event-report-weeks-1280.png` |
| 4 | ✅ | `events-report` AC 4 | `.field-kit/proof/AC4-event-report-two-weeks.png` |
| 5 | ✅ | `events-report` AC 5 | `.field-kit/proof/AC5-event-report-no-baseline.png` |
| 6 | ✅ | `events-report` AC 6 · `report-view.test.ts` (0 open bills copy) | `.field-kit/proof/AC6-event-report-not-final.png` |
| 7 | ✅ | `events-report` AC 7 | `.field-kit/proof/AC7-event-report-negative.png` |
| 8 | ✅ | `events-report` AC 8 (6 cases) | `.field-kit/proof/AC8-event-report-draft.png` · `.field-kit/proof/AC8-event-report-cancelled.png` · `.field-kit/proof/AC8-event-report-not-started.png` · `.field-kit/proof/AC8-event-report-not-found.png` · `.field-kit/proof/AC8-event-report-error.png` · `.field-kit/proof/AC8-event-report-skeleton.png` |
| 9 | ✅ | `events-report` AC 9 (no report request) | `.field-kit/proof/AC9-event-report-denied.png` |
| 10 | ✅ | `events-report` AC 10 (2 cases) | `.field-kit/proof/AC10-event-report-390.png` · `.field-kit/proof/AC10-event-report-1024.png` |

## Disclosures
- **Spec vs reality gaps:** AC 1 says "button"; P-1 says Link, so it is a link styled as an icon button.
- **Compromises:** build steps 4 and 5 landed in one commit (`bd960b7`: the screen composes its states). Step 6 needed no change of its own, so it has no commit.
- **Callers affected:** none — no shared service changed. `formatWhen` now builds on `formatDay`; its tests are unchanged and pass.
- **Files outside the code map** (brief §4 / §9):
  - `events/_components/EditButton.tsx` — `size-11`, so the row has the two 44 px icon buttons §4 describes (it was 36 px).
  - `mocks/events.test.ts` — the contract check for the new report fixtures.
- **Out-of-scope defects found:** none logged. The shared POS top bar still overflows at 390 (known since BRIEF-107 / 112).
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` (As-is line, code map row, W8 row). No env keys, no migrations.
