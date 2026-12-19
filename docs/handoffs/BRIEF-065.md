# Handoff — BRIEF-065 Staff app: push notifications (permission, token, tap routing)

| | |
|---|---|
| **Implementer** | metee (Claude Code executor) |
| **Date** | 2026-12-19 |
| **Brief revision** | 2 |
| **Branch** | `feat/BRIEF-065-staff-push` (the old remote `feat/BRIEF-065-mobile-push` holds stale Rev 1 history and was left untouched — name differs on purpose) |
| **Acceptance lock** | `2befad0f` (red: modules did not exist yet → "Cannot find module" on all 5 suites) |
| **Status** | **BLOCKED** — AC-7 (real Android device) not run; see below |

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
| AC-7 | **BLOCKED — not run** | Needs an Android dev build + EAS project + FCM v1 credentials. Steps for Metee below. |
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
