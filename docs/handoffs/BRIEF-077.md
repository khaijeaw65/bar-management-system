# Handoff — BRIEF-077 Staff app: scan a PromptPay slip at the table

| | |
|---|---|
| **Implementer** | methee (Claude Code, Sonnet; step 0a/0/1 by Antigravity) · **Brief revision** 7 · **Date** 2026-12-14 |
| **Branch** | `feat/BRIEF-077-mobile-slip-verify` (worktree `.worktrees/BRIEF-077`) |
| **Status** | BLOCKED — AC 8 run proof partial: scan success, duplicate slip, wrong account and provider-down proven on the Android emulator with real ฿1 transfers; the `ถ่ายรูปแทน` (photo) path failed on the emulator and is not proven |

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | no errors, no warnings |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |
| Unit | `pnpm --filter @bar/mobile test` | 0 | 65 suites / 300 tests passed |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | with `expo-camera`, `expo-image-manipulator`, `expo-file-system` |

## Acceptance lock
Lock commit `e3def074` (pushed after Step 0). Later locked-file changes are listed under Owner approvals.

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date |
|---|---|---|---|
| Approved-by: Metee (session) | `4945a4d5` | `@types/node ^24` devDependency + `tsconfig` `types: ["node","jest"]` (TypeScript 6 includes no `@types` by default; the locked `slip-copy.test.ts` uses `node:fs`) | 2026-12-14 |
| Approved-by: Metee (e2e-change) | `6de78d61` | `slip-scanner.test.tsx`: `await render` / `await fireEvent.press` (RNTL v14 is async — un-awaited press left later tests unrendered), `beforeEach` resets; `resize-slip-image.test.ts`: import order (lint) | 2026-12-14 |

| Approved-by: Metee (session) | — (no commit) | Run proof on the Android emulator instead of a physical phone (DR-064, inside `app/mobile/**`) | 2026-12-14 |

## Builder's choices
| Item | Chosen | Why |
|---|---|---|
| Scanner single-read lock | `useRef` in `useSlipScanner` | camera fires several reads before a re-render |
| State machine split | `useSlipScanner` (phase, mode), `useSlipPermission`, `SlipCamera`, `SlipResult`, `SlipSuccess` | route ≤ 100 lines (90) |
| `PartPicker` | inside the same RN `Modal` as the summary sheet | no second native window |
| 0-parts / load-failure message | inline Alert in the sheet (not a Toast) | `ui.md` Rev 7 fix; Toast renders under the Modal |
| Tables refetch on 0 parts | `queryClient.prefetchQuery(TABLES_KEY, staleTime 0)` | fetches without a mounted observer, never rejects |

## Questions the brief did not answer
none

## Read beyond the Read list
`docs/rules/mobile.md` limits; TypeScript 6 `types` default (to make `@types/node` visible).

## Run proof
Android emulator `Medium_Phone_API_36.1` (dev build, Metro), real backend + ngrok, EasySlip live (`EASYSLIP_API_KEY` from `.env`, not printed), venue PromptPay set only in the local dev DB and removed afterwards. T3 bill ฿1.00 created on the POS, paid by real ฿1 transfers made by Metee.
| Case | Result | Screenshot (`.field-kit/proof/`, untracked) |
|---|---|---|
| Chip "รอโอน ฿1.00" + "สแกนสลิป" | ✅ | `AC1-table-summary-pending-dark.png` |
| Scan slip QR → verified | ✅ phone "ยืนยันสลิปแล้ว · ฿1.00"; POS "ชำระครบแล้ว ฿0.00"; DB `confirmed_via=slip_verify` | `AC-slip-success-dark.png` |
| Same slip again | ✅ "สลิปนี้ใช้แล้ว", bill stays pending | `AC-slip-duplicate-dark.png`, `AC-slip-duplicate-light.png` |
| Slip to another account | ✅ "โอนเข้าบัญชีอื่น" (EasySlip account is Field's; receiver there ≠ venue number) | `AC-slip-wrong-account-dark.png` |
| EasySlip down (invalid key, 401) | ✅ "ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS" | `AC-slip-service-unavailable-dark.png` |
| Scan slip QR → verified, **real ฿1, fixed build** (`72220cad`) | ✅ phone "ยืนยันสลิปแล้ว · ฿1.00"; DB `completed` / `slip_verify` | `AC-slip-success-real-fixedbuild-dark.png`, `AC-slip-success-real-fixedbuild-light.png` |
| `ถ่ายรูปแทน` photo → real EasySlip | ❌ not provable on the emulator. Capture + resize + send work (996×840 JPEG, request reached the API, 5 × 422 `SLIP_INVALID`), but the emulator webcam's still capture returns a black frame with a timestamp (decoded from the request body via the ngrok inspector), not the slip shown in the live preview. Needs a real phone. | `AC-slip-capture-failed-dark.png` (before fix), `AC-slip-photo-unreadable-dark.png` |
| Photo path result screens, mock mode, after fix (mock outcomes temporarily forced; edit reverted, not committed) | ✅ provider down · wrong account · success, dark + light | `AC-slip-service-unavailable-photo-dark.png`, `AC-slip-service-unavailable-light.png`, `AC-slip-wrong-account-photo-dark.png`, `AC-slip-wrong-account-light.png`, `AC-slip-success-photo-dark.png`, `AC-slip-success-light.png` |
| F4 warning recolour: `LoginView`, `IssueAlert` (dark + light) | ✅ | `F4-LoginView-dark/light.png`, `F4-IssueAlert-dark/light.png` |
| F4 `ConnectionBanner` (backend stopped >3 s, real socket) | ✅ dark + light | `F4-ConnectionBanner-dark.png`, `F4-ConnectionBanner-light.png` |
Notes: the first EasySlip key in `.env` was invalid (401 `INVALID_API_KEY`); it was replaced by Metee and the backend restarted. One test bill was confirmed manually at the POS by mistake (cashier button), then a new bill was used.

## AC check
| AC | Met? | Evidence |
|---|---|---|
| 1, 2 | ✅ tests | `table-summary-slip.test.tsx`, `pending-parts.test.ts` |
| 3–7, 9 | ✅ tests | `slip-scanner.test.tsx`, `slip-copy.test.ts`, `resize-slip-image.test.ts` |
| 8 | ⚠️ partial | emulator proof above; still open: photo path with real EasySlip (emulator camera returns black stills) → BLOCKED until a real-phone run |

## Disclosures
- **Compromises:** icons from the board are not drawn (result panels are text + HeroUI Alert); the photo/`ถ่ายรูปสลิป` shutter is a plain Pressable.
- **Files outside the code map:** `src/hooks/useSlipPermission.ts`, `src/components/payment/SlipSuccess.tsx`, `src/components/table/SummaryPaymentActions.tsx`, `src/lib/payments/discard-slip-files.ts` — split to keep route/component size limits; `tsconfig.json` (types).
- **Living docs / env / packages:** `expo-camera ~57.0.6`, `expo-image-manipulator ~57.0.23`, `expo-file-system ~57.0.7`, `@types/node ^24`; new Android dev build required.
