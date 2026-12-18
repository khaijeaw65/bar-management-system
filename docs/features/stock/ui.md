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
| **Open for Field** | rev 3 notes (R3-1…R3-4) · S1–S4 + G1–G4 decided 2026-12-11 · CD-28 Q1–Q6 + DR-048 decided 2026-12-11 · CD-28 rev 1 canvas **in review** — all questions closed, waiting for approval |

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

## CD-28 — Overview (behaviour draft — 2026-12-11, not drawn yet)

> Stage 3 behaviour before drawing. Scope (Field, 2026-12-11): stock only — **ของใกล้หมด** · **เปิดของใหม่** · **ยังมีของ**. Guest notes / bottle keep wait for their specs; ticket door scan is CD-23 F2. Contract gaps → **DR-048 Approved A** (Field, 2026-12-11). Q1–Q6 decided as recommended (Field, in session, 2026-12-11).

- **Goal:** bar staff handle stock from the phone during service, at the shelf, without walking back to the POS — flag a reorder in one tap, open a new container with the same 1 tap + 5 s undo as the POS, and put an item the system 86'd back on sale.
- **Pain point (field research — Field, in session, 2026-12-11, Q5):** seen for real — human error: staff forget to tap เปิดของใหม่ or to tell the manager an item is low, because the POS tablet stays at the counter while bottles are opened and found low at the back shelf.
- **User + context:** ต้น (bartender, Staff group) · Friday 23:00 · back shelf, one hand, dim light, phone in the other hand.
- **Surface + sizes:** Expo staff app, HeroUI Native · 390×844 drawn, 360×780 smallest · dark default + light via theme tweak.
- **Entry → exit:** tab **อื่นๆ** → row **"สต็อกหน้าบาร์"** (Q1) · CD-14 / CD-04 item tile "หมด" → the same ยังมีของ sheet (drawn in the G2 sweep). Exit: back to อื่นๆ. Results land elsewhere: requests → purchasing "ต้องสั่ง" (CD-18) as `พนักงานแจ้ง`; opens and claims → owner's ของหาย / ยังมีของ (CD-17).
- **Outcome / task cost:** เปิดของใหม่ = 1 tap (+ search when the item is not on screen) · ของใกล้หมด = 1 tap · ยังมีของ = 2 taps (ยังมีของ → เปิดขายต่อ), qty optional (Q2).
- **Out of scope:** loss report, explain, adjust, count, override check (CD-17, POS / back office) · editing items or recipes (CD-16) · guest notes, bottle keep (specs pending) · **no low-stock push or feed on the staff app** (DR-009 notifications table) · offline queueing (cut feature — a failed call is shown, never stored for later).
- **Journeys (proposed):** **J1** ต้น opens a new Jameson bottle → warning Toast "หาย 27 %" → sees Jameson is now ใกล้หมด → taps ของใกล้หมด → row chip "แจ้งแล้ว" (E1–E3) · **J2** (alternate, highest risk mid-service) โอลด์แฟชั่น is หมด because Bulleit = 0 → ยังมีของ → "เหลือประมาณ 1 ขวด" → เปิดขายต่อ → item leaves the หมด list (E1–E3).

## CD-28 — Screens (boards)

Canvas https://claude.ai/artifact/4WkFVNr4cVg5tp5TabEMy5 · rev 1 · version `1796943722-f427` · **in review** (not approved) · handoff `docs/design/CD-28-handoff.md` (boards, e2e script, render check §13).

| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | goal, pain point (field research, Q5), user, outcome, entry/exit, journeys, out of scope |
| `journey-1` | JOURNEY | อื่นๆ → list → open Jameson (warning Toast) → แจ้งของใกล้หมด → แจ้งแล้ว (E1–E3) |
| `journey-2` | JOURNEY | เมนูที่หมด → ยังมีของ sheet → 1 ขวด → เปิดขายต่อ → success (E1–E3) |
| `stock · 390` | STATES | 1 loaded · 2 loading · 3 error + retry · 4 filter ใกล้หมด · 5 empty filter · 6 search no result · 7 disconnected |
| `stock · actions` | STATES | 1 open within threshold · 2 over threshold · 3 sold beyond · 4 undone · 5 undo expired (G3) · 6 open error · 7 request pending · 8 requested · 9 already requested · 10 request error |
| `out · 390` | STATES | 1 loaded · 2 empty · 3 sheet one ingredient · 4 sheet 2+ ingredients · 5 keyboard · 6 pending · 7 success · 8 error · 9 validation · 10 already back on sale (Q6) |
| `edge · 360 · สิทธิ์` | STATES | 1 360×780 + long names · 2 large text · 3 open only · 4 request only (no เมนูที่หมด tab) · 5 อื่นๆ without permission · 6 denied · 7 sheet disconnected |
| `flow` | FLOW MAP | screen → endpoint → result on CD-17 / CD-18 · CD-14 tile หมด → same sheet |

**Screen layout (to draw from):** header "สต็อกหน้าบาร์" + back · SegmentedControl **[สต็อก] [เมนูที่หมด n]** · in สต็อก: SearchField + filter chips **ทั้งหมด · ใกล้หมด n · หมด n** (single select, ทั้งหมด default) · row = name (1 line, truncate) · meta "A · ขวด 700 ml" · qty "1 ขวด + 120 ml" · status Badge **with a word** (ปกติ / ใกล้หมด / หมด) · chip "แจ้งแล้ว" when an open request exists · actions on the row: **[เปิดของใหม่]** (secondary) and **[ของใกล้หมด]** (ghost, icon + word). Sort: หมด → ใกล้หมด → ปกติ, then name.

