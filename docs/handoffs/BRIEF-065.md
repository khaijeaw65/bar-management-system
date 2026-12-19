# Handoff — BRIEF-065 Staff app: push notifications (permission, token, tap routing)

| | |
|---|---|
| **Implementer** | metee (Claude Code executor) |
| **Date** | 2026-12-19 |
| **Brief revision** | 2 |
| **Branch** | `feat/BRIEF-065-staff-push` (the old remote `feat/BRIEF-065-mobile-push` holds stale Rev 1 history and was left untouched — name differs on purpose) |
| **Acceptance lock** | `2befad0f` (red: modules did not exist yet → "Cannot find module" on all 5 suites) |
| **Status** | **Implemented — pending audit** · AC-7 run on the Android emulator (Play Services, FCM v1), not a physical phone; local Sonar scan not run |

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
| AC-7 | ✅ (emulator) | Local `expo run:android` build, `Medium_Phone_API_36.1`, signed in against dev backend via ngrok. Locked screen: guest `call-staff` → push "C3 เรียกพนักงาน" shown; guest order → push "ออเดอร์ใหม่ · T3" shown; app in foreground → no banner (AC-6); tap call-staff push → Tables tab with T3 sheet open; tap order push → ticket detail; toggle off → `staff_push_token` 0 rows and no push on the next call; toggle on → 1 row. Screens: `.field-kit/proof/AC1-…`, `AC3-…`, `AC4-…`, `AC5-…` (×2), `AC7-…` (×2). **Not exercised on device:** cold-start tap, logout-removes-token (both covered by unit tests only), physical phone. |
| AC-8 | ✅ | gates below; mocks mode disables push (`push.test.ts`, `usePushBootstrap.test.tsx`) |

## Gate Evidence (G1) — `app/mobile`, from `.worktrees/BRIEF-065`
| Command | Exit | Result |
|---|---|---|
| `pnpm lint` | 0 | pass |
| `pnpm typecheck` | 0 | pass |
| `pnpm test` | 0 | 81 suites · 371 tests passed |
| `pnpm export:check` | 0 | exported |
Not run: local Sonar scan (required for Metee's briefs), Android run proof / screenshots.

## Owner steps for AC-7 (not done by the agent)
1. `cd app/mobile && npx eas-cli login && npx eas-cli init` — writes the project id (or export `EAS_PROJECT_ID`).
2. `npx eas-cli credentials` → Android → upload the FCM v1 service-account key (never commit it).
3. `npx eas-cli build --profile development --platform android`, install, sign in, then run the AC-7 scenario and attach the screen recording.

## Owner approvals
| What | Approved-by | Note |
|---|---|---|
| Rev 2 brief refresh | Metee (session) | commit `219f1175` |
| Locked `more-push.test.tsx` type-only fix | Metee (e2e-change) | commit `20d0f49e`, approved by Metee in session (type-only; no assertion changed) |
| `eas.json` (EAS build profiles) + `android.googleServicesFile` in `app.config.ts` — needed to build a push-capable dev build (FCM); both inside `app/mobile/**` | Metee (decision) | approved by Metee in session; no secret committed — the file comes from env |

## Decisions / deviations
- EAS project is created under **Metee's Expo account**, not Field's as the brief says — Field replied "ใช้บัญชี metee ได้เลย" in LINE on 2026-12-19 (screenshot relayed by Metee in session; Field should confirm on review).
- Branch name `feat/BRIEF-065-staff-push` (remote name taken by stale history; no force-push).
- Dep `expo-notifications ~57.0.26` is the pre-decided item; lockfile regenerated from `main`'s so only that package is added (first `expo install` re-resolved ~850 lines and broke frontend typecheck — discarded).
- Existing tests `tables.test`, `tables-live.test`, `table-summary-order.test` gained a `useLocalSearchParams` router-mock entry (tables tab now reads `seatId`).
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
