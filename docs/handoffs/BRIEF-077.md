# Handoff — BRIEF-077 Staff app: scan a PromptPay slip at the table

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) — audit fix round 1 and round 3 (real-device run proof, pre-handoff review fixes) · earlier rounds methee (Claude Code, Sonnet; step 0a/0/1 by Antigravity) · **Brief revision** 7 · **Date** 2026-12-14 |
| **Decisions** | Field decides every Guard trigger since the take-over (brief Rev 7 changelog, 2026-12-14). Approvals Metee recorded before the take-over stay valid. |
| **Branch** | `feat/BRIEF-077-mobile-slip-verify` (worktree `.worktrees/BRIEF-077`) |
| **Status** | Audit PASS (round 2, `12992fb`). AC 8 proven on a real phone (Nothing A063, Android 15) with real EasySlip and real ฿1 transfers: QR scan and `ถ่ายรูปแทน` photo path both verified; the POS half is met by the table drawer + DB (see Owner approvals) |

## Gates
Round 3, after `fc61900`, run through `scripts/field-kit/run.sh` in `.worktrees/BRIEF-077`:
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |
| Unit | `pnpm --filter @bar/mobile test` | 0 | fix round 1: 69 suites / 327 tests passed (+3 suites / +24 tests: `table-summary-slip-rows`, `slip-scanner-rows`, `slip-mocks`) · round 3: 66 / 303 |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | with `expo-camera`, `expo-image-manipulator`, `expo-file-system` |
| Brief | `bash scripts/field-kit/check-brief.sh docs/briefs/BRIEF-077-mobile-slip-verify.md` | 0 | pass |
| Lock | `LEGACY_BRIEFS='BRIEF-077' bash scripts/field-kit/check-lock.sh` | 0 | skip — BRIEF-077 is in `LEGACY_BRIEFS` (`4eaaa36`, see Owner approvals) |

