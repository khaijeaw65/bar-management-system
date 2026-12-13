# BRIEF-134 — Owner manages expenses, recurring costs and categories on screen (expenses-pnl slice F④)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: expenses-pnl` → [requirements](../features/expenses-pnl/requirements.md) R1 R5 · [design](../features/expenses-pnl/design.md) *Slices* F④ · [ui](../features/expenses-pnl/ui.md) CD-22 `expenses`, `recurring + categories`, `phone · 390` |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-122 (F① API + contracts) — merged (#199) · BRIEF-130 (shift POS; same `handlers.ts` / `pos-routes.ts`) — merged (#205) · `docs/features/expenses-pnl/ui.md` *Design gaps* PG4, PG5 (planning edit, uncommitted in the main checkout) **ride in the seed commit** · **Unblocks** none (F⑤ adds its two pages to the sub-nav this brief creates) |
| **Sections on** | `e2e` `runproof` `ui` |
| **UI** | screens (CD-22 rev 9, approved Field 2026-12-11 00:04, snapshot `docs/features/expenses-pnl/design-source/CD-22/`) |
| **Run with** | build: standard / high · audit: standard / medium |
| **Flags** | none hard (web only, on the F① API; no backend, contract or schema change) |

## 1. Goal
The owner (`finance:manage`) opens รายงาน › ค่าใช้จ่าย and sees the month's expenses with their source, records and edits a manual expense, deletes one with a PIN; on ค่าใช้จ่ายประจำ adds a recurring cost, changes its amount (old ends this month, new starts next month) or ends it; on หมวด adds, renames, deactivates and deletes a category with a PIN, seeing every expense and template it touches first. Requirements: R1, R5 · ui.md journeys J1 (expense part), J2, J3.

## 2. Scope
**In:**
- Pages `/pos/reports/pnl/expenses`, `/pos/reports/pnl/recurring`, `/pos/reports/pnl/categories` under one `layout.tsx` with the page head, crumb "รายงาน › …" and the sub-nav (P-1).
- `lib/api/finance.ts` (the F① routes) and `mocks/finance.ts` (MSW) registered in `mocks/handlers.ts`.
- Route permission `finance:manage` for `/pos/reports/pnl/**` in `lib/permissions/pos-routes.ts`.
- Board states: `expenses` ·1–10, `recurring + categories` ·1–12 (rec·12 denied per P-8), `phone · 390` expenses / categories / add sheet / delete sheet.

