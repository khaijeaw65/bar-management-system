# Audit — BRIEF-116 Staff run tonight's table bookings on the POS (events W4)

| | |
|---|---|
| **Auditor** | Cowork — Claude app (separate tool; assigned by brief header *Auditor Cowork*) · **Date** 2026-12-12 |
| **Brief revision** | 3 · **Audited S** `004f7be` · **Lock commit** `51e49c3` |
| **Flags** | none hard → no flag checklist applies (owner-accepted oversize, Field 2026-12-12) |
| **Recommendation** | PASS (after round 2) · history: CHANGES REQUIRED round 1 → round 2 |

Read from the main checkout (`main` = `eefea4d` = merge base of the brief branch) by ref; screenshots read from `.worktrees/BRIEF-116/.field-kit/proof/`. `git fetch` is refused from the VM (proxy 403), so `origin/main` is the Mac's last fetch — re-check that main has not moved before ship.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `venue-booking-setting.e2e-spec.ts` "returns the default 60…", "follows the owner profile save, and PATCH /venue/settings never writes it" (400 + DB still 45), "carries the field on the PATCH reply" · `menu.e2e-spec.ts:143` · run proof curl → `30` |
| A2 | pass | `bookings.spec.ts` "owner: rail → bookings with both sub-tabs", "staff: … events URL is denied" · `page.test.tsx` (event:manage only → `/pos/reservations/events`) · `pos-routes.ts` rules match P-1 · `AC2-bookings-owner.png` |
| A3 | pass | `bookings.spec.ts` "loaded…", "delayed: skeleton", "500: danger Alert with retry", "no bookings: empty state" · `LoadError` = `Alert status="danger"` |
| A4 | pass | `bookings.spec.ts` "AC 4: 7 วัน and เดือนนี้ read one range each…" · `range.test.ts` · `AC4-bookings-month.png` |
| A5 | pass | `bookings.spec.ts` "AC 5: guest requests are read-only…" · `AC3-bookings-loaded.png` (คุณดี: จากเว็บ · ยังไม่จัดโต๊ะ · รอยืนยัน, no buttons) |
| A6 | pass (test) · screenshot → #1 | `bookings.spec.ts` "AC 6: new booking (double click on save) → one POST, Toast, row" |
| A7 | pass | `bookings.spec.ts` AC 7 ×3 · `form.test.ts`, `failure.test.ts` · `AC7-booking-invalid.png` ("แก้ 4 จุด" + 4 inline messages) · `AC7-booking-busy.png` · `AC7-booking-conflict.png` |
| A8 | pass (test) · screenshot → #2 | `bookings.spec.ts` "AC 8: edit คุณเอ → prefilled, one whole-form PATCH, Toast" |
| A9 | pass | `bookings.spec.ts` AC 9 ×4 · `useBookingActions.ts` (SEAT_IN_USE → chooser, NOT_OPEN → Toast + refetch, TABLES_KEY invalidated) · `AC9-arrive-chooser.png`, `AC9-arrive-seat-in-use.png` · live `live-AC9-arrived-floor-drawer.png` |
| A10 | pass | `bookings.spec.ts` "AC 10: extend a late row +30…", "server 400 → Toast…" · `live-AC10-extended-cleared.png` (ปล่อย 19:20, badge and counter gone) |
| A11 | pass | `bookings.spec.ts` "AC 11: cancel with a paid deposit shows the PS1 note…" · `AC11-cancel-deposit.png` |
| A12 | pass | `bookings.spec.ts` "AC 12: action group per row kind" · `AC12-action-groups.png` (late row: ขยายเวลา primary; whole bar: ลูกค้ามาแล้ว only) |
| A13 | pass | `booking-warnings.spec.ts` AC 13 · `warning.ts` P-7 · `AC13-warnings-rows.png` |
| A14 | pass | `booking-warnings.spec.ts` AC 14 ×4 (oscillators 0 before a gesture, +3 per change, 0 muted) · `useBookingWarnings.ts` · `AC14-first-load-toast.png`, `AC14-soon-toast.png` |
| A15 | pass | `booking-warnings.spec.ts` AC 15 (post-lock edit, see P1) · `AC15-drawer.png` |
| A16 | pass | `booking-warnings.spec.ts` AC 16 · `floor.ts` · `TableCard.tsx` `BookingLine` outside the `<button>` · `AC16-floor-tiles.png` |
| A17 | pass | `bookings.spec.ts` "menu_writer (no reservation:write)…" · `mocks/permissions.ts` code on the `staff:` entry only · `AC17-bookings-denied.png` |
| A18 | pass | `booking-warnings.spec.ts` AC 18 ×3 (`main` fits) · `AC18-*` shots |
| T1 | pass | every §6 row has a test asserting texts / requests / state; failure cases present (400, 409 ×3, 500, empty, invalid, muted) |
| T2 | pass | lock `51e49c3` = first `test(BRIEF-116): acceptance (red)`; red output on assertions (handoff); net diff `51e49c3..004f7be` on locked files = `booking-warnings.spec.ts` 3 lines (+15 → +30, same assertions, nothing weakened) with trailer + *Owner approvals* row; no `.skip` / `.only` / `xit` |
| P1 | pass | protected paths in the diff: `menu.e2e-spec.ts` (`70667aa`), `events-cms.spec.ts` (`b2b6f6f`, matches §9 line by line), `pos-permissions.spec.ts:17` (`e2fdde8`), `booking-warnings.spec.ts` (`06ff0e0`), `DR-058` (`8690d14`), `design.md` (§9 Step 10 lines only) — each with its `Approved-by` trailer and *Owner approvals* row · see *Outside* #1 |
| P2 | pass | runtime code ↔ `runproof` (run proof recorded) · contract change ↔ `guard` + DR-058 Approved · screens ↔ `ui` |
| P3 | pass | files outside §4 (`components/reservations/**`, `lib/reservations/**`, 8 hooks, `BookingsDrawer*`, `mocks/reservations.test.ts`, `PoliciesScreen.test.tsx:69`, `VenueSettingsScreen.test.tsx` path) each listed with a reason in the handoff |
| F | n/a | no hard flag on the brief |
| U1 | pass | `ui.md` rows for the brief's screens: Bookings default / loading / empty / error / denied / 1024 / 390, Warnings, Extend menu, ⋯ menu, Floor tiles, Cancel (staff, bk·23) implemented; Bookings success bk·19–20, conflict bk·14 / bk·28 and Cancel bk·21–22 are W5 / W6, deferred by brief §2 *Out*; action-table failures (list network Alert, new 400 · 409, arrive NOT_OPEN, extend / cancel 409 → Toast + refetch) implemented |
| U2 | fail → #1, #2 | 35 shots opened; what each shows is under *Screenshots* below |
| R1 | fail → #3 · Suggests #5–#7 | diff scanned for CORE-01/02/03/04/07, FE-10/11/20/21/22/23/31/32 |
| D1 | pass | `design.md` As-is, DR-058 line under *Contract additions — E① triage*, code map rows, W4 "built — BRIEF-116" exactly as §9 · `openapi.json` regenerated · no invariant touched |
| D2 | fail → #4 | handoff has gates with exits, run proof, Builder's choices, disclosures — but S (`004f7be`) carries `06204e3`, after which the web suite was re-run only in part (booking / tables units + 5 specs) |