## Acceptance lock
Lock commit `e3def074` (pushed after Step 0). Later locked-file changes: only `6de78d6` (`Approved-by: Metee (e2e-change)`, see Owner approvals). Round 3 adds a new, unlocked test file (`src/__tests__/hooks/useSlipScanner.test.tsx`) and changes no locked file. Fix round 1 changes one locked file, `slip-scanner.test.tsx` (`e8f97f4`, `Approved-by: Field (e2e-change)`, audit #4); its other new tests are unlocked files.

**Step 0 red output (recovered in fix round 1, audit #5).** Replayed by checking out the lock commit `e3def07` in a temporary worktree (removed afterwards) and running the locked suites; log `.field-kit/logs/step0-replay-e3def07.log`. Result: `Test Suites: 5 failed, 5 total · Tests: 5 failed, 1 passed, 6 total`.
- `table-summary-slip.test.tsx`: 5 red on behaviour assertions (`Unable to find an element with text: รอโอน ฿1,240.00` ×3, `… รอโอน` ×1, and the 0-parts case: `getTables` not called); 1 already true (`paymentPending: false` → no chip).
- `pending-parts`, `resize-slip-image`, `slip-copy` and `slip-scanner` (via `lib/api/payments`) were red **at import** (`Cannot find module …`), not on an assertion. That is a Step 0 defect: the lock did not prove those cases red on behaviour. Stated as found; not repaired after the fact.
- CI on `e3def07` (run 49139765077) failed at typecheck with TS2307 for the same modules, so jest never ran there.

CI's `lock` job failed on every push from `e3def07` on: it looks for `docs(BRIEF-077): Ready — Rev n` on the branch, but the seed commit `b546bc9` landed on `main` through a docs PR before the branch was cut. Field chose to list BRIEF-077 in `LEGACY_BRIEFS` (`4eaaa36`). The audit checks the lock by hand. Remove the ID from `ci.yml` once this PR is merged (the comment there asks for it).

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date |
|---|---|---|---|
| Approved-by: Metee (session) | `4945a4d5` | `@types/node ^24` devDependency + `tsconfig` `types: ["node","jest"]` (TypeScript 6 includes no `@types` by default; the locked `slip-copy.test.ts` uses `node:fs`) | 2026-12-14 |
| Approved-by: Metee (e2e-change) | `6de78d61` | `slip-scanner.test.tsx`: `await render` / `await fireEvent.press` (RNTL v14 is async — un-awaited press left later tests unrendered), `beforeEach` resets; `resize-slip-image.test.ts`: import order (lint) | 2026-12-14 |
| Approved-by: Metee (session) | — (no commit) | Run proof on the Android emulator instead of a physical phone (DR-064, inside `app/mobile/**`). Superseded in round 3: AC 8 is now proven on a physical phone. | 2026-12-14 |
| Approved-by: Field (e2e-change) | `e8f97f4` | `slip-scanner.test.tsx`: restore the AC 4 assertion that `ย้อนกลับ` is disabled, beside the `beforeRemove` check (audit #4) | 2026-12-14 |
| Approved-by: Field (session) | `4eaaa36` | `.github/workflows/ci.yml`: `BRIEF-077` added to `LEGACY_BRIEFS` so the `lock` job skips it — the Ready seed `b546bc9` is on `main`, not on the branch. Field, in this session, 2026-12-14 ("Add to LEGACY_BRIEFS") | 2026-12-14 |
| Approved-by: Field (decision) | — (no commit) | AC 8 POS half is met by the table drawer "ชำระครบแล้ว" + DB `confirmed_via=slip_verify`; the checkout panel was not captured (audit round 2, #1) | 2026-12-14 |
| Approved-by: Field (decision) | — (no commit) | Step 0 accepted as stated: 4 of 5 locked suites were red at import, not on an assertion (audit round 2, #5) | 2026-12-14 |

## Brief check
pass · 2026-12-14 · gaps 0 (round 3, resume of a built brief): `check-brief.sh` passed. The builder's dry run for this brief is the executor scan `methee-scan-BRIEF-077` on Rev 7 (`main` @ `8db8192a`, 2026-12-13): baseline lint / typecheck / test / export:check exit 0, 9 gaps closed in the brief (§10 *Executor scan*). The take-over to kj (brief Rev 7 changelog row, Field, 2026-12-14) changed no scope or AC.

Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49164283345 (`672b52c`).

## Pre-handoff review
subagent · Sonnet (standard tier; builder is Opus) · reviews.md §5 CODE-1…4 on `git diff origin/main...HEAD` at `676a7a8` · 3 Must · 5 Suggest:
- #1 Must (brief §2 *Lost response (Q-409)*): when the re-read failed after a 409, the code showed the "ชำระแล้วหรือถูกยกเลิก" row. The brief asks for the network row, whose "ลองอีกครั้ง" resends the same body. Fixed in `fc61900`.
- #2 Must (brief §2 Rejections, `FORBIDDEN`): `refetchPermissions` was set but never read. Fixed in `fc61900`: `/me/permissions` is invalidated.
- New unit test `useSlipScanner.test.tsx` covers both. Probe: against the old `useSlipScanner.ts` (restored after), the re-read-failure and 403 cases fail (`.field-kit/logs/unit-probe.log`).
- #3 Must (stale handoff: Status BLOCKED, missing proof files): fixed by this rewrite.
- #4 Suggest (`PartPicker` path): disclosed below.
- #5 Suggest (`useCanReadVisits` unused): removed in `fc61900`.
- #6 Suggest (`lastBody` kept after the attempt): cleared on success and on "สแกนใหม่" in `fc61900`.
- #7 Suggest (F4 claim): reworded below.
- #8 Suggest (`pnpm-lock.yaml` `eslint-plugin-import` key): disclosed below.
- Confirmed clean: no bans, no logging of slip bodies, temp files deleted before `verifySlip`, no `mark-paid` / `/cancel`, dispatch by `code`, single-read lock, Android back, route ≤ 100 lines, held-part filter, dependencies match the approvals.
- Review date: 2026-12-14.

## Builder's choices
| Item | Chosen | Why |
|---|---|---|
| Scanner single-read lock | `useRef` in `useSlipScanner` | camera fires several reads before a re-render |
| State machine split | `useSlipScanner` (phase, mode), `useSlipPermission`, `SlipCamera`, `SlipResult`, `SlipSuccess` | route ≤ 100 lines (90) |
| `PartPicker` | inside the same RN `Modal` as the summary sheet | no second native window |
| 0-parts / load-failure message | inline Alert in the sheet (not a Toast) | `ui.md` Rev 7 fix; Toast renders under the Modal |
| Tables refetch on 0 parts | `queryClient.prefetchQuery(TABLES_KEY, staleTime 0)` | fetches without a mounted observer, never rejects |
| Q-409 re-read (round 3) | `confirmedBySlip` rejects on a failed re-read; `settleLostResponse` maps it to the network row | brief §2 *Lost response (Q-409)* |

## Questions the brief did not answer
none

## Read beyond the Read list
`docs/rules/mobile.md` limits; TypeScript 6 `types` default (to make `@types/node` visible). Round 3: `app/backend/src/modules/payment/application/payment.service.ts:127-151` and `present-payment.ts:97-103` (does a slip dated before its payment pass? It does — the server checks receiver, amount and reuse only); `app/backend/README.md` *Phone & webhooks via tunnel*; `scripts/field-kit/check-lock.sh` (red `lock` job).

## Run proof
### Round 3 — real phone (kj, 2026-12-14)
Nothing A063 (`P2229S001512`), Android 15, new dev build from this branch (`npx expo run:android --device A063`, JDK = Android Studio JBR), Metro over USB (`adb reverse tcp:8081`). Backend `node dist/main` on :3011 from this worktree, ngrok static domain → :3011, POS web on :3010. EasySlip live (`EASYSLIP_API_KEY` from `.env`, not printed).

Local dev DB only, all restored afterwards:
- Field's PromptPay set on the venue through the POS. The original value was saved and put back after the run.
- Test menu item "ทดสอบสลิป" ฿1. Set `is_available = false` afterwards; it stays because order rows reference it.
- `seed:roster` added Field's LINE account as owner.
- `LINE_CALLBACK_URL` in the worktree's `.env` (gitignored) pointed at the ngrok domain.

Two real ฿1 transfers by Field, two ฿1 bills on C1.

Every process this run started (API, ngrok, web, Metro) was stopped. The phone's "stay awake while charging" and night mode are back to their earlier values.
| Case | Result | Screenshot |
|---|---|---|
| AC 1 — chip "รอโอน ฿1.00" + primary "สแกนสลิป", "สั่งออเดอร์" secondary, footer "ยืนยันเองและปิดโต๊ะทำที่ POS" | ✅ | `.field-kit/proof/AC1-table-summary-pending-device-dark.png` |
| AC 8 — scan slip QR → verified | ✅ phone "ยืนยันสลิปแล้ว · ฿1.00"; request body key `payload` only, 200 (ngrok inspector, body not printed); DB payment `75e26f4a` `completed`, `confirmed_via=slip_verify` | `.field-kit/proof/AC8-slip-success-qr-device-dark.png`, `.field-kit/proof/AC8-slip-success-qr-device-light.png` |
| AC 8 — `ถ่ายรูปแทน` photo → real EasySlip → verified | ✅ 4 photos refused `422 SLIP_INVALID` (EasySlip could not read them), the 5th → 200; every request body key `image` only, no `payload`; DB payment `f7b7025e` `completed`, `confirmed_via=slip_verify` | `.field-kit/proof/AC8-slip-success-photo-device-dark.png`, `.field-kit/proof/AC8-slip-success-photo-device-light.png` |
| AC 8 — POS shows paid | ✅ C1 "ชำระครบแล้ว", total ฿2.00, paid ฿2.00, remaining ฿0.00 | `.field-kit/proof/AC8-pos-paid.png` |

Not re-run on the real phone: duplicate slip, wrong account, provider down. They were proven on the emulator in round 2 (below), and the copy map is covered by `slip-copy.test.ts` / `slip-scanner.test.tsx`.

### Round 2 — Android emulator (methee, 2026-12-14; screenshots on methee's machine, not in this checkout)
Emulator `Medium_Phone_API_36.1`, real backend + ngrok, EasySlip live, real ฿1 transfers by Metee to his own PromptPay.
| Case | Result | Screenshot (methee's `.field-kit/proof/`) |
|---|---|---|
| Scan slip QR → verified (and again on the fixed build `72220cad`) | ✅ POS "ชำระครบแล้ว ฿0.00"; DB `confirmed_via=slip_verify` | `AC-slip-success-dark.png`, `AC-slip-success-real-fixedbuild-{dark,light}.png` |
| Same slip again | ✅ "สลิปนี้ใช้แล้ว", bill stays pending | `AC-slip-duplicate-{dark,light}.png` |
| Slip to another account | ✅ "โอนเข้าบัญชีอื่น" | `AC-slip-wrong-account-dark.png` |
| EasySlip down (invalid key, 401) | ✅ "ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS" | `AC-slip-service-unavailable-dark.png` |
| `ถ่ายรูปแทน` on the emulator | ❌ the emulator webcam returns black stills → 422 `SLIP_INVALID` (closed by round 3) | `AC-slip-photo-unreadable-dark.png` |
| Photo-path result screens in mock mode (outcomes forced, edit not committed) | ✅ dark + light | `AC-slip-*-photo-dark.png`, `AC-slip-*-light.png` |
| F4 tokens restyle existing warning Alerts: `LoginView`, `IssueAlert`, `ConnectionBanner` | ✅ dark + light (the colour comes from the new `global.css` tokens; those files are not in the diff) | `F4-*-{dark,light}.png` |

## AC check
All screenshots are in this checkout's `.field-kit/proof/` (untracked). `-mock` = the dev build on the phone with `EXPO_PUBLIC_USE_MOCKS=1`, outcomes forced by temporary edits that were reverted (see Fix round 1); `-device` = real mode, real API.

| AC | Met? | Evidence |
|---|---|---|
| 1 | ✅ tests + device | `table-summary-slip.test.tsx`, `table-summary-slip-rows.test.tsx`; layout after #10: `AC1-summary-sheet-layout-device-{dark,light}.png`, `AC1-summary-sheet-layout-mock-{dark,light}.png`; round 3: `AC1-table-summary-pending-device-dark.png` |
| 2 | ✅ tests + mock | `pending-parts.test.ts`, `table-summary-slip-rows.test.tsx`; `AC2-part-picker-mock-{dark,light}.png` |
| 3 | ✅ tests + mock | `slip-scanner-rows.test.tsx`; `AC3-permission-denied-mock-{dark,light}.png` |
| 4 | ✅ tests + mock | `slip-scanner.test.tsx` (ย้อนกลับ disabled restored), `slip-scanner-rows.test.tsx`; `AC4-checking-photo-mock-{dark,light}.png` — checking from the **photo** source; the QR-source checking screen is the same `SlipChecking` component but could not be held on screen without a QR in front of the camera |
| 5 | ✅ tests | `slip-scanner.test.tsx`, `useSlipScanner.test.tsx` |
| 6 | ✅ tests + device + mock | `slip-copy.test.ts`, `slip-scanner-rows.test.tsx`; real phone, used slip: `AC6-slip-used-device-{dark,light}.png`; mock: `AC6-rescan-alert-mock-*`, `AC6-money-panel-mock-*`, `AC6-pos-panel-mock-*`, `AC6-gone-panel-mock-*`, `AC6-forbidden-panel-mock-*` (dark + light each) |
| 7 | ✅ tests + mock | `useSlipScanner.test.tsx`, `slip-scanner-rows.test.tsx`; `AC7-network-alert-mock-{dark,light}.png` |
| 8 | ✅ real device (POS half partial) | round 3 table; fix round 1: `AC8-slip-success-device-r1-{dark,light}.png`, POS `AC8-pos-table-paid-after-phone-scan.png` and `-2.png` (table drawer "ชำระครบแล้ว", ฿0.00 left — **not** the checkout panel's "ยืนยันสลิปแล้ว"), DB `confirmed_via=slip_verify` on `ef7d4911` and `1880f659` |
| 9 | ✅ tests + mock | `resize-slip-image.test.ts`, `slip-scanner-rows.test.tsx`; `AC9-photo-frame-mock-{dark,light}.png`, `AC9-capture-failed-mock-{dark,light}.png` |
| F4 | ✅ device + mock | `F4-ConnectionBanner-device-{dark,light}.png` (API stopped ~8 s), `F4-IssueAlert-device-{dark,light}.png`, `F4-LoginView-signed-out-mock-{dark,light}.png` |

## Found, not fixed
1. **Phone tables list does not refresh when the POS creates a PromptPay QR.** `TABLE_EVENTS` (`app/mobile/src/lib/realtime/socket.ts:17`) covers visit and staff-call events only. Creating a payment emits none of these, so `paymentPending` stays false until the staff member pulls to refresh. During the run, C1's sheet showed no chip until a pull-to-refresh. No AC in this brief covers it; it needs a payment event on the server or the phone (Field: backend / event scope).
2. **`barapp://auth?error=not_registered` lands on Expo's "Unmatched Route" page.** This happens on the login screen (BRIEF-022 area) when a LINE account is not staff yet. It is outside this brief.
3. **Photo readability.** 4 of 5 real photos were refused `SLIP_INVALID` before one was read. Capture → resize (height 1280, JPEG 0.8) works, but the framing and resize bound may be tight for EasySlip. This is a usability note for Field, not an AC failure (AC 9 fixes the resize).
4. ~~Chip touches the "สแกนสลิป" button~~ — gone with audit #10 (chip moved to the header row).
5. **First "สแกนสลิป" tap after the POS made a new QR showed "ไม่มียอดรอโอน — สร้าง QR ที่ POS" while the header chip read "รอโอน ฿1.00"** (fix round 1, real mode, `.field-kit/proof/found-no-parts-while-chip-device.png`). The second tap opened the scanner for the right part. Both read the same `useVisit` query (`SummaryPaymentChip.tsx:12`, `SummaryPaymentActions.tsx:52`), so a stale cached visit at tap time is the likely cause; not reproduced, not in the FIX list.
6. **POS checkout panel was not captured on "ยืนยันสลิปแล้ว".** The checkout was closed when the phone verified, so the POS showed the table drawer. FIX #1's POS half is met by the drawer + DB only; Field chose to hand off as is (session, 2026-12-14) rather than spend another ฿1 run.

## Disclosures
- **Compromises:** icons from the board are not drawn (result panels are text + HeroUI Alert); the photo/`ถ่ายรูปสลิป` shutter is a plain Pressable.
- **Files outside the code map:** `src/hooks/useSlipPermission.ts`, `src/components/payment/SlipSuccess.tsx`, `src/components/table/SummaryPaymentActions.tsx`, `src/lib/payments/discard-slip-files.ts` (split to keep the route / component size limits) · `src/components/table/PartPicker.tsx` (the code map says `components/payment/`; it sits next to its only caller, the summary sheet) · `tsconfig.json` (types) · `src/__tests__/hooks/useSlipScanner.test.tsx` (round 3, review fix) · fix round 1: `src/components/table/SummaryPaymentChip.tsx` (#7 #10), `src/components/payment/SlipChecking.tsx` (#9), `SlipPermissionDenied.tsx` and `SlipScanBody.tsx` (#8 #12, route split), `src/__tests__/app/table-summary-slip-rows.test.tsx` and `slip-scanner-rows.test.tsx` (#2), `src/__tests__/mocks/slip-mocks.test.ts` (#3), `src/mocks/tables.ts` (part id `p0000001-…` → a valid UUID, found by #3) · `.github/workflows/ci.yml` (`4eaaa36`, Field (session)).
- **Living docs / env / packages:** `expo-camera ~57.0.6`, `expo-image-manipulator ~57.0.23`, `expo-file-system ~57.0.7`, `@types/node ^24`; new Android dev build required. `pnpm-lock.yaml` also rewrites the `eslint-plugin-import@2.32.0` peer-resolution key. This is pnpm churn from adding the packages: same version, shorter key.

Work commit: `a8a333c` · CI green: https://github.com/khaijeaw65/bar-management-system/actions/runs/49170419722

### Fix round 1 — work head `db6dc03` (kj, Claude Code, Opus 5.5, 2026-12-14)
Each item reproduced first. #6–#10: the new `*-rows` tests run against the `a8a333c` screens fail exactly those 5 cases (`.field-kit/logs/unit-ui-probe.log`), then pass on the fixes. Gates after the round: lint 0, typecheck 0, unit 69 / 327, export:check 0.

- #1 [A8] ◐ real phone: used slip → "สลิปนี้ใช้แล้ว" `AC6-slip-used-device-{dark,light}.png`, payment stayed `pending`; new ฿1 → `1880f659` `completed`, `slip_verify`, phone `AC8-slip-success-device-r1-*`. POS: table drawer "ชำระครบแล้ว ฿0.00" (`AC8-pos-table-paid-after-phone-scan*.png`), **not** the checkout panel — Found, not fixed 6.
- #2 [T1] ✓ `table-summary-slip-rows.test.tsx` (6) + `slip-scanner-rows.test.tsx` (16), outcome assertions.
- #3 [T1] ✓ `slip-mocks.test.ts` parses `getMockVisit` / `verifyMockSlip` with `VisitDetailSchema` / `PaymentSchema`; it caught an invalid part UUID in `mocks/tables.ts`, fixed.
- #4 [T2] ✓ `e8f97f4`, `Approved-by: Field (e2e-change)`, Owner approvals row.
- #5 [T2] ✓ Step 0 red output recovered by replaying `e3def07` (Acceptance lock section); 4 suites were red at import — stated.
- #6 [U1] ✓ `Spinner` `summary-slip-spinner` while the visit loads or a tap waits (`refetch({ cancelRefetch: false })`).
- #7 [U1] ✓ `SummaryPaymentChip` returns no chip when the loaded visit has 0 offered parts (row test made deterministic in `db6dc03` after the pre-push run caught a timing race).
- #8 [U1] ✓ `slip-camera-starting`: Spinner + "กำลังเปิดกล้อง…", no camera, while permission loads.
- #9 [U1] ✓ `SlipChecking`: Spinner + "ตรวจกับธนาคาร — รอสักครู่ อย่าออกจากหน้านี้" (`AC4-checking-photo-mock-*`).
- #10 [U2] ✓ chip in the header row, "สแกนสลิป" directly above "สั่งออเดอร์" in `summary-actions` (`AC1-summary-sheet-layout-*`).
- #11 [U2] ✓ dark + light for AC 2, 3, 4, 6, 7, 9 and F4 ConnectionBanner / IssueAlert / LoginView — listed in AC check.
- #12 [R1] ✓ route split into `SlipScanBody` / `SlipChecking` / `SlipPermissionDenied`, 83 lines, no packed lines.
- #13 [D1] ✓ `TableSummarySheet.tsx` comment: `@gorhom/bottom-sheet` is installed; the RN Modal is kept by choice.

Temporary screenshot-only edits (reverted, `git status app/` clean): `mocks/payments.ts` (forced outcome + 15 s delay), `lib/payments/resize-slip-image.ts` (throw), `mocks/tables.ts` (2 parts), `app/login.tsx` (default reason `signed_out`). Local dev DB: venue PromptPay put back to the placeholder, test item ทดสอบสลิป hidden again; phone settings restored.

Work commit: `12992fb` · CI green: https://github.com/khaijeaw65/bar-management-system/actions/runs/49188559308