## CD-28 — Screen × State matrix

| State | Stock list | Row actions (open / request) | เมนูที่หมด | ยังมีของ sheet |
|---|---|---|---|---|
| default | ✓ stock·1 | ✓ actions·1, ·8 | ✓ out·1 | ✓ out·3 / ·4 |
| loading | ✓ stock·2 (skeleton rows) | n/a | shared stock·2 | n/a (opens from loaded row) |
| empty | ✓ stock·5 (filter) · no tracked items at all → same card, copy "ยังไม่มีรายการสต็อก — เจ้าของเพิ่มได้ที่ POS" | n/a | ✓ out·2 | n/a |
| error + retry | ✓ stock·3 | n/a | shared stock·3 | n/a |
| validation | n/a | n/a | n/a | ✓ out·9 (qty ≤ 0 / not a number) |
| pending | n/a | ✓ actions·7 (button spinner, row locked) · open = optimistic, no pending | n/a | ✓ out·6 |
| success feedback | n/a | ✓ actions·1–3, ·8 (Toast < 1 s) | ✓ out·7 | → out·7 |
| failure per reason | n/a | ✓ ·5 `UNDO_WINDOW_EXPIRED` · ·6 network (open) · ·9 already requested · ·10 network (request) | n/a | ✓ out·8 network · out·9 `VALIDATION_ERROR` |
| stale / conflict | list refetches on focus, pull-to-refresh and socket `menu.availability_changed` / `stock.low` (no Toast) · double tap on เปิดของใหม่ = same `clientKey` (C7) | someone else already requested → actions·9 (info, not error) | item already back on sale → ✓ out·10 info Toast "ขายได้แล้ว" (Q6) | same |
| disconnected | ✓ stock·7 — banner "ไม่มีสัญญาณ — กดไม่ได้จนกว่าจะกลับมา", action buttons disabled (CD-08 pattern, no offline queue) | shared stock·7 | shared stock·7 | ✓ edge·7 sheet button disabled + banner |
| permission denied | ✓ edge·5 (row in อื่นๆ hidden) | ✓ edge·3 / ·4 (button hidden per permission) | ✓ edge·4 (tab hidden without `menu:toggle_availability`) | ✓ edge·6 (D2 copy) |
| long Thai text | ✓ edge·1 (+ edge·2 large text) | shared | shared (name truncates, reason wraps) | shared |
| smallest size | ✓ edge·1 (360×780) | shared | shared | shared |
| keyboard open | n/a (search: list stays scrollable) | n/a | n/a | ✓ out·5 |

## CD-28 — Action table

API status: everything is **planned** (stock P2, no inventory module yet). Rows marked **DR-048** cite DR-048 (Approved A, 2026-12-11); `design.md` P2/P3/P4 still need the fold-in before a brief cites them.

| Action | API (status) | Permission | Success → UI | Failure reason → UI | Recovery | Data kept | Idempotency |
|---|---|---|---|---|---|---|---|
| load stock list | `GET /inventory/items?status&q` (planned P2) — readable by bar staff **only with DR-048 A1**; no cost fields | any of `inventory:open_container` · `inventory:request_restock` (DR-048) | stock·1 | network → stock·3 · 403 → row hidden in อื่นๆ (edge·4) | retry / pull-to-refresh | filter + query | n/a |
| load เมนูที่หมด | staff-app menu read (CD-14, existing) filtered to `unavailable.reason = out_of_stock`; ingredient line from `blockedBy` (**DR-048 A3**) | `menu:read` | out·1 | network → stock·3 pattern | retry | tab | n/a |
| เปิดของใหม่ | `POST /inventory/items/:id/open { clientKey }` (planned P2) | `inventory:open_container` | Toast actions·1 / ·2 / ·3 with **เลิกทำ** 5 s · row qty + status refresh | network → actions·6 "เปิดของใหม่ไม่สำเร็จ — ยังไม่ได้บันทึก" + ลองอีกครั้ง · 403 → button hidden | tap again (same `clientKey` reused for the retry of the same tap) | — | `clientKey` per tap (C7) |
| เลิกทำ (undo open) | `DELETE /inventory/opens/:id` (planned P2) — same opener, ≤ 5 s | `inventory:open_container` | actions·4 info Toast, row back | `409 UNDO_WINDOW_EXPIRED` → actions·5 "เลิกทำไม่ได้แล้ว — แจ้งผู้จัดการให้ปรับยอด" + row refresh (G3) · network → same Toast | manager adjusts at the POS (CD-17) | — | n/a |
| ของใกล้หมด | `POST /inventory/restock-requests { itemIds: [id] }` → `{ created, alreadyRequested }` (**needs API — DR-048 A2**) | `inventory:request_restock` (**DR-048**) | actions·8 Toast "แจ้งสั่ง Jameson แล้ว — ผู้จัดการจะเห็นใน ต้องสั่ง" + chip แจ้งแล้ว, button hidden | in `alreadyRequested` → actions·9 info "มีคนแจ้ง Jameson ไว้แล้ว" + chip · network → actions·10 Toast error, button back | tap again (duplicates are harmless) | — | server skips items with an open request (PS4 semantics) · no undo (Q3) |
| ยังมีของ | `POST /inventory/overrides { menuItemId, claimedQty? }` (planned P2) — `claimedQty` in base units = n × `containerSize` of the single `blockedBy` item (**DR-048 A3**) | `menu:toggle_availability` (Staff has it) | sheet closes · out·7 Toast "เปิดขาย โอลด์แฟชั่น แล้ว — ระบบจะตรวจตอนเปิดของใหม่หรือนับสต็อกครั้งถัดไป" · row leaves เมนูที่หมด | `400 VALIDATION_ERROR` → out·9 field error · network → out·8 Toast, sheet stays with the qty kept · item already back on sale → Q6 | fix / tap again | qty in the sheet | one log row per tracked ingredient per tap (P2) — a repeat creates another claim, so the button locks while pending |

