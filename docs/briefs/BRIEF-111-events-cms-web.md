# BRIEF-111 — The owner runs event nights on the POS: events list, editor, publish and categories (events W1a)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) · [design](../features/events-reservations/design.md) *Slices* W1 (events part) · [ui](../features/events-reservations/ui.md) CD-20 `cms` ·1–3, ·6–9, ·14, ·16, ·19, ·20 |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-093 (E① events CMS API, merged) · **Unblocks** BRIEF-112 (W1b ตั้งค่า › หน้าเว็บร้าน — shares the poster/photo upload hook), W8 report screen, ticketing T⑧ |
| **Sections on** | `e2e` `runproof` `ui` |
| **UI** | screens (CD-20 rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: standard / high · audit: standard / medium |
| **Flags** | none hard (web only, on the built E① API; no backend, contract or schema change) |

**W1 split** (Field, in session, 2026-12-12): W1 has two flows → **BRIEF-111** = events (this brief) · **BRIEF-112** = ตั้งค่า › หน้าเว็บร้าน.

## 1. Goal
The owner or manager (`event:manage`) opens การจอง › อีเวนต์ on the POS, sees upcoming and recent event nights, creates a draft or publishes an event (kind, category, title, details, date and time, performer and fee, poster), edits it later, and keeps the category list. A ticketed event on a night the bar is booked whole is refused with a clear message. Requirements: R1, R3 (event part), R19.

## 2. Scope
**In:**
- POS rail item **การจอง** and route `/pos/reservations/events` with a sub-tab bar holding one tab, **อีเวนต์** (P-1).
- Events list with filter chips (`cms` ·1, ·2, ·16, ·19).
- Event editor dialog: create, edit, save draft, publish; poster upload; the PS4 conflict (`cms` ·3, ·6, ·7, ·8).
- Categories dialog: add, rename, deactivate / reactivate, reorder (`cms` ·9, ·20).
- Denied screen for people without `event:manage` (`cms` ·14).
- Mocks, a unit test for the chip logic, and Playwright specs for all of the above.

**Out:**
- The **ขายตั๋ว** section in the editor and the "seats below sold + holds" state (`cms` ·4, ·5, ·17 ticket part) → ticketing **T⑧**, after T① adds the sale fields (Field, in session, 2026-12-12). The **ขายตั๋ว** kind is still selectable here.
- **คัดลอกลิงก์หน้าเว็บ** button → W2, once the public page exists (Field, in session, 2026-12-12).
- Event report button and screen (`cms` ·11–15) → W8.
- [การจอง] and [ตรวจตั๋ว] sub-tabs → W4 and ticketing T⑥.
- Cancelling an event (no API) · ตั้งค่า › หน้าเว็บร้าน (BRIEF-112) · any backend, contracts or `openapi.json` change.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Owner opens the POS · clicks การจอง · staff (no `event:manage`) opens the POS · staff opens `/pos/reservations/events` · anyone opens `/pos/reservations` | rail item "การจอง" (calendar-days icon) between ชำระเงิน and เมนู · `/pos/reservations/events`: page title "อีเวนต์", sub-tab bar with one selected tab "อีเวนต์" · no การจอง rail item · the shared denied screen (`RequirePermission`, `cms` ·14) · redirected to `/pos/reservations/events` (P-1) |
| 2 | List loads · delayed · 500 · no events at all | rows per P-3 (`cms` ·1) · skeleton · error + "ลองอีกครั้ง" (refetches) · empty state "ยังไม่มีอีเวนต์" + "สร้างอีเวนต์แรก — เลือกชนิด (ขายตั๋ว · เปิดปกติ) และหมวด · งานเหมาร้านขึ้นเองเมื่อยืนยันการจอง" + button "สร้างอีเวนต์" (`cms` ·2) |
| 3 | Chips: default · "ร่าง" · "จบแล้ว" | each chip shows its count and filters per P-2: "กำลังจะมา + จบล่าสุด" (default, selected) · "ร่าง" · "จบแล้ว"; a chip with no rows shows "ไม่มีอีเวนต์ในตัวกรองนี้" |
| 4 | Row types: open published with fee · no poster · private · ended · draft · cancelled | sub-line and status chip per P-3; "แก้ไข" only on rows P-3 allows; private row sub-line "มาจากการจองเหมาร้าน · แก้ที่การจอง", no actions |
| 5 | สร้างอีเวนต์ → fill เปิดปกติ, ดนตรีสด, "Christmas Blues", ศ. 25 ธ.ค. 21:00–00:30, Blue Note Duo, 3,000.00 → บันทึกร่าง | one `POST /events` with header `Idempotency-Key` and the P-5 body (`endsAt` on 26 ธ.ค. 00:30, P-4) → dialog closes, Toast "บันทึกร่างแล้ว", list refetched, "ร่าง" count +1 |
| 6 | Same form → เผยแพร่ | `POST /events` then `POST /events/:id/publish` → Toast "เผยแพร่ Christmas Blues แล้ว" + "ขึ้นหน้าเว็บร้าน" (`cms` ·8), row chip "เผยแพร่แล้ว" |
| 7 | Name empty · end time equals start time · fee "abc" → บันทึกร่าง or เผยแพร่ | inline "ใส่ชื่ออีเวนต์" · inline "เวลาจบต้องหลังเวลาเริ่ม" · inline "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง"; Alert "ยังบันทึกไม่ได้ — แก้ n จุด" (n = number of fields in error) (`cms` ·6); no request |
| 8 | ขายตั๋ว event on ส. 19 ธ.ค. → บันทึกร่าง or เผยแพร่ → `RESERVATION_CONFLICT` 409 | danger Alert "ขายตั๋ววันนี้ไม่ได้ — มีงานเหมาร้าน" + "คืนนั้นยืนยันเหมาร้านแล้ว · เลือกวันอื่น" in the dialog; dialog and form kept (`cms` ·7). When the `POST` succeeded and only `publish` returned 409, the draft stays saved: the list refetches and the dialog switches to editing that draft (P-6) |
| 9 | แก้ไข on a draft → change title → บันทึกร่าง · → เผยแพร่ | dialog "แก้อีเวนต์ · {title}" prefilled · one `PATCH /events/:id` (whole form) → Toast "บันทึกแล้ว" · `PATCH` then `publish` → Toast as AC 6 |
| 10 | แก้ไข on a published event → change performer → บันทึก · server 409 `INVALID_STATE_TRANSITION` | kind radios disabled; one button "บันทึก" → one `PATCH` → Toast "บันทึกแล้ว" · Toast danger with the server message, dialog closes, list refetched |
| 11 | Poster: pick a jpg · upload fails · ลบรูป on a saved poster · save without touching the poster | `POST /venue-profile/image-upload-url` → upload → preview; body `posterKey` = the `tmp/…` key · error "อัปโหลดรูปไม่สำเร็จ" and the form still saves · body `posterKey: null` · body `posterKey` = the event's stored key (P-5) |
| 12 | จัดการหมวดอีเวนต์ (list toolbar, or the link beside หมวด in the editor) | categories dialog per P-7 (`cms` ·9): rows name, "n อีเวนต์", status chip, rename, active switch, drag handle + up / down; hint lines from the board |
| 13 | Categories: เพิ่ม "Karaoke night" · empty name · name taken · rename · switch "ฮาโลวีน" on, then off · move DJ up | `POST /event-categories` · inline "กรุณากรอกชื่อหมวด", no request · `EVENT_CATEGORY_NAME_TAKEN` 409 → inline "มีหมวดชื่อนี้แล้ว" · `PATCH {name}` · `PATCH {isActive:false}`, chip "ปิดใช้" · `PATCH {sortOrder}` for each row whose position changed (P-7); after each, categories refetched and the editor's หมวด list follows |
| 14 | Editor หมวด select | lists active categories in `sortOrder` plus "ไม่มีหมวด"; an event whose stored category is now inactive still shows it (selected, marked "ปิดใช้") |
| 15 | Viewport 1024 · 390 | 1024: list per `cms` ·16 · 390: rows as cards (`cms` ·19), categories as a bottom sheet (`cms` ·20), editor full-screen (P-8) |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/lib/api/events.ts` (new) | typed calls: `GET/POST/PATCH /events`, `POST /events/:id/publish`, `GET/POST/PATCH /event-categories`, `POST /venue-profile/image-upload-url` (parsed with `@bar/contracts` `events.ts` schemas) |
| `app/frontend/src/mocks/events.ts` (new) · `mocks/handlers.ts` (register) | MSW handlers + controls (list delay / 500 / empty, `RESERVATION_CONFLICT` on a fixed date, one-shot refusal of the next publish, `EVENT_CATEGORY_NAME_TAKEN`, upload fail) — same shape as `mocks/purchasing.ts`; `events.test.ts`: fixtures pass the contract schemas |
| `app/frontend/src/app/pos/_components/PosRail.tsx` (+ `PosRail.test.tsx`: labels list, link count 7 → 8) | rail item การจอง (P-1) |
| `app/frontend/src/lib/permissions/pos-routes.ts` (+ `pos-routes.test.ts`: one row for the new rule) | rule `/pos/reservations` → `event:manage` (P-1) |
| `app/frontend/e2e/pos-permissions.spec.ts:70` (**locked**, §9 unlock) | owner rail link count `toHaveCount(7)` → `toHaveCount(8)` |
| `app/frontend/src/mocks/handlers.ts` | register events handlers + `posMockControls.events` key (as `purchasing`, `handlers.ts:~265`) |
| `app/frontend/src/app/pos/reservations/page.tsx` · `layout.tsx` · `_components/ReservationsSubTabs.tsx` (new) | redirect to `events` · sub-tab bar (one tab, as `PurchasingSubTabs.tsx`) |
| `app/frontend/src/app/pos/reservations/events/page.tsx` · `_components/**` · `_hooks/**` (new) | list, chips, rows / cards, editor dialog, `EventPosterField` (P-5), categories dialog |
| `docs/features/events-reservations/design.md` (§9 unlock) | Step 8 sync only |
| `app/frontend/src/app/pos/reservations/events/_lib/filter.ts` (+ `filter.test.ts`) (new) | P-2 chip rules, sort and counts (pure) |
| `app/frontend/src/app/pos/reservations/events/_lib/when.ts` (+ test) (new) | P-4 date / start / end ↔ `startsAt` / `endsAt` in Asia/Bangkok |
| `app/frontend/e2e/events-cms.spec.ts` · `events-categories.spec.ts` (new) | §6 |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | R1, R3, R19 | what the owner gets |
| `docs/features/events-reservations/design.md` | Decisions: *Kind vs category (R19)* · Contracts → P2 *Events* row, Errors line · *Contract additions — CD-20/21*: PS4, PS8, "POS nav" line · *Contract additions — E① triage*: "Uploads reuse the menu pattern" | endpoints, errors, nav |
| `docs/features/events-reservations/ui.md` | Screen × State rows *Events CMS*, *Event editor*, *Categories* · Action table rows *Events CRUD / publish*, *Event categories* · Behaviour decisions: kind line, "Private rows … read-only" · Messages: CMS line | behaviour + copy |
| `docs/features/events-reservations/design-source/CD-20/project/` | `Cms.dc.html` ·1–3 · `Cms2.dc.html` ·6–9 · `Cms3.dc.html` ·14, ·16 · `Cms4.dc.html` ·19, ·20 · `Screen.dc.html` — the `// ---------- CMS ----------` block (`EV`, `ED`, `CAT`) and the events / editor / categories templates | look + copy |
| `app/packages/contracts/src/schemas/events.ts` | `EventWriteSchema`, `EventSchema`, `EventListQuerySchema`, category schemas | request / response shapes |
| `app/backend/src/modules/events/infrastructure/http/events.controller.ts` · `event-categories.controller.ts` · `venue-profile.controller.ts` (`image-upload-url` only) | routes, `Idempotency-Key`, 409 rules | exact behaviour the mocks copy |
| `app/frontend/src/app/pos/menu/_hooks/usePhotoUpload.ts` · `_components/editor/PhotoField.tsx` · `_components/categories/**` · `_hooks/useCategories.ts` | upload + categories patterns to reuse (P-5, P-7) | — |
| `app/frontend/src/app/pos/stock/purchasing/**` (BRIEF-107) | sub-tab bar, dialogs, Toast, mock controls, e2e style | precedent |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one command at a time):
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/contracts typecheck
pnpm --filter @bar/backend typecheck
```
Contracts and backend typecheck only prove nothing outside the web moved (no file there changes).

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, and commits the test files only as `test(BRIEF-111): acceptance (red)`. Locked from then on. Spec files do not import mock modules; they drive mocks through `window.__posMock` controls (as `purchasing-*.spec.ts`) and the role through `sessionStorage "pos-mock-role"` (`pos-permissions.spec.ts:4-6`).

**Clock:** every spec calls `await page.clock.setFixedTime(new Date("2026-12-10T11:00:00Z"))` (พฤ. 10 ธ.ค. 2569 18:00 Bangkok) before `page.goto` (precedent: `customer-pay.spec.ts:33` uses `page.clock`).

**Fixtures** (`mocks/events.ts`; ids are the builder's UUIDs). Categories (`CAT`): ดนตรีสด · DJ · ธีมไนท์ · ดูบอล (active, sortOrder 0–3) · ฮาโลวีน (inactive, 4). Events (all `+07:00`):
| Title | Kind | Category | Start – end | Status | Other |
|---|---|---|---|---|---|
| Acoustic Thursday — Fon & Pete | open | ดนตรีสด | พฤ. 10 ธ.ค. 21:00 – 01:00 | published | fee 2500.00, poster set |
| Vinyl Night vol.3 | ticketed | DJ | ส. 12 ธ.ค. 20:00 – 01:00 | published | poster set |
| ดูบอลคืนดึก | open | ดูบอล | พ. 16 ธ.ค. 02:45 – 05:00 | published | no poster |
| งานวันเกิดคุณจี (เหมาร้าน) | private | — | ส. 19 ธ.ค. 19:00 – 02:00 | published | |
| Vinyl Night vol.4 | ticketed | DJ | ส. 19 ธ.ค. 20:00 – 01:00 | draft | poster set |
| Live jazz — Somchai Trio | open | ดนตรีสด | ศ. 4 ธ.ค. 21:00 – 02:00 | published | fee 3000.00, poster set |
| Halloween Night | open | ฮาโลวีน | อา. 29 พ.ย. 21:00 – 02:00 | published | ended > 7 days |
| งานเลี้ยงบริษัท (เหมาร้าน) | private | — | อา. 6 ธ.ค. 19:00 – 23:00 | cancelled | |

Chip counts: **5 · 1 · 3**. The mock answers `RESERVATION_CONFLICT` 409 to a `ticketed` `POST` / `PATCH` / `publish` whose window overlaps ส. 19 ธ.ค. 19:00 – 02:00, and copies the API's 409 `INVALID_STATE_TRANSITION` (private / cancelled / kind change on published) and 400 for an inactive new category.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | role owner · role staff | open `/pos/tables` · `/pos/reservations` · `/pos/reservations/events` | owner: rail link "การจอง", redirect to `/events`, tab "อีเวนต์" `aria-selected` · staff: no rail link, denied screen | `events-cms.spec.ts` |
| 2 | list mock: delay · 500 · empty | open the page | skeleton visible · "ลองอีกครั้ง" refetches to rows · empty copy + "สร้างอีเวนต์" | `events-cms.spec.ts` |
| 3 | fixtures | read chips, click each | counts 5 · 1 · 3 and rows per P-2; Live jazz (4 ธ.ค.) in the default chip, Halloween Night (29 พ.ย.) only under จบแล้ว | `events-cms.spec.ts` |
| 4 | board data | read rows | P-3 sub-lines and chips; private row has no "แก้ไข" | `events-cms.spec.ts` |
| 5–6 | empty draft form | fill AC 5 values → บันทึกร่าง; again → เผยแพร่ | request body (route spy) equals P-5 incl. `endsAt` next day and `Idempotency-Key`; Toasts; chip counts | `events-cms.spec.ts` |
| 7 | form | submit with the three errors | inline messages + Alert "ยังบันทึกไม่ได้ — แก้ 3 จุด", zero requests | `events-cms.spec.ts` |
| 8 | conflict date ส. 19 ธ.ค. | new ขายตั๋ว 21:00–00:30 on 19 ธ.ค. → บันทึกร่าง (POST 409); then new ขายตั๋ว on 18 ธ.ค. with the one-shot publish refusal → เผยแพร่ (POST ok, publish 409) → บันทึกร่าง | Alert copy, dialog kept; second case: dialog becomes "แก้อีเวนต์ · {title}", row "ร่าง", the last save is a `PATCH` (no second `POST`) | `events-cms.spec.ts` |
| 9–10 | a draft, a published event | edit → save / publish; mock 409 `INVALID_STATE_TRANSITION` | `PATCH` bodies; kind disabled on published; danger Toast + refetch | `events-cms.spec.ts` |
| 11 | editor | upload jpg; upload-fail control; remove poster; untouched | `posterKey` values per P-5 | `events-cms.spec.ts` |
| 12–14 | categories mock | open from toolbar and from editor; add / empty / taken / rename / deactivate / move | requests + inline copy; editor หมวด list per AC 14 | `events-categories.spec.ts` |
| 15 | viewport 1024 · 390 | open list, categories, editor | cards at 390, sheet, full-screen editor; no horizontal scroll | `events-categories.spec.ts` |

## 7. Run proof  *(runproof)*
As BRIEF-099 §7 (throwaway DB `bar_proof_111` in all four places, health polling, web `:3010` against the API `:3011`, demo login). No local S3, so the poster is proven by the e2e only. In the browser, owner:
1. การจอง › อีเวนต์ → empty state.
2. จัดการหมวดอีเวนต์ → เพิ่ม "Karaoke night" → move it to the top.
3. สร้างอีเวนต์: เปิดปกติ, Karaoke night, "Proof night", tomorrow 21:00–00:30, fee 1,500.00 → เผยแพร่.
4. Create a whole bar for the day after tomorrow, 19:00–02:00 (curl below; body shape from `reservations.e2e-spec.ts:506-508`), then สร้างอีเวนต์ ขายตั๋ว on that date 21:00–00:30 → บันทึกร่าง → conflict Alert.
```bash
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
D2=$(TZ=Asia/Bangkok date -v+2d +%Y-%m-%d 2>/dev/null || TZ=Asia/Bangkok date -d '+2 day' +%Y-%m-%d)
D3=$(TZ=Asia/Bangkok date -v+3d +%Y-%m-%d 2>/dev/null || TZ=Asia/Bangkok date -d '+3 day' +%Y-%m-%d)
curl -s -b /tmp/o -H 'content-type: application/json' -d "{\"startsAt\":\"${D2}T19:00:00+07:00\",\"endsAt\":\"${D3}T02:00:00+07:00\",\"guestName\":\"Proof party\",\"guestPhone\":null,\"headcount\":30,\"note\":null}" localhost:3011/api/reservations/whole-bar | jq '.data.status'
curl -s -b /tmp/o localhost:3011/api/events | jq '.data[] | {title, kind, status, startsAt, endsAt, performerFee, categoryName}'
curl -s -b /tmp/o localhost:3011/api/event-categories | jq '.data[] | {name, sortOrder, isActive}'
```
Expected: one event "Proof night", `open`, `published`, `endsAt` the next day 17:30Z, `performerFee "1500.00"`, `categoryName "Karaoke night"`; no ticketed event; "Karaoke night" has the lowest `sortOrder`. Record the raw output when a path returns `null`. Screenshots: one per screen AC from the e2e runs at 1280 / 1024 / 390, plus live screenshots of steps 3 and 4.

## 8. UI  *(ui)*
`screens` — CD-20 rev 6: `cms` ·1, ·2, ·3, ·6, ·7, ·8, ·9, ·14, ·16, ·19, ·20. HeroUI v3 + DS tokens; copy from `Screen.dc.html` unless a P-item says otherwise. Board deviations decided here: no ขายตั๋ว section (T⑧) · no คัดลอกลิงก์หน้าเว็บ (W2) · no รายงาน button (W8) · one sub-tab (P-1) · added field รายละเอียด (P-5) · editor full-screen at 390 (P-8, not drawn) · categories save per action, footer "ปิด" only (P-7). Denied = the shared `RequirePermission` screen. Token drift `docs/features/stock/ui.md` D1 / D2 applies (same DS bytes): map board `var(--…)` names to the existing Tailwind utilities (FE-10, tokens only); never add the missing DS variables in this brief.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:**
  - `app/frontend/e2e/pos-permissions.spec.ts` line 70 only: `toHaveCount(7)` → `toHaveCount(8)` (the new rail link), in its own commit with trailer `Approved-by: Field (e2e-change)`. *Source: Field, in session, 2026-12-12 ("Approve e2e-change" on this exact diff).*
  - `docs/features/events-reservations/design.md` — Step 8 only: *Slices* W1 row and Code map row `app/frontend/src/app/pos/reservations/**` (design.md header: "each brief updates this file in its own PR").
- **Pre-decided:**
  - **P-1 nav** — rail item `{ key: "bookings", label: "การจอง", icon: CalendarDays, href: "/pos/reservations/events" }` after ชำระเงิน (board rail order: after ออเดอร์; ชำระเงิน is not on the board rail); add the literal to `RailItem.href` (typedRoutes, `next.config.ts:7`). `pos-routes.ts` rule `/^\/pos\/reservations(\/|$)/` → `["event:manage"]`, before the settings rule. `/pos/reservations` → `redirect("/pos/reservations/events")`. `ReservationsSubTabs` = the `PurchasingSubTabs.tsx` pattern (HeroUI Tabs), tablist `aria-label="การจอง"`, one tab "อีเวนต์"; the layout holds the tabs, `events/page.tsx` holds `<h1>อีเวนต์</h1>` and the "สร้างอีเวนต์" button. W4 changes the rail href, the root page and the rule. Not added to `POS_START_PAGES`. *Source: Field, in session, 2026-12-12 (rail question: only [อีเวนต์]); placement and rule: Cowork proposal.*
  - **P-2 chips** — "now" = the browser clock. **กำลังจะมา + จบล่าสุด**: status `published` and `endsAt ≥ now − 7 days`; upcoming (`endsAt ≥ now`) by `startsAt` ascending, then ended by `startsAt` descending. **ร่าง**: status `draft`, `startsAt` ascending. **จบแล้ว**: non-draft and (`endsAt < now` or status `cancelled`), `startsAt` descending. One `GET /events` (no status param, max 200); filtering is client-side. *Source: Field, in session, 2026-12-12 (7 days); sort + cancelled placement: Cowork proposal.*
  - **P-3 rows** — columns วัน · เวลา ("พฤ. 10 ธ.ค. 21:00", Bangkok) · อีเวนต์ (title + sub-line) · หมวด · ชนิด (category name or "—"; kind chip ขายตั๋ว / เปิดปกติ / ส่วนตัว) · สถานะ · actions. Status chip: draft "ร่าง" · cancelled "ยกเลิกแล้ว" · private + published "ยืนยันแล้ว" · published and ended "จบแล้ว" · published "เผยแพร่แล้ว". Sub-line: private → "มาจากการจองเหมาร้าน · แก้ที่การจอง"; else the parts present, joined " · ": "ค่านักดนตรี ฿2,500.00" · "ไม่มีโปสเตอร์ — ใช้สีหมวด". "แก้ไข" only for kind `open` / `ticketed`, status `draft` / `published`, `endsAt ≥ now`. *Source: board `EV` (CD-20, approved); edit rule + chip for cancelled: Cowork proposal.*
  - **P-4 date / time** — one date picker + start time + end time (HH:MM). End ≤ start → end is the next day; end = start → "เวลาจบต้องหลังเวลาเริ่ม". Sent as ISO with `+07:00`. Edit splits `startsAt` / `endsAt` back the same way. *Source: board "ศ. 25 ธ.ค. 21:00–00:30"; Cowork proposal.*
  - **P-5 body** — the whole `EventWriteSchema` form on create and on `PATCH`: `kind` (default `open`; `ส่วนตัว` radio shown disabled with "มาจากการจองเหมาร้านเท่านั้น"), `categoryId` (or null), `title`, `description` (new textarea "รายละเอียด", optional, ≤ 2000, empty → null), `startsAt`, `endsAt`, `performer` (empty → null), `performerFee` (empty → null; commas are stripped before validation and sending, so "3,000.00" → "3000.00"; hint "นับเป็นค่าใช้จ่ายของวันงาน เมื่อเผยแพร่และไม่ยกเลิก"), `posterKey` (`tmp/…` new upload · stored key unchanged · null removed). Upload: a new `EventPosterField` (4:5 preview, labels "อัปโหลดโปสเตอร์" / "เปลี่ยนโปสเตอร์" / "ลบโปสเตอร์", file input label "เลือกไฟล์โปสเตอร์", hint "แนวตั้ง 4:5 · ไม่มีรูป = สีของหมวด + ชื่องาน · หลีกเลี่ยงภาพขวด / ฉลาก") that imports `usePhotoUpload` (menu `_hooks`) and calls a `presignEventImage` in `lib/api/events.ts` (`POST /venue-profile/image-upload-url`, `ImageUploadUrlSchema`). Menu `PhotoField` is not reused (its labels and `PhotoDraft` type are menu-only; BRIEF-107 `ReceiptPhoto` precedent); no menu file changes. `Idempotency-Key` = one `crypto.randomUUID()` per dialog open, reused on resubmit. *Source: Field, in session, 2026-12-12 (description); rest: design E① triage upload line + contracts.*
  - **P-6 publish** — new event: `POST` then `publish`; draft: `PATCH` then `publish`. If `publish` fails after the write succeeded, the saved draft is kept, the list refetches and the dialog stays open in edit mode for that id with the Alert. Published event: one "บันทึก" (`PATCH`); kind radios disabled. *Source: Cowork proposal (API has no create-and-publish).*
  - **P-7 categories** — every action saves at once (menu `CategoriesModal` model); footer "ปิด" only, no "บันทึก". Reorder = drag (handle "ลากเพื่อย้าย {name}") or "ย้าย {name} ขึ้น" / "ย้าย {name} ลง" (menu `CategoryRow.tsx` precedent), then `PATCH {sortOrder: index}` for each row whose stored `sortOrder` ≠ its new index, one after another; any failure → danger Toast + refetch. Rename = pencil "เปลี่ยนชื่อ {name}" → inline input; same name → no request. Active switch label "ใช้งาน {name}". Count "n อีเวนต์" = loaded events with that `categoryId`. *Source: Cowork proposal (API has no bulk reorder; consistent with menu).*
  - **P-8 sizes** — 1280 / 1024 per board (desktop layout); phone = the existing `useIsPhone` (≤ 767 px, `stock/_hooks`, cross-route import as `PurchasingSubTabs.tsx:5`): rows as cards (`cms` ·19), categories as a bottom `Drawer` (`CallStaffSheet.tsx` precedent, `cms` ·20), editor as a full-screen dialog (not drawn). *Source: Cowork proposal for the editor.*
  - **P-9 date fields** — labels "วันที่" · "เวลาเริ่ม" · "เวลาจบ"; empty → "ใส่วันที่" · "ใส่เวลาเริ่ม" · "ใส่เวลาจบ" (each counts in the Alert's n). Other field limits show the contract's own message. A new form starts with empty date / times and "ไม่มีหมวด". *Source: Field, in session, 2026-12-12 (brief check).*
  - **P-10 other errors** — editor: any other API error (400 `VALIDATION_ERROR` …) → danger Alert with the server message, form kept. Categories: add / rename → the server message inline; active switch → danger Toast with the server message + refetch (as P-7 reorder). No response → "บันทึกไม่สำเร็จ — ลองอีกครั้ง". *Source: Field, in session, 2026-12-12 (brief check).*
  - **Error copy** — `RESERVATION_CONFLICT` → "ขายตั๋ววันนี้ไม่ได้ — มีงานเหมาร้าน" / "คืนนั้นยืนยันเหมาร้านแล้ว · เลือกวันอื่น" (the 409 has no `data`; board body names the date) · `INVALID_STATE_TRANSITION` / `NOT_FOUND` → the server message · network → "บันทึกไม่สำเร็จ — ลองอีกครั้ง". *Source: board `ED.errT`; body adjusted to the API: Cowork proposal.*

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`origin/main` `b150e38`).
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | `e2e/events-cms.spec.ts`, `events-categories.spec.ts` (new) | role switch `sessionStorage "pos-mock-role"` (`pos-permissions.spec.ts:4-6`); owner = all codes, staff lacks `event:manage` (`mocks/permissions.ts:22-29`); controls `window.__posMock` (`mocks/purchasing.ts:239-249`) | clock method claimed from purchasing (wrong) → §6 *Clock* (`customer-pay.spec.ts:33`) · fixture rows / counts open → §6 *Fixtures*, counts 5 · 1 · 3 · draft on 19 ธ.ค. → Vinyl Night vol.4 · spec must not import mocks → §6 lead line |
| 1 | `lib/api/events.ts`, `mocks/events.ts` (new), `mocks/handlers.ts:~265` | `apiGet/apiPost/apiPatch` + `idempotencyKey` (`lib/api/client.ts:~174-199`); schemas in `contracts/src/schemas/events.ts`; `ImageUploadUrlSchema` (`contracts menu.ts:73`) | controls key not stated → code map row · mock 409 / 400 rules → §6 last line |
| 2 | `_lib/filter.ts`, `_lib/when.ts` (+ tests) | Vitest (`package.json` `test`) | tie order on equal `startsAt` → Builder's choice (`id`) |
| 3 | `PosRail.tsx:23-27` (closed literal union), `pos-routes.ts`, reservations layout / page | typedRoutes `next.config.ts:7`; `RequirePermission.tsx:31-40` reads `permissionsForPath`; `PurchasingSubTabs.tsx` | literal type needs the page → Step 3 adds `events/page.tsx` stub · **`PosRail.test.tsx:23,30-47,66-79`, `pos-routes.test.ts`, locked `pos-permissions.spec.ts:70` (count 7)** → code map + §9 unlock (Field e2e-change, pending) · tablist label / title place → P-1 |
| 4 | `events/page.tsx`, `_components/**`, `_hooks/**` | `GET /events` returns all statuses, `startsAt` desc, ≤ 200 (`event.typeorm-repository.ts:15-18`); `categoryName` via LEFT JOIN, kept for inactive (`event.sql.ts:13-16`); `LoadError` (`components/ui/LoadError.tsx`) | chip / row markup → Builder's choice; e2e names with counts use regex |
| 5 | editor dialog, `EventPosterField` (new) | `usePhotoUpload(presign, onDone)` (`menu/_hooks/usePhotoUpload.ts:11-14`); `uploadToS3` (`lib/api/menu.ts:76`); error codes in `ErrorCodeSchema` (`lib/api/errors.ts:13,52,54`); `toast` from `@heroui/react` (`useReceiptActions.ts:4,21`); key cancelled on failure (`events.controller.ts:121-129`) | `PhotoField` menu-only (`PhotoField.tsx:6,19-23,45`) → P-5 `EventPosterField` · fee commas → P-5 · date / time inputs → Builder's choice |
| 6 | categories dialog + hooks | react-aria `useDragAndDrop` (`menu/CategoriesModal.tsx:4-18,90-94`); `UpdateEventCategorySchema` strict | "changed" for reorder, button names, same-name rename → P-7 |
| 7 | phone / 1024 layouts | `useIsPhone` 767 px; bottom `Drawer` (`CallStaffSheet.tsx:64-67`) | breakpoint → P-8 |
| 8 | gates, proof, `design.md:146,199` | protected `docs/features/**` | → §9 unlock (Step 8 rows only) · §7 whole-bar window + curl → §7 step 4 |

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook file split, names, React Query keys | inside `app/pos/reservations/**` and `lib/api/events.ts`; FE-30 / FE-32 limits |
| Date and time inputs | HeroUI v3 `DateField` / `TimeField` or the purchasing date control; no new dependency |
| Chip, row and card markup | HeroUI v3 + tokens; accessible names include the visible label |
| Tie order when `startsAt` is equal | `id` ascending |
| Mock fixture ids | any valid UUIDs |

| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `@bar/frontend` lint / typecheck / test / test:e2e; `@bar/contracts` typecheck; `@bar/backend` typecheck; Playwright webServer `next dev :3100` with `NEXT_PUBLIC_API_MOCKING=enabled` (`playwright.config.ts:16-22`) | pass |
| B | Depends-on merged · overlap | BRIEF-093 merged (#165); `git diff --stat origin/main...` of BRIEF-060 / 074 / 110 `-- app/frontend` empty; BRIEF-112 (draft) also edits `pos-routes.ts` + `mocks/handlers.ts` — whichever merges second rebases (one line each) | pass |
| C | Design snapshot approved; tokens | CD-20 rev 6 approved; D1 / D2 drift applies → §8 line | pass with note |
| D | Run proof feasible | `POST /reservations/whole-bar` (`whole-bar-reservations.controller.ts:31-48`), body (`reservations.e2e-spec.ts:506-508`); demo login (`auth.controller.ts:117`); `seed:venue` exists; no local S3 → poster by e2e only | pass |
| E | Read list sections exist | all rows found; design sync merged (#183), branch note removed | pass |

`Reviewed: subagent · standard · BR gaps 14 closed · 2026-12-12` — locked e2e change approved by Field (§9).

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write §6 specs (`events-cms.spec.ts`, `events-categories.spec.ts`) → run red (routes and mocks do not exist yet, so each spec fails on its first assertion, not on a syntax / import error) → lock commit, spec files only | red output in handoff |
| 1 | `lib/api/events.ts` + `mocks/events.ts` (§6 fixtures, handlers, `posMockControls.events`) registered in `mocks/handlers.ts` | typecheck green |
| 2 | `_lib/filter.ts` + `_lib/when.ts` with unit tests (P-2, P-4) | `pnpm --filter @bar/frontend test` green |
| 3 | Nav: rail item (+ `PosRail.test.tsx`), `pos-routes` rule (+ `pos-routes.test.ts`), `/pos/reservations` redirect, layout with the sub-tab bar, `events/page.tsx` with the title only (typedRoutes needs the page); then the locked `pos-permissions.spec.ts:70` count in its own commit (`Approved-by: Field (e2e-change)`) | AC 1 specs + `pos-permissions.spec.ts` green |
| 4 | Events list: chips, rows / cards, skeleton, error, empty | AC 2–4 green |
| 5 | Editor dialog: form, P-4, validation, create / edit / publish, conflict, poster | AC 5–11 green |
| 6 | Categories dialog + editor หมวด list | AC 12–14 green |
| 7 | 1024 / 390 layouts | AC 15 green |
| 8 | Gates + run proof + screenshots; sync `design.md` *Slices* W1 row ("W1a built — BRIEF-111") and Code map `app/frontend/src/app/pos/reservations/**` row | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork) — W1 split, ticket section → T⑧, copy-link → W2, description added, 7-day window (Field, in session) · Dry Run gaps closed: fixtures + clock, `EventPosterField`, rail tests + locked e2e unlock (pending Field), design.md unlock, Step 3 page stub, P-1 / P-5 / P-7 / P-8 detail, §7 curl |
| 2 | 2026-12-12 | Field approved the `pos-permissions.spec.ts:70` e2e-change and marked the brief **Ready** (in session) |
| 3 | 2026-12-12 | Rev 3 — brief check gaps: publish-only conflict case made testable, date field labels / empty messages (P-9), other errors (P-10), Halloween weekday, ฮาโลวีน switch order · Source: Field, session, 2026-12-12 |
