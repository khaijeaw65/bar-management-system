# BRIEF-060 — Staff app: order detail + report / resolve issue (M4)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (<tool>, executor agent — DR-030) · **Auditor** Cowork (fallback Codex) |
| **Decisions** | Field wrote the brief and first design · from Ready, Metee decides everything on this brief inside `app/mobile/**` / `app/frontend/**` — dependencies, design, scope / AC, brief edits, locked-e2e changes — with `Approved-by: Metee (session \| e2e-change \| decision)` and an *Owner approvals* row (DR-064) · Field keeps backend, contracts, schema, server-side auth / payment, architecture, FRD scope and the merge |
| **Type** | Feature |
| **Link** | `standalone` — FRD Staff app · design `docs/design/CD-08-handoff.md` rev 4 (detail·1–14, issue·1–4, J2, R12, queue·11, §6 Strings, §9) · DR-012, DR-013, DR-014 #3 (sold-out auto-cancel) · BRIEF-017 (issue flow API) · BRIEF-027 (sold-out auto-void) |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | BRIEF-059 merged ✅ (#158 — queue, `nextAction`, socket, 409 handling) · **BRIEF-062 merged** (table summary sheet — AC 11) · overlap with BRIEF-074 / 075 (not merged) → §9 H7 · **Unblocks** none |
| **Sections on** | `e2e` `ui` `runproof` |
| **UI** | screens — CD-08 rev 4 detail·1–14 + issue·1–4 (accepted by Field 2026-10-10 / 2026-10-17; no `docs/design/source/CD-08/` snapshot — same basis as BRIEF-059 / BRIEF-062 G3) |
| **Run with** | build: standard / high (UI `screens`) · audit: standard / medium (no hard flag) |
| **Flags** | writes ticket state (flag / resolve) — transitions and conflicts are server-guarded (BRIEF-017), the phone only maps results; hard flags 0 |

## 1. Goal
Staff tap a card to see the whole ticket, and when something is wrong (out of stock, broken blender) they report it from the phone, then either fix it themselves ("แก้แล้ว ทำต่อ") or hand it to the POS ("ส่งให้ POS"). When the POS or the system cancels an item, the phone tells them which table to inform.

## 2. Scope
### In
- **Detail route** `src/app/ticket/[ticketId].tsx` (search param `orderId`; registers over `(tabs)` in the root Stack at `src/components/auth/AuthGate.tsx:111-117`, headerless → own back bar). Opened by tapping a queue card outside its button: `Pressable` around 059's `Card` (testIDs `order-card*` unchanged) → `router.push({ pathname: '/ticket/[ticketId]', params: { ticketId, orderId } })`. The card's action button keeps working without opening detail.
- **Data** (`useTicketDetail`): read the queue cache (`QUEUE_KEY`) without triggering a queue refetch (`getQueryData` + cache subscription, or `useQuery` with `enabled: false`); ticket not in cache → `useQuery(['orders', 'detail', orderId], getOrder)` once, pick `order.tickets.find(t => t.id === ticketId)` (the order includes the charge ticket and cancelled tickets). Missing `orderId` or ticket not found → not-found Alert, no request. Loading → detail·7; network → Alert + "ลองอีกครั้ง". A shown ticket that leaves the queue while open → one `getOrder` and render its new state.
- **Header:** `orderTag` + seat line via 059 `seatLine(ticket, isSplit)` — `isSplit` = `splitOrderIds(queue.items).has(orderId)` from the cache, or (order path) more than one ticket with `station !== null` · status chip (shared status map, H7) · "n รายการ · m ชิ้น" for this ticket: n = non-cancelled lines, m = sum of their `quantity` (new `pieceCount` in `lib/tickets/copy.ts`).
- **Lines** in array order: "2× ช้างดราฟต์ · {variantName}", modifiers, notes, orderedByName. Cancelled lines struck:
  - POS (`cancellation.system=false`): "ยกเลิกโดย POS {HH:MM} น. · {สาเหตุ}" — reason label map for `AdjustmentReason` (`contracts/src/schemas/orders.ts:61-68`) with the web labels (`app/frontend/src/lib/api/void-comp.ts:16-22`); `reason` null or unknown → no " · {สาเหตุ}".
  - System (`system=true`): "ยกเลิก {qty}× {name} · ของหมด (อัตโนมัติ)" (CD-08 §6 line 121).
  - Time via `formatClock` (from `src/lib/utils`, merged with BRIEF-062, H7).