## CD-28 — Messages & strings (draft — final copy lives in the canvas `renderVals()`)

- Entry row in อื่นๆ: "สต็อกหน้าบาร์" · sub "เปิดของใหม่ · แจ้งของใกล้หมด · ยังมีของ".
- Open Toasts = CD-17 open·2–6 copy (snapshot `CD-17/project/Screen.dc.html` TOASTS) **with R3-2 wording**: "ขายไป" → **"ใช้ไป"**. e.g. warning "เปิด Jameson ขวดใหม่ · หาย 27%" / "ขวดก่อนใช้ไป 510 / 700 ml · หาย 190 ml เกินเกณฑ์ 10% — เจ้าของจะเห็นใน ของหาย".
- Request: "แจ้งสั่ง Jameson แล้ว — ผู้จัดการจะเห็นใน ต้องสั่ง" · "มีคนแจ้ง Jameson ไว้แล้ว" · error "แจ้งไม่สำเร็จ — กดอีกครั้ง".
- ยังมีของ sheet: title "ยังมีของ — โอลด์แฟชั่น" · line "ระบบนับ Bulleit Bourbon = 0 ขวด" · field "เหลือประมาณ (ไม่ใส่ก็ได้)" + stepper unit "ขวด" · button "เปิดขายต่อ" · note "ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนเปิดขวดใหม่". 2+ ingredients: "ระบบนับ Bulleit Bourbon, น้ำเชื่อม = 0" and no field.
- Denied (D2): "ต้องใช้สิทธิ์ เปิด/ปิดขายเมนู (`menu:toggle_availability`)" (label from `PERMISSION_MATRIX`).
- Empty: "ไม่มีของใกล้หมด" · "ไม่มีเมนูที่หมดเพราะสต็อก" · search: "ไม่พบ "<คำค้น>"".

## CD-28 — Behaviour decisions (Q1–Q6 as recommended — Field, in session, 2026-12-11)

- **Which items appear:** active, tracked items only (category A / B). Category C and archived items never appear. **เปิดของใหม่** shows only when the item has a container (`containerSize` set); no container → the row has ของใกล้หมด only.
- **Status** = the same rule as CD-16 (หมด = qty ≤ 0 · ใกล้หมด = qty ≤ warning level · else ปกติ); negative qty (override path) shows "หมด", never a minus number on the phone.
- **เมนูที่หมด** lists only stock-driven 86 (`out_of_stock`); a manual 86 (`sold_out`) is not listed and has no ยังมีของ — manual wins (P3 / L4).
- **One override per menu item lifts the ingredient for every menu that uses it** (P3 derived rule) — after a success, the tab refetches; other rows blocked only by the same ingredient leave too.
- **No offline mode:** while disconnected every action button is disabled; nothing is queued.
- **No low-stock notification on the phone** (DR-009); the list is read when opened. `stock.low` / `menu.availability_changed` only refresh an open screen.
- **Standard questions:** filters single-select, ทั้งหมด always selectable; chip counts follow the search (open → brief) · search trimmed, case-insensitive, substring on name; in-field clear resets the query only · names 1 line truncate in rows, full in the sheet title (2 lines) · touch targets ≥ 44 px, row buttons 44, sheet primary 52 · every icon-only control has an accessible name · status always a word, never colour only · motion = DS tokens, press-scale as CD-08.
- **User-mindset:** one dominant action per screen — on the list it is เปิดของใหม่ (the most frequent), ของใกล้หมด is ghost · every tap acknowledged < 1 s (open optimistic, request spinner then Toast) · loss-making action (open) has undo instead of a confirm, same as the POS.

## CD-28 — Questions for Field

**Decided: all as recommended — Field, in session, 2026-12-11.** Q5: pain point is field research (human error seen at the bar), not an assumption.

