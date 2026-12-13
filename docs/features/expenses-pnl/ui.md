# Expenses + P&L — UI

> Screens, states and actions for `docs/features/expenses-pnl/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md) (P1–P3 rev 2). Every row here is an AC source for the frontend brief.
> Written in the `/new-feature` UI stage, 2026-12-10 (unattended run). The canvas follows this file; `docs/design/CD-22-handoff.md` is the canvas record.

| | |
|---|---|
| **Design** | CD-22 rev 9 — **approved · snapshot taken** (Field render check applied 2026-12-10; Field renders before approval) · canvas https://claude.ai/artifact/FxUYqTyaYLGuKi9wfFDn9p · version `1796922162-b70a` |
| **Design system** | DS `1791561405-c72e` (The Loft Bar Design System) · web = HeroUI v3 |
| **Approved by** | Field, 2026-12-11 00:04 (in session, Cowork) on `1796922162-b70a` |
| **Snapshot** | `design-source/CD-22/` — 34 files, SHA-256 below, taken at version `1796922162-b70a` |
| **Frontend brief(s)** | BRIEF-134 — ค่าใช้จ่าย · ค่าใช้จ่ายประจำ · หมวด (slice F④) · BRIEF-135 — P&L · กำไรต่อเมนู (slice F⑤ — PG8, PG9 decided there) |
| **Open for Field** | none — PS1–PS8 answered · PG1–PG3 remain (end of file) |

## Overview
- **Goal:** the owner sees what the shop really made today, this month and this year, and which items earn most; most costs flow in by themselves.
- **User:** owner (`finance:manage`), start of month, laptop or phone. **Surface:** back office `/pos/reports/pnl` (rail รายงาน), 1280 / 1024 / 390.
- **Sub-nav (one page family):** P&L · กำไรต่อเมนู · ค่าใช้จ่าย · ค่าใช้จ่ายประจำ · หมวด.
- **Period:** วัน · เดือน · ปี on P&L and กำไรต่อเมนู (R3, PS8). Day = gross profit headline, day-dated expenses + other income, no net profit, vs same weekday last week · month vs last month (partial: same days) · year = totals + 12-month chart, year to date vs same span last year.
- **Journeys:** J3 delete category ค่าซ่อม with PIN (E1–E3) · J1 month close: expenses list → record ค่าน้ำ พ.ย. ฿2,800 (dated 30 พ.ย.) → P&L พ.ย. vs ต.ค. → margin per item (E1–E3) · current month compares with the same days of last month (พ.ย. 1–10) · J2 rent goes up: change amount = end old + start new from ม.ค. (E1–E2).
- **Out of scope:** VAT, ledger, e-Tax · payroll itself (CD-24) · export (PG2).

## Screens (boards)
| Board | Screen | States |
|---|---|---|
| journey-1 / journey-2 / journey-3 | — | see Journeys |
| pnl (+ ต่อ 2) | P&L | 1 month (full) · 2 current month (ยังไม่สิ้นสุด) · 3 day · 4 today (ยังไม่สิ้นสุด) · 5 year + chart · 6 no-recipe warning · 7 loading · 8 error · 9 empty · 10 1024 (2×2) · 11 1024 year |
| items (+ ต่อ 2) | margin per item | 1 month by profit · 2 by margin % · 3 no-recipe · 4 day · 5 current month · 6 year · 7 empty · 8 long names |
| expenses (+ ต่อ 2) | expenses | 1 list (5 sources) · 2 add · 3 invalid · 4 saving · 5 saved · 6 delete manual + PIN · 7 PIN_INVALID · 8 deleted · 9 empty · 10 error |
| recurring + categories (+ ต่อ 2, 3) | recurring, categories, denied | 1 recurring · 2 end · 3 ended · 4 categories (system row: no menu) · 5 add · 6 row menu · 7 delete with expenses + PIN · 8 delete empty + PIN · 9 PIN_INVALID · 10 deleted · 11 deactivated · 12 no `finance:manage` |
| phone · 390 | P&L month / day / year, items, categories, expenses, add sheet, delete sheet | hero + list (label left, amount right); previous-span column hidden (Δ % stays); sub-nav = Select (5 pages) |

## Screen × State matrix
| Screen | default | loading | empty | error | validation | in progress | success | denied | 1024 | 390 |
|---|---|---|---|---|---|---|---|---|---|---|
| P&L month | pnl·1 | pnl·7 | pnl·9 | pnl·8 | — | — | — | rec·12 | pnl·10 | phone·1 |
| P&L current month | pnl·2 | | | | | | | | | |
| P&L day / today | pnl·3–4 | | | | | | | | | phone·2 |
| P&L year | pnl·5 | | | | | | | | pnl·11 | phone·3 |
| P&L no-recipe warning | pnl·6 | | | | | | | | | |
| Items | items·1–2, ·4–6 | (as pnl·7) | items·7 | (as pnl·8) | — | — | — | rec·12 | — | phone·4 |
| Expenses | exp·1 | (as pnl·7) | exp·9 | exp·10 | exp·3, exp·7 (PIN) | exp·4 | exp·5, exp·8 | rec·12 | — | phone·5–6 |
| Recurring | rec·1, rec·3 | | | | | | J2·3 | rec·12 | — | — |
| Categories (counts = expense list, 31) | rec·4, rec·6 | | | | rec·9 (PIN) | | rec·10 (30 after delete), rec·11 | rec·12 — "ต้องใช้สิทธิ์ จัดการค่าใช้จ่ายและกำไร (finance:manage)" | — | phone·4b, ·7 |

## Action table
| UI action | Endpoint (design.md P2) | Success | Errors → UI |
|---|---|---|---|
| Open P&L / pick period | `GET /pnl?period=day|month|year&date=` | hero + cards + statement + previous span + Δ (partial → "ยังไม่สิ้นสุด") | 403 → denied · network → Alert + ลองอีกครั้ง |
| Margin per item | `GET /pnl/items?period&date` (same filter) | table; no-recipe items show "ไม่มีสูตร", margin — | same |
| List expenses | `GET /expenses?month` (all sources — PS6) | table, source badge | same |
| Record / edit manual expense | `POST /expenses` · `PATCH /expenses/:id` (manual only) | Toast "บันทึกแล้ว …" | `VALIDATION_ERROR` 400 → field errors + Alert "ยังบันทึกไม่ได้ — แก้ 2 จุด" |
| Add recurring | `POST /recurring-expenses` | row "ใช้อยู่" / "เริ่มเดือนหน้า" | 400 → field errors |
| Change amount | `POST /recurring-expenses/:id/end` then `POST /recurring-expenses` | two rows; Toast | 400 |
| End recurring | `POST /recurring-expenses/:id/end` | badge "สิ้นสุดแล้ว" | 400 |
| Add / rename category | `POST` · `PATCH /expense-categories` | row added | 400 |
| Deactivate category | `PATCH /expense-categories/:id {isActive:false}` | badge "ปิดใช้"; Toast | — |
| Delete category | `DELETE /expense-categories/:id { pin }` (R5) — confirm lists expenses + active templates | row gone; Toast; past expenses "{ชื่อ} (ลบแล้ว)"; templates end today | `PIN_INVALID` → inline under PIN · system category has no menu |
| Delete manual expense | `DELETE /expenses/:id { pin }` (PS2, manual only) | row gone; Toast; P&L updates | `PIN_INVALID` → inline · `EXPENSE_NOT_MANUAL` 409 (not reachable: only manual rows show ลบ) |

## Messages & strings
- Statement labels: รายได้ (บรรทัดออเดอร์ที่สั่งในเดือน หลังหักยกเลิก/คอมพ์) · ต้นทุนขาย · คอมพ์ (ราคาทุน) · ของเสีย (ยกเลิกหลังเสิร์ฟ) · สูญหาย (จากการนับสต็อก) · กำไรขั้นต้น · + ค่าเหมาร้าน · + มัดจำที่ริบ · + ค่าตั๋ว · หมวดค่าใช้จ่าย · กำไรสุทธิ.
- Buckets card: ขาย · คอมพ์ · ของเสีย · คืน (ยกเลิกก่อนทำ — ไม่มีต้นทุน).
- Sources: บันทึกเอง · ประจำ · ใบรับของ · อีเวนต์ · ค่าแรง; locked rows say "แก้ที่ต้นทาง".
- Sample (พ.ย. 2569): รายได้ ฿412,000.00 · ต้นทุนขาย ฿131,000.00 · ของเสีย+สูญหาย ฿9,800.00 · กำไรสุทธิ ฿61,500.00 (+8.1 % vs ต.ค. ฿56,900.00) · Jameson Highball margin 71.0 %.

## Behaviour decisions
- P&L: hero card (net profit; day view = gross profit) + supporting cards รายได้ · ต้นทุนขาย · กำไรขั้นต้น · รายได้อื่น (4 columns at 1280, 2×2 at 1024, list at 390); figures never wrap, no satang on cards, tables keep .00; statement in R3 order; desktop right column = line buckets + loss; phone hides the previous-span column (Δ % stays).
- Partial period shows a warning badge "วันนี้ / เดือนนี้ / ปีนี้ยังไม่สิ้นสุด" next to the picker and in the comparison note.
- Deletes (category, manual expense) need the owner's 4-digit PIN, are soft deletes and go to the audit log; the confirm lists what is affected.
- Only manual expenses are editable; other sources are read-only with a lock and "แก้ที่ต้นทาง".
- System category "วัตถุดิบไม่นับสต็อก" is locked (no row menu: no rename, no delete, no deactivate) — PS5.
- Expense dialog reminds: stock purchases go through receiving, not here (no double count).
- Recurring templates are never edited in place; "เปลี่ยนจำนวน" shows both effects (old ends, new starts) before save.

## Spec questions for Field
No spec file was edited. Recommended option is drawn unless marked.

| # | Question | Options | Recommended (drawn) | Board affected | Why |
|---|---|---|---|---|---|
| PS1 | `CATEGORY_IN_USE` exists but P2 has no delete — what returns it? | a) add `DELETE /expense-categories/:id` for unused categories, 409 when used · b) 409 on PATCH `isActive:false` when an active recurring template uses it · c) no delete | a | recurring + categories·6 | a mistyped new category needs a way out; used ones keep history |
| PS2 | How is a wrong manual expense removed? P2 has no DELETE | a) edit only · b) add `DELETE /expenses/:id` (manual only, audit log keeps it) | b — **not drawn** (only the edit pencil is); brief adds a danger "ลบ" in the edit dialog | expenses·2 | a duplicate entry cannot be fixed by editing (amount must be > 0) |
| PS3 | Recurring dates: `active_from` / `active_until` are DATEs but costs count per month | a) month picker; from = 1st, until = last day · b) any date, prorated | a | journey-2, recurring·2 | matches "counted once per month it is active" |
| PS4 | Which month does a manual expense count in? | a) month of `incurred_on` (defaults today, editable) · b) month entered | a | expenses·2 | "ค่าไฟ ต.ค." paid in Nov can be dated in Oct if the owner wants |
| PS5 | Can the system category be renamed or deactivated? | a) locked · b) rename only | a | categories·4 | receipts write to it by id; a rename hides where costs came from |
| PS6 | `GET /expenses` — does it return all sources (receipt lines, recurring months, event fees, payroll) or manual only? | a) all sources, each with `source` + `sourceRef`, read-only except manual · b) manual only, others only inside `/pnl` | a | expenses·1 | the owner checks "where did ฿245,500 come from" in one list |
| PS8 | Current month (not ended): what is it compared with? | a) the same days of last month (พ.ย. 1–10) · b) the full last month · c) no Δ until the month ends | a | pnl·2 | a full month makes a partial month look −70 % |
| PS7 | Margin basis per item | a) (revenue − frozen cost) ÷ revenue for the month, cost per glass = month average · b) list price | a | items | uses the same F3 cost as P&L, so totals agree |

**Answered (Field, in session, 2026-12-10):** PS1 by R5 · PS2 b (soft delete + PIN, manual only) · PS3–PS7 a · PS8 a widened to day / month / year. Contract lines: `design.md` › Contract additions.

## Design gaps
| # | Gap | Recommended |
|---|---|---|
| PG1 | Month picker range | last 12 months + current; older months via the same select (scroll) |
| PG2 | Export (CSV / PDF) | later — not drawn |
| PG3 | requirements.md *UI* row still says "CD-19 in the design plan" | Cowork updates it to CD-22 (doc not edited here) |
| PG4 | Recurring change / end dialogs draw month selects ("เริ่มใช้เดือน", "เดือนสุดท้ายที่นับ"), but `POST /recurring-expenses/:id/end` takes no body and ends at this business month | **Decided (Field, in session, 2026-12-13, BRIEF-134 P-5):** text, not controls — end counts through this month, a change starts the new template next month; add dialog first month = this month + next 2 |
| PG5 | J2·3 draws the old ค่าเช่า as "ใช้อยู่" after a change; rec·3 draws "สิ้นสุดแล้ว" right after an end; the API returns `status: ended` as soon as `activeUntil` is set | **Decided (Field, in session, 2026-12-13, BRIEF-134 P-9):** badge and filter follow the API `status`; the span shows the template still counts this month |
| PG6 | No board draws how the owner reaches the P&L pages from รายงาน | **Decided (Field, in session, 2026-12-13, BRIEF-134 P-7):** a button "กำไรขาดทุน · ค่าใช้จ่าย" beside the รายงาน heading, for `finance:manage` only; it opens `/pos/reports/pnl/expenses` until F⑤ adds `/pos/reports/pnl` |
| PG7 | rec·12 draws a finance-specific denied page ("ต้องใช้สิทธิ์ จัดการค่าใช้จ่ายและกำไร (finance:manage)") | **Decided (Field, in session, 2026-12-13, BRIEF-134 P-8):** the shared Forbidden screen ("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้") through the route rule; no finance copy |
| PG8 | The board has no frame for the cards, the line-buckets card and the loss card; `/pnl` has no loss split by kind and `otherIncome.lines` is untyped until F③ | **Decided (Field, in session, 2026-12-13, BRIEF-135 P-9):** the cards, buckets card and loss card follow *Behaviour decisions* 1 and the board data (`Screen.dc.html:164-168`); the loss card and the สูญหาย row show the `loss` total with "ดูหน้าสูญหาย ›" to `/pos/stock/loss`, no kind rows; รายได้อื่น shows its total only, its group has no sub-rows until F③ |
| PG9 | No board draws the "lines without a cost" warning for the `/pnl` fields | **Decided (Field, in session, 2026-12-13, BRIEF-135 P-9):** warning title "<n> รายการไม่มีต้นทุน — ต้นทุนขายอาจต่ำกว่าจริง" with "ดูกำไรต่อเมนู ›" to the items page for the same period; no menu name or amount |

## Design source snapshot

Taken 2026-12-11 from the approved canvas (artifact `791ed381-9aee-41b6-b726-fb4282a0b253`, version `1796922162-b70a`, DS `1791561405-c72e`, Claude Design, cd-template §6). Boards were read as text and never opened as HTML. The `.dc.html` boards + `canvas.json` are byte copies of the artifact files (SHA-256 equal to the artifact's `list_files`). The DS bundle, fonts and tokens are byte-identical to the CD-18 snapshot (same SHA-256 as the artifact's `list_files`). The Lucide UMD blob is the same 357796-byte file as CD-18's (SHA-256 `3411692820cb…2210e`), stored under this canvas's blob id.

| File | Bytes | SHA-256 |
|---|---|---|
| `blobs/c61d9cf219f7da754b49c1cdba8d1f44.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` |
| `project/Expenses.dc.html` | 4693 | `153dc502dd4777b7725854b16c5c9889cfabeee3449f890c3e6300899e6fa85d` |
| `project/Expenses2.dc.html` | 4605 | `edfe76bdd2ee9ca3c66767b91122224896e158d49d4e28cad10684b69e942fb5` |
| `project/Flow.dc.html` | 7044 | `9d5230891259eab44a7b51a87136fafb841656385c1607d6e2b517eb2ca25442` |
| `project/Items.dc.html` | 4607 | `15b04ce5a9675d7031632819e5e6e0ad8887b89123e8c8535830cee6709a68bb` |
| `project/Items2.dc.html` | 3471 | `ebb8fa14cdc6c9deea9df359ad8811ce1103c2595115dcb31a702af3eb4cbcbe` |
| `project/Journey1.dc.html` | 5227 | `7d7d422461c13838aff9984500cd20ac4aa2ee2c61ef6e105e769cb1f48db1d9` |
| `project/Journey2.dc.html` | 4271 | `427800b3cfc96ac61712bfab0987a18b146ece52797814a405be2438be334789` |
| `project/Journey3.dc.html` | 5172 | `02abfe99f903877112ccf6feea651ce56108b9d5da2b329a83b06cdb7d54e8f3` |
| `project/Overview.dc.html` | 8684 | `523fbbda683aa1dec228a6bb49b177b474364438f47e9a6b9d479f9b9b0f2398` |
| `project/Phone.dc.html` | 8525 | `ab49539e1a8164c842631c455741c6a1eae231ca23e3a563a953a281fccbe041` |
| `project/Pnl.dc.html` | 4746 | `a9e440000be201228b274c9f2b6f5c96a3b87df6c86143e68c8c3bdf050560b9` |
| `project/Pnl2.dc.html` | 5152 | `0ded97d6010f1a834ebec1cb3a57091a290498f3ea24735f72acc66e15fb170d` |
| `project/Pnl3.dc.html` | 5436 | `3871c058aad5fdaf86f2cc49c3232c46e7dbd5b7d9a35b349991495f72615b21` |
| `project/Recurring.dc.html` | 4753 | `36a665a958a9a5b6e9f098263c2a86f43850edfe0e057233c0303588211d0686` |
| `project/Recurring2.dc.html` | 4737 | `6ff6fd58eaf2ad24eed345da57a9204f78fabd1e503565582f3f70c74a178498` |
| `project/Recurring3.dc.html` | 3090 | `8157512d137915b324b32d67207b596cef12e605921edd695c6a3323eee0bc97` |
| `project/Recurring4.dc.html` | 3141 | `efc5eb104c5cb8135f78d738545a398b7338f3f16a4ed9806213d6b0fb3548f7` |
| `project/Screen.dc.html` | 103907 | `83e9eb34bbb44982d77170ec7f6ef933dd82a73f9882d09f973293712a8a0086` |
| `project/canvas.json` | 4122 | `808016887a947a7f1d018ffce7b0d62594096c70d8710cfd9f401df0dbf6c5c3` |
| `project/ds/theloftbardesignsystem_99bbff/_ds_bundle.js` | 334785 | `8dabe62f5f9313829b05ac90564785a94d08e508abbe7b33727de87ec5d83aad` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Bold.ttf` | 47480 | `0be544f347b3ab6382bdc2b555a783727a4858a3dc140670406924670967d916` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Regular.ttf` | 47484 | `9acb585d8662ca4ed1b1cf5889dfa1393f8555103b3986e1ea1e3af4faef70bd` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-SemiBold.ttf` | 47552 | `2e0c06600ac07f9e22c9d360d3e3b37651af9aff9d2dd4b418ba9fd6856c51ea` |
| `project/ds/theloftbardesignsystem_99bbff/styles.css` | 311 | `7866bbdf568cd66d45e96b2489b917076ee3e7ab42478f8ef7ef2d1b34f9bc1c` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/base.css` | 852 | `b0dca6d6222bca9864348d20f2d0522d9a428b6b9100d3bba4f434f5d2d917a6` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/colors.css` | 6613 | `99c03da4fee89686b67b4e1ea9a9895d1fa9ab5fdfff6ddb50eb1b4a484be8cf` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/elevation.css` | 1567 | `49d239c658fe4bec8642074191d22011eef872bcefd79f9e8df08120f0f1931e` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/fonts.css` | 691 | `8ab8369728a9af235c3998a3cad388d0c348d802f7e4a9a999cb95e48ce2b30d` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/heroui.css` | 1555 | `7a259174df15534fdab234363690592a165b829732d1724487cd1df4240989cb` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/motion.css` | 415 | `f722b6aff937e6950b8ba19ae2917327f202e3c1b9ebddfbbfde602c1d76b40e` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/radius.css` | 225 | `8a8fa95063c7b34da5520acae8c002430eb799e0b8c913c66a7af97bfb49ee85` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/spacing.css` | 445 | `636c636975a82e319862efceb54e5822da01937eabec0f0b5a1292169b002c52` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/typography.css` | 1727 | `9645fa74a5f12cbea4cfaa7613810ebe4f79db1c5a7b2d93eb5198eb52ec69e2` |

**Dependency closure.** Boards reference only `./support.js` (editor runtime, not a file) · `ds/theloftbardesignsystem_99bbff/styles.css` (+ `tokens/*.css`, fonts) · the Lucide UMD blob · each other (`Screen` is imported by every board). All present above.

**Repo drift.** Same DS bytes as the CD-18 / stock snapshots, so the 2026-12-09 `app/frontend/src/app/globals.css` comparison in `docs/features/stock/ui.md` (D1, D2) applies unchanged.
