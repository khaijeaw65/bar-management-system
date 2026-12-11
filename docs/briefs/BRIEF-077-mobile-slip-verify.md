# BRIEF-077 — Staff app: scan a PromptPay slip at the table (DR-027)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (Metee, executor agent — DR-030) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · decision = **DR-027 (Approved B)**; server rules = BRIEF-025 (merged #94); copy from `docs/design/CD-03-handoff.md` slip·1–8 — no staff-app CD exists (Q2) · Backlog: none — DR-027 "slip scan on the POS tablet **and** the staff app (S1)" |
| **Status** | Draft · **Revision** 3 |
| **Depends on** | **BRIEF-062 merged** (table summary sheet) · BRIEF-022 (client) · BRIEF-025 merged ✅ (`verify-slip`) — 062 / 022 not merged · **Unblocks** none |
| **Sections on** | `ui` `runproof` `guard` |
| **Flags** | money/auth/personal data (payment confirm) · new pattern (camera + OS permission) — hard flags 1 |

## 1. Goal
A guest shows the transfer slip at the table; the waiter scans the slip's QR on the phone and the bill is confirmed — the POS shows "ยืนยันสลิปแล้ว" live — without walking to the counter. Anything the bank check can't confirm goes back to the POS (manual confirm never happens on the phone, DR-027).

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
- **Rejections** (one map `src/lib/payments/slip-copy.ts`, wording = web `slip-copy.ts`; every row ends with "ยืนยันที่ POS" where a person must decide):
  | Code | Copy | Action |
  |---|---|---|
  | `SLIP_INVALID`, `VALIDATION_ERROR` | "อ่านสลิปไม่ได้ — สแกนใหม่" | "สแกนใหม่" (resume) |
  | `SLIP_PENDING` | "สลิปยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่" | "สแกนใหม่" |
  | `SLIP_ALREADY_USED` · `SLIP_WRONG_RECEIVER` · `SLIP_AMOUNT_SHORT` | "สลิปนี้ใช้แล้ว" · "โอนเข้าบัญชีอื่น" · "ยอดในสลิปน้อยกว่าบิล" + "แจ้งแคชเชียร์ที่ POS" | "กลับไปที่โต๊ะ" |
  | `SLIP_RECEIVER_UNCLEAR` · `SLIP_SERVICE_UNAVAILABLE` | "ตรวจบัญชีรับไม่ชัด — ยืนยันที่ POS" · "ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS" | "กลับไปที่โต๊ะ" |
  | `409 INVALID_STATE_TRANSITION` · `404` | "รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS" | "กลับไปที่โต๊ะ" |
  | `403` | "บัญชีนี้ไม่มีสิทธิ์รับชำระ" + permissions refetch | "กลับไปที่โต๊ะ" |
  | network / timeout | "ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง" | "ลองอีกครั้ง" (same payload — safe: the slip's `transRef` is UNIQUE) |
- **Setup** — `npx expo install expo-camera`; `app.config.ts` plugin `["expo-camera", { cameraPermission: "ใช้กล้องเพื่อสแกน QR บนสลิปโอนเงิน", recordAudioAndroid: false }]`; **new Android dev build** (native module).

### Out (do NOT build here)
- Slip **photo** upload (`{ image }`) — POS only for now (Q1) · manual confirm, cash, cancel, create QR, close table — POS only (DR-009 / DR-027 "never on mobile").
- Live update of the scanner from `payment.status_changed` (the 409 row covers a POS confirm in between).
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
| Call | Permission (พนักงาน has both) | Body / returns |
|---|---|---|
| `GET /visits/:id` | `visits:read` | `VisitDetail` — `payments: PaymentAttempt[]`, each `parts: Payment[]` |
| `POST /payments/:id/verify-slip` | `payments:create` | `VerifySlip { payload }` (1–128 chars) → `200 Payment` · `422` slip rejected · `503` service down · `409` not pending |
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Summary sheet, `paymentPending` true, with / without `payments:create` | "สแกนสลิป" shown / hidden; `paymentPending` false → hidden |
| 2 | Visit has 1 pending PromptPay part · 2 parts · 0 parts | scanner opens for it · part picker · "ไม่มียอดรอโอน" Toast + tables refetch |
| 3 | Camera permission denied | notice + "เปิดการตั้งค่า"; no camera view; no request sent |
| 4 | A QR is read | exactly one `verify-slip` call with `{ payload }`, even if the camera reads the QR several times |
| 5 | `200 completed` | success screen with the amount; "กลับไปที่โต๊ะ" → tables |
| 6 | Each rejection code in §2 | its copy and action; `SLIP_INVALID` / `SLIP_PENDING` → "สแกนใหม่" resumes scanning; no screen offers manual confirm |
| 7 | Network timeout → "ลองอีกครั้ง" | the same payload is sent again; one completed payment on the server |
| 8 | Real device + gates | POS creates a PromptPay QR for T3 → guest pays (sandbox / real ฿1) → phone scans the slip → POS checkout shows "ยืนยันสลิปแล้ว" within ~2 s; scanning the same slip again → "สลิปนี้ใช้แล้ว". Gates + `export:check` pass with `expo-camera` |

## 4. Code map
| File | Owns |
|---|---|
| `app/mobile/package.json` | — |
| `app/mobile/app.config.ts` | — |
| `src/app/slip/[paymentId].tsx` | — |
| `src/components/payment/SlipResult.tsx` | — |
| `src/components/payment/PartPicker.tsx` | — |
| `src/lib/api/payments.ts` | — |
| `src/lib/api/visits.ts` | new, or edit after 076 |
| `src/lib/payments/{pending-parts,slip-copy}.ts` | — |
| BRIEF-062 table summary sheet (edit) | — |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` | Flow 7 · R8 | what this slice delivers |
| `docs/decisions/DR-027-staff-app-slip-verify.md` | Decision (Approved B) | what the phone may and may not do |
| `docs/design/CD-03-handoff.md` | slip·1–8 | copy |
| `app/packages/contracts/src/schemas/payments.ts` | 20-50 · 88-105 | `Payment`, `PaymentAttempt.parts`, `VerifySlipSchema` |
| `app/packages/contracts/src/schemas/visits.ts` | 12-21 · 76-80 | `paymentPending`, `VisitDetail.payments` |
| `app/backend/src/modules/payment/infrastructure/http/payments.controller.ts` | 102-119 | error code list the copy map must cover |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint · pnpm --filter @bar/mobile typecheck · pnpm --filter @bar/mobile test · pnpm --filter @bar/mobile export:check
```
Unit / component tests the executor writes (no mobile e2e harness — `e2e` stays off, see Q-lock):
| ACs | Kind | File (expected) |
|---|---|---|
| 2 | unit (pure) | `src/__tests__/lib/payments/pending-parts.test.ts` |
| 6 | unit | `src/__tests__/lib/payments/slip-copy.test.ts` (every code in the controller's error list has a row) |
| 3–7 | component (mock `expo-camera`, API) | `src/__tests__/app/slip-scanner.test.tsx` |
| 1 | component | table summary test from BRIEF-062 (extend) |
| 8 | manual | screen recording + POS screenshot in the handoff |

## 7. Run proof
```text
POS creates a PromptPay QR for T3 → guest pays (sandbox / real ฿1) → phone scans the slip → POS checkout shows "ยืนยันสลิปแล้ว" within ~2 s; scanning the same slip again → "สลิปนี้ใช้แล้ว". Gates + `export:check` pass with `expo-camera`
```
Screenshots dark + light (`mobile.md`), one result screenshot per screen AC, listed in the handoff's *AC check*.

## 8. UI
No staff-app board (Q2) — HeroUI Native defaults + the copy in §2 (from CD-03); Field reviews the result screenshots.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `none` (`app/mobile/package.json` change is covered by the Pre-decided item — `agent-boundaries.md` → Root Config)
- **Pre-decided (pending Field approval of this Draft):**
  | Package | Version | How |
  |---|---|---|
  | `expo-camera` | `~57.0.6` | `npx expo install expo-camera` in `app/mobile` — another 57.x patch is fine (record it); a different major → stop, DR |
  - QR payload only (no photo) · entry only from the table summary sheet · copy as §2.

## 10. Dry Run — walk the build steps (before Ready)
To do before Ready: a **fresh agent with only this brief and the repo** walks §11 step by step (workflow §3.2). Rev 1's fact check (below) is input, not the walk.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | | | |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
| 6 | | | |

**Builder's choice**
| Item | Bound |
|---|---|
| Scanner single-read lock | inside the scanner route / hook; no global state |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:45-48` (Rev 1) | exist |
| B | Depends-on merged · no code-map overlap with briefs in flight | **BRIEF-062 merged** (table summary sheet) · BRIEF-022 (client) · BRIEF-025 merged ✅ (`verify-slip`) — 062 / 022 not merged · **Unblocks** none | **open — stays Draft until merged** |
| C | Design snapshot approved; tokens/font match *(ui)* | see §8 | re-check at Ready |
| D | Run proof feasible *(runproof · ui)* | — | needs Field: dev backend in venue-PromptPay mode + `EASYSLIP_API_KEY` (old task B1); new Android dev build after `expo-camera` (executor, old B2); a real ฿1 transfer for the slip |
| E | Every Read list section exists and names the exact rows | Rev 1 dry run rows | re-check at Ready |

**Executor scan:** required (hard flag: money) — `scan BRIEF-077` before Ready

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
| 0 | Verify executor *Assumed* rows · confirm 062 + 022 merged; dev backend in venue-PromptPay mode with EasySlip key (BRIEF-025 README) | checked | — |
| 1 | `expo-camera` install + `app.config.ts` plugin + new dev build boots | `export:check` green, app opens | — |
| 2 | `lib/payments/pending-parts.ts` + `slip-copy.ts` | unit green | 2, 6 |
| 3 | `lib/api/payments.ts` `verifySlip()`, `lib/api/visits.ts` `getVisit()` + mocks (each code) | unit green | 4–7 |
| 4 | "สแกนสลิป" on the summary sheet + part picker | component green | 1, 2 |
| 5 | Scanner route: permission, single-read lock, result / rejection states | component green | 3–7 |
| 6 | Run proof with a real slip | all gates green | all |

## Open questions (for Field)
- **Q1 — Photo fallback?** BRIEF-025 also accepts `{ image }` (JPEG/PNG ≤ 1 MB). *Cowork recommends:* QR only — one package, and a slip whose QR won't scan goes to the POS, which already has photo upload. Adding photos needs `expo-image-manipulator` (resize) = second dependency.
- **Q2 — Design?** DR-027 says "CD-08 update"; no board exists. *Cowork recommends:* no new CD — HeroUI defaults + the copy in §2 (from CD-03), Field reviews the handoff screenshots.
- ~~**Q3 — Feature folder?**~~ **Resolved 2026-11-15:** covered by `features/staff-order-entry/` R8 (DR-027). Payment = sensitive domain (workflow §2 → Feature Tier). *Cowork recommends:* standalone — no new API or rule; DR-027 + BRIEF-025 already hold the decision and the server rules.
- **Q-lock — mobile acceptance tests.** The kit locks acceptance tests only when `e2e` is on; mobile has no e2e harness. *Cowork recommends:* turn `e2e` on and treat the AC-mapped component tests in §5 as the acceptance set written red at Step 0 and locked (`check-lock.sh` accepts `*.test.tsx`) — decide once for all mobile briefs.

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-11-05 | Initial Draft (Cowork) — mobile half of DR-027 |
| 2 | 2026-11-15 | Reshaped to the field-kit 0.1.0 brief template (workflow Rev 24): Sections on / Flags replace Size / Audit depth; Read list, Code map, Run proof, Dry Run step-walk added (to do before Ready); Tasks folded into check D; local Sonar dropped (opt-in per brief). No scope or AC change. |
| 3 | 2026-11-15 | Linked to `features/staff-order-entry/` (Link row, Read list); feature-folder question resolved. |
