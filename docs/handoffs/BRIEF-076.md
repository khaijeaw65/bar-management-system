# Handoff — BRIEF-076 Staff app: take order ③ — open a free seat, order from the table summary sheet

| | |
|---|---|
| **Implementer** | methee (Claude Code, Sonnet 5.5) · **Brief revision** 5 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-076-mobile-order-open-seat` (worktree `.worktrees/BRIEF-076`) |
| **Status** | **BLOCKED** — build and gates green; the run proof (AC 6 two-device open race, plus one result screenshot per screen AC) was not run. |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `1ce9f247` (S) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49121494411 (in progress when written; the runs on `9d9b314e` / `7b5f9a5c` were red from the flaky virtual-mock tests fixed in `e026cc76`).

## Not run (why this is BLOCKED)
- **AC 6** needs a POS browser and an Android dev build opening the same free seat within 1 s, with a screen recording. Not available in this session.
- **Screen screenshots** (`.field-kit/proof/AC<n>-<screen>-<state>.png`, dark + light) for AC 1–5 were not taken from the running app.
- Nothing was exercised against a real backend; `POST /visits` is covered only by the mocked 201 / 200 / 403 paths.

## Gates
Run in `app/mobile` (contracts rebuilt, typed routes regenerated).
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `npx eslint --no-cache src test` | 0 | clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |
| Unit / acceptance | `pnpm --filter @bar/mobile test` | 0 | 58 suites, 278 passed (3 consecutive full runs, then once more) |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | |
| Bans | `scripts/field-kit/check-bans.sh origin/main` | 0 | pass |

Notes:
- `expo lint` served a stale `import/no-unresolved` cache after `lib/api/visits.ts` was added; `--no-cache` is clean. A fresh CI checkout is not affected. Not independently confirmed through `expo lint`.
- Baseline on `main`: first run was red only from a stale local `@bar/contracts` `dist` and stale `.expo/types` (git-ignored); rebuilt / regenerated, then green. `table-summary.test.tsx` timed out once in a loaded full run and passes alone (5/5).

## Acceptance lock
Lock commit `95bc6100` (pushed right after Step 0) · CI run: not recorded. Red proof, local run: 3 suites, 9 failed / 9 total, all on assertions:
```text
SeatSheet-open ×4  Unable to find an element with text: เปิดโต๊ะและสั่ง · expect(permissionsMock).toHaveBeenCalled(): 0 calls
JoinDialog ×3      Unable to find an element with text: เปิดโต๊ะและสั่ง
table-summary-order ×2  expect(permissionsMock).toHaveBeenCalled(): 0 calls
```
Already true at the lock: none counted (the "without visits:open" and "without orders:create" cases were red only on the permission wait).
Names used (never guessed): `OpenVisitRequestSchema`, `OpenVisitResponseSchema`, `Visit.openedBy` / `guestLabel` nullable → `app/packages/contracts/src/schemas/visits.ts:54-114` · dialog and Toast copy → `docs/design/CD-14-handoff.md:96` · 403 / network copy → brief D3 · fixtures C3 free (seat id …009), T3 seated → `src/mocks/tables.ts`.
Shared test helper (part of the lock): `app/mobile/test/open-visit.ts`.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Metee (e2e-change)` | `0314dac6` | `JoinDialog.test.tsx:73` — `getByText(/เอ/)` → `getByText('แขก เอ')`: the locked regex also matched the required button text, so it could never find one element. | 2026-12-13 |
| `Approved-by: Metee (e2e-change)` | `7b5f9a5c` | `table-summary.test.tsx:65-71` — the absence check uses `setMockPermissions(['orders:read','tables:read'])` (+ reset in `afterEach`) — brief D4, Field in session. | 2026-12-13 |
| `Approved-by: Metee (e2e-change)` | `e026cc76` | `JoinDialog.test.tsx`, `SeatSheet-open.test.tsx` — removed `{ virtual: true }` from `jest.mock('…/lib/api/visits')`. With it the hook could import the real `openVisit`; the full suite then failed 3 tests per run (single-file runs passed). 3 / 3 full runs green after. | 2026-12-13 |

## Builder's choices and notes
- `useOpenSeat` calls `openVisit` directly at tap time (not `useMutation`): the mutation started the request on a later tick, so a double tap / a test assertion could race it. `inFlight` ref + `pendingSeatId` state give one POST per tap and the spinner in the same render.
- Success Toast is raised from the seat sheet right before `router.push`; `src/app/order/[visitId].tsx` is untouched (brief Rev 5).
- Default mock permissions stay without `visits:open` (D4); `useCanOpenVisits` sits next to `useCanCreateOrders` (shared `useHasPermission`).
- A `200 attached:true` after a network retry can be the user's own earlier open; the dialog still shows (brief Rev 5).
- `table-summary.test.tsx` already carried the D4 edit as an uncommitted change when I first looked at the worktree; I did not write it. It is committed in `7b5f9a5c` with the trailer above.
- Read beyond the Read list: `src/hooks/useMyPermissions.ts`, `src/mocks/tables.ts`, `TableSummarySheet.tsx` (code map).

