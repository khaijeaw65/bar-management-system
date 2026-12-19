---
id: CD-28
title: Staff app — stock (สต็อกหน้าบาร์)
revision: 1
status: review
approved_by:
approved_on:
canvas: https://claude.ai/artifact/4WkFVNr4cVg5tp5TabEMy5
canvas_version: 1796943722-f427
ds_version: 1791561405-c72e
source: docs/features/stock/design-source/CD-28/   # taken after Field approval
surfaces: [expo-staff]
sizes: [390x844, 360x780]
brief: none — stock UI brief (stage 4) cites docs/features/stock/ui.md CD-28
drs: [DR-009, DR-048]
depends_on: [CD-08, CD-14, CD-17, CD-18, CD-24]
supersedes: n/a
---

# CD-28 — Staff app: stock

Behaviour, states, action table, copy and the Field decisions live in **`docs/features/stock/ui.md` → CD-28** (single source — this handoff does not repeat them). Built on The Loft Bar Design System (real DS components; theme tweak dark / light). **Do not port canvas markup** — build with HeroUI Native + Uniwind + tokens (`docs/rules/mobile.md`).

## 0. Review items
None open. Decided 2026-12-11 (Field, in session): DR-048 A · Q1–Q6 as recommended · Q5 pain point = field research (human error: staff forget to tap เปิดของใหม่ / to report low stock while the POS stays at the counter).

## 1. Overview
See ui.md *CD-28 — Overview*. Canvas board `CD-28/overview`.

## 2. Boards
| Board | Type | States |
|---|---|---|
| `CD-28/overview` | OVERVIEW | goal, pain (field research), user, outcome, entry/exit, journeys, out of scope |
| `CD-28/journey-1` | JOURNEY | อื่นๆ → list → open Jameson (warning Toast) → แจ้งของใกล้หมด → แจ้งแล้ว (E1–E3) |
| `CD-28/journey-2` | JOURNEY | เมนูที่หมด → ยังมีของ sheet → 1 ขวด → เปิดขายต่อ → Boilermaker still out (ช้าง) (E1–E3) |
| `CD-28/stock · 390` | STATES | 1 loaded · 2 loading · 3 error · 4 filter ใกล้หมด · 5 filter empty · 6 no result · 7 offline |
| `CD-28/stock · actions` | STATES | 1 open within threshold · 2 over · 3 sold beyond · 4 undone · 5 undo expired · 6 open error · 7 request pending · 8 requested · 9 already requested · 10 request error |
| `CD-28/out · 390` | STATES | 1 loaded · 2 empty · 3 sheet one ingredient · 4 sheet 2+ · 5 keyboard · 6 pending · 7 success · 8 error · 9 validation · 10 already back on sale (Q6) |
| `CD-28/edge · 360 · สิทธิ์` | STATES | 1 360×780 + long names · 2 large text · 3 open only · 4 request only · 5 อื่นๆ without permission · 6 denied (`menu:toggle_availability`) · 7 sheet offline |
| `CD-28/flow` | FLOW MAP | screen → endpoint → where the result shows |
| `Screen` | shared | the one screen component every board mounts (`renderVals()` = sample data) |

## 3. State coverage · 4. Action table · 6. Strings · 9. Behaviour
→ `docs/features/stock/ui.md` CD-28 sections (matrix, action table, messages, behaviour decisions). Exact copy = `Screen.dc.html` `renderVals()` (TOASTS `T`, sheet `SH`).

## 5. e2e script
- **J1:** E1 tap อื่นๆ › สต็อกหน้าบาร์ → stock list, filter ทั้งหมด, sorted หมด → ใกล้หมด → ปกติ · E2 tap เปิดของใหม่ on Jameson → `POST /inventory/items/:id/open` once with a `clientKey`, warning Toast "หาย 27%" with เลิกทำ, row shows "เปิดขวดใหม่ 23:04 · ต้น" · E3 tap แจ้งของใกล้หมด on Jameson → `POST /inventory/restock-requests {itemIds:[jameson]}`, success Toast, button becomes disabled "แจ้งแล้ว".
- **J2:** E1 tab เมนูที่หมด, tap ยังมีของ on โอลด์แฟชั่น → sheet "ยังมีของ — โอลด์แฟชั่น", qty field in ขวด · E2 tap + → qty 1 · E3 tap เปิดขายต่อ → `POST /inventory/overrides {menuItemId, claimedQty: 700}` (1 × containerSize), Toast, โอลด์แฟชั่น leaves the list, Boilermaker stays with reason "ช้างดราฟต์ = 0" only.

## 7. Layout & tokens
Phone 390×844 (min 360×780): header 56 · tab bar 64 (4 tabs, อื่นๆ active, CD-24 F4) · body padding 12/16 · row buttons 44 · sheet buttons 52 · Toast bottom 76 (top 64 while a sheet is open) · sheet radius 20 top. Tokens only.

## 8. Components → platform
DS Button / IconButton / Badge (danger = หมด, warning = ใกล้หมด, neutral = ปกติ) / Tag (filter chips with count) / SegmentedControl / SearchField / Input (numeric + suffix) / Alert / Toast / Avatar → HeroUI Native equivalents. Bottom sheet = HeroUI Native BottomSheet. No custom component.

## 10. Revisions
| Rev | Date | Change | Authority |
|---|---|---|---|
| 1 | 2026-12-11 | First build from ui.md CD-28 (DR-048 A, Q1–Q6) | Field, in session, 2026-12-11 |

## 11. Source snapshot
Pending — taken after Field approval (byte copy of `project/` at the approved version + SHA-256; compare SHA before trusting a version bump).

## 13. Render check (2026-12-11, artifact emulator, dark)
| F# | Finding | State |
|---|---|---|
| F1 | Icons blank in the check (uploaded Lucide UMD not served by the viewer) — icon-only ± buttons look empty | viewer limit, not the canvas |
| F2 | Journey legend box covered the last phone's header | fixed — legend moved into the header line |
| F3 | out·10 kept "Bulleit Bourbon = 0" on Boilermaker after Bulleit came back | fixed |
| F4 | Flow map: gap between screen boxes and endpoint arrows; CD-14 entry not connected | fixed |
| F5 | actions·1: the opened item (หมูยอ) is below the fold, so its "เปิดแพ็คใหม่" line is not visible — the Toast carries the result | accept (list scrolls) |
| F6 | stock·6 no result: chip counts do not follow the search | open — "counts follow search" is a brief decision (ui.md standard questions) |
