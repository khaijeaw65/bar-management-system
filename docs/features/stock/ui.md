# Stock — UI

> Screens, states and actions for `docs/features/stock/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md). Every row here is an AC source for the frontend brief.
> Built from the Claude Design handoff(s) `docs/design/CD-16-handoff.md`, `docs/design/CD-17-handoff.md` (written before workflow Rev 24 — the CD came before `design.md`). The handoff stays the record of the canvas; this file is what briefs cite. **Stage 3 pass 2026-12-09:** action tables aligned to `design.md` P2 (`/inventory/*`), canvas wording that is now wrong listed as rev 3 notes, approved canvases snapshotted into `design-source/`.

| | |
|---|---|
| **Design** | CD-16 rev 2 — **approved** (Field 2026-11-15) · canvas https://claude.ai/artifact/6hAmmjP792i7PnqafPs4wY · version `1794724290-2361` <br> CD-17 rev 2 — **approved** (Field 2026-11-15) · canvas https://claude.ai/artifact/HhGhQQe3XrQWouuqAfVSjZ · version `1794728931-f584` |
| **Design system** | DS version `1791561405-c72e` (The Loft Bar Design System) · `docs/design-system.md` · web = HeroUI v3, staff app = HeroUI Native |
| **Approved by** | CD-16: Field 2026-11-15 · CD-17: Field 2026-11-15 |
| **Snapshot** | `design-source/CD-16/` (`1794724290-2361`) · `design-source/CD-17/` (`1794728931-f584`) — byte copies taken 2026-12-09; SHA-256 at the end of this file |
| **Frontend brief(s)** | none yet — sliced at stage 4 of `/new-feature` |
| **UI owner** | kj |
| **Open for Field** | rev 3 notes (R3-1…R3-4) · spec questions S1–S4 · design gaps G1–G4 — see the end of this file |

## CD-16 — Overview

- **Goal:** owner sets up each stock item once (container, opening stock, cost) and links it to menu variants; the system deducts on every order placed and 86s the menu at 0 (canvas still says "ส่งออเดอร์" — R3-1).
- **User + context:** owner / manager (`inventory:manage`) · Monday afternoon before opening, laptop or phone · set up once, edit rarely.
- **Entry → exit:** rail สต็อก · เมนู › แก้ไขเมนู › ตัดสต็อก. Exit: saved → list; recipe applies to new orders only.
- **Outcome:** one page per item; one line per ingredient; low / out and auto-86'd menus visible at a glance.
- **Out of scope (D8):** เปิดของใหม่, loss, override log, count, adjustments (CD-17) · suppliers, PO, receive, ซื้อหน้าร้าน (CD-18) · staff app (CD-28) · ML (CD-26).
- **Journeys:** J1 set up Bulleit Bourbon (ขวด 700 ml, opening 4 ขวด @ ฿900) → link to โอลด์แฟชั่น 60 ml (E1–E4).

## CD-16 — Screens (boards)

| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | goal, pain point, user, outcome, entry/exit, journey, out of scope, decisions |
| `journey-1` | JOURNEY | list → new item filled → recipe pick → recipe filled → saved (E1–E4) |
| `list · 1280` | STATES | 1 loaded · 2 loading · 3 empty · 4 error · 5 filter ใกล้หมด / หมด |
| `list · ค้นหา · 1024 · สิทธิ์` | STATES | 6 no result · 7 1024 + long names · 8 no permission |
| `list · 390` | STATES | 1 loaded · 2 loading · 3 empty · 4 filter · 5 saved (new row + Toast) |
| `editor · 1280` | STATES | 1 edit (Jameson) · 2 new empty · 3 new filled · 4 category C · 5 validation |
| `editor · 1280 (ต่อ)` | STATES | 6 saving · 7 duplicate name 409 · 8 leave unsaved · 9 archive confirm · 10 1024 + long name |
| `editor · 390` | STATES | 1 new filled · 2 edit · 3 category C (full page, 390×1480) |
| `menu-recipe · 1280` | STATES | 1 none · 2 pick · 3 filled · 4 keg (2 variants, out → auto-86) · 5 validation |
| `menu-recipe · 390` | STATES | 6 archived item in recipe · 7 food (ชิ้น) · 8 filled · 9 saved |
| `flow` | FLOW MAP | set up · recipe · after setup (CD-04/06/14/17/18) |
| `Screen` | shared | the one screen component every board mounts (`renderVals()` = sample data) |

## CD-16 — Screen × State matrix

| State | List | Editor | Menu recipe |
|---|---|---|---|
| default | ✓ list·1 | ✓ editor·1 / ·2 | ✓ ·3 |
| loading | ✓ ·2 | n/a (opens from list data; first paint uses list row) — **open: brief decides skeleton** | n/a (CD-12 editor loading) |
| empty | ✓ ·3 / ·6 | n/a | ✓ ·1 (no recipe) |
| error + retry | ✓ ·4 | shared list·4 (load) | shared CD-12 |
| validation | n/a | ✓ ·5 | ✓ ·5 |
| pending | n/a | ✓ ·6 | shared editor·6 pattern |
| success feedback | ✓ list·390·5 | → list Toast | ✓ ·9 / J1·5 |
| failure per reason | n/a | ✓ ·7 (409 `INVENTORY_ITEM_NAME_TAKEN`) · ·5 (400) · other 409s → Toast error, **not drawn** (G1, S2) | ✓ ·5 (400) · partial save across variants **not drawn** (S1) |
| stale / conflict | n/a | **not drawn** — reuse CD-12 editor·9 (409 STALE) if the brief adds `updatedAt` | same |
| disconnected | n/a (not realtime) | n/a | n/a |
| permission denied | ✓ ·8 | shared ·8 | CD-12 (menu:write) |
| long Thai text | ✓ ·7 | ✓ ·10 | n/a (names from stock list, same clamp) |
| smallest size | ✓ ·7 (1024) · 390 | ✓ ·10 (1024) · 390 | ✓ 390 |
| keyboard open | n/a (web) | n/a | n/a |

## CD-16 — Action table

API status: **planned** — contract approved in `design.md` P2 (Field, 2026-11-22); no inventory module exists yet, so nothing is available. Permission codes: P4. Error codes: P2 (mapping of a code to a screen is proposed here where `design.md` only lists the code).

| Action | API (status) | Permission | Success → UI | Failure reason → UI | Recovery | Data kept | Idempotency |
|---|---|---|---|---|---|---|---|
| list items | `GET /inventory/items?category&status&q` (planned P2) | `inventory:manage` | list·1 | network → list·4 · 403 → list·8 | retry | filters | n/a |
| create item (+ opening stock) | `POST /inventory/items` (planned P2) — item + one `opening` transaction | `inventory:manage` | list + Toast (list·390·5) | `400 VALIDATION_ERROR` → editor·5 · `409 INVENTORY_ITEM_NAME_TAKEN` → editor·7 · network → Toast error, stay | fix / retry | form | client key per form; retry reuses it (P2) |
| edit item | `PATCH /inventory/items/:id` (planned P2) | `inventory:manage` | list + Toast | `400` → ·5 · `409 INVENTORY_ITEM_NAME_TAKEN` → ·7 · `409 INVENTORY_UNIT_IN_USE` → unit field locked, hint as editor·1 (the field is already locked up front; this is the stale case) · `409 INVENTORY_ITEM_ARCHIVED` → Toast error, back to list (**not drawn**, G1) | fix | form | n/a (PATCH) |
| archive item | `POST /inventory/items/:id/archive` (planned P2) | `inventory:manage` | confirm editor·9 → list without row + Toast | network → Toast error | retry | — | confirm button locked while pending (editor·6 pattern) |
| ~~delete item (no history only)~~ **dropped** — NEST-50 soft delete only; archive is the removal (Field, in session, 2026-12-11) | ~~`DELETE /inventory/items/:id`~~ | `inventory:manage` | list without row + Toast | `409 INVENTORY_ITEM_HAS_HISTORY` → Alert "มีประวัติแล้ว ลบไม่ได้ — ปิดใช้งานแทน" + button to the archive dialog | archive instead | — | n/a |
| save recipe (per variant) | `PUT /menu/variants/:id/ingredients` `{ lines: [{ inventoryItemId, quantity }] }` (planned P2) — replaces the variant's lines; empty list = not tracked | `menu:write` | menu-recipe·9 | `400 VALIDATION_ERROR` (qty ≤ 0) → ·5 · archived item already in recipe → ·6 warning, save allowed (S2) · one call per variant, so a later variant can fail after an earlier one saved (S1) | fix / retry the failed variant | form | PUT — safe to repeat |
| recipe item picker | `GET /inventory/items?q` (planned P2) | `inventory:manage` — but the recipe screen is gated by `menu:write` (S3) | menu-recipe·2 | network → menu-recipe error (shared CD-12) | retry | — | n/a |

## CD-16 — Messages & strings

All copy and data live in `Screen.dc.html` `renderVals()` (S items, E0 editor states, RC0 recipe states, DLG, TOASTS). Key strings: category labels "A · นับแม่น / B · คร่าว ๆ / C · ไม่นับ" · status "ปกติ / ใกล้หมด / หมด" · auto-86 description · "ยอดยกมา — กรอกครั้งเดียวตอนสร้าง" · "สูตรที่แก้ใช้กับออเดอร์ใหม่เท่านั้น".

## CD-16 — Behaviour decisions

- Stock stored in base unit; shown as `floor(qty/size) container + remainder unit`; no container → base unit only.
- Yield is derived (size ÷ 30 ml shot, ÷ 45 ml glass), never typed.
- Opening stock only on create → one `opening` transaction; later changes only via receive (CD-18) / count & adjust (CD-17).
- Base unit locked once any recipe uses the item.
- Status: หมด = qty 0 · ใกล้หมด = qty ≤ threshold · else ปกติ; C = no status.
- Auto-86 (locked, notes Topic 1 Q3): default on for A/container items, off for B; at 0 blocks new orders only.
- Recipe: per variant; empty = not tracked; C lines shown, never deducted; applies to orders sent after save.
- **Standard questions:** filters single-select, "ทั้งหมด" always selectable · search trimmed, case-insensitive, substring on name · counts on chips don't change while searching (open — brief) · min size 1024 desk / 360 phone (390 drawn) · names truncate in table, full in inputs · icon-only buttons have `aria-label` · every value from API except fixed copy.
- User-mindset: one primary action per screen ✓ · status never colour only ✓ · loss-making actions confirm (leave, archive) ✓ · task cost: new item ≈ 9 fields once; recipe line = 2 inputs.

## CD-17 — Overview

- **Goal:** one tap per opened container; the owner sees what went missing, which container, who opened it, in ฿.
- **Users + context:** ต้น (bartender) Friday 23:00, POS tablet at the bar, one hand · Beam (manager) next morning / Sunday afternoon, laptop or phone.
- **Entry → exit:** bar — rail สต็อก › รายการสต็อก › เปิดของใหม่. Owner — rail สต็อก › นับสต็อก / ของหาย › ของหาย · ยังมีของ · นับสต็อก · ประวัติ.
- **Outcome:** bar 1 tap + 5 s undo, no confirm · loss sorted by ฿ · blind count → one confirm.
- **Out of scope (D8):** staff-app button (CD-28) · low-stock checklist at close (CD-19) · receive / PO (CD-18) · ML anomalies (CD-26) · per-item thresholds.
- **Journeys:** J1 ต้น opens Jameson bottle (27 % missing) → Beam ของหาย → detail → ใส่เหตุผล หก 60 ml (E1–E4) · J2 blind count 5 items → variance → confirm 3 (−฿178.00) (E1–E3).

## CD-17 — Screens (boards)

| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | goal, pain, users, outcome, entry/exit, journeys, out of scope, decisions |
| `journey-1` | JOURNEY | POS list → warning Toast → ของหาย → detail + ใส่เหตุผล → explained |
| `journey-2` | JOURNEY | count empty → full → variance → history + Toast |
| `loss · 1280` | STATES | 1 loaded · 2 loading · 3 empty · 4 error · 5 filter ต้องดู |
| `detail · 1024 · สิทธิ์` | STATES | 6 detail Jameson · 7 อาจลืมกด (Jim Beam) · 8 loss 1024 · 9 no permission (bartender) |
| `open · POS` | STATES | 1 bartender list · 2 within threshold · 3 over threshold · 4 sold beyond 1 container · 5 undone · 6 error |
| `adjust` | STATES | 1 ปรับยอด (whole bottle broke) · 2 ใส่เหตุผล validation · 3 pending |
| `override` | STATES | 1 รอตรวจ / ไม่ตรง / ตรงแล้ว · 2 ตรวจแล้ว dialog · 3 empty |
| `count · 1280` | STATES | 1 empty · 2 draft 3/5 · 3 validation · 4 variance · 5 confirming |
| `history` | STATES | 1 all · 2 search Jameson |
| `phone · 390` | STATES | count draft · variance · loss · detail |
| `flow` | FLOW MAP | open · loss · override + count |
| `Screen` | shared | screen component every board mounts (`renderVals()` = sample data) |

## CD-17 — Screen × State matrix

| State | Open (POS) | Loss | Detail | Adjust / explain | Override | Count | History |
|---|---|---|---|---|---|---|---|
| default | ✓ open·1 | ✓ ·1 | ✓ ·6 | ✓ adjust·1 | ✓ ·1 | ✓ ·1 | ✓ ·1 |
| loading | shared CD-16 list·2 | ✓ ·2 | shared loss·2 | n/a | shared loss·2 | shared loss·2 | shared loss·2 |
| empty | n/a (CD-16 list·3) | ✓ ·3 | n/a | n/a | ✓ ·3 | ✓ ·1 | **not drawn** (same as override·3 copy) |
| error + retry | ✓ ·6 | ✓ ·4 | shared loss·4 | Toast error (CD-16 pattern) | shared | shared | shared |
| validation | n/a | n/a | n/a | ✓ ·2 | n/a | ✓ ·3 | n/a |
| pending | n/a (optimistic + undo) | n/a | n/a | ✓ ·3 | n/a | ✓ ·5 | n/a |
| success feedback | ✓ ·2–4 | n/a | ✓ J1·5 | ✓ J1·5 | n/a | ✓ J2·4 | ✓ J2·4 |
| failure per reason | ✓ ·6 | n/a | n/a | ✓ ·2 | n/a | ✓ ·3 | n/a |
| stale / conflict | double tap = same `clientKey` → the server returns the one open, no extra state (design C7) · undo after 5 s → `UNDO_WINDOW_EXPIRED` **not drawn** (G3) | n/a | n/a | n/a | n/a | count vs sales during count → R2 note: system qty frozen at submit time (count·4 Alert) | n/a |
| permission denied | n/a (button needs `inventory:open_container`) | ✓ ·9 | shared ·9 | shared | shared | shared (R6) | shared |
| long Thai text | shared CD-16 ·7 | ✓ ·8 (1024 truncation) | n/a | n/a | n/a | n/a | n/a |
| smallest size | 1024 shared CD-16 | ✓ ·8 · 390 | ✓ 390 | n/a (Drawer full width on phone — not drawn) | n/a | ✓ 390 | n/a |

## CD-17 — Action table

API status: **built** — BRIEF-090 (override create), BRIEF-094 (open, loss, explain, adjust, history), BRIEF-096 (count), BRIEF-108 (override list / check); contract in `design.md` P2.

| Action | API (status) | Permission | Success → UI | Failure reason → UI | Recovery | Idempotency |
|---|---|---|---|---|---|---|
| open container | `POST /inventory/items/:id/open` `{ clientKey }` → `{ previous: { used, size, missing, pct, overThreshold, soldBeyond } }` (planned P2) | `inventory:open_container` | Toast open·2 / 3 / 4 + row resets | network → open·6 · 403 → button hidden | tap again | `clientKey` per tap; a repeat with the same key returns the same open (C7) |
| undo open | `DELETE /inventory/opens/:id` (planned P2) — same opener, ≤ 5 s | `inventory:open_container` | open·5 (row back) | `409 UNDO_WINDOW_EXPIRED` → Toast error "เลิกทำไม่ได้แล้ว", row refreshes (**not drawn**, G3) | — | n/a |
| loss report | `GET /inventory/loss?from&to&flagged` (planned P2) | `inventory:manage` | loss·1 | loss·4 · 403 → ·9 | retry | n/a |
| item loss detail | `GET /inventory/items/:id/loss?from&to` (planned P2) | `inventory:manage` | detail·6 / ·7 | loss·4 pattern | retry | n/a |
| explain loss | `POST /inventory/opens/:id/explanations` `{ qty, reason, note? }` (planned P2) | `inventory:manage` | J1·5 + Toast | `400 VALIDATION_ERROR` (qty > missing, reason / note required) → adjust·2 | fix | n/a |
| adjust stock | `POST /inventory/items/:id/adjustments` `{ direction, qty, reason, note?, clientKey }` (planned P2) | `inventory:manage` | detail + history row | `400 VALIDATION_ERROR` → adjust·2 · network → Toast error | fix | `clientKey` per form |
| override — create ("ยังมีของ") | `POST /inventory/overrides` `{ menuItemId, claimedQty? }` (planned P2) — one row per tracked ingredient at ≤ 0 | `menu:toggle_availability` | item orderable again, Toast — **button lives on CD-04 / CD-14 / CD-28, not drawn there** (G2) | network → Toast error | tap again | one log row per tracked ingredient per tap |
| override — list / check | `GET /inventory/overrides?status` · `POST /inventory/overrides/:id/check` `{ note? }` (planned P2) | `inventory:manage` | override·1 / ·2 → row ตรวจแล้ว | loss·4 pattern | retry | check is idempotent |
| count draft / submit / confirm | `PUT /inventory/counts/current` (draft) · `POST /inventory/counts/current/submit` → variance · `POST /inventory/counts/:id/confirm` (planned P2) | `inventory:manage` | count·4 → J2·4 | `400 VALIDATION_ERROR` → count·3 · network on confirm → Toast error, stay on variance | retry | confirm idempotent per count id (P2) |
| history | `GET /inventory/transactions?itemId&type&cursor` (planned P2) | `inventory:manage` | history·1 / ·2 | loss·4 pattern | retry | n/a |

## CD-17 — Messages & strings

All in `Screen.dc.html` `renderVals()` (lossRows, JAM / JIM detail, OR open rows, V override, CR count, H0 history, DR drawers, TOASTS). Key strings: "เปิดของใหม่" · "เลิกทำ" · "หายไม่ทราบเหตุ" · "ตัดออกมีเหตุผล" · "อาจลืมกดเปิดของใหม่" · "ยังมีของ ไม่ตรง" · "นับแบบไม่เห็นยอดในระบบ" · "ยืนยันปรับยอด 3 รายการ".

## CD-17 — Behaviour decisions

- **Loss math (design L1):** used = sold + comp + void after served (waste); a void before made returns stock; missing = container size − used. Comps and waste are therefore *used*, not missing. Threshold = venue setting `loss_threshold_pct` (default 10 %); flag when missing % > threshold. Where the owner edits it: S4.
- Sold beyond one container since last open → system assumes one extra container, no loss computed for those containers, flag "อาจลืมกดเปิดของใหม่".
- Undo window 5 s (Toast action); after that, R4.
- **Stock-driven 86 is derived, not stored (design P3 / L4):** lifts on any path that brings stock above 0 and never lifts a manual 86; manual `sold_out` wins when both apply; waiting orders are never touched (I-1). Order placement answers `ITEM_UNAVAILABLE` reason `out_of_stock` (G2).
- Count: system qty frozen at submit; rows left blank are skipped; confirm writes only rows with a difference; one open draft per venue.
- **Override (design L2 / L3):** a claim resolves only at the next เปิดของใหม่ of that item (ตรงแล้ว when that container's missing % ≤ threshold, else ไม่ตรง with unmet qty = min(claimed, missing)) or at the next count (unmet = min(claimed, max(0, system at count − system at claim + claimed − counted)) — BRIEF-096 P-5) — **never at receive**. The item stays orderable until stock is back above 0 (receive, count or adjust); no re-86 per order meanwhile. Unmet qty adds to หายรวม. ตรวจแล้ว is the owner's acknowledgement only.
- **Standard questions:** period chips single-select ("ต้องดู" = filter, count shows rows); history search trimmed, substring, case-insensitive, Escape clears query only · min sizes 1024 / 390 · names truncate in tables · icon-only buttons have `aria-label` · status never colour only (every Badge has a word).
- User-mindset: bar = 1 tap, no dialog (undo instead) ✓ · every error says how to fix ✓ · blind count stated on screen ✓.

## Rev 3 notes — canvas wording that is now wrong

Approved canvases are **not redrawn** (redraw only if Field asks). The snapshot keeps the approved bytes, so these strings are in it. Until redrawn, implementers use the wording in the "Should say" column — approving this file approves that override (the CD template says the board wins on a conflict; this table is the exception, by Field).

| # | Where (snapshot file : line) | Now says | Should say | Source |
|---|---|---|---|---|
| R3-1 | CD-16 `Overview.dc.html:27, :88` · `Screen.dc.html:262` · `Flow.dc.html:77` | "ตัดเมื่อส่งออเดอร์" / "deducts on every sent order" | stock is deducted when the order is **placed** (created), not when sent to the kitchen. Keep `Screen.dc.html:427` "ออเดอร์ที่ส่งแล้วไม่ถูกยกเลิก" — it is correct | design Q1 · DR-031 · Field, in session, 2026-11-22 |
| R3-2 | CD-17 `Screen.dc.html:97, :144, :412` (column "ขายไป / ควรได้", detail "ขายไป") · `:169` card "ไม่นับเป็นของหาย" (data `:427`, `:437`) | missing = size − **sold** between opens; comp / waste listed as "excluded" | label "ใช้ไป" = sold + comp + waste; the card reads "นับเป็นของที่ใช้ไปแล้ว (ไม่ใช่ของหาย)". The open response field is `used`, not `sold` | design L1 · Field, in session, 2026-11-22 |
| R3-3 | CD-17 `Override.dc.html:22` · `Screen.dc.html:484` (sample row หมูยอ "ขายได้ 6 ชิ้นก่อนรับของ 11 พ.ย.") | claim result "มาจากรับของ / นับครั้งถัดไป" | result comes from the next **เปิดของใหม่ or count** — never from a receive. Sample row should read e.g. "ตรงแล้ว · เปิดของใหม่ 12 พ.ย." | design L2 · Field, in session, 2026-11-22 |
| R3-4 | CD-16 and CD-17 `Overview.dc.html` status badge + CD-16 `:24` | "รอ Field ตรวจ · rev 1" | both are **approved rev 2** (Field, 2026-11-15) | handoff front matter |

Handoff text to fix in the one-pass of item 3 (handoffs are not edited in this item): `CD-16-handoff.md` §1 goal and §9 "orders sent after save" → placed · `CD-17-handoff.md` R2 (comps) and §9 override line (receive → open / count) and "CD-21" in §9 (see S4) · both §11 "Pending" → point here.

## Spec questions for Field

No spec file was edited. Each blocks the stock UI brief from `Ready` unless noted.

| # | Question | Recommended | Why / trade-off |
|---|---|---|---|
| S1 | Recipes save per **variant** (`PUT /menu/variants/:id/ingredients`) but CD-16 / CD-12 save a menu item with 2+ variants in one Save → N calls, not atomic | accept as is: UI saves variants one after another, stops at the first failure, names the variant that failed, retry resumes from it (PUT is safe to repeat) | a half-saved item only affects *new* orders until retried; a bulk endpoint is a P2 change for a rare case. Needs one extra state (not drawn) |
| S2 | `INVENTORY_ITEM_ARCHIVED 409` vs CD-16 menu-recipe·6 "archived item already in a recipe keeps its line, save allowed" — `design.md` lists the code, not when it fires | fire it only when a **new** line adds an archived item; existing lines pass with the warning | matches the approved canvas (R4) and the stale-picker case; the opposite reading would block saving any recipe that contains a retired item |
| S3 | The recipe item picker reads `GET /inventory/items` (`inventory:manage`) but the screen is gated by `menu:write` | recipe section "ตัดสต็อก" needs **both**; without `inventory:manage` it shows read-only count only | no API change; seeded Owner / Manager have both, only custom groups are affected |
| S4 | `venue.loss_threshold_pct` has a column (P1) but no endpoint or screen to change it; CD-17 D4 says "link to settings" and the handoffs call that CD-21, which is now POS reservations | extend the existing `PATCH /venue/settings` and the `/pos/settings` page (`venue:update`, DR-029) with one number field; renumber the stale "CD-21 = settings" refs in the item-3 pass | smallest change — but it is a shared-contract change, so it needs Field's OK before a brief cites it |

## Design gaps (UI only — Field decides: draw now / brief reuses a pattern / later)

| # | Gap | Recommended |
|---|---|---|
| G1 | **Delete item (no history)** and `409 INVENTORY_ITEM_HAS_HISTORY` / `INVENTORY_ITEM_ARCHIVED` toasts are not drawn (CD-16 R4 text only) | no redraw: brief reuses editor·9 as a destructive confirm; copy is in the action table above |
| G2 | **"ยังมีของ" trigger and the `out_of_stock` unavailable state are not drawn** on POS order entry (CD-04), staff new order (CD-14), staff core (CD-08 / CD-28) or guest QR (CD-06) — none of their canvases or handoffs mention either. Requirement R5 says one tap, with optional "how many left" | small retrofit round on CD-04 + CD-14 (button + qty field + Toast) and one copy line on CD-06 ("หมดชั่วคราว"); this is the highest-risk gap because bartenders hit it mid-service |
| G3 | `UNDO_WINDOW_EXPIRED` after the 5 s Toast (and undo by someone other than the opener) — not drawn | no redraw: Toast error, row refreshes |
| G4 | `stock.low` (design P3, staff room) has no row in the CD-11 notifications matrix | add the row at the next CD-11 re-copy |

## Design input (what goes into Claude Design)

Already drawn — the CD briefs `docs/design/CD-16-stock-items.md` and `docs/design/CD-17-stock-loss-count.md` hold the pasted input. A new version starts from requirements → *Flow* and this file, never the DB schema.

## Design source snapshot

Taken **2026-12-09** into `docs/features/stock/design-source/` — byte copies read through the artifact service at the approved versions (CD-16 `1794724290-2361`, CD-17 `1794728931-f584`); every board file's SHA-256 equals the hash the artifact service reports and was re-verified on disk after the copy. DS `1791561405-c72e`. Paths below are relative to `design-source/CD-##/`.

**Reuse note:** the DS bundle, fonts, tokens and the Lucide UMD are byte-identical to the CD-14 snapshot (`docs/design/source/CD-14/`) and between CD-16 and CD-17, so those files were copied on disk from CD-14 and checked against the artifact service's hashes instead of re-read. Git stores them once.

### CD-16 — `project/` (13 files)
| File | Bytes | SHA-256 | What |
|---|---|---|---|
| `EditorDesk.dc.html` | 5358 | `41eb859bb1431dec35dffd8a942e5e99172092601a8e820093d2c749e1d3bb96` | board |
| `EditorDesk2.dc.html` | 5091 | `c3f4ac6a500637a4c72ec8cf3aa286f54daea0fcd3a226b8c26169d281af7f26` | board |
| `EditorPhone.dc.html` | 3321 | `cc724fda88f6e55520bd127e74ea43326d5ad92e912b32c9a6a3758f2d5380d8` | board |
| `Flow.dc.html` | 5735 | `2c6dd1b04d5d8aa8f48639d82509f3f95d442c8df727520c0adab519c5f26cf9` | board |
| `Journey1.dc.html` | 9753 | `857b7179880129cd8086c30a44a25f94584a6da63300f7316e12e655d6662ad8` | board |
| `ListMore.dc.html` | 3948 | `92da4b3f66d7679e1ba3006db05fe1b3d4e730a0f7c0c9ad5c9a0a3c30a8066c` | board |
| `ListPhone.dc.html` | 4174 | `1683da762efbe4008b39c20b05b760a83034ddee7de0c83ad5dce017fcd6f541` | board |
| `Main.dc.html` | 5150 | `83a488e16b012dba7c66406ed179c360f0df672cb29ed9acfe9b16c721e67e2d` | board |
| `Overview.dc.html` | 9754 | `ba873e1a1ed4e58e52f473570145e934362c808b322f2b5c537709006d72bdec` | board |
| `RecipeDesk.dc.html` | 5218 | `a7639b550cb2f13f820fcbd3e70e67c69b565e41e79c40c08b8991f264e5610c` | board |
| `RecipePhone.dc.html` | 3880 | `88b933e66ced1aedfc517e872407cad77ef9a129a1f6564c74e6b127944ea53d` | board |
| `Screen.dc.html` | 58837 | `5ea4256e7dfa5920ad0b79d15d01b24d7d5393d45fbe25ceb8c3fa54ef7c179c` | shared screen component (`renderVals()` = sample data) |
| `canvas.json` | 6369 | `bb1e0ba935a752620d87a528ed04c6b3eeeec2d8d113775398a9bc5dd27f813e` | canvas index (boards, notes, DS record) |
| `blobs/873b4332b4530deb49ddbeb6e61861c4.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` | Lucide icon UMD (the canvas's `/_blob/873b…`) |

### CD-17 — `project/` (14 files)
| File | Bytes | SHA-256 | What |
|---|---|---|---|
| `Adjust.dc.html` | 3934 | `481239d9b4007f2b62fa165277e6ebdadeb1d8dfe0fff650a9158a0ed579313b` | board |
| `Count.dc.html` | 5354 | `a0483da963bfc2ff87666a297ffb602834157972180a8fecb2b8646bda0b84a4` | board |
| `Flow.dc.html` | 6317 | `4f1e0a9d0184d7619e8d026e42f8f98cb3af283c740ccabe5fe0f7f07e20c5cf` | board |
| `History.dc.html` | 3117 | `890eb2a04d9c5e257ef43dc0dd329346c2da193ab3b430b69dfcfa65d2c8baa2` | board |
| `Journey1.dc.html` | 9974 | `dacdb474fe3f98feab55e066aac882c5e615f8a2b91434b5b3bdc7c8c11a145e` | board |
| `Journey2.dc.html` | 6766 | `b7e387d0dfac6a283423ac6ca2f1d65ee50eedde6e42ce321d89a67999be2e04` | board |
| `LossMore.dc.html` | 4645 | `ec7012d2e2fcf0e423ba089ee4910ca5f908b81b834f676734699cc256bf5537` | board |
| `Main.dc.html` | 5060 | `7a965a5214d97933f100ee79df39fab068bc930bae15098bfaf22b8d0a8e8b00` | board |
| `OpenPos.dc.html` | 5774 | `c0176d98e33b7a6002962bb802947970c338599e70a50150b3226135777b5b75` | board |
| `Override.dc.html` | 3826 | `51dd7128fc2af2bb842964222f5fc57d1ce01c55f16fb7ab3c028c4c20562608` | board |
| `Overview.dc.html` | 9748 | `90c7572c836ac7c9ec430ec51cf218d3d602c5df633a5278576672a4a84c4736` | board |
| `Phone.dc.html` | 3695 | `3c06fe9030784d42a536bffce855a7eda89a007da704e088cb8e7bd16c427e70` | board |
| `Screen.dc.html` | 69468 | `2120efa107b63b37b55a46c5ad6f2e72902888bb3150af959d215077e5deccd4` | shared screen component (`renderVals()` = sample data) |
| `canvas.json` | 7020 | `534da46f0e889b8f057204cd45f57c9e488da692ebde7482f55810dc60e7dc8e` | canvas index (boards, notes, DS record) |
| `blobs/a09319ec18f2172ce50e3c746a482f86.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` | Lucide icon UMD (the canvas's `/_blob/a093…`) |

### Shared — `project/ds/theloftbardesignsystem_99bbff/` (identical in CD-16 and CD-17)
| File | Bytes | SHA-256 | What |
|---|---|---|---|
| `_ds_bundle.js` | 334785 | `8dabe62f5f9313829b05ac90564785a94d08e508abbe7b33727de87ec5d83aad` | DS component bundle (read for exact component sizes) |
| `assets/fonts/NotoSansThai-Bold.ttf` | 47480 | `0be544f347b3ab6382bdc2b555a783727a4858a3dc140670406924670967d916` | font |
| `assets/fonts/NotoSansThai-Regular.ttf` | 47484 | `9acb585d8662ca4ed1b1cf5889dfa1393f8555103b3986e1ea1e3af4faef70bd` | font |
| `assets/fonts/NotoSansThai-SemiBold.ttf` | 47552 | `2e0c06600ac07f9e22c9d360d3e3b37651af9aff9d2dd4b418ba9fd6856c51ea` | font |
| `styles.css` | 311 | `7866bbdf568cd66d45e96b2489b917076ee3e7ab42478f8ef7ef2d1b34f9bc1c` | DS token entry (imports tokens/*) |
| `tokens/base.css` | 852 | `b0dca6d6222bca9864348d20f2d0522d9a428b6b9100d3bba4f434f5d2d917a6` | DS tokens |
| `tokens/colors.css` | 6613 | `99c03da4fee89686b67b4e1ea9a9895d1fa9ab5fdfff6ddb50eb1b4a484be8cf` | DS tokens |
| `tokens/elevation.css` | 1567 | `49d239c658fe4bec8642074191d22011eef872bcefd79f9e8df08120f0f1931e` | DS tokens |
| `tokens/fonts.css` | 691 | `8ab8369728a9af235c3998a3cad388d0c348d802f7e4a9a999cb95e48ce2b30d` | DS tokens |
| `tokens/heroui.css` | 1555 | `7a259174df15534fdab234363690592a165b829732d1724487cd1df4240989cb` | DS tokens |
| `tokens/motion.css` | 415 | `f722b6aff937e6950b8ba19ae2917327f202e3c1b9ebddfbbfde602c1d76b40e` | DS tokens |
| `tokens/radius.css` | 225 | `8a8fa95063c7b34da5520acae8c002430eb799e0b8c913c66a7af97bfb49ee85` | DS tokens |
| `tokens/spacing.css` | 445 | `636c636975a82e319862efceb54e5822da01937eabec0f0b5a1292169b002c52` | DS tokens |
| `tokens/typography.css` | 1727 | `9645fa74a5f12cbea4cfaa7613810ebe4f79db1c5a7b2d93eb5198eb52ec69e2` | DS tokens |

**Dependency closure.** Boards reference only `./support.js` (editor runtime, not a file — boards are read as text, never opened as HTML) · `ds/theloftbardesignsystem_99bbff/styles.css` (+ `tokens/*.css`, fonts) · `ds/…/_ds_bundle.js` · their own `/_blob/<id>` (→ `blobs/<id>.js`). Nothing missing. No `tokens.json` (DS installed as CSS) — not needed.

**Repo drift (D#)** — web `app/frontend/src/app/globals.css` vs the snapshot tokens, resolved values, checked 2026-12-09:
| # | Drift | Fix |
|---|---|---|
| D1 | All 127 shared dark and 124 shared light token values are equal. 35 semantic names used by the DS are absent on web (`--sp-0…12`, `--stack` / `-tight` / `-loose`, `--tap-min` / `--tap-comfortable`, `--card-pad` / `-lg`, `--ease-out` / `-in-out`, `--font-ui` / `-thai` / `-numeric`, `--success-foreground`, `--warning-foreground`, `--bar-height`, `--sheet-grab`, `--gutter-phone` / `-desktop`, `--pos-key`, `--section-gap`, `--field-border-width`, `--ls-body`) + 55 colour primitives (`--clay-*`, `--paper-*`, …). Same result as CD-14 §11 D2. | The stock UI brief maps each name a board actually uses to the Tailwind scale or adds it to `globals.css` — Pre-decided item, not left to the executor |
| D2 | `--text-*` composites in the DS (`font` shorthand) are size-only in `globals.css` (Tailwind v4 `--text-*` namespace) — representation, not a value change | brief maps weight / line-height through utilities |