- **Footer matrix** (lg buttons; `TicketActionButton` gains a full-width / lg variant — no 190 px cap in the footer):
  | Ticket | With `orders:update_status` | Without |
  |---|---|---|
  | pending / accepted / ready | 059 `nextAction` button (none while `kitchenOn` is unknown) + secondary "รายงานปัญหา" | no buttons + "บัญชีนี้ดูได้อย่างเดียว — ให้ผู้จัดการตรวจสิทธิ์" (CD-08 §6 detail string, not `QUEUE_COPY.readOnly`) |
  | issue, not escalated | "แก้แล้ว ทำต่อ" + "ส่งให้ POS" (no "รายงานปัญหา" — the server rejects flag from `issue`) | same read-only notice |
  | issue, escalated | "แก้แล้ว ทำต่อ" only + Chip "ส่งให้ POS แล้ว" | same read-only notice |
  | sent | "เสิร์ฟเมื่อ {HH:MM} น. · ไม่มีการทำงานต่อ", no buttons | same |
  | cancelled | no buttons | no buttons |
  - Pressing 059's "เสิร์ฟแล้ว" in detail → `router.back()` + 059's served Toast (§9 H4).
  - List scrolls under a fixed back bar and footer, 120 px bottom padding (detail·13–14); route file ≤ 100 lines (`mobile.md`).
