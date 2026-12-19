# Audit — BRIEF-077 Staff app: scan a PromptPay slip at the table

| | |
|---|---|
| **Auditor** | Claude, Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-14 — builder tools on the handoff: Claude Code (Opus 5.5, Sonnet), Antigravity |
| **Brief revision** | 7 · **Audited S** `a8a333c` · **Lock commit** `e3def07` |
| **Flags** | money / auth / personal data → SEC-1…6 · new pattern (camera, OS permission, on-device resize) — no checklist in `audit.md` §3 |
| **Recommendation** | CHANGES REQUIRED |

Read by ref from the main checkout (`main` @ `672b52c` = merge base). CI on S: green (handoff link); the `lock` job skips BRIEF-077 (`LEGACY_BRIEFS`, `4eaaa36`), so the lock was checked by hand below.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `table-summary-slip.test.tsx` "AC 1: …" ×4 · device shot `AC1-table-summary-pending-device-dark.png` (chip "รอโอน ฿1.00", primary "สแกนสลิป", secondary "สั่งออเดอร์", footer "ยืนยันเองและปิดโต๊ะทำที่ POS") |
| A2 | pass | `pending-parts.test.ts` (1 · 2 sorted · [] · held part filtered) · `table-summary-slip.test.tsx` picker + 0-parts Alert + tables refetch · single part → scanner shown on device (round 3: sheet → "สแกนสลิป — C1") |
| A3 | pass | `slip-scanner.test.tsx` "AC 3: denied camera permission…" (notice, `Linking.openSettings`, no camera view, re-check on `active`) |
| A4 | pass | `slip-scanner.test.tsx` "AC 4 & AC 5" — 3 reads in one `act()` → 1 `verifySlip(id, { payload })`; single-read `useRef` `useSlipScanner.ts:37,69-70` |
| A5 | pass | same test (success copy, `dismissTo('/(tabs)/tables')`) · device shots `AC8-slip-success-qr-device-{dark,light}.png` |
| A6 | pass | `slip-copy.test.ts` (every controller code mapped, unknown → network, no "ยืนยันด้วยตนเอง", no `mark-paid` / `/cancel` grep) · `slip-scanner.test.tsx` "AC 6: SLIP_INVALID … สแกนใหม่" · `useSlipScanner.test.tsx` (409 re-read, 403 refetch) — row gaps in T1 |
| A7 | pass | `slip-scanner.test.tsx` "AC 7" (same `{ payload }` resent → success) · `useSlipScanner.test.tsx` "409 and the visit re-read fails…" |
| A8 | **fail** | QR and photo paths verified on a real phone (Nothing A063) with real ฿1 transfers; POS shot shows the session panel "ชำระครบแล้ว". Not proven in this checkout: the re-scan of a used slip → "สลิปนี้ใช้แล้ว" (emulator only, shots on another machine, not in *AC check*) and the POS checkout showing "ยืนยันสลิปแล้ว" → finding 1 |
| A9 | pass | `slip-scanner.test.tsx` "AC 9" (`{ image }` only, both temp files deleted) · `resize-slip-image.test.ts` (height 1280, JPEG 0.8, no upscale, capture deleted on failure) — screen-level failure rows in T1 |
| T1 | **fail** | §6 rows without a test → finding 2; mock fixtures without a schema test → finding 3 |
| T2 | **fail** | Lock SHA = first `test(BRIEF-077): acceptance (red)` in `git log main..a8a333c` = `e3def07` ✓ · no `.skip` / `.only` / `xit` ✓ · post-lock change only `6de78d6` (`Approved-by: Metee (e2e-change)`, before the take-over) ✓ · net diff drops one assertion the approval row does not describe → finding 4 · Step 0 red output not in the handoff → finding 5 |
| P1 | pass | `.github/workflows/ci.yml` → `Approved-by: Field (session)` `4eaaa36` + *Owner approvals* row · `app/mobile/package.json` packages = §9 Pre-decided (57.0.6 / 57.0.23 / 57.0.7) · `@types/node` + `tsconfig.json` → `Approved-by: Metee (session)` `4945a4d` + row (DR-064, before the take-over) |
| P2 | pass | runtime code ↔ `runproof` on · no schema · packages ↔ `guard` on · screen files ↔ `ui` on |
| P3 | pass | outside the code map, each disclosed with a reason: `useSlipPermission.ts`, `SlipSuccess.tsx`, `SummaryPaymentActions`-adjacent `components/table/PartPicker.tsx`, `discard-slip-files.ts`, `tsconfig.json`, `ci.yml` (handoff *Files outside the code map*) |
| F: SEC-1 | pass | no server route added or changed (contract consumed as-is); `verify-slip` keeps its `payments:create` guard |
| F: SEC-2 | pass | `paymentId` / `visitId` come from the server's `GET /visits/:id`; ownership stays server-side (no backend change) |
| F: SEC-3 | n/a | no token / session change |
| F: SEC-4 | pass | amounts shown are the part's server `amount`; chip sum is display only (`pending-parts.ts:16-18`) |
| F: SEC-5 | pass | no `console.*` added in `app/mobile/src`; slip body kept in memory only for the retry and cleared on success / rescan (`useSlipScanner.ts:43,86`); temp files deleted before the call (`resize-slip-image.ts:24-26`); fixtures fake; screenshots show no slip or `slipTransRef` |
| F: SEC-6 | n/a | no socket / CORS change |
| U1 | **fail** | `ui.md` CD-29 rows not built: entry loading/pending spinner → finding 6 · 0 offered parts shows a chip → finding 7 · scanner·1 camera starting → finding 8 · checking spinner + second line → finding 9 |
| U2 | **fail** | Opened all 6 shots in `.field-kit/proof/`: AC1 sheet (dark) — chip and "สแกนสลิป" at the top of the scroll area, "สั่งออเดอร์" at the bottom with the tickets between (board groups them, chip in the header row) → finding 10 · QR success dark / light and photo success dark / light — "ยืนยันสลิปแล้ว · ฿1.00", "ชำระแล้ว", "C1 · ชำระแล้ว — ปิดโต๊ะที่ POS", "กลับไปที่โต๊ะ"; text only, no icon circle (disclosed compromise) · POS session panel C1 "ชำระครบแล้ว", total / paid ฿2.00, remaining ฿0.00. Missing in this checkout: AC 2, 3, 4, 6, 7, 9 and the F4 screens → finding 11 |
| R1 | **fail** | CORE-06: route lines packed to stay under the 100-line route limit → finding 12 · CORE-01 / CORE-02 / CORE-04 / CORE-07: pass on the diff (capture `catch` routes to the capture-failure row, `SlipCamera.tsx:31-33`; re-read `catch` routes to the network row, `useSlipScanner.ts:61-63`) |
| D1 | pass with a fix | brief §2 Rev 7 asks to update the stale `@gorhom` comment — not done → finding 13 · no `INVARIANTS.md` for this feature; `design.md` update not required by the brief (see *Outside*) |
| D2 | pass | gates with exits, round-3 run proof, Builder's choices inside their bounds, disclosures, *Found, not fixed* present |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A8 | AC 8 · brief §7 | Must fix | handoff *Run proof* round 3 | Re-scan of a used slip and the POS checkout result are not proven on the real phone → re-scan the first ฿1 slip on the phone ("สลิปนี้ใช้แล้ว", dark + light), and with the POS checkout open on a new ฿1 QR, scan it on the phone and screenshot the checkout showing "ยืนยันสลิปแล้ว" (`PaymentResult.tsx:23`), `slipTransRef` cropped or blurred; list both in *AC check* |
| 2 | T1 | brief §6 · CORE-03 | Must fix | `src/__tests__/app/*` | §6 rows without an outcome assertion → add them in a **new, unlocked** test file (no locked file changes): AC 1 order of `summary-slip` above `summary-order` and the chip after `getVisit` **fails** (current test asserts before the rejection settles) · AC 2 one part → `router.push('/slip/…')`, held fixture at sheet level (chip = rest amount, scanner opens directly, no "ส่วนที่") · AC 5 split "ยืนยันสลิปแล้ว · ฿620.00" · AC 6 money / POS rows show only "กลับไปที่โต๊ะ" + "แจ้งแคชเชียร์ที่ POS", `INVALID_STATE_TRANSITION` / `NOT_FOUND` refetch tables, no `console.*` carries the payload · AC 7 photo path resends the same `{ image }` · AC 9 capture reject, resize reject and delete error → "ถ่ายรูปไม่สำเร็จ — ลองใหม่หรือยืนยันที่ POS" + "ลองใหม่", no call; "ส่งรูปสลิปแล้ว"; "สแกน QR แทน" returns to QR mode |
| 3 | T1 | brief §2 *Mock mode* · `mobile.md` Mocks ("a test asserts it") | Must fix | `src/mocks/tables.ts:172-203` · `src/mocks/payments.ts:10-36` | `getMockVisit` and `verifyMockSlip` fixtures have no schema test → parse them with `VisitDetailSchema` / `PaymentSchema` in a test |
| 4 | T2 | workflow §3.3 step 0 · CORE-03 · `agent-boundaries.md` *Field-approved edits* | Must fix | `slip-scanner.test.tsx` (net `e3def07..a8a333c`) | The AC 4 assertion `getByLabelText('ย้อนกลับ')…accessibilityState.disabled === true` was replaced by a `beforeRemove` check; the *Owner approvals* row for `6de78d6` lists only awaits and resets → restore the `ย้อนกลับ` disabled assertion next to the `beforeRemove` one (the button still sets it, `[paymentId].tsx:81`), commit with `Approved-by: Field (e2e-change)` and add the row |
| 5 | T2 | workflow §3.3 step 0 ("Red output goes into the handoff") | Must fix | handoff *Acceptance lock* | No red output recorded; at `e3def07` the modules under test did not exist yet → add the Step 0 red counts and failure kind from the round-1 log; if it cannot be recovered, say so and record Field's accept as an *Owner approvals* row |
| 6 | U1 | `ui.md` CD-29 loading / pending (Summary entry) · brief §2 *Buttons (U1)* | Must fix | `SummaryPaymentActions.tsx:78` | Button only disabled while the visit loads → show the button spinner (board `loading`, `Screen.dc.html:37`) while loading and while a tap waits |
| 7 | U1 | brief §2 Rev 7 *Chip with 0 offered parts* | Must fix | `SummaryPaymentActions.tsx:18-20,68` | 0 offered parts after load → chip "รอโอน" shown → no chip (only while loading / after a failure does it read "รอโอน") |
| 8 | U1 | `ui.md` CD-29 loading (scanner·1) · Messages *Scanner* | Must fix | `[paymentId].tsx:51,62-65` | While the camera permission is loading the camera view mounts → show Spinner + "กำลังเปิดกล้อง…" and no `CameraView` until granted |
| 9 | U1 | `ui.md` CD-29 pending (scanner·5 / ·6) · Messages *Checking* · brief §2 *Copy* | Must fix | `[paymentId].tsx:66-71` | Checking shows two text lines → add the Spinner and "ตรวจกับธนาคาร — รอสักครู่ อย่าออกจากหน้านี้" (board `Screen.dc.html:54`) |
| 10 | U2 | board `Screen.dc.html:33,37` · brief §2 *Buttons (U1)* | Must fix | `TableSummarySheet.tsx:76-84` · `SummaryPaymentActions.tsx:66-82` | "สแกนสลิป" sits at the top of the scroll area, tickets between it and "สั่งออเดอร์"; chip touches the button → chip in the header row beside the seat; "สแกนสลิป" directly above "สั่งออเดอร์" in the bottom button group (gap 8); new dark shot |
| 11 | U2 | brief §7 · workflow §3.3 step 4 · brief §9 F4 | Must fix | handoff *AC check* | Screen ACs proven by tests only → one result shot per screen AC in `.field-kit/proof/` of this checkout, dark + light: AC 2 (picker or 0-parts Alert), AC 3, AC 4 checking, AC 6 (one per row kind: rescan alert, money panel, POS panel, gone, 403), AC 7 network row, AC 9 photo frame + capture failure; plus `LoginView`, `IssueAlert`, `ConnectionBanner` (F4). Mock mode (`setMockSlipOutcome`) is fine for forced outcomes |
| 12 | R1 | CORE-06 | Must fix | `[paymentId].tsx:19,50,56,65,81,84` | Props and JSX packed onto lines up to 248 columns to keep the route at 90 lines → move the permission-denied view and the camera / checking body into components and format normally; route stays ≤ 100 lines |
| 13 | D1 | brief §2 Rev 7 *No Toast in the sheet* | Must fix | `TableSummarySheet.tsx:66` | Comment says `@gorhom/bottom-sheet` "not installed" → update it (installed, `package.json:8`; the sheet stays an RN `Modal` by choice) |
| 14 | U1 | `ui.md` Messages *Success* (split) | Suggest | `SlipSuccess.tsx:18` | Split body lacks " (ส่วนที่ 2/2)" — not reachable until BRIEF-023 |
| 15 | U1 | `ui.md` *Standard questions* (accessibility) | Suggest | `SlipCamera.tsx:40-46` | Camera view has no label → `accessibilityLabel="กล้องสแกนสลิป"` |
| 16 | R1 | CORE-02 | Suggest | `useSlipPermission.ts:19` | `getPermission()` promise has no rejection path → handle it (keep the current state) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | On Android a first "Deny" keeps `canAskAgain: true`, the effect re-runs on the new permission object and asks again at once — the user sees a second OS dialog before the notice | `useSlipPermission.ts:13-15` | fix now · accept · add to `docs/rules/audit.md` |
| 2 | `taste` | A `200` with a non-`completed` status shows the "ชำระแล้วหรือถูกยกเลิก" panel without the tables refetch the 409 row does | `useSlipScanner.ts:76` | — |
| 3 | `taste` | `design.md` still says "BRIEF-074–077 (Draft)" and "`expo-camera ~57.0.6` … pending approval"; code map lacks the two other packages | `docs/features/staff-order-entry/design.md:11,85` | — |
| 4 | `taste` | The handoff cites a Rev 7 take-over changelog row; that row is on the unmerged `docs/takeover-076-077-095-148` branch, not on `main` or the brief branch | handoff *Brief check* | — |

