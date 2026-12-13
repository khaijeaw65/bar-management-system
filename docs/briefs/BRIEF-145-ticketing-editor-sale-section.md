# BRIEF-145 — Owner sets ticket sale settings in the event editor (ticketing slice T⑧)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R2 R3 · [design](../features/ticketing/design.md) *Slices* T⑧ · events [ui](../features/events-reservations/ui.md) CD-20 |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | T① BRIEF-140 (**merged** — PR #221; the sale fields on `EventWriteSchema` / `EventSchema`, `CapacityBelowSoldDataSchema` at `contracts/src/schemas/events.ts:69-74, :98-106, :111-116`) · events W1 BRIEF-111 (merged — the editor) · **Unblocks** none |
| **Sections on** | `e2e` `runproof` `ui` |
| **UI** | screens (CD-20 rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: standard / high (UI `screens`) · audit: standard / medium |
| **Flags** | none hard (web only, on the BRIEF-140 API) |

## 1. Goal
In การจอง › อีเวนต์, a ticketed event's editor shows the ขายตั๋ว section from CD-20: price, early bird price and end date, seats, max per order, max per phone. Once sales have started it shows how many are sold and held, and a seats value below that is refused inline with the API's message ("ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)"). The events list shows "ตั๋ว ฿300.00 · ขายแล้ว 68 / 80" under a ticketed event. Requirements: R2 (price, early bird, capacity), R3 (caps per event).

## 2. Scope
**In:**
- `TicketSaleFields` section in the editor (shown only when kind = ขายตั๋ว), draft fields + `checkDraft` body keys, inline seats error from the 400 `data`, hint line, list sub-line for ticketed events.
- MSW mock: sale fields on the fixtures, `PATCH` / `POST` apply them, the capacity refusal.
**Out:**
- Any backend or contract change (BRIEF-140 owns them).
- The ticket report screen — T⑥ (BRIEF-147). Public pages — T⑤.
- Board items not about ticket sale: everything BRIEF-111 §8 already decided stays as built.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Owner opens สร้างอีเวนต์ and picks ชนิด ขายตั๋ว · switches back to เปิดปกติ | the ขายตั๋ว section (cms·4) appears with ราคา, ราคา early bird, early bird ถึง, จำนวนที่นั่ง, สูงสุดต่อครั้ง `6`, สูงสุดต่อเบอร์ `10` and hint "ยังไม่เริ่มขาย · บันทึกพร้อมอีเวนต์ · หลังเริ่มขาย ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น" · the section disappears |
| 2 | Fills ราคา 300.00 / ราคา early bird 250.00 / early bird ถึง `14 12 2026` (the same en-GB day-month-year segments as the date field, `WhenFields.tsx:16`) / 80 / 6 / 10 on a ขายตั๋ว event (18 ธ.ค.) → บันทึกร่าง | `POST /events` body carries `ticketPrice '300.00'`, `earlyBirdPrice '250.00'`, `earlyBirdUntil '2026-12-15T00:00:00+07:00'` (P-3), `capacity 80`, `maxPerOrder 6`, `maxPerPhone 10` |
| 3 | A เปิดปกติ event is saved | the body carries none of the six sale keys |
| 4 | Owner edits Vinyl Night vol.3 (sold 68, held 4, seats 80) | section filled from the event; hint "เริ่มขายแล้ว: ขายแล้ว 68 · ถือที่อยู่ 4 · ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น"; early bird ถึง shows segments `05 12 2026` with the description "จบแล้ว" (the board's "(จบแล้ว)", P-1) |
| 5 | Sets จำนวนที่นั่ง 60 → บันทึก (mock answers 400 with `data { field: 'capacity', minimum: 72, sold: 68, held: 4 }`) | the field shows "ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)" (cms·5), the dialog stays open, no Alert, no Toast |
| 6 | Client checks before sending: ราคา `abc`, early bird price without a date, จำนวนที่นั่ง `0`, สูงสุดต่อครั้ง empty | the P-2 messages, each shown under its field **and** in the Alert list (so each text appears twice, as `events-cms.spec.ts:383`); zero requests |
| 7 | Events list | Vinyl Night vol.3 row sub-line "ตั๋ว ฿300.00 · ขายแล้ว 68 / 80"; a ticketed event with no price shows no ticket part |
| 8 | Viewport 1024 (cms·17) and 390 | section fields wrap as the board (2 columns at 1024; 1 column in the full-screen editor at 390), no horizontal scroll |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/app/pos/reservations/events/_lib/form.ts` (+ `form.test.ts`) | `EventDraft` sale fields, `emptyDraft` (caps `"6"` / `"10"`), `draftOf`, `errorsOf`, `checkDraft` keys (P-2, P-3) |
| `app/frontend/src/app/pos/reservations/events/_lib/sale.ts` (+ test) (new) | pure: early bird date ↔ `earlyBirdUntil` (P-3), hint text, the capacity `data` reader |
| `app/frontend/src/app/pos/reservations/events/_components/editor/TicketSaleFields.tsx` (new) | the ขายตั๋ว section (cms·4 / ·5 / ·17) |
| `app/frontend/src/app/pos/reservations/events/_components/editor/EditorForm.tsx` | render the section when `draft.kind === 'ticketed'`, after ค่านักดนตรี (board order) |
| `app/frontend/src/app/pos/reservations/events/_hooks/useEventEditor.ts` · `_hooks/useSaveEvent.ts` | 400 with capacity `data` → field error, not the Alert (P-4) |
| `app/frontend/src/app/pos/reservations/events/_lib/row.ts` (+ `row.test.ts`) | `subLine` ticket part (P-5) |
| `app/frontend/src/app/pos/reservations/events/_lib/filter.test.ts` | its Vinyl Night vol.3 sub-line expectation (`:61`) follows P-6 |
| `app/frontend/src/mocks/events.ts` | fixtures + handlers (P-6) |
| `app/frontend/src/mocks/events.test.ts` | follows P-6 |
| `app/frontend/e2e/events-cms.spec.ts` | the P-8 locked edit (one `toEqual` body) |
| `app/frontend/e2e/events-ticket-settings.spec.ts` (new) | AC 1–8 |
| `docs/features/ticketing/design.md` · `docs/features/events-reservations/design.md` | last step: *Slices* T⑧ row built · W1 row "ticket fields wait for T⑧" → built |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ticketing/design.md` | *Contract additions* "Sale settings …" line · *Slices* T⑧ | scope |
| `docs/features/events-reservations/ui.md` | *Screens* row CD-20/cms (states "editor ticketed", "seats below sold + holds") · matrix row "Event editor" · *Action table* row "Events CRUD / publish" | states, error → UI |
| `docs/features/events-reservations/design-source/CD-20/project/Cms.dc.html` | boards 4 (สร้าง — ขายตั๋ว), 5 (ที่นั่งต่ำกว่าขาย + ถือที่) · `Cms4.dc.html` board 17 (1024) · `Screen.dc.html` `ED = {…}` block and the ขายตั๋ว markup | look, copy |
| `docs/briefs/BRIEF-140-ticketing-schema-sale-settings.md` | §9 P-4 | the API rules and the 400 `data` |
| `docs/briefs/BRIEF-111-events-cms-web.md` | §6 fixtures table · §8 | mock and editor conventions this brief extends |
| `docs/rules/frontend.md` | FE rules on tokens, forms, tests | stack rules |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates:**
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e e2e/events-ticket-settings.spec.ts e2e/events-cms.spec.ts
```
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e)*
Executor writes the spec and the P-8 edit at Step 0, runs them red, commits them as `test(BRIEF-145): acceptance (red)` with trailer `Approved-by: Field (e2e-change)` (P-8 edits the locked `events-cms.spec.ts`). Same conventions as `events-cms.spec.ts` (`:36-65`): MSW mocks, `window.__posMock` controls, role through `sessionStorage "pos-mock-role"`, `page.clock.setFixedTime(new Date("2026-12-10T11:00:00Z"))`, route spy for request bodies. Fields are found by their labels with `{ exact: true }` (`ราคา` vs `ราคา early bird`); the early-bird date by its group label `early bird ถึง`. Fixture changes (P-6): Vinyl Night vol.3 (seed `n: 2`) → price 300.00, early bird 250.00 until `2026-12-06T00:00:00+07:00`, capacity 80, sold 68, held 4 · Vinyl Night vol.4 (draft, seed `n: 5`) → price null, capacity null, caps 6 / 10, 0 / 0 · every open event → nulls, caps 6 / 10, 0 / 0. A new event has no counts: its hint is the not-started text.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | owner, empty editor | pick ขายตั๋ว · pick เปิดปกติ | section + default caps + hint · section gone | `events-ticket-settings.spec.ts` |
| 2 | new ขายตั๋ว, 18 ธ.ค. 20:00–01:00, title "Vinyl Night vol.5" | fill AC 2 (date typed `14122026`) → บันทึกร่าง | spied `POST` body keys/values as AC 2 | same |
| 3 | new เปิดปกติ | fill required → บันทึกร่าง | body has no `ticketPrice`, `earlyBirdPrice`, `earlyBirdUntil`, `capacity`, `maxPerOrder`, `maxPerPhone` keys | same |
| 4 | Vinyl Night vol.3 | แก้ไข | values + hint + early bird ถึง segments "05" "12" "2026" + "จบแล้ว" | same |
| 5 | Vinyl Night vol.3 | seats 60 → บันทึก | inline message; dialog open; no `role=alert` Alert; spied `PATCH` body `capacity 60` | same |
| 6 | new ขายตั๋ว | 4 bad inputs → บันทึกร่าง | each of the 4 P-2 messages `toHaveCount(2)` (field + Alert); spy saw 0 requests | same |
| 7 | list | read rows | AC 7 sub-lines | same |
| 8 | 1024 · 390 | open Vinyl Night vol.3 editor | screenshot per viewport; the editor dialog's `scrollWidth <= clientWidth` | same |

Cases already true before the build: none.

## 7. Run proof  *(runproof)*
As BRIEF-111 §7 (throwaway DB, API `:3011` with BRIEF-140 merged, web `:3010`, demo login owner). In the browser:
1. การจอง › อีเวนต์ › สร้างอีเวนต์ → ขายตั๋ว, 300.00 / 250.00 / early bird date tomorrow / 80 / 6 / 10, date in 10 days → เผยแพร่ → screenshot of the row "ตั๋ว ฿300.00 · ขายแล้ว 0 / 80".
2. Insert 3 tickets for it by SQL — `EV` = the id of the event just published (`curl -s -b /tmp/o localhost:3011/api/events` → the row titled as typed in step 1); the BRIEF-143 §7 statement with `qty 3`, codes `('A2B3C4'), ('K7Q2MD'), ('M9N8P7')`, and `code_hash` = `md5('$EV' || c) || md5(c || '$EV')` (salted with the event id, so a re-run on the same database does not hit `ticket_code_hash_key`) — then edit seats to 2 → บันทึก → screenshot of the inline error "ต้องไม่น้อยกว่า 3 (ขายแล้ว 3 + ถือที่อยู่ 0)".
One result screenshot per screen AC (AC 1, 4, 5, 7, 8) goes to `.field-kit/proof/`.

## 8. UI  *(ui)*
`screens` — CD-20 rev 6: `cms` ·4, ·5, ·17 (and the ticketed row in ·1). HeroUI v3 + DS tokens through the existing Tailwind utilities (same token-drift rule as BRIEF-111 §8). Copy from `Screen.dc.html` unless a P-item says otherwise. Board deviations decided here: list sub-line money as `formatTHB` (`฿300.00`, two decimals — app-wide money rule, CD-B1) instead of the board's `฿300` (P-5).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `docs/features/ticketing/design.md` (*Slices* T⑧) · `docs/features/events-reservations/design.md` (*Slices* W1 note) — last step only.
- **Pre-decided:**
  - **P-1 Section** order and labels as `Screen.dc.html` ขายตั๋ว markup: ราคา (บาท) · ราคา early bird (บาท) · early bird ถึง (date) · จำนวนที่นั่ง · สูงสุดต่อครั้ง · สูงสุดต่อเบอร์; hint under the section: not started (`ticketsSold + ticketsHeld = 0`) → `ED.tkHint` not-started text; started → "เริ่มขายแล้ว: ขายแล้ว {sold} · ถือที่อยู่ {held} · ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น". Source: CD-20 approved 2026-12-10.
  - **P-2 Client checks** (before sending, inline): ราคา and ราคา early bird → `MoneyInputSchema`'s message `จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง` (`events.ts:7`), commas stripped first as `feeOf` does · จำนวนที่นั่ง → `จำนวนที่นั่งต้องเป็น 1–10000` (`events.ts:13`) for anything that is not a whole number 1–10000 (non-numeric included; empty = `null`, allowed) · สูงสุดต่อครั้ง / สูงสุดต่อเบอร์ → `ใส่ได้ 1–50 ใบ` (`events.ts:11`) for anything that is not a whole number 1–50, **empty included** (the form starts at 6 / 10) · early bird price and date both or neither → `ใส่ราคา early bird และวันสิ้นสุดให้ครบ` (the API's text, `event-sale-fields.ts:66`), shown under the empty one of the two (no date → early bird ถึง; no price → ราคา early bird), so it is counted once inline (AC 6). `limit()` (`form.ts:53-56`) widens to the sale fields where the schema has the message. Merged-value rules (early bird < price, before the start, `maxPerOrder ≤ maxPerPhone`) are left to the API; its 400 message shows in the existing Alert (`failure.ts`). Source: BRIEF-140 P-4 · split client / server and the per-field mapping: Approved — Field, in session, 2026-12-14.
  - **P-3 Early bird date**: a `DateField` with the same `I18nProvider locale="en-GB"` as `WhenFields.tsx:16` (day-month-year segments, Gregorian years); `earlyBirdUntil` = the day **after** the picked date at `00:00` Bangkok (`+07:00`), so early bird runs through the whole picked day; reading back shows `earlyBirdUntil` − 1 day. Empty date → `null`. When `earlyBirdUntil` ≤ now, the field's description reads "จบแล้ว" (board `ebUntil` "(จบแล้ว)"). Approved — Field, in session, 2026-12-14.
  - **P-4 Seats refusal**: a 400 `VALIDATION_ERROR` whose `data.field === 'capacity'` (BRIEF-140 `CapacityBelowSoldDataSchema`) sets the จำนวนที่นั่ง error to the response `message`, keeps the dialog open, and shows no Alert or Toast; any other 400 keeps today's Alert path. Source: events `ui.md:72` "seats below sold + holds → inline", CD-20 cms·5. The error lives in its own editor state `capacityError` (beside `attempt` in `useEventEditor.ts:17-31`, because `errors` comes only from `checkDraft`), set in the refusal handler and cleared when จำนวนที่นั่ง changes or on the next submit.
  - **P-5 List sub-line** for `kind 'ticketed'` with `ticketPrice` and `capacity` set: `ตั๋ว {formatTHB(ticketPrice)} · ขายแล้ว {ticketsSold} / {capacity}` placed first, before the existing parts (`row.ts:29-36`). Source: CD-20 `ev()` fixture "ตั๋ว ฿300 · ขายแล้ว 68 / 80" · two decimals: Approved — Field, in session, 2026-12-14.
  - **P-6 Mock** (`mocks/events.ts`): `SeedRow` (`:33-43`) gains an optional `sale` (price, early bird, capacity, sold, held) used by `eventSeed` (`:93`) for `n: 2`; `POST` / `PATCH` keep absent sale keys as stored and null price / early bird / capacity when `kind` is `open` (as the API, `event-sale-fields.ts:55-58`); `PATCH` with `capacity < ticketsSold + ticketsHeld` → 400 `VALIDATION_ERROR` with the BRIEF-140 message and `data` — `invalid()` (`:240`) and `json()` take an optional `data` argument for it. `mocks/events.test.ts` follows. Only these rules; other BRIEF-140 rules are not copied into the mock.
  - **P-7 Save body**: sale keys are sent only for `kind 'ticketed'`; every key is sent (whole form) — `ticketPrice` / `earlyBirdPrice` / `earlyBirdUntil` / `capacity` as `null` when empty, caps as numbers.
  - **P-8 Locked e2e edit** (Step 0, `Approved-by: Field (e2e-change)`): `events-cms.spec.ts:468-478` — the exact `toEqual` PATCH body for Vinyl Night vol.4 (a ticketed draft) gains the six sale keys P-7 now sends: `ticketPrice: null, earlyBirdPrice: null, earlyBirdUntil: null, capacity: null, maxPerOrder: 6, maxPerPhone: 10`. Nothing else in that spec changes (the other body checks are `open` events or `toMatchObject`). Approved — Field, in session, 2026-12-14.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`origin/main` @ `52d8536`, BRIEF-140 / 141 / 142 merged), 2026-12-14.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | `e2e/events-ticket-settings.spec.ts` (new) · `events-cms.spec.ts:468-478` | conventions `events-cms.spec.ts:36-65` (`pos-mock-role`, `page.clock` `:41`, `__posMock.events.writes()` `:62`) | the editor's dates are en-GB segments, not Thai text → **AC 2 / 4 and §6 say `14122026` / `05 12 2026`** · "(จบแล้ว)" → **P-3** · field names → **§6: labels with `exact`** · new-event hint counts → **§6** · locked `toEqual` body breaks on the new keys → **P-8 + §4** |
| 1 | `sale.ts` (new) · `form.ts` · `row.ts` | sale fields `events.ts:69-74, :98-106`; `limit()` typed to 4 fields `form.ts:54`; `formatTHB` `lib/utils/format.ts:6` | messages for non-numbers, empty caps, the early-bird pair → **P-2 per-field list** · line refs → fixed |
| 2 | `mocks/events.ts` · `mocks/events.test.ts` | the 8 `Event` fields already seeded by BRIEF-140 (`NO_SALE` `:59-69`); PATCH spreads over the stored row (`:300`) | `invalid()` has no `data`; seed rows for vol.3 / vol.4; `open` nulling → **P-6** |
| 3 | `TicketSaleFields.tsx` (new) · `EditorForm.tsx:19-27` · `useEventEditor.ts:17-31` · `useSaveEvent.ts:53-62` | `ApiError.data` = envelope `data` (`errors.ts:5`, `client.ts:152-162`); `EditorTextField` has `hint` / `error` / `suffix` | where the capacity error lives and when it clears → **P-4 `capacityError`** · date field → **P-3 `DateField` + en-GB** |
| 4 | gates · §7 · `ticketing/design.md:160` · `events-reservations/design.md:202` | frontend `lint` / `typecheck` / `test` / `test:e2e` (`app/frontend/package.json:11-15`) | `$EV` and the codes in §7 → **§7 step 2 names them, salts `code_hash`** |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/frontend/package.json:11-15`, contracts `build` | ✅ |
| B | Depends-on merged · no overlap | BRIEF-140 merged (#221); no open branch touches the editor, mock or e2e files; since BRIEF-111 only BRIEF-116 (nav) and BRIEF-140 (mock fields) changed the area | ✅ |
| C | Design snapshot approved; tokens | CD-20 rev 6 approved, snapshot 41 files (`events-reservations/ui.md:8,11`); `tkHint` and `seatsErr` match the board; token drift per BRIEF-111 §8 | ✅ |
| D | Run proof feasible | BRIEF-111 §7 ports, demo owner, SQL from BRIEF-143 §7 with the salt | ✅ |
| E | Read list sections exist | all present | ✅ |

`Reviewed: subagent · standard · BR gaps 9 closed · 2026-12-14` — no hard flag, no BR-10 run. P-2, P-3, P-5 and P-8 approved by Field, in session, 2026-12-14.

**Builder's choice**
| Item | Bound |
|---|---|
| Component split inside `app/frontend/src/app/pos/reservations/events/**` | no new shared component outside that folder |
| Unit-test structure | `*.test.ts` beside the file |

## 11. Build steps (ordered steps, never "phases" · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write `events-ticket-settings.spec.ts` + the P-8 edit from §6 → run → red → lock commit `test(BRIEF-145): acceptance (red)` (trailer `Approved-by: Field (e2e-change)`), push | red assertion output in handoff |
| 1 | `sale.ts` + test; `form.ts` fields / checks / body + tests; `row.ts` sub-line + test | unit green |
| 2 | Mock fixtures + handlers | `events-cms.spec.ts` still green |
| 3 | `TicketSaleFields.tsx`, `EditorForm.tsx`, save-error routing | `events-ticket-settings.spec.ts` green |
| 4 | Gates + run proof (§7) + screenshots + `design.md` rows | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork, from design.md *Slices* T⑧) |
| 1 | 2026-12-13 | From the BRIEF-140 audit: no `--` before e2e file lists or `--maxWorkers` (with this pnpm it makes vitest run the whole suite); run proof skips `pnpm seed:staff` |
| 1 | 2026-12-14 | Dry Run recorded (9 gaps closed): en-GB date segments, per-field client messages, `capacityError` state, mock details, the P-8 locked edit of `events-cms.spec.ts`, §7 `$EV` + salted `code_hash`; *Depends on* merged |
| 1 | 2026-12-14 | **Ready** — Field, in session, 2026-12-14 ("Approve all"): P-2 client / server split and per-field messages · P-3 early-bird date (day-month-year, whole picked day, "จบแล้ว") · P-5 `฿300.00` with two decimals over the board's `฿300` · P-8 locked edit of `events-cms.spec.ts:468-478` |
| 2 | 2026-12-14 | Rev 2 — brief check gaps (3): §6 AC 4 row in en-GB segments as AC 4 / P-3 · P-2 places the early-bird pair message under the empty field (else it shows 3× and AC 6 cannot count 2) · §4 adds `filter.test.ts` (vol.3 sub-line follows P-6). No AC value changes. Source: Field, session, 2026-12-14 |
| 3 | 2026-12-14 | Rev 3 — §6 row 8 measures the editor dialog, not the document: the shared POS header is 609 px wide at 390 on every /pos page (found, not fixed here), so the document check could never pass (FE-52). Locked spec edited with `Approved-by: Field (e2e-change)`. Source: Field, session, 2026-12-14 |