| # | Question | Recommended | Alternative | Why / trade-off |
|---|---|---|---|---|
| Q1 | Where the screen lives | **(Recommended)** tab อื่นๆ → row "สต็อกหน้าบาร์", shown when the person has any of the three permissions | a 5th tab "สต็อก" | Tab bar is locked at 4 (CD-24 F4); stock is a few taps a night, not the main loop. Cost: one extra tap to enter |
| Q2 | ยังมีของ on the phone: sheet or instant | **(Recommended)** sheet with optional qty → "เปิดขายต่อ" (2 taps) — same sheet as the G2 sweep on CD-04 / CD-14 | 1 tap, no qty on the phone | R5 says one tap with optional count; a sheet costs a tap but keeps the count (what makes the claim checkable) and one pattern on every surface |
| Q3 | Undo for ของใกล้หมด | **(Recommended)** no undo — a stray request is harmless, the manager skips it in ต้องสั่ง | add `DELETE /inventory/restock-requests/:id` | No endpoint today; adding one grows DR-048 for a low-cost mistake |
| Q4 | Default view when the screen opens | **(Recommended)** สต็อก · ทั้งหมด, sorted หมด → ใกล้หมด → ปกติ | open on ใกล้หมด | เปิดของใหม่ (most frequent) is usually on a ปกติ item; sorting still puts low items first |
| Q5 | Pain point on the overview board | Field states it (field research or assumption) | — | Template rule: never invent; until answered the board says "สมมติฐาน" |
| Q6 | ยังมีของ when the item is already back on sale (stock received while the sheet was open) — contract is silent | **(Recommended)** server returns 200 with no rows; app shows "ขายได้แล้ว" (info) and refreshes | `409` with a new code | No new error code; the outcome the person wanted already happened |

## G2 — ยังมีของ on order entry (**approved** — Field, in session, 2026-12-12: "approve g2")

> Stage 3 behaviour for design gap **G2** (decided 2026-12-11: drawn in the CD G2 sweep together with CD-28). Surfaces: **CD-04** POS order entry (web — built in ⑨) · **CD-06** guest QR (web — copy only, built in ⑨) · **CD-14** staff app new order (Expo — drawn so CD-28 can reuse it; not built in ⑨). **The 390 sheet = CD-28 `out · 390` ·3–·8, ·10 and `edge` ·1, ·6–·7 — reused, not redrawn** (Step 0 check). G2 draws the entry points on CD-04 / CD-14, the POS 1024 modal, the new states below, and the guest copy. ⑨ builds CD-04 + CD-06 only.

- **Goal:** put an item the system 86'd for stock back on sale from the screen where the order is being taken — 2 taps, without leaving the order.
- **User + context:** ต้น (bartender, Staff group — has `menu:toggle_availability`) · Friday 23:00 · POS at the counter (1024) or phone at the table (390) · a guest is waiting for a โอลด์แฟชั่น that shows **หมด** because the system counts Bulleit = 0, while a new bottle stands on the back shelf (delivery not received yet).
- **Entry → exit:** (E-a) menu tile **หมด** → **[ยังมีของ]** → sheet → **[เปิดขายต่อ]** → Toast, tile back on sale, ต้น taps the tile as usual (no auto-add) · (E-b) item sheet: one variant **หมด** (others on sale) → **ยังมีของ** on that row → sheet stacked over the item sheet → success returns to the item sheet with the variant selectable · (E-c) cart void line after `409 ITEM_UNAVAILABLE` reason `out_of_stock` → **ยังมีของ** on the line → same sheet → success un-voids the line (Q-G2-1, Field 2026-12-12). Exit = the same order screen; cart contents unchanged (only void flags clear).
- **Task cost:** 2 taps (ยังมีของ → เปิดขายต่อ); qty optional.
- **Out of scope:** manual 86 / un-86 (`sold_out`, existing toggle) · override check / history (CD-17) · any guest action · staff-app build (CD-28 brief) · offline queueing (cut).

### G2 — Rules (from the built code unless marked Q-)

