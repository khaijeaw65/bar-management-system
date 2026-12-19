# Handoff — BRIEF-148 Staff app scans the e-ticket QR at the door, with a typed-code fallback

| | |
|---|---|
| **Implementer** | metee (Claude Code, Sonnet 5.5) · **Brief revision** 3 · **Date** 2026-12-19 |
| **Branch** | `feat/BRIEF-148-ticketing-app-door-scan` (worktree `.worktrees/BRIEF-148`) |
| **Status** | **BLOCKED** — §7 native run proof (real device, Metee's LINE login, ngrok) was **not run**, so no screenshots exist. Code, unit/component gates and CI-side checks are green. |

## Gates
Run in `.worktrees/BRIEF-148` at `ff76a0cf` (before this handoff commit):
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Unit | `pnpm --filter @bar/mobile test` | 0 | 83 suites / 373 tests (baseline 69 / 327) |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | exported |
| Doctor | `(cd app/mobile && npx expo-doctor)` | 1 | same finding as the seed baseline: 7 out-of-date Expo packages (`expo-router`, `jest-expo`, …); nothing new |
CI on S: not read yet (`ci-wait.sh` runs after this commit is pushed).

## Acceptance lock
Lock commit `edc21d2a` (pushed). New modules did not exist then, so the new suites were red **at import** (`Cannot find module …` — mocks, hooks, `lib/door/*`, the three routes), not on an assertion; `tabs-more.test.tsx` (P-10 edit) was already green. Same shape as BRIEF-077's Step 0 — stated here, not hidden.
Red output (14 suites failed, 1 passed): `door-scan`, `door-events`, `door-type`, `door-denied`, `door-camera-denied`, `more-door`, the four hook tests, `bangkok`, `copy`, `tonight`, `mocks/ticket-door`.
Later locked-file change: `25ec0ea9` (`Approved-by: Metee (e2e-change)`).

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date |
|---|---|---|---|
| Approved-by: Field (e2e-change) | `edc21d2a` | P-10: `tabs-more.test.tsx` wraps a `QueryClientProvider` (brief §9, Field, 2026-12-14) | 2026-12-14 |
| Approved-by: Metee (e2e-change) | `25ec0ea9` | Harness bugs in my own locked tests, no expected value changed: `settle()` in `test/doorHarness.tsx` gets a second `act` flush (effects that need the event list start after `act` exits); `await fireEvent.press/changeText` (async in this RNTL); `useDoorEvents.test` leaves `queueMicrotask` real; `copy.test` drops a stray 3rd argument to `failureCard` | 2026-12-19 (in session) |

## Brief check
Read list followed; `expo-camera` already on `main` (BRIEF-077, `package.json:12`), nothing installed (P-1).

## Pre-handoff review
Self-review of `git diff main...HEAD` against `docs/rules/bans.md` patterns and `mobile.md` limits (largest new file 72 lines, JSX blocks < 40, primary buttons `min-h-[52px]`, no hex, no `StyleSheet`, no type cheats): 0 Must. Not an independent reviewer — the audit is the independent check.

## Builder's choices
| Item | Chosen | Why |
|---|---|---|
| Component split | `components/door/**` (11 files) + `useDoorCheck` (check → card → 2 s close, shared by scan and type) | files ≤ 150 lines; one card rule for both screens |
| Counter | `setQueryData` +1 on a 200, then invalidate | the locked test reads "73 / 80" before a 300 ms refetch could land |
| `useDoorAccess` | new hook over `useMyPermissions` | one place for loading / denied |

## Questions the brief did not answer
1. **Icons dropped.** P-3 names a `scan-line` icon and a chevron on the ตรวจตั๋ว row, and the header back is a `‹` glyph (as the slip screen). `lucide-react-native`'s `.mjs` is not transformed by jest, and the locked `tabs-more.test.tsx` imports `MoreScreen` without a lucide mock, so importing lucide there breaks it. The row uses HeroUI `ListGroup.ItemSuffix` for the chevron; no scan icon. Metee's call (inside `app/mobile/**`) whether to restore it (needs a jest transform change or a mock in that locked test).
2. **Summary mock has no 300 ms delay** (`mocks/ticket-door.ts`, `fetchMockDoorSummary`): the counter hangs off the event list (300 ms), and the locked tests wait one 400 ms step. It renders nothing while loading.
3. No haptics, no กะของฉัน tab (as the brief).

## Read beyond the Read list
`app/mobile/jest.config.js` (transform patterns), `test/detailHarness.tsx` (reused), `heroui-native` `ListGroup` parts.

## AC check
| AC | Proof |
|---|---|
| 1–2 | `more-door.test.tsx` (4 cases) |
| 3 | `door-events.test.tsx` |
| 4–8, 12 | `door-scan.test.tsx` |
| 9 | `door-camera-denied.test.tsx` |
| 10 | `door-type.test.tsx` |
| 11 | `door-denied.test.tsx` (3 routes + 403 refetch) |
| Screenshots (dark + light, one per screen AC) | **not taken** — see Run proof |

## Run proof
**Not run.** §7 needs a real Android device, the implementer's LINE login (not entered by the agent), ngrok and a seeded `bar_proof_148` database. Status stays BLOCKED until Metee runs §7 steps 1–5 and the screenshots are saved to `.field-kit/proof/AC<n>-<screen>-<state>.png`. Nothing in the dev DB or `app/mobile/.env` was changed by this run.
