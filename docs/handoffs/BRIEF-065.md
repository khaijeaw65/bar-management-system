# Handoff — BRIEF-065 Staff app: push notifications (permission, token, tap routing)

| | |
|---|---|
| **Implementer** | metee (Claude Code executor) |
| **Date** | 2026-12-19 |
| **Brief revision** | 2 |
| **Branch** | `feat/BRIEF-065-staff-push` (the old remote `feat/BRIEF-065-mobile-push` holds stale Rev 1 history and was left untouched — name differs on purpose) |
| **Acceptance lock** | `2befad0f` (red: modules did not exist yet → "Cannot find module" on all 5 suites) |
| **Status** | **Audit PASS** (round 5, `40af868f`) — work commit `73125029`, branch head before this commit `40af868f` |

## Summary
Push on the staff app: first-run permission screen, token registration on every signed-in start, อื่นๆ › การแจ้งเตือน toggle, logout removes the token first (failure ignored), tap routing (warm + cold start) via pure `routeForPush`, and no OS banner in foreground. Mocks mode never touches Expo (`isPushAvailable()`).
Preference lives in SecureStore `push.enabled` (`true` / `false` / unset = first run; "ไว้ทีหลัง" stores `false`).

## Acceptance Criteria
| AC | Result | Evidence |
|---|---|---|
| AC-1 | ✅ | `lib/push/push.test.ts`, `app/notifications-onboarding.test.tsx`, `hooks/usePushBootstrap.test.tsx` |
| AC-2 | ✅ | `push.test.ts` (sync: one PUT, no prompt) · `usePushBootstrap.test.tsx` |
| AC-3 | ✅ | `push.test.ts` (disable) · `app/more-push.test.tsx` (toggle off / on / refused) |
| AC-4 | ✅ | `more-push.test.tsx` — DELETE before auth logout; failed DELETE still logs out |
| AC-5 | ✅ | `route-for-push.test.ts` · `tap-routing.test.ts` · `tables-push-seat.test.tsx` · cold start in `usePushBootstrap.test.tsx` |
| AC-6 | ✅ | `push.test.ts` — handler returns no banner / list / sound |
| AC-7 | ✅ on a physical Android phone — two lock-screen checks confirmed by Metee, not on video | Physical Android phone, EAS development build (FCM v1), dev backend via ngrok, Metro over Wi-Fi; guest `call-staff` / guest order fired from the Mac. **On the screen recording (`AC7-device-recording.mp4`, 2 min 12 s, 17:23–17:25):** tap call-staff push → Tables tab with the "โต๊ะ T3" sheet; tap order push → ticket detail (T3, 1× ช้างดราฟต์ · ปกติ); อื่นๆ › การแจ้งเตือน เปิดอยู่ → ปิดอยู่; DB: phone token removed on toggle off (checked by agent). Screenshot of the first-run screen with CD-08 copy from the phone. **Not on the recording** (the phone's recorder stops when the screen locks): the pushes shown on the lock screen, and the lock-screen check that no push arrives after toggle off (backend did fire the call-staff at 17:25:48; no token existed for the phone). Metee confirmed both in session (2026-12-19): the pushes appeared on the lock screen, and nothing arrived after toggle off — recorded as Metee's observation, accepted by Metee in place of a recording (Owner approvals row). **Not exercised on device:** cold-start tap, logout-removes-token (unit tests only). Earlier emulator run kept as extra evidence. |
| AC-8 | ✅ | gates below; mocks mode disables push (`push.test.ts`, `usePushBootstrap.test.tsx`) |

## Gate Evidence (G1) — `app/mobile`, from `.worktrees/BRIEF-065`, re-run on head `73125029` (after merging `origin/main`)
| Command | Exit | Result |
|---|---|---|
| `pnpm lint` | 0 | pass |
| `pnpm typecheck` | 0 | pass |
| `pnpm test` | 0 | 96 suites · 421 tests passed |
| `pnpm export:check` | 0 | exported |
Sonar: see the section below.

## Proof screenshots (`.field-kit/proof/`, untracked)
| File | Shows | Proves |
|---|---|---|
| `AC1-notifications-onboarding-device-cd08.png` | physical phone, first-run screen with CD-08 copy, buttons เปิดการแจ้งเตือน / ไว้ทีหลัง (dark) | AC-1 |
| `AC7-device-recording.mp4` | phone screen recording 17:23–17:25 (see AC-7 row for what it covers and misses) | AC-5, AC-3, AC-7 |
| `AC5-device-push-opens-t3-sheet.png`, `AC5-device-order-push-opens-ticket.png`, `AC3-device-toggle-off.png` | frames from the recording: T3 sheet · ticket detail · การแจ้งเตือน ปิดอยู่ | AC-5, AC-3 |
| `AC3-more-toggle-on.png` | อื่นๆ › การแจ้งเตือน เปิดอยู่ | AC-3 |
| `AC3-toggle-off-token-deleted.png` | same row, ปิดอยู่ (DB token rows 0) | AC-3 |
| `AC5-tap-opens-t3-sheet.png` | after tapping the call-staff push: โต๊ะ T3 sheet | AC-5 |
| `AC5-repeat-push-reopens-t3-sheet.png` | second push for T3 after closing the sheet: sheet open again (post-fix #1) | AC-5 |
| `AC5-tap-opens-ticket-detail.png` | after tapping the order push: ticket detail (T3) — taken before the `sound` fix, shows a stale error toast | AC-5 |
| `AC7-push-call-staff-received.png`, `AC7-push-order-new-received.png` | notification shade with the two pushes | AC-7 |
No screenshot exists for AC-4 (logout removes the token) — unit tests only.

## Sonar (local scan, `pnpm sonar`, scanned `12623041`)
- Quality Gate **ERROR** for the whole repo: `new_violations` 175 > 0 and `new_coverage` 0.0 < 80 (no coverage report is imported). Issues by severity: BLOCKER 1 · HIGH 33 · MEDIUM 99 · LOW 74.
- **Issues in the files this brief changed under `app/mobile`: 0** (API query by file). The 175 sit in frontend / backend files outside this brief; coverage is not imported for any package. Not fixed here — a gate change or exclusion is Field's call.

## Owner approvals
| What | Approved-by | Note |
|---|---|---|
| Rev 2 brief refresh | Metee (session) | commit `219f1175` |
| Locked `more-push.test.tsx` type-only fix | Metee (e2e-change) | commit `20d0f49e`, approved by Metee in session (type-only; no assertion changed) |
| Brief edit (Owner approvals row) in `c0e0a574` | Metee (session) | Metee's OK in session; the commit carries no trailer (audit #6) — recorded here, history not rewritten |
| Locked `more-push.test.tsx`: render inside a `QueryClientProvider` (the More screen now also reads door access from `main`) | Metee (e2e-change) | commit `73125029`; provider only, no assertion changed |
| EAS project under Metee's Expo account instead of Field's (brief §7 Pre-decided) | Field (decision) — via LINE, screenshot relayed by Metee | Metee asked Field directly (2026-12-19 17:34): "ยืนยันว่าอนุมัติให้ใช้บัญชี metee ได้ใช่ไหมครับ?" and Field replied "ยืนยัน BRIEF-065 ใช้บัญชี Expo ของ metee" the same minute (`.field-kit/proof/AUDIT5-field-line-confirmation.png`, untracked). Recorded by the executor from that screenshot; the image shows the reply bubble but no sender name, and Field did not state it in a Claude session. An earlier 14:52 reply ("ใช้บัญชี metee ได้เลย") says the same. |
| AC-7 lock-screen evidence: Metee's own confirmation instead of a screen recording (the phone recorder stops when the screen locks) | Metee (session) | AC-7 is Metee's within DR-064; confirmed in session 2026-12-19; no AC text changed |
| Locked `notifications-onboarding.test.tsx`: select the button by `testID` instead of text (heading and button now share the CD-08 label) | Metee (e2e-change) | commit `31188f54`; selector only, no assertion changed |
| `eas.json` (EAS build profiles) + `android.googleServicesFile` in `app.config.ts` — needed to build a push-capable dev build (FCM); both inside `app/mobile/**` | Metee (decision) | approved by Metee in session; no secret committed — the file comes from env |

## Decisions / deviations
- EAS project is created under **Metee's Expo account**, not Field's as the brief says — Field replied "ใช้บัญชี metee ได้เลย" in LINE on 2026-12-19 (screenshot relayed by Metee in session). Field confirmed in LINE on 2026-12-19 17:34 (Owner approvals, `Field (decision)`; screenshot relayed by Metee).
- Branch name `feat/BRIEF-065-staff-push` (remote name taken by stale history; no force-push).
- Dep `expo-notifications ~57.0.26` is the pre-decided item; lockfile regenerated from `main`'s so only that package is added (first `expo install` re-resolved ~850 lines and broke frontend typecheck — discarded).
- Existing tests `tables.test`, `tables-live.test`, `table-summary-order.test` gained router-mock entries (`useLocalSearchParams`, `useRouter().setParams`) — the tables tab reads and clears `seatId`.
- Inside brief scope, not in its text: `useSeatSheet` hook (tables tab opens a seat from the `seatId` param), `app.config.ts` `extra.eas.projectId` from `EAS_PROJECT_ID`.
- Denied permission → toggle opens OS settings (CD-08 flow table).

## Known gaps
- iOS not built (Android is the demo target).
- No `expo-device` (not pre-decided) — emulators without Play Services will fail token fetch; `enablePush` returns `failed` and logs.

## Run-proof findings (AC-7)
- **Bug found and fixed on device** (`288bdc45`): channel creation used `sound: 'default'`; expo-notifications reads it as a custom file name and threw, so no token reached the backend. Unit tests mocked the module and could not see this. Fix: omit `sound`.
- **EAS development build crashed on launch** on this emulator (`UnsatisfiedLinkError … NativeStatePropsGetter.clearAllContentOriginsImpl`, DevLauncherErrorActivity), root cause unknown. The proof used a local `expo run:android` build instead (`android/` is generated, gitignored, never committed).
- A call-staff push for a seat with no open visit (e.g. empty C3) lands on the Tables tab with no sheet — the summary sheet only exists for seats with a visit (BRIEF-060 design). Not changed.
- Dev DB now holds two extra guest orders on T3 and call-staff notifications from this run.

## Fix round 1 — audit `6958c38c`
- #1 [A5] ✓ `12623041` — closing the sheet clears `seatId` (`router.setParams`), so the next push is a new navigation; test *a second push for the same seat opens the sheet again* (red before, green after) + on the emulator a second T3 push reopened the sheet.
- #2 [A1] ✓ `31188f54` — heading "เปิดการแจ้งเตือน", body "รับแจ้งเมื่อมีออเดอร์ใหม่หรือลูกค้าเรียกพนักงาน แม้ไม่ได้เปิดแอป" (CD-08); locked test selector → `testID` (e2e-change row above).
- #3 [A7] ✓ — run on a physical phone with a recording; the two lock-screen checks are Metee's confirmation (Owner approvals row), not on video.
- #4 [D2] ✓ this commit — Sonar run and reported; stale lines removed; screenshots described and renamed.
- #5 [D2] ✓ — Owner approvals row `Field (decision)`: Field's LINE reply of 17:34 to a direct confirmation question (screenshot relayed by Metee, no sender name visible).
- #6 [P1] ✓ this commit — Owner approvals row for `c0e0a574`.
- Found, not fixed: audit outside-checklist #4 (`getLastNotificationResponseAsync` can re-route an old cold-start push after logout → login in one process).
- Round 2 — #7 [D2] ✓ gates re-run on head `3ba7203b`: lint 0 · typecheck 0 · test 0 (81 suites / 372 tests) · export:check 0; stale "AC-1 screenshot" line removed.
- Ship step 1 — `main` moved during the audit (17 commits, shared files `app.config.ts`, `more.tsx`): merged as `7afc0021` (`more.tsx` keeps the push toggle and main's door shortcut), locked-test provider fix `73125029`, gates re-run on `73125029`: lint 0 · typecheck 0 (typed-route types regenerated locally) · test 0 (96 suites / 421 tests) · export:check 0. Compact re-audit requested before `ship`.
- Round 4 — #8 [P1] ✓ Owner approvals row for `73125029` (`Metee (e2e-change)`, provider only) — in `10b034ad`.
- Round 4 — #9 [D2] ✓ gates re-run on the merged head `73125029` (lint 0 · typecheck 0 · test 0, 96 suites / 421 tests · export:check 0) and the merge `7afc0021` recorded; branch pushed, `origin/feat/BRIEF-065-staff-push` = PR head. Later commits touch `docs/handoffs/BRIEF-065.md` only.
- Round 4 — outside-checklist #7 (`more.tsx` JSX 43 lines vs the 40-line guideline; 42 already on `main` from BRIEF-148): accepted, not split here — splitting the More list belongs to the BRIEF-148 owner.

Work commit: `40af868f` · Audit: `docs/audits/BRIEF-065.md` — PASS in round 5, no open Must fix.