1. **Tile button:** only when `item.unavailableReason = out_of_stock` — every manually available variant has `blockedBy` (menu-catalog `allActiveVariantsBlocked`). Server priority `sold_out` > `out_of_window` > `out_of_stock`: a manual 86 or an out-of-window promo keeps its existing state, **no button** (manual wins).
2. **Variant row button (E-b):** only when the item's `availableNow` is true **and** that variant has `blockedBy`. (`blockedBy` is also sent while the item is out of window, so it is not enough on its own.) The override is per **menu item** — it lifts every blocked variant of that item.
3. **Blockers** = distinct `blockedBy[].inventoryItemId` across the item's variants. **Exactly 1** → qty field. **2+** → names listed, **no qty field** (server: claimedQty with 2+ → 400).
4. **Qty unit and format:** `containerSize` set → field in containers, label `containerName` (fallback `unit` when `containerName` is null), stepper step 1 + typing · `containerSize` null → field in the base `unit` (ml / g / ชิ้น), **typing only, no stepper**. Qty optional, > 0, up to 2 decimals typed, no upper cap (as CD-28). Sent as a **decimal string in base units**: n × containerSize, rounded half-up to 3 dp (server precision = thousandths). CD-28 J2's `claimedQty: 700` (number) is superseded by this — string `"700"`.
5. **Sheet line "ระบบนับ {ingredient} = 0 {container|unit}"** — always "= 0", never a minus (stock can be negative; `blockedBy` carries no qty). Note under the button: with a container "ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนเปิด{container}ใหม่"; without a container "ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนนับสต็อก" (no open event exists to settle it).
6. **Permission:** button exists only with `menu:toggle_availability`; without it the tile / row / void line is plain (today's state). Revoked mid-session → `403` → error inside the sheet / modal (D2 copy) — separate state from "no button".
7. **Pending:** primary spinner, sheet locked. A repeat call is harmless — the server inserts only for blockers with no open claim and returns `200`.
8. **Success `200`:** close the sheet and **refetch the menu first**, then: item `availableNow` = true and `overrides` non-empty → success Toast · `availableNow` = true and `overrides` empty → info Toast "ขายได้แล้ว" (CD-28 Q6) · `availableNow` = false (a manual 86 or window end landed meanwhile — the server also returns empty here) → no success Toast; the tile shows its current state (หมด / หมดเวลาโปร) and an info Toast "{menu} ถูกปิดขายแล้ว". Other items blocked only by the same ingredient come back with the refetch.
9. **Another device overrode first:** `200` with that device's claim; the qty typed here is not stored (one open claim per ingredient). Shown as normal success.
10. **`400 VALIDATION_ERROR`** → refetch, then: now 2+ blockers → sheet re-renders in 2+ mode without the field + inline Alert "มีวัตถุดิบหมดเพิ่ม — เปิดขายต่อได้โดยไม่ระบุจำนวน" (**new state, drawn at 390 and 1024**) · still 1 blocker → field error (CD-28 out·9). `404 NOT_FOUND` → close, Toast "ไม่พบเมนูนี้แล้ว", refetch. Network → Toast error, sheet stays, qty kept.
11. **Live state while the sheet is open:** `menu.availability_changed` refreshes the menu behind the sheet; the sheet stays open; the server decides on submit (R8 handles the outcome).
12. **Void lines (E-c, Q-G2-1):** ยังมีของ shows on any void line with reason `out_of_stock` — from a send `409` (`details[] = {variantId, reason}`) **or** voided live by `menu.availability_changed` — for staff with the permission. After success → refetch → **every** void line whose variant is now available is un-voided (one override can free several lines). Send is enabled only when no void line remains. Resend: errors release the order key (`orders.controller` cancel on error), so the surface's existing key rule applies unchanged.
13. **Guest (CD-06):** item `unavailableReason = out_of_stock` → card label **หมดชั่วคราว** (manual `sold_out` keeps **หมด**), card not tappable, no button. **Partial:** the guest variant contract has no stock reason (`customer-menu` maps `isAvailable` = manual flag only), so a stock-blocked variant looks orderable; the guest learns at send → cart void line "หมดชั่วคราว — ลบออกเพื่อสั่งต่อ". Showing it earlier needs a contract change — not in G2.
14. **Containers:** 390 = bottom sheet (CD-28 as drawn) · 1024 POS = **centred modal 420 wide** (CD-04 charge-modal pattern), same field order; from E-b it stacks over the 680 item sheet.
15. **Accessibility:** ยังมีของ is its own focusable button at full opacity, outside the inert tile (`aria-disabled` stays on the tile; on CD-14 the row stays non-tappable, only the button presses) · aria-label "ยังมีของ — {menu}" · focus moves into the sheet / modal on open and returns to the trigger on close · Toasts announced (polite) · touch target ≥ 44 px.

### G2 — Screen × State matrix

| State | CD-04 POS (1024) | CD-14 staff app (390) | CD-06 guest (390) |
|---|---|---|---|
| tile หมด (`out_of_stock`) + ยังมีของ | draw | draw | — |
| manual `sold_out` vs `out_of_stock` side by side (manual wins, no button) | draw | draw | draw (หมด vs หมดชั่วคราว) |
| partial — variant row หมด + ยังมีของ in the item sheet | draw | draw | rule only (R13 — looks normal) |
| sheet default, 1 blocker, qty empty | draw (modal 420) | reuse CD-28 out·3 | — |
| qty typed in containers (1 ขวด = 700 ml) | draw | reuse out·3 / ·5 keyboard | — |
| qty in base unit, no container (typing only) | draw | draw | — |
| 2+ blockers, no qty field | draw | reuse out·4 | — |
| pending | draw | reuse out·6 | — |
| success Toast · tile back on sale | draw | reuse out·7 + tile | — |
| already back on sale (info) | Toast only | reuse out·10 | — |
| closed meanwhile (manual 86 / window) — R8 | Toast only | Toast only | — |
| network failure, qty kept | draw | reuse out·8 | — |
| field validation (qty ≤ 0 / not a number) | draw | reuse out·9 | — |
| 2nd blocker appeared (400 → 2+ mode + Alert) | draw | **draw** | — |
| no permission → no button (plain tile) | draw | draw | — |
| 403 mid-session (D2 copy in sheet / modal) | draw | reuse edge·6 | — |
| disconnected (button disabled) | shared CD-04 menu·5 | reuse edge·7 | — |
| void line `out_of_stock` + ยังมีของ → line(s) un-voided | draw | draw | draw (cart copy, no button) |
| long Thai names | shared | reuse edge·1 | shared |
| item placed while another device overrode | rule only (R11 / R12) | rule only | — |

### G2 — Action table

| Action | API (status) | Permission | Success → UI | Failure reason → UI | Recovery | Idempotency |
|---|---|---|---|---|---|---|
| staff menu read | staff menu `GET` (built, BRIEF-090 / DR-048 A3) — `availableNow`, `unavailableReason`, `variants[].blockedBy` | `menu:read` | tiles + reasons | network → existing menu error state | retry | n/a |
| guest menu | `GET /public/menu` (built) — `unavailableReason`, no `blockedBy` | session | card หมดชั่วคราว | existing | existing | n/a |
| ยังมีของ | `POST /inventory/overrides {menuItemId, claimedQty?: decimal string}` (**built**, BRIEF-090) → `200 {menuItemId, overrides[]}` | `menu:toggle_availability` | R8 | `400` → R10 · `404` → R10 · `403` → R6 · network → R10 | tap again | server: one open claim per ingredient; repeats `200` |
| send order | `POST /visits/:visitId/orders` · `POST /public/visits/:id/orders` (built) | `orders:create` / session | existing | `409 ITEM_UNAVAILABLE` `details[{variantId, reason: out_of_stock}]` → void line (R12) | remove line · or ยังมีของ on the line (staff) | existing per-surface key rule; errors release the key |

### G2 — Strings (draft; final copy in the canvases)

- Tile / row / void-line action: **ยังมีของ** · aria "ยังมีของ — {menu}".
- Sheet: title "ยังมีของ — {menu}" · "ระบบนับ {ingredient} = 0 {container|unit}" · 2+: "ระบบนับ {a}, {b} = 0" · field "เหลือประมาณ (ไม่ใส่ก็ได้)" + suffix {container|unit} · button "เปิดขายต่อ" · note per R5.
- Success "เปิดขาย {menu} แล้ว — ระบบจะตรวจตอนเปิดของใหม่หรือนับสต็อกครั้งถัดไป" · info "{menu} ขายได้แล้ว" · info "{menu} ถูกปิดขายแล้ว".
- Errors: network "เปิดขายไม่สำเร็จ — กดอีกครั้ง" · 2nd blocker "มีวัตถุดิบหมดเพิ่ม — เปิดขายต่อได้โดยไม่ระบุจำนวน" · 404 "ไม่พบเมนูนี้แล้ว" · 403 D2 "ต้องใช้สิทธิ์ เปิด/ปิดขายเมนู".
- Void line (staff): "หมด (สต็อก) — ลบออก หรือ ยังมีของ" · guest: "หมดชั่วคราว — ลบออกเพื่อสั่งต่อ" · guest card: **หมดชั่วคราว**.

### G2 — Boards (rev 1 — **approved**, Field, in session, 2026-12-12: "approve g2")

**CD-04** https://claude.ai/artifact/8xBUgRiM4ZmQoNvinbVSsz · version `1797058539-d3a2` (= `1797058034-228d` content; the newer version is the editor's type upgrade only — every own file byte-identical) (retrofit over `1791644084-60d7`; existing boards untouched, shared `Order` gains states `menu=stock|stockNoPerm|stockOffline`, `cart=stockVoid|stockFixed`)

| Board | Type | States |
|---|---|---|
| `CD-04/journey-g2` | JOURNEY | E1 tap ยังมีของ on โอลด์แฟชั่น → modal · E2 tap + → 1 ขวด (≈ 700 ml) · E3 เปิดขายต่อ → `POST /inventory/overrides {menuItemId, claimedQty: "700"}` → 200 → refetch → Toast, tile on sale, cart unchanged |
| `CD-04/g2 · menu` | STATES | 1 stock tile + ยังมีของ vs manual หมด · 2 no permission · 3 disconnected (button disabled) · 4 partial variant row (จินโทนิค / เฮนดริกส์) · 5 success · 6 already back on sale (info) |
| `CD-04/g2 · ยังมีของ` | STATES | 1 default · 2 qty 1 ขวด · 3 base unit, no container (ml, typing only) · 4 2+ blockers · 5 pending |
| `CD-04/g2 · ยังมีของ · errors` | STATES | 1 network (qty kept) · 2 field validation · 3 400 → 2nd blocker Alert · 4 403 (D2) · 5 disconnected in modal · 6 closed meanwhile (R8) |
| `CD-04/g2 · void line` | STATES | 1 409 `out_of_stock` → ลบออก / ยังมีของ · 2 modal from the line · 3 un-voided, send enabled |
| `ยังมีของ modal 420` | component | `StockSheet` — state prop drives every modal frame |

**CD-06** https://claude.ai/artifact/6f5CBjGzpN4zYFotFQauGi · version `1797058141-394e` (copy retrofit over `1792214141-3a19`): `CD-06/menu` ·12 หมดชั่วคราว vs หมด · `CD-06/cart` ·9 409 `out_of_stock` "หมดชั่วคราว — ลบออกเพื่อสั่งต่อ".

**CD-14** https://claude.ai/artifact/VXJCDCG4BLQrXvXMaBFPTW (public — edit OK'd by Field in session 2026-12-12) · version `1797058444-bd89` (new board only, over `1792668117-7af7`; note the approved snapshot is `1791626200-39b3`): `CD-14/g2 · ยังมีของ` ·1 stock row + ยังมีของ vs manual · ·2 no permission · ·3 disconnected · ·4 sheet = CD-28 reference card · ·5 success · ·6 partial variant row · ·7 cart 409 `out_of_stock` + ยังมีของ / ลบออก · ·8 un-voided, send enabled. **390 sheet** = CD-28 `out · 390` ·3–·10, `edge` ·1, ·6–·7 (Q-G2-2).

Render check (2026-12-12): boards rendered and read frame by frame; the Lucide icon upload and menu photos do not load in the check, so icon-only buttons (×, −, +) and photos are blank there only.

### G2 — Design source snapshot

Taken **2026-12-12** into `docs/features/stock/design-source/G2/` — byte copies read through the artifact service at the approved versions (CD-04 `1797058539-d3a2`, CD-06 `1797058141-394e`, CD-14 `1797058444-bd89`); every file's SHA-256 equals the hash the service reports. Only the G2 boards and their dependencies are copied (existing boards are covered by each CD's own snapshot). Paths relative to `design-source/G2/`.