## Pre-handoff review
self-review (builder; no subagent run) · standard · 0 Must · 2026-12-13
**Needs an independent review** — runtime code changed; the audit (Cowork) covers it.

## Brief check
pass · 2026-12-13 (executor scan `.field-kit/state/methee-scan-BRIEF-076.md`) — gaps found: 17 · closed in session (brief Rev 5, planning session) · gate baseline on `main`: red locally from stale git-ignored contracts `dist` / typed routes → rebuilt, then green.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Mock 201 / 200 / 403 switch | `openMockVisit` in `src/mocks/tables.ts`: free seat → 201 and the seat becomes seated; seated seat → 200 `attached:true`; `setMockOpenVisitForbidden(true)` → 403 | dev only, inside `src/mocks/`; reuses the tables mock state so `GET /tables` shows the opened seat |
| Permissions refetch method | `invalidateQueries({ queryKey: PERMISSIONS_KEY })` on a 403 | one refetch of the active query; same key `useMyPermissions` / `useHasPermission` read |
| Lock wording after a 403 | tiles lock via the refetched permissions (no `visits:open`) and show the seat-sheet·3 notice | no new copy; reuses 074's locked-tile caption |

## Questions the brief did not answer
none (the open questions were closed by the Rev 5 scan, D3 / D4).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ tests | `SeatSheet-open.test.tsx` AC 1 | not taken — BLOCKED |
| 2 | ✅ tests | `JoinDialog.test.tsx` AC 2 ×2 | not taken — BLOCKED |
| 3 | ✅ tests | `JoinDialog.test.tsx` AC 3 | not taken — BLOCKED |
| 4 | ✅ tests | `SeatSheet-open.test.tsx` AC 4 ×3 | not taken — BLOCKED |
| 5 | ✅ tests | `table-summary-order.test.tsx` ×2, `table-summary.test.tsx` absence case | not taken — BLOCKED |
| 6 | ❌ not run | two-device race (POS + Android dev build + real backend) | n/a |

## Disclosures
- **Spec vs reality gaps:** none beyond the Rev 5 changes.
- **Compromises:** `useOpenSeat` calls `openVisit` directly, not through `useMutation` (`9d9b314e`: the mutation started the request a tick late).
- **Callers affected:** `useMyPermissions.ts` — `useCanCreateOrders` now calls the shared `useHasPermission`; full suite 279/279 re-run, incl. `OrderFabGate` / `orders-actions` (permission-call counts).
- **Files outside the code map:** `src/hooks/useOpenSeat.ts` — holds the brief's `useOpenVisit()` (ref guard, pending seat, join offer, Toast copy); `src/components/order-entry/SeatSection.tsx` — split out of `SeatSheet` for the 150-line limit (audit #5). `TABLES_COPY.posNote` is left unchanged: it already reads "ชำระเงินและปิดโต๊ะทำที่ POS", the non-pending footer.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations:** none. Audit O8: `design.md` still lists `useMenuLive.ts` under 076 — planner's file, not touched.

### Fix round 1 — `3ff7e23c`
- Implementer: methee (Claude Code, Sonnet 5.5)
- `#1 [A6 · U2 · D2]` ✗ **not fixed** — needs the POS browser + Android dev build + real backend (or Metee's DR-064 decision on AC 6). Status stays BLOCKED.
- `#2 [P3]` ✓ `useOpenSeat.ts` and `SeatSection.tsx` listed under *Files outside the code map* above.
- `#3 [D2]` ✓ *Brief check*, *Builder's choices*, *AC check*, *Disclosures* added above. Lock CI run: not recorded (the run was cancelled / superseded; the later runs are linked above).
- `#4 [R1]` ✓ `JoinDialog` renders its content only from a live `offer` (`JoinBody`); new `JoinDialog-closing.test.tsx` rerenders with `offer = null` and finds no title / button. Written after the fix, not seen red.
- `#5 [R1]` ✓ `SeatSheet.tsx` 157 → 102 lines (`SeatSection.tsx` 59).
- `#6 [R1]` ✓ `สั่งออเดอร์` is `size="lg"` + `min-h-13`; the dialog's two actions also (Suggest #8).
- Found, not fixed: audit Suggest #7 (no retry-after-network-error test), #9 (mock answers not schema-parsed), O1–O8 not actioned.
- Gates re-run: `eslint --no-cache src test` 0 · `typecheck` 0 · `test` 279/279 · `export:check` 0 · `check-bans.sh origin/main` pass. Run proof: not run (#1). Caller tests: `useMyPermissions` callers in the 279.