### Screenshots (U2)
- `AC2-bookings-owner.png` — bookings with sub-tabs การจอง (selected) + อีเวนต์, empty state; matches AC 2. (Next dev "Rendering…" badge bottom-left.)
- `AC3-bookings-loaded.png` (= `AC14-first-load-toast.png`, same bytes) — header "การจอง · พฤ. 10 ธ.ค.", chips 7 · 1 · 5 · 1, เอฟ (late) and บี (soon) on top, footer hint, Toast "เลยเวลาปล่อย · T7 คุณเอฟ" + "+1 การจองต้องดู", counter "การจอง 2". Matches AC 3, 5, 13, 14.
- `AC3-bookings-skeleton.png` / `-error.png` / `-empty.png` — five skeleton bars · danger Alert with the AC 3 copy + ลองอีกครั้ง · empty copy + จองโต๊ะ. Match.
- `AC4-bookings-month.png` — เดือนนี้, dates in the time cell, คุณเอช "26 ธ.ค. 19:00 · ถึง 02:00" (เหมาร้าน · รอเจ้าของติดต่อกลับ). Match.
- `AC6-booking-new.png` — dialog "จองโต๊ะ (โทร / แชท)" filled (คุณเค 4, 21:00 → 22:30, T6) **before** saving; busy chips correct. `live-AC6-new-booking.png` — same, before saving (คุณพรูฟ). Neither shows the AC 6 *Then* → #1.
- `AC7-booking-invalid.png` / `-busy.png` / `-conflict.png` — four inline messages + "ยังบันทึกไม่ได้ — แก้ 4 จุด" · T1 "(มีลูกค้า)" picked with the warning line · conflict Alert + "เลือกวันอื่น หรือแจ้งลูกค้า", form kept. Match.
- `AC8-booking-edit.png` — taken mid-transition: a half-transparent dialog fading out, the ⋯ menu open, Toast "ขยายเวลาแล้ว · ปล่อย 19:20". No "แก้ไขการจอง · …" title, prefilled form or "บันทึกแล้ว" Toast is readable → #2.
- `AC9-arrive-chooser.png` / `-seat-in-use.png` — "เปิดโต๊ะไหน · คุณบี 6 คน", T2 preselected · same + "T2 มีลูกค้าอยู่ — เลือกโต๊ะอื่น". Match.
- `AC10-extend-menu.png` — menu still fading in (items faint over the next row) but readable: "+15 นาที ถึง 20:00 · +30 ถึง 20:15 · +60 ถึง 20:45" → Suggest #5.
- `AC11-cancel-deposit.png` — "ยกเลิกการจอง · คุณบี 6 คน", PS1 note, ไม่ยกเลิก / ยกเลิกการจอง. Match.
- `AC12-action-groups.png` — late row ขยายเวลา primary; whole-bar คุณเจ ลูกค้ามาแล้ว only; requested rows no buttons. Match.
- `AC13-warnings-rows.png`, `AC14-soon-toast.png` — badges + left accent, counter 2 · Toast "อีก 5 นาที · C3 + C4 คุณซี" settled, ซี now second. Match.
- `AC15-drawer.png` — "การจองต้องดู · 2", hint copy, เอฟ and บี with action groups. Match.
- `AC16-floor-tiles.png` — T2 / T3 "(รวม T3)" / "(รวม T2)" + อีก 5 นาที, T7 late line + badge, T5 line, C3 / C4 lines, C1 / C2 / T4 / T6 nothing. Match.
- `AC17-bookings-denied.png` — shared denied screen, rail without การจอง, no counter. Match.
- `AC18-bookings-1024.png` — deposit text joins ที่นั่ง, no มัดจำ column. `AC18-bookings-390.png` / `-extend-sheet-390.png` (คุณบี: ถึง 21:45 / 22:00 / 22:30) / `-more-sheet-390.png` / `-drawer-390.png` / `-floor-390.png` (2 columns). Match; the top bar spills past 390 (known, disclosed).
- Live: `live-owner-show-before-30.png` (30 saved, "บันทึกแล้ว"), `live-AC13-soon-counter.png`, `live-AC16-floor-line.png`, `live-after-start-still-warned.png`, `live-AC10-extended-cleared.png`, `live-AC9-arrived-floor-drawer.png` (Toast "เปิด T4 · คุณพรูฟ 3 คน", T4 เปิดแล้ว, session drawer). Match §7.

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | U2 | AC 6 · audit.md U2 · handoff *AC check* | Must fix | `.field-kit/proof/AC6-booking-new.png`, `live-AC6-new-booking.png` | Both shots show the filled dialog before saving → one shot after บันทึกการจอง showing the dialog closed, Toast "จองแล้ว · คุณเค 21:00" (or the live "คุณพรูฟ 19:01") and the row "จองแล้ว"; AC check row 6 names it |
| 2 | U2 | AC 8 · audit.md U2 | Must fix | `.field-kit/proof/AC8-booking-edit.png` | Shot taken mid-transition (fading dialog, ⋯ menu, an extend Toast) → a settled shot of "แก้ไขการจอง · คุณเอ 4 คน" prefilled incl. the note, and/or the list after saving with Toast "บันทึกแล้ว" |
| 3 | R1 | CORE-02 | Must fix | `app/frontend/src/lib/reservations/range.ts:19` | `const [year = 0, month = 1] = date.split("-").map(Number)` invents year 0 / January for an unparsable date and builds a wrong range silently → derive the next month from a parsed `Date` (e.g. `new Date(\`${date}T00:00:00Z\`)` + `setUTCMonth(m + 1, 1)`) or throw on a malformed date; `range.test.ts` keeps passing |
| 4 | D2 | brief §5 Gates · CLAUDE.md hard rule 3 | Must fix | handoff *Gates* | Full `pnpm --filter @bar/frontend test` and `test:e2e` last ran on `bbf5a2b`; S adds `06204e3` (touches `useReservations` query key, mounted on every POS page via `BoardEvents`) → run both on the fix-round S and record exits and counts |
| 5 | U2 | audit.md U2 | Suggest | `.field-kit/proof/AC10-extend-menu.png` | Menu still fading in → retake after the animation settles (readable as is) |
| 6 | R1 | FE-31 | Suggest | `app/frontend/src/app/pos/tables/_components/TableCard.tsx:40` | JSX was already 53 lines on `main`; now 55 (new content correctly extracted to `BookingLine`) → split the tile when next touched |
| 7 | R1 | CORE-01 | Suggest | `app/frontend/src/mocks/reservations.ts` `readControls` | `JSON.parse(stored) as ReservationsControl[]` (mock-only, disclosed) → parse with a small Zod schema |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | `06ff0e0` changes the locked `booking-warnings.spec.ts` AC 15 (+15 → +30) under `Approved-by: Field (e2e-change)`; the e2e-change list handed to the auditor names `pos-permissions`, `events-cms` and `menu.e2e-spec` only. The change itself is sound (P-7: release 20:00 is "soon" at 19:56) and weakens nothing | `app/frontend/e2e/booking-warnings.spec.ts:142-146` | confirm the approval · or reject (then the test must change another way) |
| 2 | `taste` | Filter chips read "ทั้งหมด 0 · …" while loading and on error, beside the skeleton / error Alert | `AC3-bookings-skeleton.png`, `-error.png` | — |
| 3 | `taste` | One 30 s clock per caller (counter, Toast hook, floor, page) can disagree for ≤ 30 s (disclosed open Suggest) | `hooks/useBookingClock.ts` | — |