| File | Bytes | SHA-256 | What |
|---|---|---|---|
| `CD-04/project/canvas.json` | 9255 | `1f572772479f435ae990dcb6400ae3ec368c602e7ff3b5be22ef76bed7cec787` | index (G2 section at y ≥ 13020) |
| `CD-04/project/JourneyG2.dc.html` | 11134 | `612c004c0006441b836e877d4507f065076d83bc105a1d89b13e95bff2a57f42` | journey-g2 E1–E3 |
| `CD-04/project/G2Menu.dc.html` | 11390 | `0a8cb560b3ec662f8ffc38f6990ee44209bd070f5bbbdd150736376316888e2c` | g2 · menu |
| `CD-04/project/G2Sheet.dc.html` | 10142 | `249d588c1607a7a60d0a2ac1a77131a54e3687f95de77ef09017514fa7445d85` | g2 · ยังมีของ |
| `CD-04/project/G2Errors.dc.html` | 11004 | `d294f158a8cd2efe44c0232ebaa7cac9d7a7a46d1793cd5f61509e3262669e46` | g2 · ยังมีของ · errors |
| `CD-04/project/G2Void.dc.html` | 9747 | `a9a08470df7dcc8012b75d65b8c765554a0e50c5ba17d2e6e1dc6749291e1d6c` | g2 · void line |
| `CD-04/project/StockSheet.dc.html` | 8276 | `8393704cf2d9e97d5ea8c72bb4edec753c924394a28cd573c4f9697fc81a0a72` | modal 420 component (exact copy in `renderVals()`) |
| `CD-04/project/Order.dc.html` | 31078 | `e5113f35da7f632bb85e3678b17f5970d2944e99b411742dfbcd9f1c8f825466` | shared order screen (dependency; G2 states `menu=stock…`, `cart=stockVoid|stockFixed`) |
| `CD-04/project/PosFrame.dc.html` | 4170 | `eb1f8fc72666bef5f808ac2ed439d9b11f436329618e0f8b9cc2535cc1458f98` | shared POS frame (dependency, unchanged) |
| `CD-06/project/canvas.json` | 6643 | `10fe11c843d8084a4fb5a057623af4eaaf1cba421382020bc2723f5c4202db4e` | index |
| `CD-06/project/Screen.dc.html` | 67370 | `a4a8b29df2910cd9bc8e21d1f67f7256440c5a0a3e24c61cb6ea8f80f4959fca` | shared screen (G2 states `menu stockOut`, `cart stockSold`) |
| `CD-06/project/Menu.dc.html` | 3730 | `df80684703d8c0c2f93588bdeeb82137d959eaf89f5de89c8b8935cda3364a4b` | menu board (·12) |
| `CD-06/project/Cart.dc.html` | 3293 | `427317e2db33bdc00eab7b0a6fa8383595cd3f683f80f5030c29ec85f92b74d2` | cart board (·9) |
| `CD-14/project/canvas.json` | 5296 | `25f89b837f7f5eab6467e9c7ab5f11cf7b49fbe08024d60233a57015a79c8906` | index |
| `CD-14/project/G2.dc.html` | 67735 | `7a9fc6c19ef371b848ad5dd5253ce44c8cc6681342103d2c2758daa139e22576` | g2 · ยังมีของ (8 phones) |

