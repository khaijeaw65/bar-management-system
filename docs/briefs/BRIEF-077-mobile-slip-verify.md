# BRIEF-077 — Staff app: scan a PromptPay slip at the table (DR-027)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (<tool>, executor agent — DR-030) · **Auditor** Cowork (fallback Codex) |
| **Decisions** | Field wrote the brief and first design · from Ready, Metee decides everything on this brief inside `app/mobile/**` / `app/frontend/**` — dependencies, design, scope / AC, brief edits, locked-e2e changes — with `Approved-by: Metee (session \| e2e-change \| decision)` and an *Owner approvals* row (DR-064) · Field keeps backend, contracts, schema, server-side auth / payment, architecture, FRD scope and the merge |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · decision = **DR-027 (Approved B)** — scan or photo, the mobile brief decides; server rules = BRIEF-025 (merged #94); copy source `docs/design/CD-03-handoff.md` slip·1–8 until the staff-app slip board exists (§9 F2) · Backlog: none — DR-027 "slip scan on the POS tablet **and** the staff app (S1)" |
| **Status** | Ready · **Revision** 7 — Field "ready 77", relayed by Metee in session, 2026-12-14 · Dry Run (BR-1…BR-10, two fresh subagents) + executor scan Rev 7 on `main` @ `8db8192a` |
| **Depends on** | BRIEF-076 merged ✅ (#223 — "สั่งออเดอร์" on the summary sheet — AC 1 / CD-29 U1; 076 needs 075) · BRIEF-062 merged ✅ · BRIEF-022 merged ✅ · BRIEF-025 merged ✅ (`verify-slip`) · CD-29 rev 1 approved ✅ · **Unblocks** none |
| **Sections on** | `e2e` `ui` `runproof` `guard` |
| **UI** | screens — **CD-29 rev 1 approved** (Field 2026-12-11) · `docs/features/staff-order-entry/ui.md` → CD-29 · snapshot `docs/features/staff-order-entry/design-source/CD-29/` (version `1796997282-3677`) · handoff `docs/design/CD-29-handoff.md` |
| **Run with** | build: strongest / high (hard flag money) · audit: strongest / high |
| **Flags** | money/auth/personal data (payment confirm) · new pattern (camera, OS permission, on-device image resize) — hard flags 1 |

## 1. Goal
A guest shows the transfer slip at the table; the waiter scans the slip's QR on the phone — or takes a photo of the slip when the QR won't read — and the bill is confirmed — the POS shows "ยืนยันสลิปแล้ว" live — without walking to the counter. Anything the bank check can't confirm goes back to the POS (manual confirm never happens on the phone, DR-027).

## 2. Scope
### In
- **Entry** — BRIEF-062 table summary sheet: "สแกนสลิป" when `currentVisit.paymentPending = true` **and** the staff has `payments:create`; hidden otherwise.
- **Find the payment** — `GET /visits/:id` → parts with `method='promptpay'` and `status='pending'` across `payments[].parts[]`:
  - 0 → Toast "ไม่มียอดรอโอน — สร้าง QR ที่ POS" (stale `paymentPending`; refetch tables).
  - 1 → scanner for that part.
  - > 1 (split, BRIEF-023 later) → small sheet "เลือกยอดที่ลูกค้าโอน" · "ส่วนที่ {partNo}/{partCount} · ฿{amount}".
- **Scanner** `src/app/slip/[paymentId].tsx` (stack, no tabs): header "สแกนสลิป — {seat}" + amount "฿{amount}" · `expo-camera` `CameraView` with QR-only barcode scanning · copy "ส่องกล้องที่ QR บนสลิป".
  - Camera permission: ask on first open; denied → notice "ไม่ได้รับสิทธิ์ใช้กล้อง" + Button "เปิดการตั้งค่า" (`Linking.openSettings()`) + "หรือยืนยันที่ POS".
  - First QR read → scanning pauses → `POST /payments/:id/verify-slip { payload }` → "กำลังตรวจสลิป…" (CD-03 slip·3).
  - `200` (`status='completed'`) → "ยืนยันสลิปแล้ว · ฿{amount}" (slip·4) → Button "กลับไปที่โต๊ะ" → tables. No further action — closing the table stays on the POS.
- **Photo fallback** (§9 F1) — secondary Button "ถ่ายรูปแทน" on the scanner (always visible under the camera view): `CameraView.takePictureAsync()` → `expo-image-manipulator` resize to longest side **1280 px**, JPEG quality **0.8**, base64 (same rule as web `app/frontend/src/lib/payment/resize-slip-image.ts:1-24`) → `POST /payments/:id/verify-slip { image }`. Never sends `payload` and `image` together (`VerifySlipSchema`). Resize or capture fails → "ถ่ายรูปไม่สำเร็จ — ลองใหม่หรือยืนยันที่ POS" + "ลองใหม่". No gallery picker (the slip is on the guest's phone).
- **Rejections** (one map `src/lib/payments/slip-copy.ts`, wording = CD-29 — see *Dry Run rules*; web `app/frontend/src/lib/payment/slip-copy.ts` is a reference only; every row ends with "ยืนยันที่ POS" where a person must decide):
  | Code | Copy | Action |
  |---|---|---|
  | `SLIP_INVALID`, `VALIDATION_ERROR` | "อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป" (web `slip-copy.ts:6-7`) | "สแกนใหม่" (resume) · "ถ่ายรูปแทน" |
  | `SLIP_PENDING` | "สลิปยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่" | "สแกนใหม่" · ghost "กลับไปที่โต๊ะ" (`Screen.dc.html:131`, `ui.md:156`) |
  | `SLIP_ALREADY_USED` · `SLIP_WRONG_RECEIVER` · `SLIP_AMOUNT_SHORT` | "สลิปนี้ใช้แล้ว" · "โอนเข้าบัญชีอื่น" · "ยอดในสลิปน้อยกว่าบิล" + "แจ้งแคชเชียร์ที่ POS" | "กลับไปที่โต๊ะ" |
  | `SLIP_RECEIVER_UNCLEAR` · `SLIP_SERVICE_UNAVAILABLE` | "ตรวจบัญชีรับไม่ชัด — ยืนยันที่ POS" · "ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS" | "กลับไปที่โต๊ะ" |
  | `INVALID_STATE_TRANSITION` (409) · `NOT_FOUND` (404) | "รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS" | "กลับไปที่โต๊ะ" |
  | `FORBIDDEN` (403) | "บัญชีนี้ไม่มีสิทธิ์รับชำระ" + permissions refetch | "กลับไปที่โต๊ะ" |
  | network / timeout | "ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง" | "ลองอีกครั้ง" (same body — `payload` or `image` — safe: the slip's `transRef` is UNIQUE) |
- **Setup** — `npx expo install expo-camera expo-image-manipulator expo-file-system`; `app.config.ts` plugin `["expo-camera", { cameraPermission: "ใช้กล้องเพื่อสแกน QR บนสลิปโอนเงิน", recordAudioAndroid: false }]`; **new Android dev build** (native module).

- **Dry Run rules (Rev 6, 2026-12-13):**
  - **Copy:** every title, body, note and secondary action comes from CD-29 `Screen.dc.html` `renderVals()` (PN / AL objects); the table above lists titles only. Unknown error code → the network row (`ui.md:184`). Load failure of `GET /visits/:id` → Alert "โหลดยอดไม่สำเร็จ — ลองอีกครั้ง" (`ui.md:150`, F9). **Never render `ApiError.message`** for slip codes (server text says "ยืนยันด้วยตนเอง").
  - **Dispatch on `error.code` only**, never on HTTP status (`SLIP_PENDING` / `SLIP_ALREADY_USED` are 409, other slip codes 422, service 503, `VALIDATION_ERROR` 400).
  - **Held deposit part** (DR-053): `pendingPromptPayParts` keeps only parts with `method='promptpay'`, `status='pending'` **and `qrPayload !== null`** — a held deposit part has `qrPayload: null` (`deposit-checkout.ts:163-180`) and would be rejected with 409. The chip sum uses the same filter.
  - **U1 / U4 are built here:** 062's sheet (RN `Modal`, `TableSummarySheet.tsx`) has no chip, no `GET /visits/:id` and no buttons today — add them; keep the `Modal`; close the sheet before pushing the `slip/[paymentId]` route.
  - **Timeout:** `verifySlip` per-request timeout 15 s (backend EasySlip aborts at 10 s); not on the shared client.
  - **Resize:** scale = min(1, 1280 / max(width, height)) from `takePictureAsync`; never upscale; strip any `data:` prefix.
  - **After 200 completed:** invalidate the tables and visit queries (062 has no `payment.status_changed` listener).
  - **Lost response (Q-409):** on `409 INVALID_STATE_TRANSITION` from `verify-slip`, re-read `GET /visits/:id` once; the part `completed` with `confirmedVia='slip_verify'` → success screen; otherwise the "ชำระแล้วหรือถูกยกเลิก — ดูที่ POS" row; the re-read itself fails → the network row, and its "ลองอีกครั้ง" sends the same body again (→ 409 → re-read once more).
  - **Never log or keep** the slip payload or image: no `console.*` with either, nothing persisted; photo temp files deleted (F8).
  - **Permission gate:** "สแกนสลิป" hidden while `/me/permissions` loads; the hook is `useCanCreatePayment()` (Rev 7 *Permission hook*).
  - **Android back blocked while checking** (U3) as well as the header back.

- **Dry Run rules (Rev 7, 2026-12-13 — re-walk on `origin/main` @ `27c98f5b`, after 076):**
  - **Scanner route params:** `slip/[paymentId]?visitId=&seat=&guest=` — the seat label rides in the route like `order/[visitId].tsx:21` (`?seat=`); the part (amount, `partNo`, `partCount`) is read from `useVisit(visitId)` (already cached by the sheet), and `visitId` serves the F5 re-read. Header "สแกนสลิป — {seat} · {guest}", body "{seat} · ชำระแล้ว…" (`Screen.dc.html:82,142`).
  - **Codes, not statuses:** the 404 / 403 rows are `NOT_FOUND` (`payment.service.ts:89`, `http-input.ts:6`) and `FORBIDDEN` (`permissions.guard.ts:55`). `SLIP_PENDING` and `SLIP_ALREADY_USED` are 409 (`present-payment.ts:124`, `payment.typeorm-repository.ts:131`) — `ui.md` CD-29 action table fixed in Rev 7.
  - **Server message never shown** — this brief overrides `mobile.md:65` ("shows `error.message`") for slip codes; every string comes from `slip-copy.ts`.
  - **Visit query key** `['visits', visitId]` — same as web `useCheckout.ts:47` (`mobile.md:64`: same keys as web for the same resource). The post-success invalidation uses it and `TABLES_KEY` (`useTables.ts:5`).
  - **Permission hook:** `useCanCreatePayment()` beside `useCanCreateOrders()` through the private `useHasPermission` (`useMyPermissions.ts:41-44`); `isSuccess` already hides the button while `/me/permissions` loads. A user with `payments:create` but no `orders:create` sees "สแกนสลิป" alone (076's `canOrder` gate unchanged).
  - **Chip (F7):** shown whenever `paymentPending` is true, with or without `payments:create` (board `Screen.dc.html:87`), so `getVisit` runs on open in both cases; while it loads, and when it fails, the chip reads "รอโอน" without an amount (`ui.md:149`).
  - **No Toast in the sheet (F9):** a HeroUI Toast renders under the native Modal window, so "ไม่มียอดรอโอน — สร้าง QR ที่ POS" (+ tables refetch) and "โหลดยอดไม่สำเร็จ — ลองอีกครั้ง" show as an inline `Alert` above the buttons while the sheet stays open (`ui.md:150`); `ui.md:150, 202` updated. The sheet stays an RN `Modal` (Rev 6) — this wins over `ui.md:204` "BottomSheet"; update the stale `@gorhom` comment at `TableSummarySheet.tsx:64` (it is installed, `package.json:8`).
  - **Buttons (U1):** new `summary-slip` (primary `lg`, `scan-line` icon) above 076's `summary-order`; `summary-order` gets `variant={showSlip ? 'secondary' : 'primary'}`, both `lg`; `showSlip = paymentPending && useCanCreatePayment()`, whatever the visit load state. While the visit loads, a tap on "สแกนสลิป" shows the button spinner and waits for it; after a load failure, a tap refetches first (`ui.md:130, 134, 150`). Tests assert both testIDs and their order (the `variant` prop is not on the host node). Footer "ยืนยันเองและปิดโต๊ะทำที่ POS" = new `TABLES_COPY.posNotePending` in `lib/tables/copy.ts` (beside `posNote`, `:16`).
  - **Part picker** = a content swap inside the same RN `Modal` (no nested Modal); "ยกเลิก" returns to the summary (`Screen.dc.html:41` — CD-29 wins).
  - **Sheet size:** the sheet is 87 lines (`mobile.md:89-91` limits 150 / file, 40 JSX lines / component) → the chip, slip button, Alert and picker swap live in new `components/table/SummaryPaymentActions.tsx`.
  - **Chip with 0 offered parts:** no chip (the Alert explains on tap).
  - **No new icon outside the pending branch** of the sheet: `tables-live.test.tsx:37` and `tables.test.tsx:28` (locked by earlier briefs) mock `lucide-react-native` with 3 icons; the board's `plus` on "สั่งออเดอร์" is not added.
  - **Split vs held deposit:** part picker and "ส่วนที่ {partNo}/{partCount}" copy only when **2+ offered** parts remain after the held-part filter; one offered part → single-part copy even if `partCount` is 2. The split success line ("ยังรอโอน ฿…") is computed from the visit re-read, offered parts only.
  - **Camera permission re-check:** on `AppState` → `active` the scanner calls the permission hook's `getPermission` again (pattern `useMyPermissions.ts:14-21`; `ui.md:183`) — AC 3 covers it.
  - **HeroUI has no `info` tone** (`AlertStatus` / `ChipColor` / `ToastVariant` = default·accent·success·warning·danger): board `info` → `status="default"` plus `--info-*` classes.
  - **Resize API (F6):** `ImageManipulator.manipulate(uri).resize({ width | height: 1280 })` → `renderAsync()` → `saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true })`; `manipulateAsync` is deprecated in SDK 57 and is not used.
  - **Test mocks:** `expo-camera`, `expo-image-manipulator`, `expo-file-system` and `Linking.openSettings` are mocked **inside the test files** (not `jest.setup.js`, which locks as runner config); use react-native's `Linking.openSettings` — the `expo-linking` mock (`jest.setup.js:107-129`) has none.
  - **Mock mode (`EXPO_PUBLIC_USE_MOCKS=1`):** `getMockVisit` sits beside `openMockVisit` in `mocks/tables.ts` (076's home, `lib/api/visits.ts:3`) flipping the existing **T3** to `paymentPending: true` (never T1 — `table-summary.test.tsx:64`, `tables-live.test.tsx:229`; add no seat — `tables.test.tsx:86-89`, `SeatSheet.test.tsx:48-58`) and a PromptPay part for T3's total with `qrPayload` non-null (else the filter drops it); `STAFF_PERMISSIONS` (`mocks/permissions.ts:3`) gains `payments:create`, `visits:read`; new `mocks/payments.ts` `verifyMockSlip` + `setMockSlipOutcome(code)`; the new fixtures get a schema test (`mobile.md:69`). With T3 pinned, no locked test changes (BR-8 checked on `8db8192a`), so §9 has no e2e-change row.
  - **Single-read lock:** a `useRef` set synchronously before `verifySlip` is called; AC 4 fires the 3 scans inside one `act()`.
  - **No manual confirm path:** `lib/api/payments.ts` exports only `verifySlip`; no file in `app/mobile/src` calls `mark-paid` or `/cancel` (AC 6 asserts it with a grep test). The server would accept `mark-paid` from a holder of `payments:mark_paid` (`payments.controller.ts:91-103`), so the phone is the control (DR-027).
  - **Scanner reads its part by `paymentId`** from the visit (all parts), not through the pending filter — after the post-success invalidation the part is `completed`. Header "สแกนสลิป — {seat}" with " · {guest}" only when `guestLabel` is set.
  - **Android back:** while checking (U3) — `BackHandler` (`react-native`) for the hardware button, `useNavigation().addListener('beforeRemove', …)` (`expo-router` exports `useNavigation`) and `Stack.Screen options={{ gestureEnabled: !checking }}`; `usePreventRemove` is not exported by `expo-router` and `@react-navigation/native` is not a direct dependency. Builder's choice of the exact wiring inside these APIs.
  - **Photo file cleanup (F8, SDK 57 API):** `new File(uri).delete()` from `expo-file-system` (the legacy top-level `deleteAsync` throws in 57.0.7). Both files — the capture and the resize output — are deleted right after `saveAsync` returns the base64, **before** `verifySlip` is called; `resizeSlipImage` returns `{ base64 }` only after both deletes succeed. A capture, resize or delete error → the "ถ่ายรูปไม่สำเร็จ — ลองใหม่หรือยืนยันที่ POS" row, no request (no silent catch — CORE-02). The capture file is deleted even when the resize fails.
  - **Worktree prerequisites:** `pnpm --filter @bar/contracts build`, then one `expo start` in `app/mobile` (regenerates typed routes, incl. `/slip/...` after step 5) — as BRIEF-076 §11 step 0.
  - **Run-proof media:** recordings and screenshots crop or blur the slip (names, account fragments) and never show `slipTransRef`; keep the raw recording out of git.
  - **Packages:** `npx expo install` resolves `expo-camera 57.0.6` and `expo-image-manipulator 57.0.23` today — inside the §9 rule (same 57.x); record the resolved versions in the handoff.

### Out (do NOT build here)
- Picking a slip image from the gallery · manual confirm, cash, cancel, create QR, close table — POS only (DR-009 / DR-027 "never on mobile").
- The tables-grid tile cue "รอโอน" (board `Screen.dc.html:95`) — a later brief (F11).
- Live update of the scanner from `payment.status_changed` (the 409 row covers a POS confirm in between).
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
| Call | Permission (พนักงาน has both) | Body / returns |
|---|---|---|
| `GET /visits/:id` | `visits:read` | `VisitDetail` — `payments: PaymentAttempt[]`, each `parts: Payment[]` |
| `POST /payments/:id/verify-slip` | `payments:create` | `VerifySlip { payload }` (1–128 chars) **xor** `{ image }` (raw base64 JPEG/PNG ≤ 1 MB decoded) → `200 Payment` · errors by `code` (see Dry Run rules) · service down · `409` not pending |
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Summary sheet, `paymentPending` true, with / without `payments:create` | "สแกนสลิป" shown / hidden; `paymentPending` false → hidden |
| 2 | Visit has 1 pending PromptPay part · 2 parts · 0 parts · a held deposit part (`qrPayload: null`) + the rest | scanner opens for it · part picker · "ไม่มียอดรอโอน" Toast + tables refetch · only the rest part is offered |
| 3 | Camera permission denied | notice + "เปิดการตั้งค่า"; no camera view; no request sent |
| 4 | A QR is read | exactly one `verify-slip` call with `{ payload }`, even if the camera reads the QR several times |
| 5 | `200 completed` | success screen with the amount; "กลับไปที่โต๊ะ" → tables |
| 6 | Each rejection code in §2 + an unknown code | its CD-29 copy and actions (unknown → network row); `SLIP_INVALID` / `SLIP_PENDING` → "สแกนใหม่" resumes scanning; no button or action confirms manually |
| 7 | Network timeout → "ลองอีกครั้ง" | the same body is sent again; the retry ends on the success screen when the server says completed |
| 8 | Real device + gates | POS creates a PromptPay QR for T3 → guest pays (real ฿1 — no sandbox, F12) → phone scans the slip → POS checkout shows "ยืนยันสลิปแล้ว" within ~2 s; scanning the same slip again → "สลิปนี้ใช้แล้ว"; a second ฿1 slip confirmed by "ถ่ายรูปแทน". Gates + `export:check` pass with `expo-camera` and `expo-image-manipulator` |
| 9 | "ถ่ายรูปแทน" pressed | one `verify-slip` call with `{ image }` only — base64 JPEG, longest side ≤ 1280 px; capture / resize failure → its copy, no request |

## 4. Code map
| File | Owns |
|---|---|
| `app/mobile/package.json` | — |
| `app/mobile/app.config.ts` | — |
| `src/app/slip/[paymentId].tsx` | — |
| `src/components/payment/SlipResult.tsx` | — |
| `src/components/payment/PartPicker.tsx` | — |
| `src/lib/api/payments.ts` | `verifySlip` only |
| `src/lib/payments/discard-slip-files.ts` | F8 — delete both temp files |
| `src/lib/api/visits.ts` | edit — 076 created it (`openVisit`, `visits.ts:1-15`); add `getVisit` |
| `src/lib/payments/{pending-parts,slip-copy,resize-slip-image}.ts` | — |
| `src/components/table/TableSummarySheet.tsx` (062) | edit — mounts `SummaryPaymentActions`, `summary-order` variant flip |
| `src/components/table/SummaryPaymentActions.tsx` | new — chip, "สแกนสลิป", inline Alert, part-picker swap, U4 visit load |
| `src/lib/tables/copy.ts` | `posNotePending` |
| `src/mocks/tables.ts` · `src/mocks/permissions.ts` · `src/mocks/payments.ts` (new) | `getMockVisit` + a `paymentPending` seat · `payments:create`, `visits:read` · `verifyMockSlip`, `setMockSlipOutcome` (*Dry Run rules* Rev 7) |
| `src/hooks/{useSlipScanner,useVisit}.ts` · `src/hooks/useMyPermissions.ts` | single-read lock, permission, photo, send · visit query `['visits', visitId]` · `useCanCreatePayment()` |
| `src/components/payment/SlipCamera.tsx` | camera view + frame (route stays ≤ 100 lines) |
| `src/global.css` · `pnpm-lock.yaml` | F4 tokens · lockfile for the two packages |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` | Flow 7 · R8 | what this slice delivers |
| `docs/decisions/DR-027-staff-app-slip-verify.md` | Decision (Approved B) | what the phone may and may not do |
| `docs/design/CD-03-handoff.md` | slip·1–8 | copy |
| `app/packages/contracts/src/schemas/payments.ts` | 20-50 · 96-117 | `Payment`, `PaymentAttempt.parts`, `VerifySlipSchema` |
| `app/packages/contracts/src/schemas/visits.ts` | 12-21 · 84-89 | `paymentPending`, `VisitDetail.payments` |
| `app/backend/src/modules/payment/infrastructure/http/payments.controller.ts` | 105-122 | error code list the copy map must cover |
| `app/frontend/src/lib/payment/resize-slip-image.ts` | 1-24 | resize rule (read, don't copy) |
| `app/frontend/src/lib/payment/slip-copy.ts` | 1-10 | copy wording (CD-29 wins) |
| `docs/features/staff-order-entry/ui.md` · `docs/design/CD-29-handoff.md` | CD-29 125-206 · §8, §11 | screens, states, components, token gaps |
| `app/backend/src/modules/payment/application/deposit-checkout.ts` | 95-99 · 163-180 | held deposit part |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint
pnpm --filter @bar/mobile typecheck
pnpm --filter @bar/mobile test
pnpm --filter @bar/mobile export:check
```
Acceptance set = §6 (074 §9 B2): written red at Step 0 and locked in `test(BRIEF-077): acceptance (red)`.

## 6. Acceptance test plan  *(e2e — component / unit acceptance set, 074 §9 B2)*
Copy and states from CD-29 rev 1 (`ui.md` → CD-29; exact strings = snapshot `Screen.dc.html` `renderVals()`). API module, `useMyPermissions`, `expo-camera` and `expo-image-manipulator` mocked. Fixture: visit T3 "T3 · คุณเอ", one PromptPay part `pending` ฿1,240.00 (`partNo 1, partCount 1`) · split fixture: two parts ฿620.00 `pending` (1/2, 2/2).
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | T3 `paymentPending: true` + `payments:create` · `paymentPending: true` without `payments:create` · `paymentPending: false`; `getVisit` → fixture | open the summary sheet | primary "สแกนสลิป", secondary "สั่งออเดอร์", chip "รอโอน ฿1,240.00", footer "ยืนยันเองและปิดโต๊ะทำที่ POS", 1 `getVisit` call (U4) · no "สแกนสลิป", "สั่งออเดอร์" primary, chip "รอโอน ฿1,240.00" (1 `getVisit` call, F7), footer "ชำระเงินและปิดโต๊ะทำที่ POS" · no "สแกนสลิป", no chip, no `getVisit` call · while `getVisit` is pending, and after it fails: chip "รอโอน" without amount | `src/__tests__/app/table-summary-slip.test.tsx` |
| 2 | visit parts: fixture (1 pending) · split fixture · no pending PromptPay part (only `cash` / `completed`) | `pendingPromptPayParts(visit)` · press "สแกนสลิป" | 1 part · 2 parts in `partNo` order · [] → scanner route for the part · sheet "เลือกยอดที่ลูกค้าโอน" with "ส่วนที่ 1/2" "฿620.00", "ส่วนที่ 2/2" "฿620.00" · Alert "ไม่มียอดรอโอน — สร้าง QR ที่ POS" in the open sheet + tables refetch · held fixture (deposit part `pending`, `qrPayload: null` + rest part 2/2 `qrPayload` set) → only the rest part is offered, chip = rest amount, scanner opens directly with single-part copy (no "ส่วนที่") · offered parts in every fixture have `qrPayload` non-null | `src/__tests__/lib/payments/pending-parts.test.ts` · `table-summary-slip.test.tsx` |
| 3 | camera permission `denied` | open the scanner | "ไม่ได้รับสิทธิ์ใช้กล้อง", Button "เปิดการตั้งค่า" (→ `Linking.openSettings`), "หรือยืนยันที่ POS"; no `CameraView`; no `verifySlip` call · permission granted in Settings, app returns to `active` → camera view shows without reopening the screen | `src/__tests__/app/slip-scanner.test.tsx` |
| 4 | permission granted; `verifySlip` pending | fire `onBarcodeScanned` 3 times with the same payload inside one `act()` | exactly 1 `verifySlip(id, { payload })`; "อ่าน QR แล้ว" + "กำลังตรวจสลิป…"; back button disabled (U3) | `slip-scanner.test.tsx` |
| 5 | `verifySlip` → `200 { status: 'completed' }` | read a QR | "ยืนยันสลิปแล้ว · ฿1,240.00", "ชำระแล้ว", "T3 · ชำระแล้ว — ปิดโต๊ะที่ POS"; press "กลับไปที่โต๊ะ" → tables route · split: "ยืนยันสลิปแล้ว · ฿620.00" | `slip-scanner.test.tsx` |
| 6 | `verifySlip` rejects with each code: `SLIP_INVALID`, `VALIDATION_ERROR`, `SLIP_PENDING`, `SLIP_ALREADY_USED`, `SLIP_WRONG_RECEIVER`, `SLIP_AMOUNT_SHORT`, `SLIP_RECEIVER_UNCLEAR`, `SLIP_SERVICE_UNAVAILABLE`, `INVALID_STATE_TRANSITION` (409, `getVisit` → part `completed` / `manual`), `NOT_FOUND`, `FORBIDDEN` | read a QR · then press "สแกนใหม่" (rescan rows) | copy map: "อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป" (+ "สแกนใหม่", "ถ่ายรูปแทน") · "สลิปยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่" (+ "สแกนใหม่", ghost "กลับไปที่โต๊ะ") · "สลิปนี้ใช้แล้ว" / "โอนเข้าบัญชีอื่น" / "ยอดในสลิปน้อยกว่าบิล" each + "แจ้งแคชเชียร์ที่ POS" · "ตรวจบัญชีรับไม่ชัด — ยืนยันที่ POS" · "ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS" · "รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS" (+ tables refetch) · "บัญชีนี้ไม่มีสิทธิ์รับชำระ" + "ต้องใช้สิทธิ์ เปิดบิลชำระเงิน (payments:create)" (+ permissions refetch); money / POS rows show only "กลับไปที่โต๊ะ"; "สแกนใหม่" resumes scanning (a new read → a 2nd call); no text "ยืนยันด้วยตนเอง" and no manual-confirm button or action anywhere ("ยืนยันเองที่ POS" in the CD-29 copy for `SLIP_RECEIVER_UNCLEAR`, `SLIP_SERVICE_UNAVAILABLE` and `posNotePending` is expected, `Screen.dc.html:92,147-148`); every code in the controller's error list has a map row; no `console.*` call carries the payload; a grep of `app/mobile/src` finds no `mark-paid` or `/cancel` call | `src/__tests__/lib/payments/slip-copy.test.ts` · `slip-scanner.test.tsx` |
| 7 | `verifySlip` rejects with a network error, then resolves `200` · rejects network, then 409 `INVALID_STATE_TRANSITION` with `getVisit` showing the part `completed` / `slip_verify` | read a QR · press "ลองอีกครั้ง" | "ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง" + "ส่งสลิปเดิมซ้ำได้ — ไม่ยืนยันซ้ำ" · 2nd call with the same `{ payload }` → success screen (photo path: same `{ image }`) | `slip-scanner.test.tsx` |
| 8 | real device + backend in venue-PromptPay mode | §7 run proof | as §3 AC 8 | manual — screen recording + POS screenshot in the handoff |
| 9 | `takePictureAsync` → 3024×4032 · `ImageManipulator.manipulate` chain mocked (F6) · capture rejects · resize rejects | press "ถ่ายรูปแทน" → photo frame "ถ่ายให้เห็นสลิปทั้งใบ" → press "ถ่ายรูปสลิป" | `resize({ height: 1280 })`, `saveAsync({ format: JPEG, compress: 0.8, base64: true })` → 1 `verifySlip(id, { image })`, no `payload` key; "ส่งรูปสลิปแล้ว" + "กำลังตรวจสลิป…" · capture / resize failure → "ถ่ายรูปไม่สำเร็จ — ลองใหม่หรือยืนยันที่ POS" + "ลองใหม่", no call; "สแกน QR แทน" returns to QR mode · both temp files (capture + resize output) are deleted before the `verifySlip` call; a delete error → the capture-failure copy, no call (F8) | `src/__tests__/lib/payments/resize-slip-image.test.ts` · `slip-scanner.test.tsx` |

## 7. Run proof
```text
POS creates a PromptPay QR for T3 → guest pays (real ฿1 — no sandbox, F12) → phone scans the slip → POS checkout shows "ยืนยันสลิปแล้ว" within ~2 s; scanning the same slip again → "สลิปนี้ใช้แล้ว"; a second ฿1 slip confirmed by "ถ่ายรูปแทน". Gates + `export:check` pass with `expo-camera` and `expo-image-manipulator`
```
Screenshots dark + light (`mobile.md`), one result screenshot per screen AC, listed in the handoff's *AC check*. Slip images in any recording or screenshot are cropped or blurred; no `slipTransRef` on the POS shot; raw recordings stay out of git.

## 8. UI
CD-29 rev 1 (approved 2026-12-11): entry on the summary sheet (U1, U4), part picker, scanner with QR and photo modes (U2), permission-denied, checking with back locked (U3), success, each rejection. Exact copy = snapshot `docs/features/staff-order-entry/design-source/CD-29/project/Screen.dc.html` `renderVals()`; CD-29 wins over §2 copy where they differ. Component mapping: `docs/design/CD-29-handoff.md` §8. Tokens: §9 F4.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `none` (`app/mobile/package.json` change is covered by the Pre-decided packages — `agent-boundaries.md` → Root Config)
- **Pre-decided:**
  | Package | Version | How |
  |---|---|---|
  | `expo-camera` | `~57.0.5` | `npx expo install expo-camera` in `app/mobile` (Expo 57.0.25 `bundledNativeModules.json`) — another 57.x patch is fine (record it); a different major → stop, DR |
  | `expo-image-manipulator` | `~57.0.20` | `npx expo install expo-image-manipulator` (same source) — same rule |
  | `expo-file-system` | `~57.0.7` | `npx expo install expo-file-system` (Expo 57.0.25 bundles it; today only a transitive dep of `expo`) — same rule. Source: Metee, in session, 2026-12-13 (F8, DR-064). |
  Source: Field, in session, 2026-12-11 (F1 adds the second package; `expo-camera` carried from the Rev 1–3 Draft, approved with this Draft at Ready).
  - **F1** Photo fallback on the phone: camera capture only (no gallery), resized on device to 1280 px / JPEG 0.8, sent as `{ image }`. Source: Field, in session, 2026-12-11 (Q1).
  - **F2** A staff-app slip board is drawn and approved before Ready; no "HeroUI defaults" shortcut. Source: Field, in session, 2026-12-11 (Q2).
  - **F3** Acceptance set = §6, red at Step 0, locked. Source: Field, in session, 2026-12-09 (074 §9 B2).
  - **F4** Tokens the staff app lacks (CD-29 handoff §11 rows D1–D3), added in step 1:
    - D1 feedback colours `--success`, `--success-fg`, `--success-bg`, `--warning`, `--warning-fg`, `--warning-bg`, `--info`, `--info-fg`, `--info-bg` and `--scrim` → `app/mobile/src/global.css`, dark + light blocks next to `--danger*` (`global.css:59-61, 111-113`), resolved to hex from the snapshot `tokens/colors.css` (dark 86, 138-146 · light 166, 212-220); `@theme` entries `--color-success*` / `--color-warning*` / `--color-info*` like `global.css:169-171`. They **override HeroUI's own `--success` / `--warning`** (`heroui-native/lib/module/styles/variables.css:60-64, 126-130`), so the existing `Alert status="warning"` on `LoginView.tsx:37,51`, `IssueAlert.tsx:14`, `ConnectionBanner.tsx:6` takes the design-system colour — accepted (F4 Rev 7); HeroUI's own `--*-foreground` stay as they are (dark `--warning-fg` = `--warning`, `colors.css:141-142`, so mapping it would kill contrast on solid warning surfaces); `--*-fg` is used only as text on `--*-bg` through classes (F10); screenshots of those three screens (dark + light) go in the handoff.
    - D2 radii mapped to the existing scale — no new radius token: `--r-btn` (10 px) and `--r-card` (12 px) → `rounded-xl` (the app's button and card radius today) · `--r-card-lg` (16 px) → `rounded-2xl`. HeroUI `--radius` not overridden (074 §8).
    - D3 two theme-independent tokens `--clay-1000: #12100C` and `--clay-100: #F0E6D0` (snapshot `colors.css:3, 14`) for the camera area, as literal values in `@theme inline static` (no theme block) with `@theme` entries `--color-clay-1000` / `--color-clay-100` and `--color-scrim`.
    Source: Field, in session, 2026-12-11 (D1 from the handoff; D2, D3 Field's picks).
  - **F6** Resize API = the SDK 57 `ImageManipulator.manipulate()` chain, not the deprecated `manipulateAsync`. Source: Metee, in session, 2026-12-13 (Dry Run Rev 7, DR-064 scope).
  - **F7** Chip "รอโอน ฿…" per the board: shown whenever `paymentPending` is true, with or without `payments:create`; "รอโอน" without amount while loading or after a failure. Source: Metee, in session, 2026-12-13 (Dry Run Rev 7).
  - **F8** Photo temp files (capture + resize output) are deleted right after the base64 is read, success or failure, with `expo-file-system` (§9 packages). Source: Metee, in session, 2026-12-13 (BR-10 SEC-5).
  - **F9** The 0-parts / load-failure messages are an inline `Alert` in the open sheet, not a Toast. Source: Metee, in session, 2026-12-13.
  - **F10** `--*-fg` is not mapped to HeroUI `--*-foreground`. Source: Metee, in session, 2026-12-13.
  - **F11** Tables-grid tile cue "รอโอน" is out of 077. Source: Metee, in session, 2026-12-13.
  - **F12** Run proof uses **real ฿1 transfers only** (no sandbox): one for the QR scan, one for "ถ่ายรูปแทน"; the re-scan of the first slip proves "สลิปนี้ใช้แล้ว". Source: Metee, in session, 2026-12-13.
  - **F4 Rev 7** D1 tokens keep the HeroUI names and override them (existing warning Alerts restyle). Source: Metee, in session, 2026-12-13 (Dry Run Rev 7).
  - **F5** Lost-response recovery: on 409 `INVALID_STATE_TRANSITION` re-read `GET /visits/:id`; completed via slip → success. No contract change. Source: Field, in session, 2026-12-13.
  - Entry only from the table summary sheet · manual confirm never on the phone (DR-027).

## 10. Dry Run — walk the build steps (before Ready)
To do before Ready: a **fresh agent with only this brief and the repo** walks §11 step by step (workflow §3.2). Rev 1's fact check (below) is input, not the walk.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0a | `app/mobile/package.json:5-36` · `app.config.ts:17` · `pnpm-lock.yaml` · dev build | Expo 57.0.25 bundles `expo-camera ~57.0.5`, `expo-image-manipulator ~57.0.20` ✓ · plugin options `cameraPermission`, `recordAudioAndroid` exist (`withCamera.d.ts:8,20`) · `android/` gitignored (`.gitignore:40-41`) | resolves 57.0.6 / 57.0.23 → *Dry Run rules* Packages · `expo-file-system ~57.0.7` (F8) · contracts build + typed routes → *Worktree prerequisites* · physical phone → §11 setup |
| 0 | new `__tests__/app/{table-summary-slip,slip-scanner}.test.tsx`, `__tests__/lib/payments/{pending-parts,slip-copy,resize-slip-image}.test.ts` | 076 merged ✅ · pattern `table-summary-order.test.tsx:12-43` · no camera / manipulator mock in `jest.setup.js` · `expo-linking` mock has no `openSettings` (`jest.setup.js:107-129`) | route params, resize API, mock placement, chip states → *Dry Run rules* Rev 7 + F6, F7 (all settled before the lock) |
| 1 | `src/global.css` dark ~62, light ~114, `@theme` ~172 | anchors `--danger*` 59-61 / 111-113, `--color-danger*` 169-171 · snapshot `colors.css:3,14,86,138-146,166,212-220` ✓ | HeroUI `--success` / `--warning` clash → F4 Rev 7 · `--scrim`, `--clay-*` homes → F4 D3 |
| 2 | new `lib/payments/{pending-parts,slip-copy,resize-slip-image}.ts` | `Payment.qrPayload` nullable (`contracts payments.ts:34`) ✓ · `formatMoney` (`lib/order/money.ts:16`) ✓ · web refs moved to `app/frontend/src/lib/payment/` | `info` tone → *Dry Run rules* · resize API → F6 |
| 3 | edit `lib/api/visits.ts:1-15` · new `lib/api/payments.ts`, `mocks/payments.ts` · edit `mocks/tables.ts`, `mocks/permissions.ts` | per-request timeout precedent `lib/api/orders.ts:5,22` ✓ · timeout → `ApiError(0,'NETWORK_ERROR')` (`client.ts:141-143`) ✓ · `VisitDetailSchema` (`contracts visits.ts:84-91`) ✓ | 404/403 codes, mock home, query key → *Dry Run rules* Rev 7 |
| 4 | new `app/slip/[paymentId].tsx`, `hooks/useSlipScanner.ts`, `components/payment/{SlipCamera,SlipResult}.tsx` | stack routes auto-register (`AuthGate.tsx:41-45`) ✓ · `dismissTo` precedent (`useOrderSent.ts:9,18`) ✓ · `useCameraPermissions`, `onBarcodeScanned` ✓ | params / split display / permission re-check → *Dry Run rules* Rev 7 · size limits (`mobile.md`) push the state machine into `useSlipScanner` → Builder's choice |
| 5 | `components/table/TableSummarySheet.tsx:50-86` · `hooks/useMyPermissions.ts:41-44` · `lib/tables/copy.ts:16` · new `SummaryPaymentActions.tsx`, `PartPicker.tsx`, `hooks/useVisit.ts` | "สั่งออเดอร์" (`:76-80`), footer `posNote` (`lib/tables/copy.ts:16`), `TABLES_KEY` (`useTables.ts:5`) ✓ | variant flip, footer copy, spinner, sheet size, picker form, Toast under Modal (F9), locked lucide mocks, T3 pin (BR-8), chip states → *Dry Run rules* Rev 7 + F7, F9 |
| 6 | handoff evidence | EasySlip key, venue PromptPay, two ฿1 transfers | **open — Field (§10 D)** |

**Builder's choice**
| Item | Bound |
|---|---|
| Local dev tooling (scan 2, 2b) | delete the stale gitignored `app/mobile/.expo/types` before the baseline; run `test` with `--runInBand` when the machine is loaded — record both in the handoff |
| Scanner single-read lock | inside the scanner route / hook; no global state |
| Scanner state machine split | between `useSlipScanner` and small components, inside the `mobile.md` size limits; no new shared component beyond the code map |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:53-56` | pass |
| B | Depends-on merged · no code-map overlap with briefs in flight | 062 (#179), 022 (#135), 025 (#94), 075 (#211), 076 (#223) merged ✅ · unmerged branches 065, 143, 149 touch no `app/mobile` file (`git diff --name-only origin/main...<branch>`, `8db8192a`) | pass |
| C | Design snapshot approved; tokens/font match *(ui)* | CD-29 rev 1 approved, snapshot `design-source/CD-29/` (25 files, hashes in `ui.md`) · token gaps D1–D3 → F4 | pass |
| D | Run proof feasible *(runproof · ui)* | `app/backend/.env:26` `EASYSLIP_API_KEY` set (gitignored, `app/backend/.gitignore:42`; name = `providers/config/easyslip/configuration.ts:7`) · `EASYSLIP_BASE_URL` set | pass for Ready — before step 6: Metee's PromptPay number on the local venue, two real ฿1 transfers (F12), new Android dev build on a physical phone |
| E | Every Read list section exists and names the exact rows | Rev 1 dry run rows | re-check at Ready |

Walked by a fresh subagent (only the brief + `main` @ `bd755201`), 2026-12-13, with BR-10 (money) against `audit.md` §3 in the same pass; executor scan `methee-scan-BRIEF-077` (on Rev 3) cross-checked. Gaps closed in §2 *Dry Run rules*, the code map, Read list, §11 and Open questions. Reviewed: subagent · standard · BR gaps 25 found · 25 closed (Q-409 by Field) · 2026-12-13

Rev 7 re-walk: fresh subagent, only the brief + `origin/main` @ `27c98f5b` (076 merged), 2026-12-13 — rows above. 17 gaps found · 16 closed (code: 2, 4, 8, 9, 10, 11, 12, 13, 14, 15, 16 · *Dry Run rules* Rev 7 · Metee: F4 Rev 7, F6, F7) · 1 open: run-proof setup (§10 D, Field). `ui.md` CD-29 action table: `SLIP_PENDING` / `SLIP_ALREADY_USED` statuses corrected to 409.

Rev 7 review on `main` @ `8db8192a` (Field's hand-off): `check-brief.sh` pass · two fresh subagents (brief + repo only) — (a) BR-1…BR-9 step walk: BR-1, BR-3, BR-6 failed and BR-8 conditional → 11 gaps; (b) BR-10 money / auth / personal data (SEC-1…6, INT-1…5): 7 gaps. All 18 closed in *Dry Run rules* Rev 7, the code map, §6 rows 2 / 4 / 6 / 9, §7 and F8–F11 (Metee). 2 server notes for Field outside this brief (split full-amount slip, IAM-not-enforced bypass).

Reviewed: subagent · BR-1…BR-10 · BR gaps 18 found · 18 closed · 2026-12-13

**Executor scan:** required (hard flag: money). `methee-scan-BRIEF-077` (on Rev 3, `2dcd7db3`): gaps 1–14 closed — 1 → Depends-on · 2, 2b (stale `.expo/types`, `--runInBand` under load) → Builder's choice below · 3 → Read list · 4 → CD-29 wins · 5 → F5 · 6 → 15 s timeout · 7 → 0-parts Toast · 8 → `qrPayload` filter · 9 → code map · 10 → route params · 11 → RN `Modal` · 12 → packages · 13 → §10 D · 14 → Open questions. **Re-scan on Rev 7 required before Ready** (photo mode, tokens and 076's code are new since Rev 3) — Metee, in session, 2026-12-13. **Done:** `methee-scan-BRIEF-077` Rev 7 (`main` @ `8db8192a`, 2026-12-13) — baseline lint / typecheck / test (`--runInBand`, 60 suites / 280) / export:check all exit 0 after the contracts build; SDK 57 resolutions `expo-camera 57.0.6`, `expo-image-manipulator 57.0.23`, `expo-file-system 57.0.7`; T3 pin keeps every locked test green; `SummaryPaymentActions` split fits `mobile.md:88-92`. 9 gaps closed: uncommitted Rev 7 → the Ready docs PR carries it · `expo-file-system` in Setup / 0a · F8 SDK 57 `File.delete()` before the call · AC 6 bans only "ยืนยันด้วยตนเอง" + manual-confirm actions · `SLIP_PENDING` ghost "กลับไปที่โต๊ะ" · picker "ยกเลิก" · steps 4 ↔ 5 swapped so `/slip/[paymentId]` exists for typed routes before the sheet pushes it · Android back without `usePreventRemove` · run-proof prerequisites unchanged (Field / Metee before step 6).

**Rev 1 planner check (2026-11-05, Cowork — old format, kept as evidence):**
| Check | Verified against repo | Result |
|---|---|---|
| Existing schema / entities | `contracts/src/schemas/payments.ts:20-50` (`Payment.method/status/partNo/partCount/amount`, `PaymentAttempt.parts`) · `payments.ts:88-105` (`VerifySlipSchema` payload xor image) · `visits.ts:76-80` (`VisitDetail.payments`) · `visits.ts:12-21` (`currentVisit.paymentPending`) | all exist |
| Wiring & protected files | `backend/src/modules/payment/infrastructure/http/payments.controller.ts:102-119` (route, `payments:create`, error list) · `payment/application/payment.service.ts:121-123` (not promptpay / not pending → 409) · `payment.service.ts:315-317` (`payment.status_changed` to staff room → POS live) · `venue/infrastructure/http/visits.controller.ts:65-66` (`GET /visits/:id`, `visits:read`) · `IamCore.ts:79-92` (พนักงาน: `payments:create`, `visits:read`) · `app/mobile/package.json` (app package — Pre-decided item below) · `app/mobile/app.config.ts:17` (plugins list) | `app/mobile/package.json` changes only via the Pre-decided item; `app.config.ts` is not protected |
| Packages & peer versions | `npm view expo-camera`: 57.x line is `57.0.4`–`57.0.6` (latest 58.x is for SDK 58) · app on `expo ~57.0.25` | **`expo-camera ~57.0.6`** via `npx expo install` (keeps SDK 57) |
| Gate scripts exist | `app/mobile/package.json:45-48` | all exist |
| E2e harness & isolation | n/a — no mobile e2e harness | component + unit |
| Dependencies merged · overlap | BRIEF-025 merged ✅ (#94) · **062, 022 not merged** | **stays Draft** · shares the 062 summary-sheet file with 076 → never in parallel with 076 |
| UI tokens & components | HeroUI Native `alert`, `button`, `spinner`, `bottom-sheet` present · camera view is `expo-camera` (no HeroUI equivalent) | none missing |
| Contract nullability vs DB | `payments.ts:29-35` (`confirmedVia`, `slipTransRef`, `slipAmount` nullable) | UI reads only `amount`, `status`, `partNo`, `partCount` (non-null) |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0a | Install `expo-camera` + `expo-image-manipulator` + `expo-file-system` (§9 versions) + `app.config.ts` plugin + new dev build boots — **before** the lock, so the tests can mock them | `export:check` green, app opens | — |
| 0 | Contracts build + one `expo start` (typed routes), baseline green · write §6 tests (mocks inside the test files), run red, commit `test(BRIEF-077): acceptance (red)` | red + locked | — |
| 1 | F4 tokens in `global.css` | lint green | — |
| 2 | `lib/payments/pending-parts.ts` (held-part filter) + `slip-copy.ts` (CD-29 copy, code dispatch) + `resize-slip-image.ts` | unit green | 2, 6, 9 |
| 3 | `lib/api/payments.ts` `verifySlip()` (15 s, payload xor image), `getVisit()` + mocks (each code) | unit green | 4–7, 9 |
| 4 | Scanner route `src/app/slip/[paymentId].tsx` + `useSlipScanner` + `SlipCamera` + `SlipResult` (permission, `useRef` single-read lock, photo mode + F8 file cleanup, back lock, results); then one `expo start` to regenerate typed routes with `/slip/[paymentId]` | component green · typecheck green | 3–7, 9 |
| 5 | Summary sheet: `SummaryPaymentActions` (chip + U4 load, U1 buttons, inline Alert, part picker) pushing the step-4 route; `useCanCreatePayment` | component green · typecheck green | 1, 2 |
| 6 | Run proof with real ฿1 slips (scan + photo, F12) — §7 setup | all gates green | all |

### Run-proof setup (Metee's local stack — Claude guides him step by step)
1. Field sends the EasySlip API key to Metee privately → `EASYSLIP_API_KEY=` in `app/backend/.env` (never committed).
2. Metee sets **his own** PromptPay number on his local venue: POS → ตั้งค่า → การชำระเงิน (or `PATCH /api/venue/payment-settings {"promptpayId":"<his number>","promptpayIdType":"mobile"}`), backend in own-PromptPay mode.
3. A ฿1 bill on T3 (a ฿1 test menu item or order), POS creates the PromptPay QR; transfer ฿1 from a **different** account; second ฿1 bill + transfer for the photo path. Re-scanning the first slip shows "สลิปนี้ใช้แล้ว" (no new transfer).
4. `EXPO_PUBLIC_API_URL` = his ngrok domain; Android dev build on a **physical phone** (camera).
5. After the run: remove his PromptPay number from the local venue if he shares the DB with anyone (run proofs restore what they change).

## Open questions (Metee decides on this brief — DR-064; Field items: backend / contracts / schema / FRD scope)
- ~~**Q1 — Photo fallback?**~~ **Resolved 2026-12-11:** yes — camera capture, resized on device (§9 F1).
- ~~**Q2 — Design?**~~ **Resolved 2026-12-11:** draw a staff-app slip board first (§9 F2) — `/new-feature staff-order-entry` Stage 3.
- ~~**Q3 — Feature folder?**~~ **Resolved 2026-11-15:** covered by `features/staff-order-entry/` R8 (DR-027).
- ~~**Q-lock — mobile acceptance tests.**~~ **Resolved 2026-12-09** by 074 §9 B2 (§9 F3).
- ~~**Q-entry — AC1 needs 076's "สั่งออเดอร์".**~~ **Resolved 2026-12-13:** 077 waits for BRIEF-076 (AC1 kept per CD-29 U1).
- ~~**Q-409 — lost response, then retry gets `409 INVALID_STATE_TRANSITION`.**~~ **Resolved 2026-12-13 (Field):** as recommended — on that 409 re-read `GET /visits/:id` (already used here, `visits:read`); part `completed` with `confirmedVia='slip_verify'` → success screen, else the "ชำระแล้วหรือถูกยกเลิก — ดูที่ POS" row. No contract change.

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-11-05 | Initial Draft (Cowork) — mobile half of DR-027 |
| 2 | 2026-11-15 | Reshaped to the field-kit 0.1.0 brief template (workflow Rev 24): Sections on / Flags replace Size / Audit depth; Read list, Code map, Run proof, Dry Run step-walk added (to do before Ready); Tasks folded into check D; local Sonar dropped (opt-in per brief). No scope or AC change. |
| 3 | 2026-11-15 | Linked to `features/staff-order-entry/` (Link row, Read list); feature-folder question resolved. |
| 4 | 2026-12-11 | Field decisions in session: F1 photo fallback (camera capture, `expo-image-manipulator ~57.0.20`, AC 9) · F2 staff-app slip board before Ready (blocks Ready) · F3 `e2e` on. `expo-camera` pinned to Expo 57.0.25 bundled `~57.0.5`. Header aligned to 074 Rev 4 (UI, Run with); 022 now merged. |
| 5 | 2026-12-11 | CD-29 rev 1 approved (header UI row + §6 rows written by the CD session) · stale Status / Depends-on / §8 / check C refreshed · F4 tokens: D1 feedback colours + `--scrim` from the snapshot, D2 radii mapped to `rounded-xl` / `rounded-2xl` (Field), D3 two camera tokens (Field). Still Draft: waits for BRIEF-062, then the Dry Run. |
| 5 | 2026-12-12 | Decisions row: in-design deviations delegated to Metee (DR-057). No scope / AC change. |
| 6 | 2026-12-13 | Dry Run (fresh subagent + BR-10 money): held-part filter `qrPayload !== null`, CD-29 copy as the only source, dispatch on `code`, never show server messages, U1 / U4 built in 062's `Modal` sheet, 15 s timeout, resize bound, post-success invalidation, no logging of slips, Android back lock, install before the lock (step 0a), code map + Read list fixed, run-proof setup for Metee's local stack. Field 2026-12-13: wait for BRIEF-076 (AC1 kept); Ready later, build after 075 → 076. Q-409 → F5 (Field). |
| 6 | 2026-12-13 | Decisions row: Metee owns this brief from Ready (DR-064, replaces DR-057). No scope / AC change. |
| 7 | 2026-12-13 | Dry Run re-walked on `origin/main` after 076 merged (fresh subagent): route params, `NOT_FOUND` / `FORBIDDEN` codes, query key, `useCanCreatePayment`, Toast after closing the Modal, no new icons, split vs held display, permission re-check, `info` → default, test mocks in test files, mock-mode twins, moved web paths, `global.css` anchors. Metee (DR-064 scope): F4 tokens override HeroUI, F6 new resize API, F7 chip per board (AC 1, 3, 9 updated). Executor scan on Rev 3 closed; re-scan on Rev 7 before Ready. `ui.md` slip statuses fixed. Then, on Field's hand-off (`main` @ `8db8192a`): `check-brief.sh` pass, BR-1…BR-9 walk + BR-10 risk (two fresh subagents), 18 gaps closed — U1 button flip, T3 mock pin (no locked-test change), held / split fixtures, `useRef` lock, 409 re-read failure, verifySlip-only API + no mark-paid grep, run-proof media rule, worktree prerequisites, `SummaryPaymentActions` split; Metee: F8 delete photo files (`expo-file-system ~57.0.7`), F9 inline Alert instead of Toast, F10 no `-foreground` mapping, F11 tile cue out. `ui.md:150, 202` updated. Metee: executor re-scan on Rev 7 required before Ready; F12 run proof with real ฿1 only. Executor scan Rev 7 recorded (baseline green) and its 9 gaps closed: `expo-file-system` install, F8 `new File(uri).delete()` before the call, AC 6 wording, `SLIP_PENDING` ghost button, picker "ยกเลิก", steps 4 ↔ 5 (typed routes), Android back APIs. |
| 7 | 2026-12-14 | **Ready** — Field "ready 77" (relayed by Metee in session). EasySlip key confirmed in `app/backend/.env` (check D). From here Metee decides on this brief (DR-064). |