## FIX
- #1 [U2] A screenshot shows the AC 6 result after saving (dialog closed, Toast "จองแล้ว · …", row "จองแล้ว"), linked in AC check row 6.
- #2 [U2] A settled screenshot shows AC 8 (prefilled "แก้ไขการจอง · คุณเอ 4 คน" with note, and/or Toast "บันทึกแล้ว"), replacing the mid-transition one.
- #3 [R1 · CORE-02] `range.ts` derives the 1st of next month without invented defaults (or throws on a malformed date); unit tests green.
- #4 [D2 · §5] Web unit and web e2e run in full on the fix-round S; exits and counts in the handoff fix round.

## Next
▶️ **Next → kj (Claude Code)** · model strongest · effort high — round 1 runs as the brief; three of four items are proof and gate work, one is a two-line change.

```
fix BRIEF-116 — audit round 1
```

## Re-audit — 2026-12-12 · `a8abdf5` · round 1
Auditor: Cowork — Claude app (separate tool)
Scope: the four fixed findings + the fix commit `e5f0429` (`docs/rules/audit.md` §4). Code that passed round 1 is not re-opened.

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | U2 · AC 6 | pass | `AC6-booking-saved.png` — dialog closed, Toast "จองแล้ว · คุณเค 21:00", row คุณเค 4 คน · T6 · 21:00 → 22:30 "จองแล้ว", chips 8 · 1 · 6 · 1; AC check row 6 names it |
| 2 | U2 · AC 8 | pass | `AC8-booking-edit.png` — settled "แก้ไขการจอง · คุณเอ 4 คน", phone, 19:30 → 21:00, note "ขอโต๊ะริมหน้าต่าง", T5 selected, busy chips correct · `AC8-booking-saved.png` — Toast "บันทึกแล้ว", คุณเอ now on T6 |
| 3 | R1 · CORE-02 | pass | `range.ts:19-23` parses the date and throws `RangeError` on a malformed one; no invented defaults · reproduce-then-pass in the fix round (`"2026"` became `2026-02-01` → throws) · `range.test.ts` "rolls the month and the year", "throws on a malformed business date…" |
| 4 | D2 · §5 | pass | on `e5f0429`: web lint + typecheck exit 0 · web unit exit 0, 590 passed · web e2e exit 0, 317 passed; backend / contracts / mobile untouched since their full run · one load-related unit flake outside the brief disclosed, passed alone and in the full run |
| 5 | Suggest | done | `AC10-extend-menu.png` retaken settled: "+15 นาที ถึง 20:00 · +30 ถึง 20:15 · +60 ถึง 20:45" |