**Dependency closure.** DS = `ds/theloftbardesignsystem_99bbff/` byte-identical to the CD-16 / CD-17 rows above (same 14 SHA-256) — not copied again. Lucide icon runtime blobs pinned, not copied: CD-04 `/_blob/ef7b3ddc4dbeec16b2ce27b4ccd9a770` (357757 B, `d0e2c96358addcc6c537c80de85f984dfd64d2f7de5d3c9b5457ba5d860279e8`) · CD-14 `/_blob/55621ac7d8cfe40fb69092b2ed520365` and CD-06 `/_blob/8d9605710cbf0935649fa04801cfffca` (357796 B, `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e`). CD-06 menu photos are SVG uploads already in use before G2 (no G2 change). **CD-28 sheet boards** (approved with G2, Q-G2-2) are not copied here — they go into `design-source/CD-28/` with CD-28's own snapshot.

**Open for the CD-28 session:** Field approved the CD-28 sheet boards as listed at version `1796943722-f427`; the CD-28 canvas is now `1796964890-172d` (changed by the CD-28 session after its handoff was written). CD-28 must confirm `out · 390` ·3–·10 and `edge` ·1, ·6–·7 are unchanged since `f427`, or show the change to Field, before snapshotting.

### G2 — Questions for Field

**G2 decided — design approved by Field, in session, 2026-12-12 ("approve g2").** **Q-G2-1 and Q-G2-2 decided: as recommended — Field, in session, 2026-12-12** (Q-G2-2: one review approves G2 together with the CD-28 sheet boards `out · 390` ·3–·10 and `edge` ·1, ·6–·7; this is a scope decision, not design approval).

