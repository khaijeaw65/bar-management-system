# Handoff — BRIEF-148 Staff app scans the e-ticket QR at the door, with a typed-code fallback

| | |
|---|---|
| **Implementer** | metee (Claude Code, Sonnet 5.5) · **Brief revision** 3 · **Date** 2026-12-19 |
| **Branch** | `feat/BRIEF-148-ticketing-app-door-scan` (worktree `.worktrees/BRIEF-148`) |
| **Status** | Audit PASS — run proof accepted as the partial Android-emulator run (mock mode) by Metee (decision, 2026-12-19); the items it did not cover are listed under Run proof. CI green on `a23d642e`. |

## Gates
Run in `.worktrees/BRIEF-148` at `ff76a0cf` (before this handoff commit):
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Unit | `pnpm --filter @bar/mobile test` | 0 | 83 suites / 373 tests (baseline 69 / 327) |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | exported |
| Doctor | `(cd app/mobile && npx expo-doctor)` | 1 | same finding as the seed baseline: 7 out-of-date Expo packages (`expo-router`, `jest-expo`, …); nothing new |
CI: green on `a23d642e` (run 50457307238); see Fix round 1 for the new S.

## Acceptance lock
Lock commit `edc21d2a` (pushed). New modules did not exist then, so the new suites were red **at import** (`Cannot find module …` — mocks, hooks, `lib/door/*`, the three routes), not on an assertion; `tabs-more.test.tsx` (P-10 edit) was already green. Same shape as BRIEF-077's Step 0 — stated here, not hidden.
Red output (14 suites failed, 1 passed): `door-scan`, `door-events`, `door-type`, `door-denied`, `door-camera-denied`, `more-door`, the four hook tests, `bangkok`, `copy`, `tonight`, `mocks/ticket-door`.
Later locked-file change: `25ec0ea9` (`Approved-by: Metee (e2e-change)`).

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date |
|---|---|---|---|
| Approved-by: Field (e2e-change) | `edc21d2a` | P-10: `tabs-more.test.tsx` wraps a `QueryClientProvider` (brief §9, Field, 2026-12-14) | 2026-12-14 |
| Approved-by: Metee (e2e-change) | `25ec0ea9` | Harness bugs in my own locked tests, no expected value changed: `settle()` in `test/doorHarness.tsx` gets a second `act` flush (effects that need the event list start after `act` exits); `await fireEvent.press/changeText` (async in this RNTL); `useDoorEvents.test` leaves `queueMicrotask` real; `copy.test` drops a stray 3rd argument to `failureCard` | 2026-12-19 (in session) |
| Approved-by: Metee (decision) | `324bba98` | §7 run proof accepted as the partial emulator run in mock mode: real backend, real QR read, ใช้ได้ / ใช้แล้ว cards, AC 9 on device not covered | 2026-12-19 |
| Approved-by: Field (session) | `a23d642e` | Ready seed commit on the branch (instead of `LEGACY_BRIEFS`) so the `lock` job passes; brief Changelog row only | 2026-12-19 |
| Approved-by: Metee (decision) | `6e924eff` | Audit #3: the ตรวจตั๋ว row on อื่นๆ ships without the `scan-line` icon (P-3 icon dropped; lucide cannot load in the locked `tabs-more.test.tsx`); chevron stays from `ListGroup.ItemSuffix` | 2026-12-19 |
| Approved-by: Metee (decision) | `6e924eff` | Audit #4: `fetchMockDoorSummary` stays without the 300 ms delay (P-9 deviation; the locked tests wait one 400 ms step after the event list) | 2026-12-19 |

## Files outside the code map
| File | Why |
|---|---|
| `hooks/useDoorPermission.ts` | camera permission for the door scan: asked once on entry, re-read on foreground (the slip hook cannot tell "refused" from "not asked yet") |
| `hooks/useDoorAccess.ts` | one place for `ticket:check_in` loading / allowed / denied across the three door routes |
| `hooks/useDoorCheck.ts` | the check → card → 2 s close flow shared by the scan and type screens (P-5 "same card rules") |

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
**Partial — Android emulator (Medium_Phone_API_36.1), mock mode (`EXPO_PUBLIC_USE_MOCKS=1`), dev build from this branch** (`npx expo run:android`, JDK = Android Studio JBR). Approved-by: Metee (session) — "Emu ไปก่อน", 2026-12-19. No credentials were entered (the mock login needs none). No backend, DB, ngrok or `.env` was touched.
| AC | Seen | Screenshot (untracked, `.field-kit/proof/`) |
|---|---|---|
| 1 | อื่นๆ: card "คืนนี้มีงานขายตั๋ว" + "เข้างาน 0 / 34" + "ตรวจตั๋ว · Jazz & Gin" + เปิดกล้องตรวจตั๋ว; row ตรวจตั๋ว with chevron | `AC1-more-door-card-dark.png`, `AC1-more-door-card-light.png` |
| 4 | Scan screen: header, event, counter, live camera, hint, พิมพ์รหัส | `AC4-scan-camera-dark.png`, `AC4-scan-camera-light.png` |
| 10 | Type-code screen, empty | `AC10-type-empty-dark.png` |
| 8 | ผิดงาน (`P4X9TA`) and ไม่พบ (`K7Q2NX`) cards | `AC8-wrong-event-dark.png`, `AC8-not-found-dark.png` |
Found on the device and fixed in the same session: the camera hint ("เล็ง QR บนหน้าจอลูกค้า") was unreadable over a bright picture; it now sits in a `bg-surface-card` pill (`ScanCamera.tsx`).
**Not covered:** the real backend (`POST /tickets/check-in`, `GET /tickets/door-summary`), a real QR read by the camera (the emulator's virtual scene shows no QR), the ใช้ได้ and ใช้แล้ว cards (the mock's Vinyl Night event ended on the emulator's real date 2026-12-19, so only Jazz & Gin is listed and the mock accepts codes for Vinyl only), AC 5–7 timing on a device, AC 9 camera-denied (the system permission was already granted), AC 11 on a device, and dark + light shots for every state. Metee accepted this as enough (DR-064, 2026-12-19).

### Fix round 1 — 6e924eff
Gates after the fix: lint 0 · typecheck 0 · `test` 84 suites / 376 tests (+1 suite, +3 tests) · `export:check` 0.
- #1 [A9] ✓ `useDoorPermission.ts`: once the entry request is answered, a non-granted permission is `denied` even when `canAskAgain` is true (Android's first "Don't allow"). New `src/__tests__/hooks/useDoorPermission.test.tsx`: the canAskAgain-true case was red before (hook stayed `loading`, 1012 ms timeout) and green after; the door screen tests still pass.
- #2 [P3] ✓ *Files outside the code map* above lists the three hooks with reasons.
- #3 [U1] ✓ recorded: Metee (decision) in *Owner approvals* — the icon stays dropped.
- #4 [R1] ✓ recorded: Metee (decision) in *Owner approvals* — the summary mock stays instant.
- Suggest #8 ✓ done (approval row names `324bba98`; Gates CI line).
**Found, not fixed (Suggest #5, #6, #7):** Jazz & Gin's counter follows Vinyl check-ins in the mock · `eventId = ''` default in the two `[eventId]` routes · denied body under the scan header after a 403 with stale permissions.

Work commit: c768ce77 · CI https://github.com/khaijeaw65/bar-management-system/actions/runs/50458817987