Fix commit diff: `range.ts`, `range.test.ts` only — nothing else changed. Suggests #6, #7 stay open (never block).

### Main moved during the audit
`main` is now `2415ff7` (BRIEF-118 #193 and BRIEF-117 #194 merged); the branch's base is still `eefea4d`. The round-1 handoff note ("`origin/main` at `cef6892`, no shared file") predates BRIEF-117's merge. BRIEF-117 touches a file this branch also changes — `docs/api/openapi.json` — and adds `shift:manage` to `PERMISSION_CODES` (contracts), which every POS consumer and the owner mock role read. Per `docs/rules/workflow.md` §3.4 (*main changes a shared file during the audit → merge it as a fix commit, compact re-audit*), the branch cannot ship as is.

**Recommendation:** CHANGES REQUIRED — one item.

## FIX (round 2)
- #8 [workflow §3.4] `origin/main` (`2415ff7` or later) merged into the branch as a fix commit; `docs/api/openapi.json` regenerated (not hand-merged) and `openapi:check` green; contracts, backend unit, web unit, web e2e and mobile typecheck re-run on the merge with exits and counts in a *Fix round 2* section; any test whose count moves with `shift:manage` reported, locked files untouched.

## Next
▶️ **Next → kj (Claude Code)** · model strongest · effort max — round 2 is one step up from the brief (strongest · high) by workflow §4; the work is a merge + gates, then a compact re-audit of the merge commit only.

```
fix BRIEF-116 — audit round 2
```

## Re-audit — 2026-12-12 · `bff78f6` · round 2
Auditor: Cowork — Claude app (separate tool)
Scope: finding #8 + the merge commit `483c2e7` (`docs/rules/audit.md` §4).

| # | Row | Result | Evidence |
|---|---|---|---|
| 8 | workflow §3.4 | pass | `483c2e7` = merge of `2415ff7` into `a8abdf5` (parents checked); every file it changes against `a8abdf5` comes from `eefea4d..2415ff7` — nothing of the brief's moved · `openapi.json` regenerated byte-identical, holds `bookingShowBeforeMin` and `/api/shifts…` · gates on the merge: `openapi:check`, contracts 295, backend unit 764, web unit 590, web e2e 317, mobile typecheck — all exit 0 · `shift:manage` reaches only the owner / manager mock roles; staff rail 6 and staff policy 14 สิทธิ์ unchanged · locked files: `git diff a8abdf5 bff78f6` on all six is empty · S `bff78f6` = handoff only · CI on `bff78f6` green (run 48978979319) |

Backend e2e and run proof not re-run in round 2: the merge changes no file of this brief, and both ran green on the brief's own code (595 passed; §7 walk) — accepted.

`main` has since moved to `c7486be` (BRIEF-126 #196, BRIEF-127 #195): stock files and docs only, no file shared with this branch → no further merge needed (§3.4 applies only to a shared file).

Open, not blocking: Suggests #6, #7 · *Outside* #1 (Field to confirm the AC 15 e2e-change `06ff0e0`; the handoff records it as approved in session 2026-12-12).

**Recommendation:** PASS.

## Next
▶️ **Next → kj (Claude Code)** · model standard · effort low — audit PASS; ship commits this report + the handoff's Work commit / CI lines as H.

```
ship BRIEF-116
```