| # | Question | Recommended | Alternative | Why / trade-off |
|---|---|---|---|---|
| Q-G2-1 | After send fails `409 out_of_stock`, offer ยังมีของ on the void line? | **(Recommended)** yes — staff with `menu:toggle_availability` only | no — remove line, go back to the tile | Decided yes |
| Q-G2-2 | Approve the CD-28 sheet (`out · 390`) as part of G2, since G2 reuses it | **(Recommended)** approve G2 and CD-28 sheet boards together in one review | approve G2 only after CD-28 is approved on its own | One sheet, one approval; otherwise ⑨'s read-list points to an unapproved sheet |

### G2 — Review notes (document review 2026-12-12, closed in rev 2)

- **Accepted, no contract change:** (a) guest variant-level หมดชั่วคราว needs a per-variant reason on the guest menu — not in G2 (R13) · (b) if another device overrides the blocker the UI saw and a different ingredient runs out before submit, the typed qty attaches to the new blocker silently (server picks the single *new* blocker). Rare (needs two depletions + a race in seconds); a fix needs `inventoryItemId` in the request → DR only if Field wants it.
- **For the CD-28 session (its text, not edited here):** CD-28 action table says "a repeat creates another claim" and "API planned" — the built endpoint returns `200` and inserts nothing on a repeat · CD-28 J2 sends `claimedQty: 700` as a number — contract is a decimal string · CD-14 handoff's 409 shape `{reason, itemIds}` is stale — built shape is `details[{variantId, reason}]`.

## Rev 3 notes — canvas wording that is now wrong

Approved canvases are **not redrawn** (redraw only if Field asks). The snapshot keeps the approved bytes, so these strings are in it. Until redrawn, implementers use the wording in the "Should say" column — approving this file approves that override (the CD template says the board wins on a conflict; this table is the exception, by Field).

| # | Where (snapshot file : line) | Now says | Should say | Source |
|---|---|---|---|---|
| R3-1 | CD-16 `Overview.dc.html:27, :88` · `Screen.dc.html:262` · `Flow.dc.html:77` | "ตัดเมื่อส่งออเดอร์" / "deducts on every sent order" | stock is deducted when the order is **placed** (created), not when sent to the kitchen. Keep `Screen.dc.html:427` "ออเดอร์ที่ส่งแล้วไม่ถูกยกเลิก" — it is correct | design Q1 · DR-031 · Field, in session, 2026-11-22 |
| R3-2 | CD-17 `Screen.dc.html:97, :144, :412` (column "ขายไป / ควรได้", detail "ขายไป") · `:169` card "ไม่นับเป็นของหาย" (data `:427`, `:437`) | missing = size − **sold** between opens; comp / waste listed as "excluded" | label "ใช้ไป" = sold + comp + waste; the card reads "นับเป็นของที่ใช้ไปแล้ว (ไม่ใช่ของหาย)". The open response field is `used`, not `sold` | design L1 · Field, in session, 2026-11-22 |
| R3-3 | CD-17 `Override.dc.html:22` · `Screen.dc.html:484` (sample row หมูยอ "ขายได้ 6 ชิ้นก่อนรับของ 11 พ.ย.") | claim result "มาจากรับของ / นับครั้งถัดไป" | result comes from the next **เปิดของใหม่ or count** — never from a receive. Sample row should read e.g. "ตรงแล้ว · เปิดของใหม่ 12 พ.ย." | design L2 · Field, in session, 2026-11-22 |
| R3-4 | CD-16 and CD-17 `Overview.dc.html` status badge + CD-16 `:24` | "รอ Field ตรวจ · rev 1" | both are **approved rev 2** (Field, 2026-11-15) | handoff front matter |
| R3-5 | CD-17 `Screen.dc.html:471` (`canOpen: !r.out`) | out rows have no เปิดของใหม่, row reads "(ปิดขายอัตโนมัติอยู่)" | A / B rows with a container can be opened at any status; the out row reads "หมด — รอรับของ" with no suffix — opening the claimed bottle settles the claim (L2) | DEFECT-020 A, DEFECT-021 A — Field, in session, 2026-12-12 |

Handoff text to fix in the one-pass of item 3 (handoffs are not edited in this item): `CD-16-handoff.md` §1 goal and §9 "orders sent after save" → placed · `CD-17-handoff.md` R2 (comps) and §9 override line (receive → open / count) and "CD-21" in §9 (see S4) · both §11 "Pending" → point here.

## Spec questions for Field

**Decided: as recommended — Field, in session, 2026-12-11.** S1–S4 and G1–G4 all closed with the *Recommended* column (S4: `PATCH /venue/settings` + `/pos/settings` gain `lossThresholdPct` — shared-contract change OK'd by Field; G2: drawn in the CD G2 sweep together with CD-28; G4: row added at CD-11). CD-28 scope = stock only (low-stock tap, เปิดของใหม่ on the staff app, ยังมีของ) — guest notes / bottle keep wait for their specs.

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