## FIX
#1 [A8] On the real phone: re-scan of a used slip shows "สลิปนี้ใช้แล้ว" (dark + light); the POS checkout shows "ยืนยันสลิปแล้ว" after a phone scan (new ฿1, `slipTransRef` blurred); both in *AC check*.
#2 [T1] A new unlocked test file covers the §6 rows listed in finding 2 with outcome assertions.
#3 [T1] A test parses `getMockVisit` and `verifyMockSlip` with the contracts schemas.
#4 [T2] The AC 4 `ย้อนกลับ` disabled assertion is back beside the `beforeRemove` check, committed with `Approved-by: Field (e2e-change)` and an *Owner approvals* row.
#5 [T2] The handoff carries the Step 0 red output, or states it is unrecoverable with Field's accept recorded in *Owner approvals*.
#6 [U1] "สแกนสลิป" shows a spinner while the visit loads and while a tap waits for it.
#7 [U1] No chip when the loaded visit has 0 offered parts.
#8 [U1] While camera permission loads: Spinner + "กำลังเปิดกล้อง…", no camera view.
#9 [U1] Checking state shows the Spinner and "ตรวจกับธนาคาร — รอสักครู่ อย่าออกจากหน้านี้".
#10 [U2] Chip in the sheet header row; "สแกนสลิป" directly above "สั่งออเดอร์" in the bottom button group, per `Screen.dc.html:33,37`.
#11 [U2] Result screenshots (dark + light) for AC 2, 3, 4, 6, 7, 9 and the three F4 screens are in this checkout's `.field-kit/proof/` and listed in *AC check*.
#12 [R1] The route is split into components and formatted without packed lines, still ≤ 100 lines.
#13 [D1] The `@gorhom` comment in `TableSummarySheet.tsx` matches the repo.

