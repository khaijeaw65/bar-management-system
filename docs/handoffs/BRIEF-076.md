# Handoff — BRIEF-076 Staff app: take order ③ — open a free seat, order from the table summary sheet

| | |
|---|---|
| **Implementer** | methee (Claude Code, Sonnet 5.5) · **Brief revision** 5 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-076-mobile-order-open-seat` (worktree `.worktrees/BRIEF-076`) |
| **Status** | **BLOCKED** — build and gates green; the run proof (AC 6 two-device open race, plus one result screenshot per screen AC) was not run. |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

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