**Out:**
- P&L and กำไรต่อเมนู pages and the period bar → F⑤ (BRIEF-135); the sub-nav lists them only once F⑤ adds them (P-1).
- **F③ — other sources:** rows with source ใบรับของ · อีเวนต์ · ค่าแรง appear only after F③ (waits for ticketing T①); the list renders any source the API sends (badge + lock + "แก้ที่ต้นทาง"), and the e2e mock includes one row of each so the locked-row state is tested now.
- Export (PG2), category reorder.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Owner opens `/pos/reports/pnl/expenses` | month select (current month), source filter chips with counts, table (date · item · category · source badge · amount), total "รวม <เดือน> (<n> รายการ) ฿…" — board `expenses`·1 |
| 2 | บันทึกค่าใช้จ่าย → fill → บันทึก | dialog `expenses`·2 (stock reminder line, category picker without the system and inactive categories, date default today), saving ·4, Toast "บันทึกแล้ว …" ·5, row in the list |
| 3 | Save with amount 0 and no category | field errors + Alert "ยังบันทึกไม่ได้ — แก้ 2 จุด" (·3); nothing sent |
| 4 | Edit a manual row | pencil opens the dialog prefilled; PATCH; non-manual rows show a lock and "แก้ที่ต้นทาง", no pencil |
| 5 | ลบ in the edit dialog → PIN → wrong PIN → right PIN | confirm ·6; `PIN_INVALID` inline "PIN ไม่ถูกต้อง — ลองอีกครั้ง" ·7; deleted Toast, row gone ·8 |
| 6 | Empty month · list fails | ·9 · ·10 Alert "โหลดค่าใช้จ่ายไม่สำเร็จ" + ลองอีกครั้ง |
| 7 | ค่าใช้จ่ายประจำ: list, add, เปลี่ยนจำนวน, สิ้นสุด | rec·1; add (first month from 3 options, P-5) → row "ใช้อยู่" / "เริ่มเดือนหน้า"; change shows both effects as text then `end` + `POST` with next month — the old row shows "สิ้นสุดแล้ว" (P-9), the new one "เริ่มเดือนหน้า"; end dialog "นับถึง <เดือนนี้> แล้วหยุด" → badge "สิ้นสุดแล้ว" (rec·2–3) |
| 8 | หมวด: list, add, row menu (เปลี่ยนชื่อ · ปิดใช้ · ลบหมวด) | rec·4–6, ·11; system row has a lock + "ระบบ" and no menu (PS5); counts per category = the selected month's expense list |
| 9 | ลบหมวด with expenses and templates · empty category · wrong PIN | rec·7 (latest 3 + "ดูทั้งหมด n รายการ", templates "จะสิ้นสุดวันนี้") · rec·8 · rec·9; success rec·10, past rows show "{ชื่อ} (ลบแล้ว)" |
| 10 | A session without `finance:manage` opens any of the 3 pages · opens `/pos/reports` | the shared Forbidden screen (P-8); no finance request · no "กำไรขาดทุน · ค่าใช้จ่าย" button (P-7) |
| 11 | 1024 and 390 widths | 390: sub-nav is a Select, dialogs are bottom sheets, list rows label left / amount right (`phone · 390`) |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/lib/api/finance.ts` (new) | the 11 F① routes, parsed with the `@bar/contracts` finance schemas |
| `app/frontend/src/mocks/finance.ts` (+ test) (new) · `mocks/handlers.ts` (spread `financeHandlers` after `...venueProfileHandlers` `:721`, add `finance` to `posMockControls` after `venue` `:280`) | MSW handlers + fixtures (P-3) + `window.__posMock.finance.control({ kind: 'listMode', mode: 'empty' \| 'error' \| null })` and `writes()` as `purchasing-orders.spec.ts:15-60`; only PIN `1234` passes, any other → 422 `PIN_INVALID` |
| `app/frontend/src/mocks/permissions.ts` (`MockRole` `:4`, `ROLE_CODES` `:22`) | new `MockRole` `no_finance` = every code except `finance:manage`, and `manager` without `finance:manage` (matches BRIEF-122 AC 2) |
| `app/frontend/src/app/pos/reports/_components/PnlEntryLink.tsx` (new) · `reports/page.tsx` | the P-7 entry link (client component with `usePermissions`, beside the page `h1`) |
| `app/frontend/src/lib/permissions/pos-routes.ts` (+ test) | `{ pattern: /^\/pos\/reports\/pnl(\/|$)/, needs: ["finance:manage"] }` right before the `/pos/reports` rule (`:18`; first match wins) |
| `app/frontend/src/app/pos/reports/pnl/layout.tsx` · `_components/PnlSubNav.tsx` · `_lib/sub-nav.ts` (new) | head, crumb, sub-nav (P-1) |
| `app/frontend/src/app/pos/reports/pnl/expenses/**` (new) | page, table, filters, add / edit dialog, delete + PIN |
| `app/frontend/src/app/pos/reports/pnl/recurring/**` (new) | page, add, change amount, end |
| `app/frontend/src/app/pos/reports/pnl/categories/**` (new) | page, row menu, add / rename, deactivate, delete + PIN |
| `app/frontend/src/components/ui/PinPadInput.tsx` + `.test.tsx` (moved from `app/pos/tables/_components/`) · `app/pos/tables/_components/VoidCompModal.tsx:27` | P-6: a pure move — no prop or behaviour change; the one import updated |
| `app/frontend/src/app/pos/reports/pnl/_components/FinancePinDialog.tsx` (new) | delete confirm + 4-digit PIN with `components/ui/PinPadInput` |
| `app/frontend/e2e/finance-expenses.spec.ts` · `finance-recurring-categories.spec.ts` (new) | §6 |
| `docs/features/expenses-pnl/ui.md` | last step: *Frontend brief(s)* row · *Design gaps* rows PG6 entry link (P-7) and PG7 denied copy drift (P-8) — PG4 and PG5 are written at planning (this Rev) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/expenses-pnl/ui.md` | *Overview* · *Screens* rows expenses, recurring + categories, phone · *Screen × State* rows Expenses, Recurring, Categories · *Action table* rows "List expenses" … "Delete manual expense" · *Messages & strings* · *Behaviour decisions* | states, copy, actions |
| `docs/features/expenses-pnl/design-source/CD-22/project/` | `Expenses.dc.html`, `Expenses2.dc.html`, `Recurring*.dc.html`, `Journey2.dc.html`, `Journey3.dc.html`, `Phone.dc.html`; `Screen.dc.html` blocks `EX`, `CA`, `DL`, `AD`, `RC`, `SUB`, `TITLES` (`:206-250`) | look + copy |
| `docs/handoffs/BRIEF-115.md` · `BRIEF-113.md` | *Questions the brief did not answer* | e2e lessons (390 width = top bar, HeroUI checkbox) |
| `app/packages/contracts/src/schemas/finance.ts` (BRIEF-122) | all | shapes |
| `app/frontend/src/app/pos/stock/purchasing/**` | page / dialog / mock pattern | mirror |

## 5. Gates
```bash
pnpm install && pnpm --filter @bar/contracts build
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
```

## 6. Acceptance test plan  *(e2e)*
Playwright on the MSW mock (as `e2e/purchasing-orders.spec.ts`); fixed clock 2026-12-10 10:00 Bangkok (board "10 ธ.ค. 2569"), month select set to พ.ย. 2569 for the list cases.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1, 6 | mock default · empty · error | open expenses | 31 rows, total ฿245,500.00 · empty state · Alert + retry | `finance-expenses.spec.ts` |
| 2–5 | default | add ค่าน้ำ พ.ย. ฿2,800 dated 30 พ.ย. · invalid save · edit · delete with `0000` then `1234` | per AC rows; request bodies asserted | same |
| 11 | 390 | open expenses, open add | Select sub-nav, bottom sheet, no horizontal scroll of `main` | same |
| 7 | default | add · change ค่าเช่า to ฿27,000 · end ค่าจ้างทำความสะอาด | requests in order (`end` then `POST`), badges | `finance-recurring-categories.spec.ts` |
| 8–9 | default | categories, menu, delete ค่าซ่อม with `0000` then `1234`, delete ค่าโฆษณา (empty) | per AC rows; the category header count goes 30 → 29 after deleting ค่าซ่อม (this spec starts on the default 30-row fixture, without the J1 row; the board's 31 → 30 includes it) | same |
| 10 | `__posMock.setRole('no_finance')` | open each page · open `/pos/reports` | heading "ไม่มีสิทธิ์" (`RequirePermission.tsx`), no `/expense*` request · no entry button; as Owner the button opens `/pos/reports/pnl/expenses` | same |

## 7. Run proof  *(runproof)*
Backend at BRIEF-122 (`FRONTEND_URL` = the web origin) + web dev with `NEXT_PUBLIC_API_URL=http://localhost:3011/api` and `NEXT_PUBLIC_API_MOCKING` unset (`lib/api/client.ts:14`), Owner demo login: record, edit, delete (PIN) an expense; add / change / end a template; add, deactivate, delete (PIN) a category. One screenshot per screen AC (1, 2, 5, 7, 8, 9, 10, 11) in `.field-kit/proof/`.

## 8. UI  *(ui)*
`screens`: boards and states in §2 / §3 from the approved CD-22 snapshot; tokens from the DS bundle already matched by `globals.css` (`docs/features/stock/ui.md` D1, D2). Values the boards leave open are Pre-decided below or in the open questions.
- **P-1 Sub-nav:** one constant list in `_lib/sub-nav.ts`; this brief ships `ค่าใช้จ่าย · ค่าใช้จ่ายประจำ · หมวด`; F⑤ prepends `P&L · กำไรต่อเมนู`. Desktop `ToggleButtonGroup` (single selection — HeroUI 3.2.6 has no SegmentedControl), 390 `Select` as `SeatSelect.tsx:18` (board rule: > 3 sub-pages). `/pos/reports/pnl` itself is F⑤'s page; until then the entry link (P-7) points at `/pos/reports/pnl/expenses`. Source: CD-22 handoff rev 3, Field, 2026-12-10.
- **P-2 Month select (PG1):** last 12 months + current, newest first, labels "พ.ย. 2569" (Thai short month, Buddhist year — a local formatter; `formatShortDate` covers only "8 พ.ย."). The categories page shares the expenses page's selected month for its counts (board: counts = expense list). Source: ui.md PG1 recommendation.
- **P-3 Fixture:** the board default is 30 rows / ฿242,700.00, and 31 / ฿245,500.00 after the J1 save (`Screen.dc.html:214`). The 8 drawn rows (`:207`) are kept; the 22 generated rows are **1 recurring + 7 manual + 11 receipt + 3 event** (no extra payroll rows), so the default list matches the board's source chips — บันทึกเอง 9 · ประจำ 3 · ใบรับของ 12 · อีเวนต์ 4 · ค่าแรง 2 — and, after the J1 save, the per-category counts of CD-22 handoff rev 3 (ค่าเช่า 1 · ค่าแรง 2 · ค่าน้ำค่าไฟ 2 · ค่านักดนตรี 4 · ค่าซ่อม 1 · วัตถุดิบไม่นับสต็อก 12 · อื่นๆ 9). Amounts and dates are the builder's (Builder's choice row 2). Rows are shown in API order (`incurredOn` desc), not the board's ascending order. Source: brief check BRIEF-134-L-1, Field, in session, 2026-12-13.
- **P-4 Row text:** title = `label` (manual: the note; recurring: template name); a manual row with `label: null` shows its **category name** as the title (the category column still shows it too); no second line for manual rows. The board's receipt sub-line ("RC-0031 · แม็คโคร") arrives with F③. Source: BRIEF-134-L-5, Field, in session, 2026-12-13.
- **P-7 Entry link (O-1):** `PnlEntryLink.tsx` — a button "กำไรขาดทุน · ค่าใช้จ่าย" beside the รายงาน page `h1` (`reports/page.tsx`), rendered only when `usePermissions().can('finance:manage')`; it opens `/pos/reports/pnl/expenses` (F⑤ BRIEF-135 repoints it to `/pos/reports/pnl`). Source: Field, in session, 2026-12-13.
- **P-8 Denied state (O-2):** the shared `RequirePermission` → `Forbidden` screen ("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้") via the P-1 route rule; no finance-specific copy. The last step notes the drift from board rec·12 in `ui.md`. Source: Field, in session, 2026-12-13.
- **P-6 PinPadInput:** used by 2 routes now, so it moves to `components/ui/` (FE-08: `_components/` is private to its parent route). Source: `docs/rules/frontend.md:64,162`.
- **P-5 Recurring dialogs (L-3):** the merged `POST /recurring-expenses/:id/end` takes no body and ends at this business month, so the month selects the boards draw in the change and end dialogs are **text, not controls**: end shows "นับถึง <เดือนนี้> แล้วหยุด"; change shows "อันเดิมสิ้นสุด <เดือนนี้> (นับถึงเดือนนี้)" and "อันใหม่ ฿… เริ่ม <เดือนหน้า>" and sends `end` then `POST` with `firstMonth` = next month. The add dialog's first-month Select offers **this month + the next 2** (3 options, as drawn). Change is not offered on an `upcoming` template (the menu shows สิ้นสุด only); a failed second call after `end` succeeded shows the error Alert and the list refetches (the old template shows ended). Source: BRIEF-134-L-3, Field, in session, 2026-12-13 · ui.md *Design gaps* PG4.
- **P-9 Recurring status (L-4):** badge and filter come from the API `status` (`RecurringExpenseSchema.status`): `active` → "ใช้อยู่", `upcoming` → "เริ่มเดือนหน้า", `ended` → "สิ้นสุดแล้ว"; the filter "ใช้อยู่ + เริ่มเร็วๆ นี้" = `active` + `upcoming`. An ended template is `ended` at once even though it counts through this month — the row's span ("ม.ค. 2569 → ธ.ค. 2569") shows that. Board J2·3 draws the old ค่าเช่า as "ใช้อยู่"; the screen follows the API. Source: BRIEF-134-L-4, Field, in session, 2026-12-13 · ui.md *Design gaps* PG5.

## Open questions — answered
Answered by Field in session, 2026-12-13 (both as recommended), folded into P-7 and P-8 (§8).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief, BRIEF-122 and the repo, 2026-12-12.
| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 specs (new) | `page.clock.setFixedTime` (`events-report.spec.ts:24`) · `__posMock` control pattern (`purchasing-orders.spec.ts:15-60`) | mock namespace, PIN rule, no-permission role, 31-row fixture → **§4 rows + P-3** |
| 1 | `lib/api/finance.ts`, `mocks/finance.ts`, `handlers.ts:267-270,697-698` | contracts `finance.ts` from BRIEF-122 (unmerged) | route count 11 (BRIEF-122 fixed) · title vs note → **P-4** |
| 2 | `pos-routes.ts:23`, layout, sub-nav, entry link | first match wins (`pos-routes.ts:5,23`) · `RequirePermission.tsx:27-30` | SegmentedControl absent in HeroUI 3.2.6 → **P-1 ToggleButtonGroup** · entry-link file → **§4 `PnlEntryLink.tsx`** (P-7) |
| 3 | expenses page, `FinancePinDialog.tsx` | `PinPadInput.tsx:1-26` (value / onChange / error / disabled, no dialog) | sort → **P-3** · default totals → **P-3** · Buddhist-year date in the dialog → **P-2 formatter** |
| 4 | recurring page | contracts | change on upcoming, second-call failure → **P-5** · "ม.ค. 2569 → ธ.ค. 2569" → P-2 formatter |
| 5 | categories page | `GET /expenses?categoryId` (BRIEF-122 AC 9) | counts month → **P-2** · delete confirm reads `?categoryId` (all months) + `GET /recurring-expenses?categoryId&active=true`, "ดูทั้งหมด" expands in the sheet (board `more` / `less`) — Builder follows the board |
| 6 | proof | `NEXT_PUBLIC_API_URL` (`client.ts:14`), CORS `frontendUrl` (`configure-app.ts:58-61`) | env → **§7** |

Whole-brief checks: A gate scripts exist ✅ · B depends-on BRIEF-122 merged (#199) ✅; overlap with briefs in flight (2026-12-13: BRIEF-065 mobile, BRIEF-074 merged) none ✅ · C CD-22 approved + snapshot; tokens match (`stock/ui.md` D1, D2) ✅ · D run proof feasible ✅ · E Read list sections exist ✅.
Cross-feature import of `tables/_components/PinPadInput`: FE-08 bars it (`frontend.md:64`) → **P-6** moves it to `components/ui/`.

`Reviewed: subagent · standard · BR gaps 12 closed (10 at the walk · O-1, O-2 by Field, 2026-12-13) · 2026-12-12`

**Builder's choice**
| Item | Bound |
|---|---|
| Component names, file split, hooks | inside the code-map folders; layout within the approved boards (DR-057 does not apply — kj implements) |
| Mock fixture ids · the 22 generated rows (P-3) | any uuid · totals and counts exactly as P-3 |

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | Write the 2 specs from §6 → red → lock commit `test(BRIEF-134): acceptance (red)`, push | red output in handoff |
| 1 | `lib/api/finance.ts` + `mocks/finance.ts` + handlers | unit green |
| 2 | `PinPadInput` move (P-6) · route permission + `layout.tsx` + sub-nav + entry link (P-7) | unit green; `pos-void-comp` e2e still green |
| 3 | Expenses page (list, filters, add / edit, delete + PIN) | expenses e2e green |
| 4 | Recurring page | recurring cases green |
| 5 | Categories page | categories cases green |
| 6 | Gates + run proof + screenshots + ui.md *Frontend brief(s)* row | all green |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork, from design.md *Slices* F④); Dry Run recorded — open questions O-1, O-2 |
| 2 | 2026-12-13 | Renumbered BRIEF-124 → BRIEF-134 (Field, in session, 2026-12-13); BRIEF-122 merged; line cites refreshed after BRIEF-130 (#205); P-6 PinPadInput move (FE-08); O-1, O-2 answered → P-7, P-8 |
| 2 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 15:31 (confirms P-2 month select, P-3 fixture, P-4 row text) |
| 3 | 2026-12-13 | Brief check gaps BRIEF-134-L-1…L-5 (`docs/lessons.md`): P-3 row mix · §6 categories count 30 → 29 · P-5 recurring dialogs as text + add range (L-3) · P-9 status from the API (L-4) · P-4 null label → category name (L-5); ui.md *Design gaps* PG4, PG5 · Source: Field, in session, 2026-12-13 |
| 3 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 15:38 ("Then Ready → execute BRIEF-134") |
