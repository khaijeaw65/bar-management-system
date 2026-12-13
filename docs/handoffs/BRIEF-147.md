# Handoff — BRIEF-147 POS door fallback and ticket report

| | |
|---|---|
| **Implementer** | kj (Claude Code, Sonnet 5.5) · **Brief revision** 4 · **Date** 2026-12-14 |
| **Branch** | `feat/BRIEF-147-ticketing-pos-door-report` (worktree `.claude/worktrees/brief-147-b510d8`, made by the app — not `.worktrees/BRIEF-147`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `14fcb90` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49158356175 (green on `lock` and `checks`; backend and web e2e **skipped** by `SKIP_E2E`, see *Gates*)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Frontend lint | `pnpm --filter @bar/frontend lint` | 0 | 0 errors, 1 warning in `useStockClaim.ts` (not touched) |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Frontend unit | `pnpm --filter @bar/frontend test` | 0 | 156 files, 847 passed |
| e2e (brief §5, six specs) | `pnpm --filter @bar/frontend test:e2e e2e/ticket-door.spec.ts e2e/ticket-report.spec.ts e2e/bookings.spec.ts e2e/events-cms.spec.ts e2e/events-report.spec.ts e2e/pos-permissions.spec.ts` | 0 | 91 passed |
| e2e, widened (CI skips e2e) | `… test:e2e` + 25 specs (below) | 0 | 369 passed |
| Bans · lock | `scripts/field-kit/check-bans.sh` · `check-lock.sh` | 0 | pass · locked at `6347ad2` |

All through `scripts/field-kit/run.sh` (logs in `.field-kit/logs/`, untracked). No `--no-verify`. The widened run was on `edce04e`; the two commits after it change one test title and one type import, and lint, typecheck, unit and the six specs were re-run on them.

**CI does not run e2e right now.** The repo variable `SKIP_E2E=TRUE` is set (`ci.yml:80-84`, "TEMP until 2026-12-14"), so brief §5's "CI: the full suite" is **not met** for e2e: the full web suite has not run on this branch anywhere. To narrow the gap, as BRIEF-145 did, the widened row ran every web spec that uses the mock staff role, visits reservations or staff / group / policy settings, or covers events and tickets: `booking-warnings`, `bookings`, `events-categories`, `events-cms`, `events-report`, `events-ticket-settings`, `order-entry-stock`, `payments-booking`, `pos-permissions`, `pos-void-comp`, `purchasing-orders`, `purchasing-reorder`, `requests`, `settings-groups-policies`, `settings-staff`, `shift-close`, `shift-history`, `stock-items`, `stock-list-fixes`, `stock-loss`, `stock-open`, `stock-overrides`, `ticket-door`, `ticket-report`, `venue-page`.

## Acceptance lock
Lock commit `6347ad2` (pushed right after Step 0, trailer `Approved-by: Field (e2e-change)` for the P-11 edits) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49155064787 (green, but e2e skipped by `SKIP_E2E`, so CI did not run the red specs). Red evidence is the local run before the lock (`.field-kit/logs/e2e-red.log`): 24 failed — all 21 new cases and the 3 edited tab lines — 43 passed.
```text
events-cms.spec.ts:181      toHaveCount — tablist "การจอง" tabs: Expected 3, Received 2
ticket-door.spec.ts         toHaveText — heading level 1: Expected "ตรวจตั๋วที่ประตู (สำรอง)", Received "404"
ticket-report.spec.ts       toHaveCount — getByLabel(/^รายงานตั๋ว /): Expected 1, Received 0
```
One case ("click opens the report") first failed as a click timeout; an assertion was added before the lock and it was re-run red on `toBeVisible` (`e2e-red-ac8.log`). No case was already true.

Names used (never guessed): check-in body and result → `app/packages/contracts/src/schemas/tickets.ts:86,93` · used / wrong-event data → `:104,111` · search row, door summary, report → `:123,140,154` · `ticket:check_in` → `contracts/src/schemas/permissions.ts:35` · routes → `ticket-door.controller.ts:59,75,86,96` · door event id → `mocks/public-site.ts:42,91` · report event id → `mocks/events.ts:17,51` · role key `pos-mock-role` → `mocks/permissions.ts:51`.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `6347ad2` | P-11 (brief §9, Field in session): `bookings.spec.ts` two tab lists and one test title, `events-cms.spec.ts` tab count and list | 2026-12-14 |
| `Approved-by: Field (e2e-change)` | `e4b71bb` | P-11, the second test title it names (`bookings.spec.ts:137`, "one" → "two sub-tabs"), missed at Step 0; title only. Approval is P-11's own wording, not a new ask | 2026-12-14 |

## Pre-handoff review
`subagent · opus (builder: sonnet) · 1 Must fixed · 1 Suggest open · 2026-12-14` — CODE-1…4. Must: the P-11 staff test title at `bookings.spec.ts:137` had not been renamed (`e4b71bb`). Suggest fixed: the `Tile` type now comes from `ReportTile`, inside the Builder's-choice bound. Suggest open: a failed search shows its text but no retry button (P-6 asks for the text only; typing again retries).

## Brief check
`pass · 2026-12-14` (execute §1b) — gaps found: 3 (run proof `pkill`; picker loading / failure; what a change of event clears) · sent back to the planner, closed in brief Rev 4. Gate baseline on `main`: green (`7781653`, CI run 49149168167).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component split | Door: header, event bar, mode switch, desk (keyed by event id), code card / form / result, search card / row, hooks for picker, check-in and search. Report: screen, header, body, buyers table, holds card, empty, skeleton | Keeps each component under the size limits; keying the desk by event is what clears it on a change of event (P-3) while the mode switch keeps it (P-6) |
| Cross-folder imports | `events/_lib/when.ts`; report `ReportTile`, `ReportRefusal`. **Not** `ReportHeader` (its breadcrumb is fixed to the night report) | As the bound lists. The tile type is read off `ReportTile`'s props. Also `useEvents` / `useNow` from `events/_hooks` (same route folder; P-7 names `useEvents`) |
| Unit-test structure | `*.test.ts` beside each `_lib` file and mock; one component test `DoorScreen.test.tsx` | The component test covers P-3 / P-6 states no AC reaches |

## Questions the brief did not answer
- Picker default when nothing is running or upcoming (browser clock ahead of the server): the first event in the list.
- While a check is pending the previous result is hidden and the idle hint shows, as board Journey2·1 draws it.
- 390 px: a search row wraps and puts เช็กอิน below (a truncated buyer name was unusable); the three event-card buttons wrap under the title.

## Read beyond the Read list
`docs/rules/*`; `mocks/{public-site,events,permissions,handlers}.ts` and `e2e/events-report.spec.ts` (mock and spec conventions); `lib/api/client.ts`, `components/ui/LoadError.tsx`, `PnlSubNav.tsx` (HeroUI toggle / select pattern), `ReportButton.tsx`, `events/_hooks`; `.github/workflows/ci.yml` (why e2e is skipped).

## Run proof
2026-12-14, live API + web on the shared compose Postgres / Redis (already up, so `up -d` was not run), throwaway database `bar_proof_147`: create → `migration:run` → `seed:venue` → API with `DEMO_LOGIN_ENABLED=true` → health 200 → web with mocking disabled. Event "Vinyl Night vol.4" created with `startsAt` an hour ago and published (accepted), two tickets inserted by the §7 SQL. Browser (Playwright, demo login buttons):
- staff → การจอง › ตรวจตั๋ว → `k7q2md`: `POST /api/tickets/check-in` 200, ใช้ได้, "คุณบี · ใบที่ 2 / 2" (position is by code order), counter 1 / 2.
- same code again: 409, ใช้แล้ว "เช็กอิน 02:59 โดย Demo พนักงาน".
- search `บี`: `GET /api/tickets/search` 200, `A2B3C4` ใช้ได้ and `K7Q2MD` ใช้แล้ว.
- owner → อีเวนต์ → รายงานตั๋ว: ขาย 2 · เข้างาน 1 (50.0 %) · ยังไม่มา 1 · ฿600.00 · buyer `•••• 4421` · holds 1 paid (2 ใบ).
- No page errors; database after: `K7Q2MD` checked in, `A2B3C4` not. API and web stopped, `bar_proof_147` dropped, no listener on 3010 / 3011.

Screenshots: `.field-kit/proof/RUN-door-valid-live.png` · `.field-kit/proof/RUN-door-used-live.png` · `.field-kit/proof/RUN-door-search-live.png` · `.field-kit/proof/RUN-ticket-report-live.png`.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `ticket-door.spec.ts` AC 1 (3 cases) | `.field-kit/proof/AC1-door-staff-tabs.png` — staff sees การจอง · ตรวจตั๋ว · `.field-kit/proof/AC1-door-denied.png` |
| 2 | ✅ | `ticket-door.spec.ts` AC 2 | `.field-kit/proof/AC2-door-idle-1280.png` |
| 3 | ✅ | AC 3–4 case | `.field-kit/proof/AC3-door-valid-1280.png` — green card, toast, 73 / 80 |
| 4 | ✅ | AC 3–4 case | `.field-kit/proof/AC4-door-next-ticket-1280.png` |
| 5 | ✅ | AC 5 case; `result.test.ts` | `.field-kit/proof/AC5-door-used.png` · `.field-kit/proof/AC5-door-wrong-event.png` · `.field-kit/proof/AC5-door-not-found.png` · `.field-kit/proof/AC5-door-bad-format.png` |
| 6 | ✅ | AC 6 case | `.field-kit/proof/AC6-door-search-1280.png` · `.field-kit/proof/AC6-door-search-empty.png` |
| 7 | ✅ | AC 7 case | `.field-kit/proof/AC7-door-checkin-from-search.png` |
| 8 | ✅ | `ticket-report.spec.ts` AC 8 (3 cases); `row.test.ts` | `.field-kit/proof/AC8-events-ticket-report-button-1280.png` · `.field-kit/proof/AC8-events-ticket-report-button-390.png` |
| 9 | ✅ | `ticket-report.spec.ts` AC 9 | `.field-kit/proof/AC9-ticket-report-1280.png` |
| 10 | ✅ | AC 10 (6 cases) | `.field-kit/proof/AC10-ticket-report-before-event.png` · `.field-kit/proof/AC10-ticket-report-no-sales.png` · `.field-kit/proof/AC10-ticket-report-loading.png` · `.field-kit/proof/AC10-ticket-report-error.png` · `.field-kit/proof/AC10-ticket-report-not-found.png` · `.field-kit/proof/AC10-ticket-report-denied.png` |
| 11 | ✅ | both specs, `main` has no horizontal scroll | `.field-kit/proof/AC11-door-search-1024.png` · `.field-kit/proof/AC11-door-valid-390.png` · `.field-kit/proof/AC11-door-search-390.png` · `.field-kit/proof/AC11-ticket-report-390.png` |

## Disclosures
- **Spec vs reality gaps:** CI e2e is skipped (above). §7: the two servers were stopped by their whole process trees from a script, not by `kill $(cat …pid)` alone, so whether that line stops `nest --watch` and `next dev` by itself is untested. The script ran everything else in §7.
- **Compromises:** at 390 the POS top bar is wider than the screen, so full-page shots come out 609 px wide; that bar is outside this brief (a draft DEFECT-023 sits uncommitted in the main checkout) and `main` itself does not scroll sideways.
- **Callers affected:** the mock staff role gained `ticket:check_in` (`PoliciesScreen.test.tsx` updated to 15 / 16); `ReservationsSubTabs`, `pos-routes` and the events table / cards are covered by the specs above.
- **Files outside the code map:** `app/frontend/src/app/globals.css` — one `--breakpoint-wide` (1100 px) so the holds card can be 320 / 400 px as brief §8 says without an arbitrary value (FE-10) · `app/frontend/src/lib/utils/format.ts` — `maskedPhone`, used by both the door and the report · `events/_lib/when.ts` — `formatDayMonth` (P-7 asks to export that formatter).
- **Concurrency:** BRIEF-146 and BRIEF-152 were in flight, so this is a third brief (workflow §3.4 says two). BRIEF-146 also edits `docs/features/ticketing/design.md` (other rows).
- **Out-of-scope defects found:** none new.
- **Living docs updated / env keys / migrations:** `design.md` T⑥ row and code map · none · none.

### Merge of `main` — `ab7830b` (2026-12-14, after audit PASS)
- BRIEF-146 landed first (`bef3754`) and conflicted in `docs/features/ticketing/design.md`; resolved keeping both briefs' rows. No rebase. Commit subject starts `Merge` (the hook rejects `merge:`).
- Re-audited by Cowork: PASS stands (audit report, *Re-audit*).
- The re-audit's open gates, on this tree: lint and typecheck 0 · unit 160 files passed (pre-push) · `ticket-door`, `ticket-buy`, `public-site` on `ab7830b` 59 passed · those three plus `ticket-report`, `bookings`, `events-cms`, `events-report`, `pos-permissions` 140 passed on the merged tree before the commit · `check-lock.sh`, `check-bans.sh` pass · CI green on `ab7830b` (run 49160553397, e2e skipped). The full web e2e suite has not run.
