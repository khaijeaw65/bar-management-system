# Audit — BRIEF-147 POS door fallback (type the code or search the name) and the owner's ticket report (ticketing slice T⑥)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the builder was Claude Code; assigned by the brief header) · **Date** 2026-12-14 |
| **Brief revision** | 4 · **Audited S** `14fcb90` · **Lock commit** `6347ad2` |
| **Flags** | none hard (web only, on merged API) · phone last 4 only (PS7) · locked e2e change (P-11) |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main`): `git diff 7781653...14fcb90` (56 files; `7781653` = BRIEF-151's merge, the seed base). Screenshots opened in `.field-kit/proof/`.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `ticket-door.spec.ts` AC 1 (owner, staff, `menu_writer`) · `ReservationsSubTabs.tsx` third tab, `selectedTab` by longest href · `pos-routes.ts` door rule before bookings · `AC1-door-staff-tabs.png`, `AC1-door-denied.png` |
| A2 | pass | AC 2 · `AC2-door-idle-1280.png` (crumb, h1, badge, "งานวันนี้" select "Vinyl Night vol.3 · ส. 12 ธ.ค.", counter "เข้างาน / ขาย 72 / 80", mode switch, code card, info line) |
| A3 | pass | AC 3–4 case · `useCheckIn.ts`: body `{ eventId, code }`, toast, summary invalidated, field cleared + focused in `onSettled` · `AC3-door-valid-1280.png`: green border + ใช้ได้ badge, "คุณบี · ใบที่ 1 / 2", "เช็กอินแล้ว 20:14 · Vinyl Night vol.3 · อีก 1 ใบยังไม่เข้า", ใบถัดไป (K7Q2ME), toast, 73 / 80 |
| A4 | pass | AC 3–4 case (74 / 80) · `nextCode = otherUnused[0]` (`result.ts:46`) · `AC4-door-next-ticket-1280.png` |
| A5 | pass | AC 5 case + `result.test.ts` (null name, 0 left, bad data → failed card) · `thaiDate` = `formatDay` + Bangkok year + 543 (`result.ts:27-29`, not `Intl` buddhist) · `AC5-door-wrong-event.png`: amber ผิดงาน, "Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้" |
| A6 | pass | AC 6 case · `AC6-door-search-1280.png`: card head + sub, field "บี", rows คุณบี •••• 4421 K7Q2MD ใช้แล้ว (no button) / K7Q2ME ใช้ได้ + เช็กอิน / คุณบีม M2R8TC; `AC6-door-search-empty.png` |
| A7 | pass | AC 7 case · `DoorDesk.tsx:27-30` (mode → code, then submit) · `AC7-door-checkin-from-search.png` |
| A8 | pass | `ticket-report.spec.ts` AC 8 (3 cases) · `canTicketReport` + `row.test.ts` · label `รายงานตั๋ว ${title}` (`TicketReportButton.tsx:13`) does not match `events-report.spec.ts` `/^รายงาน /` (re-run green) · action column `w-40` · `AC8-events-ticket-report-button-1280.png`: icons report · ticket · edit on Vinyl Night vol.3 only |
| A9 | pass | AC 9 · `ticket-report.ts` tiles / rows / hold lines · `AC9-ticket-report-1280.png`: tiles 80 "จาก 80 ที่ · เต็ม" (tone up), 73 "91.3 %", 7, ฿22,500.00 "30 × ฿250.00 + 50 × ฿300.00"; buyer table heads, phone under name, "· early bird", "ลบแล้ว (PDPA)"; holds card beside the table with 5 lines |
| A10 | pass | AC 10 (6 cases) · `isBeforeStart` unknown → not before (`ticket-report.ts:31-33`) · 404 → `ReportRefusal` · error → `LoadError` with board copy · `AC10-*.png` |
| A11 | pass | both specs, `main` no horizontal scroll · `AC11-ticket-report-390.png`: 2-column tiles, columns ผู้ซื้อ · ใบ · เข้างาน, holds card below · `AC11-door-valid-390.png` (full-page width 609 px from the POS top bar — *Outside* #4) |
| T1 | pass | every §6 row asserts copy, request counts and bodies; the unit `DoorScreen.test.tsx` adds P-3 / P-6 states (loading, error, change of event clears, mode keeps) |
| T2 | pass | lock `6347ad2` = first `test(BRIEF-147): acceptance (red)` (with P-11, `Approved-by: Field (e2e-change)`); red 24 failed (21 new + 3 edited lines). Post-lock: `e4b71bb` renames the `bookings.spec.ts:137` test title only — named by P-11, trailer + *Owner approvals* row. Net diff `6347ad2..14fcb90` on locked files = that title. No `.only` / `.skip` |
| P1 | pass | protected: brief (seed `ccd78fc`, Rev 4 approved in session) · locked `bookings.spec.ts:131,142` + titles, `events-cms.spec.ts:181,182` (P-11 unlock, lock trailer) · `ticketing/design.md` (§9: T⑥ row, door row, new report row) |
| P2 | pass | screens ↔ `ui`; runtime ↔ `runproof`; `guard` = design.md + P-11 |
| P3 | pass | outside the code map, each disclosed with a reason: `globals.css` (`--breakpoint-wide` 1100 px for the §8 holds-card widths, FE-10) · `lib/utils/format.ts` `maskedPhone` (door + report) · `events/_lib/when.ts` `formatDayMonth` (P-7 asks for the export) |
| F | n/a | no hard flag. PS7: phone shown as last 4 only, purged → "ลบแล้ว (PDPA)" (`format.ts` `maskedPhone`) |
| U1 | pass | `ui.md` Door (POS), Door search (POS), Report rows: door·1–10, ·9b, ·11–17 each covered by an AC; Journey2·1 pending (previous result hidden, as the board) |
| U2 | pass | screenshots match the boards' layout and copy; §8 deviations only (shared denied screen P-9, undrawn button P-8, 404 copy P-7, back link kept) |
| R1 | pass | `PermissionsGuard` untouched (web only); no type cheats; failed parses of error `data` fall back to the failed card, not invented values (`result.ts:63,72`); query params built with `URLSearchParams` (`ticket-door.ts`); components within size limits; `Tile` type read off `ReportTile` props |
| D1 | pass | `ticketing/design.md` T⑥ built, door row path, report row |
| D2 | pass | gates (lint, typecheck, unit 847, six §5 specs 91, widened 25 specs 369, bans, lock), run proof on a throwaway DB (200 ใช้ได้ "ใบที่ 2 / 2" by code order, 409 ใช้แล้ว, search 200, report 2 / 1 / 50.0 % / ฿600.00, DB state checked, DB dropped), owner approvals (2 rows), Builder's choices, disclosures |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| — | | | | | none |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Full web e2e suite not run on the branch (CI `SKIP_E2E`, "TEMP until 2026-12-14" — today); 25 related specs (369 cases) ran locally. | `ci.yml:80-84` | merge on the local run · unset `SKIP_E2E` first |
| 2 | `risk` | `docs/features/ticketing/design.md`: BRIEF-146 edits the neighbouring lines (Code map `:118`, *Slices* T⑤ `:160`) — whichever merges second will need a one-line conflict resolution. | `design.md:118-121,160-161` | resolve at merge (both edits kept) |
| 3 | `risk` | Worktree in `.claude/worktrees/brief-147-b510d8`, not `.worktrees/BRIEF-147` (AGENTS hard rule 7); third brief in flight (workflow §3.4 says two). | handoff *Disclosures* | accept · amend the rule for this tool |
| 4 | `risk` | At 390 the POS top bar is 609 px wide, so every `/pos` page scrolls sideways on a phone (draft DEFECT-023, uncommitted). | POS header | `/new-defect` → brief |
| 5 | `taste` | §7's `kill $(cat …pid)` was not run alone (the builder stopped the process trees from a script); whether it stops `nest --watch` / `next dev` children is untested. | brief §7 | fix the brief line when next touched |
| 6 | `taste` | A failed search shows its text but no retry button (P-6 asked for the text; typing again retries). | `SearchCard.tsx` | — |

## Re-audit — 2026-12-14 · `ab7830b` · merge of `main` (conflict resolution)
Auditor: Cowork (separate tool). Scope: the merge commit only (BRIEF-146 landed first as `bef3754`, conflicting in `docs/features/ticketing/design.md`, *Outside* #2).
| Check | Result | Evidence |
|---|---|---|
| Merge, not rebase | pass | `ab7830b` parents `8c1c3be` (branch H) + `bef3754` (main); lock `6347ad2` still in history, unchanged |
| No file beyond the two sides | pass | files changed vs `bef3754` = exactly the branch's own diff (`7781653..8c1c3be`); files changed vs `8c1c3be` = exactly BRIEF-146's diff; every non-`design.md` blob in `ab7830b` equals the branch's blob |
| `design.md` resolution | pass | vs `main`: the BRIEF-146 public row kept; `pos/events/door/**` → the two BRIEF-147 rows; T⑤ ✅ (146) and T⑥ ✅ (147) both kept — no other line |
| Gates on the merged tree | open | lint / typecheck / unit and the door / buy e2e have not run on `ab7830b` (BRIEF-146 changed `mocks/public-site.ts`, which the door picker reads). CI on `ab7830b` must be green before `approve merge` (e2e still skipped by `SKIP_E2E`) |
Result: the resolution is clean — PASS stands. *Outside* #7 (`risk`): run `test:e2e e2e/ticket-door.spec.ts e2e/ticket-buy.spec.ts e2e/public-site.spec.ts` locally on `ab7830b` before the merge, since CI skips e2e.