## Next
▶️ **Next → kj (Claude Code)** · model **strongest** · effort **high** — fix round 1 as the brief's *Run with* (hard flag: money); #4 needs Field's e2e-change OK in that session.
```text
fix BRIEF-077 — audit round 1
```

## Re-audit — 2026-12-14 · `12992fb` · round 2
Auditor: Claude, Cowork (separate tool)
Scope: the 13 fixed findings + the fix commits' diff `a8a333c..12992fb` only (`docs/rules/audit.md` §4). CI on `12992fb` green (handoff link). Fix-round proof: handoff *Fix round 1* (each item reproduced first; `.field-kit/logs/unit-ui-probe.log` — the new row tests fail on the `a8a333c` screens and pass on the fixes).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | A8 | pass — Field decision | Used slip re-scanned on the real phone → "สลิปนี้ใช้แล้ว" (`AC6-slip-used-device-light.png`: panel title, "แจ้งแคชเชียร์ที่ POS", note "บิลยังรอโอน — ไม่มีการยืนยันบนโทรศัพท์", only "กลับไปที่โต๊ะ"), payment stayed `pending`. New ฿1 → `1880f659` `completed` / `slip_verify`; POS table drawer C1 "ชำระครบแล้ว", ฿3.00 paid, ฿0.00 left (`AC8-pos-table-paid-after-phone-scan.png`), no `slipTransRef` visible. The checkout panel "ยืนยันสลิปแล้ว" was not captured — **Field accepted drawer + DB as meeting AC 8 (in this session, 2026-12-14)** |
| 2 | T1 | pass | `table-summary-slip-rows.test.tsx` (order `['summary-slip','summary-order']`, chip after failure, spinner, 0-parts no chip, one part → `router.push`, held part) · `slip-scanner-rows.test.tsx` (starting, checking line, split ฿620.00, money / POS rows show only "กลับไปที่โต๊ะ", gone rows refetch tables, no `console.*` carries the payload, photo resend same `{ image }`, capture / resize / delete failure → copy + "ลองใหม่", no call, "สแกน QR แทน") — new, unlocked files |
| 3 | T1 | pass | `__tests__/mocks/slip-mocks.test.ts` parses with `VisitDetailSchema` / `PaymentSchema`; it caught an invalid part UUID, fixed in `mocks/tables.ts:193` |
| 4 | T2 | pass | `e8f97f4` adds back `getByLabelText('ย้อนกลับ')…disabled === true` beside the `beforeRemove` check (+1 line, nothing removed), `Approved-by: Field (e2e-change)`, *Owner approvals* row. No other locked file changed in the round |
| 5 | T2 | pass — Field decision | Red output in the handoff (*Acceptance lock*): replay of `e3def07` → 5 suites failed; `table-summary-slip` red on behaviour assertions, 4 suites red at import (`Cannot find module`). **Field accepted the import-red Step 0 as stated (in this session, 2026-12-14)** |
| 6 | U1 | pass | `SummaryPaymentActions.tsx:32,85` spinner while `visit.isLoading` or a tap waits (`refetch({ cancelRefetch: false })`, `:58`) |
| 7 | U1 | pass | `SummaryPaymentChip.tsx:13` — no chip when the loaded visit has 0 offered parts; "รอโอน" while loading / after failure |
| 8 | U1 | pass | `SlipScanBody.tsx:22-29` — Spinner + "กำลังเปิดกล้อง…", no camera view while permission loads |
| 9 | U1 | pass | `SlipChecking.tsx:13-16` — "ส่งรูปสลิปแล้ว" / "อ่าน QR แล้ว", Spinner, "กำลังตรวจสลิป…", "ตรวจกับธนาคาร — รอสักครู่ อย่าออกจากหน้านี้"; shot `AC4-checking-photo-mock-dark.png` shows the panel under the paused camera with shutter and "สแกน QR แทน" disabled |
| 10 | U2 | pass | `TableSummarySheet.tsx` header row holds `SummaryPaymentChip`; `summary-actions` group: "สแกนสลิป" then "สั่งออเดอร์". Device shot `AC1-summary-sheet-layout-device-dark.png`: "โต๊ะ C1" with chip "รอโอน ฿1.00" at the right, tickets, then "สแกนสลิป" (primary) directly above "สั่งออเดอร์" (secondary), footer "ยืนยันเองและปิดโต๊ะทำที่ POS" — matches `Screen.dc.html:33,37` |
| 11 | U2 | pass | Opened: AC2 picker (dark — "เลือกยอดที่ลูกค้าโอน", "ส่วนที่ 1/2 ฿620.00", "ส่วนที่ 2/2 ฿620.00", "ยกเลิก", chip "รอโอน ฿1,240.00") · AC3 denied (light — notice, "เปิดการตั้งค่า", "หรือยืนยันที่ POS", no camera) · AC4 checking (dark) · AC6 money panel (dark — "สลิปนี้ใช้แล้ว", only "กลับไปที่โต๊ะ") · AC7 network alert (dark — "ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง", "ส่งสลิปเดิมซ้ำได้ — ไม่ยืนยันซ้ำ", "ลองอีกครั้ง", ghost "กลับไปที่โต๊ะ") · AC9 capture failed (light — "ถ่ายรูปไม่สำเร็จ — ลองใหม่หรือยืนยันที่ POS", "ยังไม่ได้ส่งรูป · บิลยังรอโอนอยู่", "ลองใหม่", "กลับไปที่โต๊ะ") · F4 IssueAlert (light, warning tone). The rest are listed in *AC check*, dark + light pairs present in `.field-kit/proof/` |
| 12 | R1 | pass | Route 83 lines, longest line 117 columns; split into `SlipScanBody` (52), `SlipChecking` (19), `SlipPermissionDenied` (24), formatted one prop per line |
| 13 | D1 | pass | `TableSummarySheet.tsx` comment now says `@gorhom/bottom-sheet` is installed and the Modal is kept by choice |

New in the fix diff: nothing outside the 13 items besides the UUID fix in `mocks/tables.ts` (found by #3's test). No new `Must fix`.

### Outside the checklist (round 2)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 5 | `risk` | Handoff *Found, not fixed* 5: first "สแกนสลิป" tap after the POS made a new QR showed "ไม่มียอดรอโอน — สร้าง QR ที่ POS" while the header chip read "รอโอน ฿1.00"; second tap worked; not reproduced (`found-no-parts-while-chip-device.png`) | `SummaryPaymentActions.tsx:53-55` · `SummaryPaymentChip.tsx:11` | **accept** — Field, in this session, 2026-12-14: log it with `/new-defect` |
| 6 | `risk` | Round-1 *Outside* #1 (Android double permission prompt) still open | `useSlipPermission.ts:13-15` | not decided |

**Recommendation: PASS.** At ship, the handoff carries two *Owner approvals* rows: `Approved-by: Field (decision)` — AC 8 POS half met by the table drawer + DB (2026-12-14), and the Step 0 import-red accepted (2026-12-14).

## Next
▶️ **Next → kj (Claude Code)** · model **standard** · effort **low** — audit PASS; ship commits this report unchanged + the final handoff with the two Field decision rows.
```text
ship BRIEF-077
```