- **Report issue sheet** (issue·1–4, form state in `useIssueForm`): สาเหตุ RadioGroup ของหมด · อุปกรณ์มีปัญหา · อื่นๆ (`out_of_stock | equipment | other`; CD-08 §6 labels — not the web "อุปกรณ์ขัดข้อง") · "รายการที่มีปัญหา (ไม่บังคับ)" = one non-cancelled line · "รายละเอียด" (≤ 500). Validate with `FlagIssueRequestSchema.safeParse`; the `note` issue for `other` shows CD-08's "กรอกรายละเอียดเมื่อเลือก อื่นๆ" (not the schema text); nothing sent. Body: omit `itemId` / `note` when empty (never `null`). Success → sheet closes, chip มีปัญหา, Alert "{item} · {reason}" (item = line named by `issue.itemId`, name only; no item → reason label only; `other` → `issue.note` as a second line).
- **Issue actions** (`useIssueActions` — flag + resolve mutations, writes the returned ticket into `QUEUE_KEY` like 059's `replaceTicket`): "ส่งให้ POS" → `resolve {escalate}`; "แก้แล้ว ทำต่อ" → `resolve {substitute}` → chip กำลังเตรียม · {resolver} (server returns `accepted`, `issue:null`). Buttons disabled while in flight.
- **Errors** for flag / resolve — sheet / buttons keep input and state:
  | Error | UI |
  |---|---|
  | 409 (`INVALID_STATE_TRANSITION`, escalate twice "ใบงานนี้ส่งให้ POS แล้ว") | 059 warning Toast `QUEUE_COPY.staleTitle` / `staleBody` + queue refetch |
  | 403 | 059 read-only Toast + permissions refetch |
  | 400 / 404 | danger Toast with `error.message` |
  | network / 5xx | danger Toast `saveFailedTitle` / `saveFailedBody` |
- **Summary-sheet tap-through** (owner = this brief — §9 H8): in BRIEF-062's table summary sheet, every row — ยังไม่เสิร์ฟ (`WaitingRow`) and เสิร์ฟแล้ว (`ServedRow`) in `src/components/table/SummarySections.tsx` — becomes pressable: close the sheet (its `onClose`) **then** `router.push({ pathname: '/ticket/[ticketId]', params: { ticketId: ticket.id, orderId: ticket.orderId } })` — the sheet is a RN `Modal`, so pushing first would leave it over the detail. testIDs `summary-waiting-{n}` / `summary-served-{n}` stay on the same element; 062's locked tests are not edited. A served ticket is not in the queue cache → `getOrder` path → Sent view (AC 4).
- **Queue card for `issue` tickets:** Button "ดูปัญหา" (testID `ticket-issue-{id}` — not `ticket-action-`) → detail; shown to every account, read-only included (§9 H5).
- **Sold-out notice** (§9 H3, queue·11, DR-014 #3): new optional socket handler `onMenuAvailabilityChanged` in `src/lib/realtime/socket.ts` (+ its `live.on(MENU_AVAILABILITY_CHANGED, …)`); `useStaffRealtime` handles it: refetch the queue, and for each `autoVoided[]` entry of a payload with `isAvailable=false` show one warning Toast "{name} หมด — ยกเลิกอัตโนมัติ {itemCount} รายการ" / "{orderTag(orderNumber)} · แจ้งลูกค้าโต๊ะ {seatLabel}" (CD-08 §6 line 121; the station is not in the payload, so it is left out). Payload parsed with `MenuAvailabilityChangedPayloadSchema`; parse failure → refetch only.
- **POS-fixed notice** — pure `changeNotices(before, after)` (R12), the only place that decides it: for a ticket that was `issue` with `issue.escalatedAt` set in `before` and is `accepted` in `after`, collect its `after` lines with `cancellation.system=false` and `cancellation.at > before.issue.escalatedAt` → one info Toast (`variant: 'default'`) "POS แก้ #{n} แล้ว" / "{item} ถูกยกเลิก — แจ้งลูกค้าโต๊ะ {seat}" (several items joined with ", "); none → "POS แก้ #{n} แล้ว" only. Ticket gone from `after` → none. First load (no `before`) → none · identical data → none.
  - Call site: `useStaffRealtime` subscribes to the `QUEUE_KEY` query cache, keeps the last data in a ref, runs `changeNotices` on each new success (first success = baseline only). One call site covers every refetch path (events, pull-to-refresh, retry, 059's own `setQueryData`).
- **Mocks:** `getOrder` mock groups the mock store's tickets by `orderId`; mock flag / resolve mirror the server (flag from pending / accepted / ready only, else 409; `itemId` not on the ticket → 400 "รายการนี้ไม่อยู่ในใบงาน"; escalate twice → 409 "ใบงานนี้ส่งให้ POS แล้ว"; substitute → `accepted`, `issue: null`, `acceptedBy` = mock staff). New fixtures go in a separate export with fixed ISO times; `getFreshMockTickets()` keeps its 8 tickets.

### Out (do NOT build here)
- Cancelling / voiding / substituting items on the phone (POS only — "การลบหรือยกเลิกรายการทำที่ POS").
- New order (074–076) · push (065).
- Live update of other phones on escalate (server emits `ticket.issue_escalated`, not `ticket.status_changed`) — they see it on their next refetch.
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
Built by BRIEF-012 / BRIEF-017 / BRIEF-027.
| Call / event | Permission | Body / returns |
|---|---|---|
| `GET /orders/:id` | `orders:read` | `Order` (all its tickets, `OrderSchema` `orders.ts:123-134`) |
| `POST /tickets/:id/flag-issue` | `orders:update_status` | `FlagIssueRequestSchema` `{ reason, itemId?, note? }` → 200 `Ticket` (status `issue`, `acceptedBy` null) · errors per §2 table |
| `POST /tickets/:id/resolve` | `orders:update_status` | `ResolveIssueRequestSchema` `{ resolution: substitute \| escalate, note? }` → 200 `Ticket` · substitute → `accepted`, `issue: null` · escalate → stays `issue`, `escalatedAt` set · escalate twice → 409 |
| WS `ticket.status_changed` · `menu.availability_changed` | — | refetch (059) · sold-out notice (`MenuAvailabilityChangedPayloadSchema`, `autoVoided: AvailabilityTicket[]` `schemas/menu.ts:129-135`) |
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Queue card tapped outside its button · its button pressed | detail opens with header, seat line, chip, "n รายการ · m ชิ้น", lines in order · button acts, detail does not open |
| 2 | Ticket not in the queue cache · network error · no `orderId` | one `GET /orders/:orderId`, that ticket shown · Alert + "ลองอีกครั้ง" retries · not-found Alert, no request |
| 3 | Cancelled lines | POS "ยกเลิกโดย POS 20:41 น. · ลูกค้าเปลี่ยนใจ" · system "ยกเลิก 1× {name} · ของหมด (อัตโนมัติ)", both struck |
| 4 | Sent ticket · no `orders:update_status` · "เสิร์ฟแล้ว" pressed in detail | "เสิร์ฟเมื่อ 20:41 น. · ไม่มีการทำงานต่อ", no buttons · read-only notice, no buttons · back to the queue + served Toast |
| 5 | Sheet: อื่นๆ with empty detail · ของหมด + one line | field error, **no** request · one `flag-issue {reason:'out_of_stock', itemId}`, Alert "{item} · ของหมด" |
| 6 | Issue ticket: "ส่งให้ POS" · "แก้แล้ว ทำต่อ" | one `resolve {escalate}`, Chip "ส่งให้ POS แล้ว", only "แก้แล้ว ทำต่อ" left · one `resolve {substitute}`, chip กำลังเตรียม |
| 7 | 409 / 403 / network on flag / resolve | input and state kept; Toast per §2 error table |
| 8 | `changeNotices` + sold-out event | R12 rule (a–d in §6) · `menu.availability_changed` with one `autoVoided` → one warning Toast with item, count, order and seat |
| 9 | `issue` card in the queue (with and without `orders:update_status`) | "ดูปัญหา" opens detail; no `ticket-action-` button on it |
| 10 | Real device + gates | §7 run proof; gates pass; mocks mode runs flag, escalate and substitute |
| 11 | Summary-sheet row tapped (waiting · served) | sheet closes, then detail for that ticket opens (served → Sent view via `getOrder`) |

## 4. Code map
| File | Owns |
|---|---|
| `src/app/ticket/[ticketId].tsx` | new — detail route |
| `src/components/ticket/{TicketDetail,TicketLines,DetailFooter,IssueSheet,IssuePanel}.tsx` | new |
| `src/components/order/OrderCard.tsx` · `QueueList.tsx` | edit — card tap; "ดูปัญหา" |
| `src/components/order/TicketActionButton.tsx` | edit — lg / full-width variant for the footer |
| `src/components/table/SummarySections.tsx` · `TableSummarySheet.tsx` (BRIEF-062) | edit — rows pressable, close then push (AC 11) |
| `src/lib/api/orders.ts` | new — `getOrder(id)` (075 adds `placeOrder` later) |
| `src/lib/api/tickets.ts` | edit — `flagIssue`, `resolveIssue` |
| `src/lib/realtime/socket.ts` | edit — optional `onMenuAvailabilityChanged` + `live.on` |
| `src/hooks/useTicketDetail.ts` · `useIssueActions.ts` · `useIssueForm.ts` | new |
| `src/hooks/useStaffRealtime.ts` | edit — sold-out Toast, `changeNotices` cache subscription |
| `src/lib/tickets/change-notices.ts` | new — pure |
| `src/lib/tickets/copy.ts` | edit — `pieceCount`, issue / cancel labels, detail strings |
| `src/lib/utils` · `components/order/TicketStatusChip.tsx` | reuse (062) — no new file |
| `src/mocks/tickets.ts` (+ new fixtures export) | edit |
| `src/__tests__/app/orders-actions.test.tsx` · `orders-live.test.tsx` | edit — stubs / test title only (H6) |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/design/CD-08-handoff.md` | detail·1–14 · issue·1–4 · J2 · R12 · queue·11 · §6 Strings 116-129 · §8 · §9 162-163 | screens, copy |
| `app/packages/contracts/src/schemas/orders.ts` | 21-30 · 55 · 61-68 · 85-88 · 92-140 · 170-189 | cancellation, reasons, issue, ticket, order, requests |
| `app/packages/contracts/src/schemas/menu.ts` · `events/menu.ts` | 129-135 · 5-16 | sold-out payload |
| `app/backend/src/modules/order/application/ticket-transition.ts` · `ticket.service.ts` | 6-10, 44-62 · 171-206 | flag / resolve rules and errors |
| `app/frontend/src/lib/api/void-comp.ts` | 16-22 | cancel reason labels |
| `app/mobile/src/lib/tickets/{next-action,seat-line,copy}.ts` | whole files | 059 rules to reuse |
| `app/mobile/src/components/order/{OrderCard,QueueList,TicketActionButton}.tsx` | whole files | card + button to extend |
| `app/mobile/src/hooks/{useTicketQueue,useTicketAction,useStaffRealtime}.ts` · `lib/realtime/socket.ts` | whole files | cache key, 409 / Toast rules, refetch + socket |
| `app/mobile/src/components/auth/AuthGate.tsx` | 111-117 | root Stack |
| `app/mobile/src/components/table/{SummarySections,TableSummarySheet}.tsx` | whole files (after 062 merges) | rows to make pressable, sheet close |
| `app/mobile/src/__tests__/app/orders-actions.test.tsx` · `orders-live.test.tsx` | 178-182, 219-228 · 28-44 | assertions / stubs affected |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint
pnpm --filter @bar/mobile typecheck
pnpm --filter @bar/mobile test
pnpm --filter @bar/mobile export:check
```
Acceptance set = §6 (074 §9 B2 — every mobile brief): written red at Step 0 and locked in `test(BRIEF-060): acceptance (red)`. Local Sonar: off (opt-in per brief).

## 6. Acceptance test plan  *(e2e — component / unit acceptance set)*
Expected time strings are built with `formatClock(fixtureIso)` (062 pattern,
`src/__tests__/app/table-summary.test.tsx:61`), never literals such as "20:41" —
`formatClock` uses the device zone and CI runs in UTC.
Fixtures: `getFreshMockTickets()` ids `a0000001-0000-4000-8000-0000000000NN`, items `b0000001-…NN`; new variants in a separate fixture export with fixed ISO times (`2026-12-11T13:41:00.000Z` = 20:41 Bangkok). API module mocked; real-mode tests stub the transport as `orders-live.test.tsx` does.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | queue with #0044 (`…04`, accepted, T3: จินโทนิค ×1, วิสกี้โซดา ×2, โมฮิโต้ cancelled, มาการิต้า ×1) | tap `order-card` of #0044 | push `{pathname:'/ticket/[ticketId]', params:{ticketId:'…04', orderId}}`; detail "#0044", "3 รายการ · 4 ชิ้น", 4 lines in order, โมฮิโต้ struck | `src/__tests__/app/ticket-detail.test.tsx` |
| 1 | pending #0043 | press `ticket-action-…03` | one `POST /tickets/…03/accept`; push not called | `src/__tests__/app/queue-card-tap.test.tsx` |
| 1 | split order #0042 (`…01` bar, `…02` food) | open `…01` | seat line with station "บาร์" | `ticket-detail.test.tsx` |
| 2 | empty cache; `getOrder` → order with `…04` + a charge ticket | open `/ticket/…04?orderId=…` | one `GET /orders/…`; `…04` shown; no `GET /tickets` | `ticket-detail.test.tsx` |
| 2 | same, first `getOrder` rejects with a network `ApiError` | press "ลองอีกครั้ง" | Alert, then ticket after the second GET | `ticket-detail.test.tsx` |
| 2 | no `orderId` | open route | not-found Alert, 0 requests | `ticket-detail.test.tsx` |
| 3 | โมฮิโต้ `cancellation {at:'2026-12-11T13:41:00.000Z', reason:'guest_changed', system:false}` · ไฮเนเก้น `{reason:'ของหมด', system:true}` · a line with `reason:null` | render | "ยกเลิกโดย POS 20:41 น. · ลูกค้าเปลี่ยนใจ" · "ยกเลิก 1× ไฮเนเก้น · ของหมด (อัตโนมัติ)" · no " · " suffix; all struck | `ticket-detail.test.tsx` |
| 4 | #0044 `status:'sent'`, `sentAt` 13:41Z (order path) · no `orders:update_status` · accepted ticket with ready→send next action | render · render · press "เสิร์ฟแล้ว" | "เสิร์ฟเมื่อ 20:41 น. · ไม่มีการทำงานต่อ", no buttons · read-only detail string, no buttons · `router.back` called, served Toast | `ticket-detail.test.tsx` |
| 5 | #0043 | อื่นๆ + empty (and whitespace) detail → submit | "กรอกรายละเอียดเมื่อเลือก อื่นๆ"; 0 POSTs; sheet open | `src/__tests__/app/ticket-issue.test.tsx` |
| 5 | #0044 | ของหมด + จินโทนิค (`b…05`; the list has 3 lines, no โมฮิโต้) → submit | one `POST /tickets/…04/flag-issue` body `{reason:'out_of_stock', itemId:'b…05'}` (no `note` key); sheet closed; chip "มีปัญหา"; Alert "จินโทนิค · ของหมด" | `ticket-issue.test.tsx` |
| 6 | #0048 (`…08`, issue, `escalatedAt:null`) | "ส่งให้ POS" | one `resolve {resolution:'escalate'}`; Chip "ส่งให้ POS แล้ว"; only "แก้แล้ว ทำต่อ" | `ticket-issue.test.tsx` |
| 6 | #0048 (and an escalated variant) | "แก้แล้ว ทำต่อ" | one `resolve {resolution:'substitute'}`; chip "กำลังเตรียม · {resolver}" | `ticket-issue.test.tsx` |
| 7 | #0044 flag → 409 · #0048 resolve → 403 · → network | submit / press | sheet open, inputs kept, stale Toast + queue refetch · read-only Toast + permissions refetch · `saveFailedTitle` Toast; buttons re-enabled | `ticket-issue.test.tsx` |
| 8a | `before` = 2-line issue #0048 variant, `escalatedAt` 13:30Z; `after` = accepted, one line `cancellation {system:false, at:13:35Z}` | `changeNotices` | one notice "POS แก้ #0048 แล้ว" / "{item} ถูกยกเลิก — แจ้งลูกค้าโต๊ะ {seat}" | `src/__tests__/lib/tickets/change-notices.test.ts` |
| 8b | same but the cancelled line already in `before` · accepted with no newly cancelled line · `before` not escalated | `changeNotices` | same notice · "POS แก้ #0048 แล้ว" only · none | `change-notices.test.ts` |
| 8c | `before` undefined · `before` deep-equals `after` | `changeNotices` | `[]` · `[]` | `change-notices.test.ts` |
| 8d | real mode, fake socket; queue stub returns `before` then `after` | fire `ticket.status_changed`; then pull-to-refresh | one Toast per change; first load none | `src/__tests__/hooks/useStaffRealtime-notices.test.tsx` |
| 8e | real mode | emit `menu.availability_changed {name:'ยำหมูยอ', isAvailable:false, autoVoided:[{orderNumber:49, seatLabel:'T6', itemCount:1, …}]}` | queue refetched; warning Toast "ยำหมูยอ หมด — ยกเลิกอัตโนมัติ 1 รายการ" / "#0049 · แจ้งลูกค้าโต๊ะ T6" | `useStaffRealtime-notices.test.tsx` |
| 9 | queue with #0048; permissions with / without `orders:update_status` | tap `ticket-issue-…08` | push to `/ticket/…08`; `ticket-action-…08` absent (both cases) | `queue-card-tap.test.tsx` |
| 10 | mock mode | `getOrder` mock parsed by `OrderSchema`; mock flag / resolve per §2 Mocks | all rules hold | `src/__tests__/mocks/ticket-issue-mocks.test.ts` |
| 11 | summary sheet for T3 open with one waiting (`accepted`) and one served ticket; `onClose` spy | tap `summary-waiting-{n}` · tap `summary-served-{n}` | `onClose` called before push; push `{pathname:'/ticket/[ticketId]', params:{ticketId, orderId}}` for each | `src/__tests__/components/table/summary-tap.test.tsx` (new file — 062's locked tests not touched) |

## 7. Run proof
```text
Dev stack over the tunnel; POS manager account + phone staff account:
1. Phone: on a pending ticket with ≥ 2 lines, report ของหมด on one line → POS board shows the issue → phone "ส่งให้ POS".
2. POS tables → SessionDrawer → ยกเลิก / Comp on that line (manager or PIN) → POS board "ทำต่อ" (resolve substitute).
3. Phone: กำลังเตรียม, struck line, info Toast "POS แก้ #n แล้ว / … แจ้งลูกค้าโต๊ะ …".
4. POS menu: mark an item sold out that sits in another still-pending ticket → phone warning Toast "… หมด — ยกเลิกอัตโนมัติ n รายการ".
Screen recording in the handoff.
```
Screenshots dark + light (`mobile.md`), one result screenshot per screen AC, listed in the handoff's *AC check*.

## 8. UI
CD-08 rev 4 detail·1–14 + issue·1–4; copy exactly CD-08 §6 (CD-08 wins on copy and layout; data per §2 Contract). HeroUI Native `BottomSheet` (issue sheet — or BRIEF-074's sheet component if on `main`, same rule as 062 G6), RadioGroup, TextField, Alert, Chip. Toast durations: default except 409 (persistent, CD-08 §8).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `none` (059 has no acceptance lock commit — `docs/handoffs/BRIEF-059.md:48` — so its tests change under H6 without an e2e-change trailer).
- **Pre-decided:**
  - **H1** No new package · detail route `ticket/[ticketId]` with `orderId` search param · `changeNotices` pure. Source: Field, Rev 1 approved in session, 2026-10-31.
  - **H2** Acceptance set = §6, red at Step 0, locked; local Sonar off. Source: Field, in session, 2026-12-09 (074 §9 B2) · workflow Rev 24.
  - **H3** Sold-out notice from `menu.availability_changed` (payload-built Toast); `changeNotices` owns only the POS-fixed case (R12). Source: Field, in session, 2026-12-11.
  - **H4** "เสิร์ฟแล้ว" pressed in detail → back to the queue + 059's served Toast. Source: Field, in session, 2026-12-11.
  - **H5** "ดูปัญหา" shown to read-only accounts too (navigation only). Source: Field, in session, 2026-12-11.
  - **H6** `orders-actions.test.tsx` AC-9 keeps its assertion (no `ticket-action-` on #0048); its title may change; `orders-live.test.tsx` may get `useRouter` / `router` in the `expo-router` stub — stubs and titles only. Source: Field, in session, 2026-12-11 (Rev 2 Ready) — code-answered: 059 not locked.
  - **H8** Summary-sheet tap-through belongs to this brief (062 G5 rows stay not tappable in 062). Source: Field, in session, 2026-12-12.
  - **H7** 062 merged first: reuse its `formatClock` (`src/lib/utils`) and `TicketStatusChip` — no
    `formatTime`, no `status.ts`; socket handlers optional and named `on<EventName>`; `lib/api/orders.ts`
    created here, 075 adds `placeOrder`. Overlap with 074 / 075: the second to merge reconciles.
    Source: Field, in session, 2026-12-12 (Rev 4).
- Implementation by the executor agent (DR-030) — the Rev 1 "learning mode ≥ 70 %" and G3 walkthrough lines are retired.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent (only the brief + `main` @ `ef74bf1`), 2026-12-11. No hard flag → no BR-10. Rows below are after the fixes.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | §6 test files | 059 on main (`docs/handoffs/BRIEF-059.md:7`, merge `80133f4`) | §6 was empty → written · overlap → H7 |
| 1 | new `lib/tickets/change-notices.ts` | `TicketList` `orders.ts:136-140` | sold-out invisible to a queue diff (`sold-out.service.ts:133-140, 165-176`) → H3 · "newly cancelled" race → `at > escalatedAt` rule · Toast variant `'default'` (`useStaffRealtime.ts:44`) |
| 2 | new `lib/api/orders.ts`; edit `lib/api/tickets.ts:22-28`, `mocks/tickets.ts` | `GET /orders/:id` `orders.controller.ts:45-55` · schemas `orders.ts:123-134, 170-189` | mock order fields, server-mirroring mocks, fixture counts (`mocks/tickets.test.ts:17`, `useTicketQueue.test.tsx:32`) → §2 Mocks |
| 3 | new route + `useTicketDetail` + detail components; edit `TicketActionButton.tsx:24`, `copy.ts`, `format.ts` | root Stack `AuthGate.tsx:111-117` · `canUpdateStatus` `useMyPermissions.ts:22` | cache-first without refetch, ticket leaving the queue, footer matrix, `isSplit`, pieces, read-only string, time format → §2 |
| 4 | edit `OrderCard.tsx`, `QueueList.tsx:28-35` | `Card` `OrderCard.tsx:43-74` | tap mechanism, testID, read-only → §2 + H5 · test breaks `orders-actions.test.tsx:181, 221-227`, `orders-live.test.tsx:31-40` → H6 |
| 5 | new `IssueSheet`, `IssuePanel`, `useIssueForm`, `useIssueActions` | schemas `orders.ts:170-187` · BottomSheet / RadioGroup / TextField not used on main (cannot verify without `node_modules`) | validation copy, error mapping (`ticket-transition.ts:6-10, 44-62`, `ticket.service.ts:186-196`), Alert text → §2 · component check → Step 0 |
| 6 | edit `useStaffRealtime.ts`, `socket.ts:62-66` | `MenuAvailabilityChangedPayloadSchema` `events/menu.ts:7-14` | single call site → cache subscription (§2) · event handler → H3 |
| 7 | run proof | void via SessionDrawer + PIN (`OrderLineRow.tsx:50-60`), board "ทำต่อ" (`useTicketActions.ts:42-44`), menu toggle `MenuItemRow.tsx:99` | old recipe wrong → §7 rewritten |

**Builder's choice**
| Item | Bound |
|---|---|
| Card press accessibility (`accessibilityActions`, CD-08 §9) | inside `OrderCard`, no visual change |
| If HeroUI Native 1.0.10 lacks a keyboard-safe `BottomSheet` | BRIEF-074's sheet component if on `main`; else stop → DR (DR-049 bottom-sheet decision in BRIEF-074 covers it) |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:52-55`; one command per line | pass |
| B | Depends-on merged · no code-map overlap with briefs in flight | 059 ✅ · overlap 062 (`OrderCard`, `format.ts`, `tickets.ts`, `socket.ts`, test stubs), 074 (`orders.tsx`, root layout), 075 (`lib/api/orders.ts`) | pass with H7 |
| C | Design snapshot approved; tokens/font match *(ui)* | CD-08 rows exist (`:35, 61-63, 113, 116-129`); no source snapshot | pass on the 062 G3 basis |
| D | Run proof feasible *(runproof · ui)* | BR-7: `staff-origin.ts:9-18`, `notifications.gateway.ts:60-61` | pass with the §7 recipe (two accounts) |
| E | Every Read list section exists and names the exact rows | extended per the walk | pass |

Reviewed: subagent · standard · BR gaps 25 found · 25 closed (code answer, H3–H5 Field 2026-12-11, H6–H7 approved by Field at Ready, Builder's choice, or brief rule) · 2026-12-11

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0 | Confirm 059 **and 062** on `main`; check which of 074 / 075 merged (H7); confirm HeroUI Native `BottomSheet`, `RadioGroup`, `TextField` in `node_modules/heroui-native` and `typecheck` with `typedRoutes` · write §6 tests, run red, commit `test(BRIEF-060): acceptance (red)` | red + locked | — |
| 1 | `lib/tickets/change-notices.ts` + labels / `pieceCount` in `copy.ts` + `formatClock` / `TicketStatusChip` (H7) | unit green | 3, 8 |
| 2 | `lib/api/orders.ts` `getOrder`, `tickets.ts` flag / resolve + mocks + fixtures | unit green | 2, 5, 6, 10 |
| 3 | `useTicketDetail` + route + `TicketDetail` / `TicketLines` / `DetailFooter` + `TicketActionButton` variant | component green | 1–4 |
| 4 | Card tap + "ดูปัญหา" in `OrderCard` / `QueueList`; summary-sheet rows (H8); H6 test edits | component green, old tests green | 1, 9, 11 |
| 5 | `useIssueForm`, `useIssueActions`, `IssueSheet`, `IssuePanel` | component green | 5–7 |
| 6 | `socket.ts` `onMenuAvailabilityChanged` + `useStaffRealtime` (sold-out Toast, `changeNotices` subscription) | hook test green | 8 |
| 7 | Run proof (§7) | all gates green | all |

## Open questions (Field · in-design items: Metee, DR-057)
- none — H3–H5 decided 2026-12-11; H6–H7 approved with Rev 2 Ready (Field, in session).

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-10-31 | Initial Draft (Cowork) — M4 per Field's split (detail + issue separate from M3) |
| 1 | 2026-10-31 | Ready — Rev 1 approved by Field in session ("approve 059 Rev 2 and 060 Rev 1") |
| 2 | 2026-12-11 | Reshaped to the kit brief format; learning mode retired (DR-030), local Sonar off; 059 merged (#158). Dry Run (fresh subagent): 25 gaps closed — sold-out notice moved to `menu.availability_changed` (H3), R12 rule with `at > escalatedAt`, back after serve (H4), "ดูปัญหา" for read-only (H5), footer matrix, error table, cache-first detail without refetch, CD-08 copy, Bangkok time, mocks mirroring the server, test edits (H6), overlap rules (H7), run-proof recipe. Draft until Field's Ready. |
| 2 | 2026-12-11 | **Ready** — Field, in session ("ready ได้เยล"), 2026-12-11; H6–H7 approved as written. |
| 3 | 2026-12-12 | H8 (Field, in session): summary-sheet tap-through owned here — scope bullet, AC 11, §6 row, code map + Read list rows, depends on 062, step 4. Ready kept (Field OK on this exact change, 2026-12-12). |
| 4 | 2026-12-12 | H7 reuses 062's `formatClock` / `TicketStatusChip` (062 merged without formatTime / status.ts); §6 time expectations via `formatClock`. Field, in session. Ready kept. |
| 4 | 2026-12-12 | Decisions row: in-design deviations delegated to Metee (DR-057). No scope / AC change. |
| 4 | 2026-12-13 | Decisions row: Metee owns this brief from Ready (DR-064, replaces DR-057). No scope / AC change. |
