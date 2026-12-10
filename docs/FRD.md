# FRD — AI-Powered Bar Management System

> Product overview. Each feature gets a deep spec in `docs/features/<f>/` when it is picked up; link it here.
> **Version 1.2 — baseline (approved)**, last content update 2026-10-12 (DR-012/013/014). Kit layout since 2026-11-15 (workflow Rev 24): overview + feature list on top, the v1.2 detailed requirements below with their section numbers unchanged (briefs and DRs cite them).
> **Re-scope approved 2026-11-08:** DR-031 (bar shop management, Must / Should / Later), DR-032 (own ML, no LLM), DR-033 (all on AWS ECS). The new modules live in `docs/features/<f>/` — sections below marked *Superseded in part* defer to them; the rest of v1.2 stands.

## Purpose
Production-grade bar management system for small-to-medium counter bars in Thailand (counter seating + tables) — DPU CPE senior capstone. One platform for ordering, payment, bar shop management (stock, purchasing, cash close, P&L, compliance, events) and own-ML insight. Web app (guest QR, POS on counter tablet / desktop, back office) + Expo staff app (DR-002, DR-009).

## Users
| User | Goal |
|---|---|
| Owner | See money, leaks and what to change; set prices, staff and settings (back office + phone) |
| Manager | Run the floor and back office — stock, voids / comps, shifts, reports |
| Bartender | Take and make orders fast at the counter, take payment, close tabs |
| Waiter | Take orders at tables, call the bill, hand off to the counter |
| Guest | Order from the table QR without logging in; pay by PromptPay; optionally be remembered |

## Core flow
QR guest ordering → kitchen/bar display → PromptPay payment → session close

## Features
Tiers from DR-031 (Must = the Semester 2 promise; Should is cut first if time runs short). Built = shipped through merged briefs before the re-scope.

| Feature | Summary | Priority | Status | Spec |
|---|---|---|---|---|
| Staff access (IAM) | Groups + policies, time-bound membership, most-permissive-wins; seeded Owner / Manager / Staff; shared-POS PIN switch | Must | Built | [`staff-access`](features/staff-access/requirements.md) · FRD §2 · DR-014, DR-029 |
| Tables, seats & sessions | Session tied to table / seat; shared vs separate; manual close, idle warning only | Must | Built | [`tables-visits`](features/tables-visits/requirements.md) · FRD §3 · DR-011 |
| Guest QR ordering | Scan → menu without login → order; call-staff bell; running tab | Must | Built | [`guest-qr`](features/guest-qr/requirements.md) · FRD §3, §6 · DR-028 |
| Order queue & tickets | Order → per-station tickets; status per ticket; ISSUE branch | Must | Built | [`ordering`](features/ordering/requirements.md) · FRD §6 · DR-012, DR-013 |
| Payment | Amount-locked PromptPay QR, slip verify, gateway webhook, cash; payment ≠ session close | Must | Built | [`payments`](features/payments/requirements.md) · [`pos-payment-page`](features/pos-payment-page/requirements.md) · FRD §7 · DR-014, DR-018, DR-027 |
| Menu & sold-out | Items, variants, modifiers, charge items, 86, photos | Must | Built | [`menu`](features/menu/requirements.md) · FRD §5 · DR-020, DR-024, DR-025 |
| Comps & voids | Reason code + manager PIN; audit log | Must | Built | [`ordering`](features/ordering/requirements.md) · FRD §8 · DR-016 |
| Staff app — take order | Seat → menu → cart → send; open a free seat; live menu | Must | Drafts BRIEF-074–077 | [`staff-order-entry`](features/staff-order-entry/requirements.md) · DR-009 |
| Notifications | WebSocket in-app + Expo push; POS sound primary | Must | Built | [`notifications`](features/notifications/requirements.md) · FRD §13 · DR-003 |
| Stock | Stock items, recipes, deduction on order, auto-86 + override, open-new-container loss, count | Must | Planned | [`stock`](features/stock/requirements.md) · DR-031 #1 |
| Purchasing | Suppliers, PO → receive, cash buy, weighted average cost | Must | Planned | [`purchasing`](features/purchasing/requirements.md) · DR-031 #2 |
| Shift & cash close | One open shift, pay-in / pay-out, blind count, low-stock checklist | Must | Planned | [`shift-cash-close`](features/shift-cash-close/requirements.md) · DR-031 #3 |
| Expenses + P&L | Categories, recurring costs, cost sold, P&L per month and per item | Must | Planned | [`expenses-pnl`](features/expenses-pnl/requirements.md) · DR-031 #4 |
| Compliance lock | Legal sale hours + no-sale days, no-alcohol day mode | Must | Planned | [`compliance-lock`](features/compliance-lock/requirements.md) · DR-031 #5 |
| Events + reservations | Event calendar, CMS public page, table / whole-bar bookings | Must | Planned | [`events-reservations`](features/events-reservations/requirements.md) · DR-031 #6 |
| Bottle keep | "ฝากขวด?" at checkout, serving from the bottle at ฿0 | Must | Planned | [`bottle-keep`](features/bottle-keep/requirements.md) · DR-031 #7 |
| ML insight | Demand forecast, anomaly alerts, ML health — own models, no LLM | Must | Planned | [`ml-insight`](features/ml-insight/requirements.md) · DR-032 |
| Guest intelligence | Usual order, recommendations, flags, bottle keep for attached guests — opt-in | Must | Planned | [`guest-intelligence`](features/guest-intelligence/requirements.md) · DR-032 |
| Promo items | Promo as its own item with time windows | Should | Partly built (window editor S2) | — FRD §9 · DR-010 |
| Owner / manager dashboards | Money view, action view, fraud view (no staff leaderboard) | Should | Built (BRIEF-036, 037) | [`reports-dashboard`](features/reports-dashboard/requirements.md) · FRD §12 · DR-015 |
| Customer identity & PDPA | LINE connect after ordering, split consent, "forget me" | Should | Planned | — FRD §4 · DR-005 |
| Ticketing | Event tickets, anti-bot, door check-in | Should | Planned | [`ticketing`](features/ticketing/requirements.md) · DR-031 #9 |
| Staff schedule + payroll lite | Roster, QR check-in, attendance for pay, pay run | Should | Planned | [`staff-schedule`](features/staff-schedule/requirements.md) · DR-031 #10 |
| Reorder list → PO | One tap → one PO per supplier | Should | Planned | in [`purchasing`](features/purchasing/requirements.md) · DR-031 #11 |
| Kitchen display | `/pos/kitchen`; bar / food tickets split | Later | — | — FRD §6 · DR-012 |
| Split-equal | Equal split with a QR per person | Later | — | — FRD §7 · DR-019 |
| LINE OA | Guest features + supplier auto-send, venue opt-in | Later | — | — DR-031 |
| Guest self-booking · private-party packages | From the public event page | Later | — | — DR-031 |

## Out of scope
- **Cut:** offline mode, member QR, staff performance analytics, item-level bill split, multi-language, cross-border payments (WeChat / Alipay), card pre-auth, tip pooling, any LLM (DR-032), payroll beyond lite (tax, social security, OT, payslips), VAT, full accounting, multi-branch, e-Tax invoice, customer credit tab (DR-031).
- **Deferred:** loyalty / stamp cards, phone OTP identity, EKS (after ECS is solid) — full list in §14.

---

# Detailed requirements — v1.2 baseline

**Review status:** Dual independent review passed — GPT (~98%, approved to close) + Grok (9.2/10, all 17 edge cases closed). Do not reopen without a new business requirement or implementation discovery.
**History:** 2026-10-12 (DR-012/013/014: tickets, order numbers, payment modes, ops simplification, AI owner insight) · 2026-08-23 (field research + GPT consistency pass + Grok edge-case pass — 17 collisions resolved via re-validation principle).

## 1. Overview

A unified bar management platform for small-to-medium counter bars. Unlike generic POS systems, it integrates order management, inventory cost tracking, guest intelligence, and PromptPay payment into one system. Web app (customer QR, POS on counter tablet/desktop, responsive back office) + Expo staff app for floor staff (DR-002, DR-009).

**Design philosophy:**
- Identity is a benefit customers *choose*, never a gate.
- AI summarizes preferences (what to serve), never behavioral judgments.
- Never a single point of failure — always a human fallback.
- Speed first: wet hands, low light, loud, rushed environment.

---

## 2. User Roles & Access Control (IAM)

### Model (AWS IAM-style)
- **Users** are assigned to **Groups** and/or given individual **Policies**.
- **Groups** and **Policies** carry **permissions** (e.g. `orders.create`, `orders.void`, `inventory.edit`, `payments.process`, `staff.manage`).
- **Time-bound group membership:** a user can be added to a group with an `expires_at` (e.g. a bartender temporarily elevated to Manager for one shift). No separate "shift" concept.
- **Conflict resolution:** most-permissive-wins (union of all active permissions). No explicit deny — avoids false denies that block staff mid-service.
- **Per-request evaluation:** permissions (ACL) computed and cached in Redis. Cache invalidated immediately on any ACL change (group add/remove, policy change, expiry). Near-realtime revocation.
- **In-progress critical actions:** permission is evaluated at the **start** of a critical action (void, comp, dual sign-off) and remains valid until that action **completes or is cancelled** — a time-bound elevation expiring mid-action does not abort an action already underway.

### Default roles
| Role | Devices | Responsibilities |
|------|---------|-----------------|
| Owner | Back office (laptop + phone) · POS | Full access — reports, pricing, staff, settings |
| Manager | POS + back office · staff app optional | Floor + back-office — inventory, voids/discounts, reports, shifts |
| Bartender | Staff app · POS at the counter (payments, close) | Orders, bar tab, guest notes, receipts, payments |
| Waiter | Staff app | Orders, tables, request bill handoff |

**Seeded groups (DR-014):** a new venue starts with three ready-made groups — **Owner / Manager / Staff** (Staff = bartender + waiter). The policy editor sits under "ขั้นสูง" for owners who want finer control.
- **Shared POS (DR-014):** staff switch the active person on the shared POS tablet with a **4-digit PIN** linked to their LINE identity; every POS action is attributed to the person who switched in.

Roles can be combined on one user (small bar: owner also bartends). Surface by context, access by permission — see DR-009. Only Owner/Manager can assign group memberships.

---

## 3. Table & Session Management

### Core principle
- **Session ties to the table/seat, NOT to a person.** QR resolves to the session; scanning (or sharing) attaches a person to that session. Names are labels on orders within the session. One table = one session = one bill. Separate bills = counter seats (one person per seat); tables settle by merge or split-equal (CD-02 Q2, 2026-09-28).

### QR
- **Tables:** static QR printed per table → resolves to `/(table)/{id}`.
- **Counter seats:** guests usually order by voice, so **counter QR is optional and off by default (DR-014)** — the bartender opens the counter seat on the POS / staff app. A venue that wants it can enable a portable per-seat QR card. Table QR ordering stays (medium bars with food).
- **Reprintable on demand** (wear, tear, spill, loss — happens constantly in a bar). Reprint resolves to the **same** table → works immediately. Optional **regenerate** (new signed token, invalidate old) for the rare security case (leaked/misused QR). Counter paper QRs are freely reissued.

### Session state machine
- `OPEN → ACTIVE → IDLE → CLOSED`.
- **Opens** when: staff opens manually (reservation/VIP) OR first order placed (walk-in, self-service).
- **`ACTIVE → IDLE`:** occurs after no relevant session activity (new order, item change, payment activity) for the configured inactivity threshold. Any such activity resets the idle timer.
- **Closes** when: staff closes it — always manual (DR-014: no auto-close; guests step out to smoke or talk).
- **Idle handling:** after the inactivity threshold, show an idle warning on the POS so staff check the table. Nothing closes automatically.

### Separate vs shared
- **Shared (default):** one QR for the table/seat. Can be **shared to friends** (like Wongnai's "แชร์ QR ให้เพื่อน") → everyone who scans joins the **same** session → all orders → same table → **one bill**. Each person can still enter their own name (shown on their order items) so staff knows whose drink is whose.
- **Separate:** **counter seats only** — each counter seat has its own paper QR → own session, own bill. Strangers at the counter are separate by default. Tables have no per-seat QR in Phase 1; a table group that wants to pay separately uses split-equal (§7). *(Upgrade path, not Phase 1: several visits on one table, each with its own QR.)*
- **No nested sessions, no runtime break-out.** The separate-or-shared choice is made at open (which QR you scan), never retrofitted after orders pool. "Pooled then want to separate" resolves via split-equal or private settle (see §7), not item attribution.

### Concurrency at open / scan
- **Open race (staff-open vs first-order-open on same table):** first successful write wins; a concurrent second attempt attaches to the existing session rather than creating a duplicate.
- **Paper QR scanned by a different device while session is ACTIVE:** treated as another person joining the same session (shared model) — consistent with share-QR. If the intent was a fresh separate tab, staff seats the guest at a different counter seat.
- **Reprint collision (old + new paper QR both in circulation):** a reprint re-binds to the **same** session by default; a **regenerate** issues a new token and **invalidates the old** (old paper → "invalid, ask staff").

### Guest attach (optional)
- Primary guest only. Name (optional) + photo (optional, requires consent checkbox). Not forced — bar context, not fine dining. (Distinct from the per-person name-on-order label above, which is just for calling orders.)

> Validated against Wongnai's live `mobile-order.wongnai.com` system (session = "โต๊ะ 3 | คุณ Filippo", share-QR-to-friends, name-on-orders) — confirms the session-tied-to-table + shared-QR model works in production.

---

## 4. Customer Identity

### Principle
Nobody identifies themselves to buy a drink. Identity offered only when it unlocks a concrete benefit (bottle-keep, favourites).

### Flow
1. Scan QR → menu loads instantly (no login).
2. Optional nickname (so staff can call the order).
3. Browse → order → pay → receive drink.
4. **After order** → soft invite: "Remember your bottle & favourites? [Connect LINE] [No thanks]".
5. If accepted → **consent screen first** (PDPA), then LINE login → profile created.

### Consent (PDPA)
- Checkboxes un-pre-checked.
- **Separate** data consent from marketing consent:
  - ☐ Save my preferences & bottle-keep (required for feature)
  - ☐ Send promotions via LINE (optional)
- Short, benefit-framed text + link to full policy.
- **Storage:** consent is persisted in a dedicated `customer_consent` table (one row per customer, UNIQUE on `customer_id`). Fields: `data_consent BOOLEAN`, `marketing_consent BOOLEAN`, `consented_at`, `updated_at`. Revocation UPDATEs the existing row — current state is always readable without scanning history.

### Returning-customer recognition (fallback ladder)
- **Fast:** LINE OA "My Bottle" button (Semester 2, nothing to save).
- **Fast:** LINE login (one tap, usually already logged in).
- **Human:** staff lookup by name / **visual profile photo** (manual recognition by staff using the stored photo — **NOT** automated facial recognition, which is out of scope). Always works — drunk/tourist/forgot phone.

### Three concepts (kept separate)
- **Authentication** — prove control of an account (LINE).
- **Identification** — link a visit to a customer record.
- **Recognition** — use past context appropriately.

### Data deletion ("Forget me")
- **Anonymize, not hard delete:** null out identity fields (name, phone, line_id), delete photo from S3, set `anonymized_at`. Keep order/payment records intact (financial + audit integrity). `customer_id` persists but points to nobody.
- **Active bottle-keep at deletion:** if the customer has an active (unfinished, unexpired) bottle, **block anonymization until it is resolved** (finished, forfeited, or expired) — the customer paid for it and staff must be able to serve it on a return visit. Once resolved, anonymization proceeds normally. (Chosen over silently retaining an orphaned bottle, since an anonymized customer can no longer be matched to their bottle at the counter.)
- **Propagation:** anonymization also strips identity (name/photo) from any **currently open session cards** for that `customer_id` and invalidates cached / WebSocket payloads carrying the photo — the deleted photo must not linger on staff screens.

### Cut
- **Member QR** — dropped. Bad save/retrieve UX (buried in photo gallery). LINE OA button does the job better.

---

## 5. Menu & Inventory

> **Superseded in part (DR-031):** inventory, recipes, food tracking (now optional recipe, portion / unit), restock and 86-by-stock → [`features/stock/`](features/stock/requirements.md). Menu-item types and drink flows below still stand.

### Menu item vs inventory item (important distinction)
- **A menu item is not the same as an inventory item.** Multiple menu items can map to one inventory source, each deducting a different amount. E.g. "Hazy IPA (M)" and "Hazy IPA (L)" are two menu items pointing to **one keg**, deducting different volumes. Menu has two entries; inventory has one keg — no double-counting.
- This is a **many-menu-items → one-inventory-item** relationship (matters for the ERD).

### Menu item types
- **Simple** — one inventory item (e.g. bottled beer).
- **Recipe-based** — multiple ingredients + quantities (cocktails).
- **Charge / non-product** — a fee that hits the bill but is NOT a product: **puke fine, otoshi (cover), corkage, breakage, misc**. No inventory deduction, no kitchen routing. Fixed amount (e.g. puke fine = 200) or open amount (staff types it). **Permission-gated + audit-logged** (arbitrary charges on a customer's bill are a control concern, like comps/voids). *(Observed live: "puke fine" as a menu item at a real bar.)*
- Kitchen station tag (`kitchen_tag`): `bar` / `food` — exactly one per item; none for charge-type (DR-012).

### Drink type flows
- **Beer (bottle):** tap → deduct 1 unit. No customization.
- **Beer (draft/sized):** owner lists **either** as one item + size modifier (S/M/L) **or** as separate per-pour items ("Hazy IPA (M)", "Hazy IPA (L)") — one tap each, better for QR self-service. **Both deduct the correct volume from the same keg.** *(Real bars observed using per-pour items — favors the "3 taps max" speed principle.)*
- **Cocktail:** tap → optional customize (adjust/substitute/add + free-text note) → deduct recipe ingredients (adjusted). Unresolvable combos → flag for manual review.
- **Spirits/Whiskey:** tap → serving style (neat/rocks/water/mixer) → deduct shot volume (+ mixer). Double-shot supported.

### Inventory tracking by category
- **Category A** — track precisely (spirits ml, wine ml, expensive mixers).
- **Category B** — track loosely (juices, syrup, soda — approximate ml).
- **Category C** — don't track (ice, garnish, mint). Owner sets category per ingredient.

### Food inventory
- **Simpler than drinks** — 86 toggle (mark unavailable when out) + optional daily prep count. **No ingredient-level deduction** (food prep too variable to track by gram; not worth the complexity). Food customization is light (free-text note + basic flags), not the deep cocktail-style engine.

### Cost tracking
- Track ingredient cost → compute cost-per-drink and margin.

### Restock requests
- Bartender taps "Request Restock" (+ optional note) → notifies active POS session.
- Auto low-stock alert for Category A & B; manual request covers all (including C).

### 86'd items
- Bartender marks item unavailable → QR menu hides it immediately, POS shows "86'd" badge → **auto-restores when available stock returns to the level required to fulfil the item** (not merely any stock change). Staff can also manually un-86 an item.
- **86 mid-order (DR-014):** marking an item 86'd **auto-cancels that item on tickets still waiting** (`PENDING`/`ACCEPTED`; reason ของหมด, cancelled by system) and alerts staff "แจ้งลูกค้าโต๊ะ …" so they tell the guest. No issue queue mid-rush. Already-`SENT` tickets are untouched. The `ISSUE` flow remains for problems staff report themselves.

### Restock requests concurrency
- A restock request **snapshots the item's stock level + 86 state at request time**, so a request isn't confusing if the item is 86'd or adjusted moments later.

---

## 6. Order Flow & Queue

### Order taking
- Quick-tap mobile UI, **3 taps max** per drink. Large buttons (wet hands, low light).
- Counter: bartender logs on mobile, tied to bar seat / tab name.
- Table: QR self-service OR waiter logs it.

### Order status state machine
`PENDING → ACCEPTED (กำลังเตรียม — someone has taken it and is preparing it: fetch, mix or cook) → READY → SENT` · terminal `CANCELLED`
- **Status is per order ticket, never per item (DR-012).** One tap moves the whole ticket. Items carry no progress — only *cancelled*.
- **READY only with a kitchen screen (DR-014):** when `venue.kitchen_display_enabled` is off (most small bars), every seat goes `ACCEPTED → SENT` in one tap. With the kitchen screen on, tables keep `READY` (food waits at the pass for a runner); counter seats always skip it (DR-011).
- **`CANCELLED`:** set automatically when every item on the ticket is cancelled (at the POS); the ticket leaves the queue.
Branch: `ISSUE` (out of stock / equipment problem). **Resolution paths out of `ISSUE`:**
- **Substitute/resolved** → back to `ACCEPTED` (e.g. bartender swaps ingredient, resumes prep).
- **Removed** → item cancelled/voided (see cancelled-item display below), removed from bill.
- **Escalate** → manager handles directly (still resolves to one of the above).

### Order card shows
Table/seat, **who ordered each item** (name label per line, e.g. "สั่งโดย: Filippo" — supports shared sessions with multiple people), order details (drinks + customization).

### Cancelled / voided item display
Cancelled items stay **visible on the bill, struck through / marked cancelled**, with the amount removed from the total — not erased. Preserves the audit trail (matches §8 audit principle + anonymize-don't-delete philosophy). *(Observed live: cancelled tap item shown as "รายการอาหารถูกยกเลิก", amount removed from total.)*

### Orders, tickets and kitchen routing (DR-012, DR-013)
- **Order** = what is sent in one go, numbered per business day ("#001", resets at the business-day cut-off — §12). **Ticket** = one station's part of an order and owns the status. **Item** belongs to one ticket.
- **Kitchen screen off (default):** one `bar` ticket holds every item — the bar handles food verbally, as today.
- **Kitchen screen on** (`venue.kitchen_display_enabled`): items split by `kitchen_tag` into a `bar` and a `food` ticket with separate status, so a beer never waits for the fries. Labels "#001 · บาร์ / #001 · ครัว". The split is decided when the order is placed and never redone.
- **Charge-type items** (corkage, otoshi, fines) go on their own ticket created as `SENT` — never in the queue, still on the bill.
- All items on a ticket cancelled → ticket `CANCELLED`, whatever its status.
- Separate kitchen display screen: S2 (`/pos/kitchen`).

### Customer-facing (QR ordering surface)
- **Call staff (bell):** one tap → notification to POS ("Table 3 needs staff"). The human-fallback escape hatch for QR ordering — special request, confusion, QR issue, or just wanting a person. Aligns with the "never a single point of failure, always a human fallback" principle.
- **Running tab view (cart):** customer sees their own session's ordered items, running total, **status per ticket** (e.g. "เครื่องดื่ม · พร้อมเสิร์ฟ / อาหาร · กำลังเตรียม") with cancelled items struck through, and a data-freshness timestamp — same state machine, customer-side. No per-item progress (DR-012). (Observed live in Wongnai's ordering UI.)

---

## 7. Payment

### Payment modes (DR-014) — one confirmation interface, chosen per venue
- ~~**Gateway webhook**~~ — **dropped (DR-047, 2026-12-11)**: gateways need a registered business and charge per sale; slip verify below covers fake slips. Schema keeps `payment_mode 'gateway'` / `gateway_tx_id` reserved for future work.
- **Normal way** (most small bars) — money goes to the **owner's / bar's own PromptPay**. The app generates an **amount-locked PromptPay QR** (EMVCo Thai QR with the bill amount — free, built on the server from the locked amount). Guests may also pay with the bar's static QR or by PromptPay ID. **Staff scan the slip's verification QR** → slip-verification API (EasySlip first adapter) → paid automatically with evidence stored. Our own checks: slip reference unique (no reuse), receiver = venue PromptPay, amount ≥ bill. API down / no slip QR → manual confirm + reason (today's practice).
- Replaces today's habit of screenshotting the guest's slip without checking it with the bank. Gate (8 Nov) = normal way with manual confirm.

### Two axes (configurable): WHERE payment happens × HOW it's confirmed

**WHERE (location):**
- At table/seat — staff brings QR/receipt, or customer pays from own phone.
- At POS — customer comes to the counter to check out.

**HOW (confirmation):**
- **Slip verify** — amount-locked PromptPay QR; staff scan the slip and the **bank** confirms it (EasySlip): reference unique, receiver = venue, amount ≥ bill — not a human eyeballing a slip. → **headline feature** (DR-047). Gateway webhook auto-confirm = future work.
- **Manual** — staff marks paid after customer shows payment evidence. Realistic fallback; what real bars commonly do.
- **Cash** — staff marks paid + reason code.

### Why bank-checked slip verify is the differentiator (not gold-plating)
Both real bars observed rely on **manual slip verification** (staff looks at a payment screenshot → closes tab). This is vulnerable to **fake payment slips** — a known fraud vector in Thailand. Slip verify fixes it without a gateway: the tab only settles when the **bank confirms the transfer reached the venue's account for at least the bill**, and a slip can be used once (DR-041). Gateway webhook auto-confirm was considered and dropped (DR-047: business registration + per-sale fee). This is a genuine, defensible improvement over existing practice — good thesis point.

### Split options
> **Deferred (DR-019, 2026-10-22):** split-equal is out of Phase 1 core — checkout is merge only. Counter seats still pay separately by design (§3). The text below is kept as the target for a later phase.

- **Merge bill** (one QR) OR **Split bill** (equal, separate QR per person). **No item-level split** (out of scope — izakaya continuous ordering makes per-item attribution unrealistic, and pooled orders can't be cleanly attributed).
- Follows the session model (§3):
  - **Shared session** (one QR) → merge (one payment) OR split-equal at checkout. "Pooled but someone wants their own" → split-equal or private settle, NOT item attribution.
  - **Separate counter-seat sessions** → each pays their own naturally.
- **Counter tabs:** staff asks combine or split at checkout.
- **Charge-type items (puke fine, corkage, etc.) are assigned to a specific tab**, NOT included in split-equal math. (If sober friends want to cover it, they pay that person's bill — a payment choice, not a split calculation.)

### Payment-in-flight collisions (state frozen during a payment attempt)
A payment attempt **locks the amount** for that attempt. While a payment is pending/in-flight:
- **Idle warning is suppressed** — payment activity resets the idle timer (no auto-close exists since DR-014).
- **Comp/void of items in that bill is blocked** — must cancel/regenerate the payment first (prevents the paid amount and the bill diverging).
- **Time-based price changes (happy hour boundary) do not alter the locked amount** — the frozen amount stands for that attempt; new prices apply to later orders or a regenerated QR.
- ~~**Manual mark vs late webhook**~~ — no webhook since DR-047; a slip already used is refused (DR-041).

### Other
- **Payment settlement ≠ session closure.** "Payment confirmed" means the payment transaction is successfully settled (bank webhook, manual mark, or cash). The **session stays open** until staff explicitly closes it. "Pay only after you've finished" is the bar norm — tab stays open until the customer leaves / staff closes (see §3 session lifecycle).
- **Cash payment record** stores the bill amount; cash received and change are optional fields (staff may enter for drawer reconciliation, but only the settled bill amount is required).
- **Receipt** generation (digital; PromptPay QR on receipt for the on-receipt-QR variant).

> Observed live (two bars): Bar A — "pay with staff," staff shows PromptPay QR from own phone, no receipt QR. Bar B — QR on receipt, two sub-flows (staff carries receipt to table + customer shows payment evidence → staff confirms; OR customer checks out at POS → staff generates receipt). Both use manual confirmation → motivates the webhook auto-confirm headline.

---

## 8. Control & Integrity

> **Superseded in part (DR-031):** variance → loss in [`features/stock/`](features/stock/requirements.md); end-of-shift cashout → [`features/shift-cash-close/`](features/shift-cash-close/requirements.md). Comps / voids, audit log and re-validation still stand.

### Comps & Voids
- **Comp** = free drink intentionally given. **Void** = order cancelled before payment.
- Both are fraud vectors (sweethearting, void-and-pocket).
- Every comp/void → **mandatory reason code** + **manager PIN authorization** (fast, in-place — not a remote queue).
- Permission-gated (`orders.comp`, `orders.void`).
- **Solo staff** (no manager present) → self-approve allowed but heavily flagged in audit for owner review.

### Variance Tracking
- Expected usage (recipe × orders) vs actual stock count → per-shift variance report. Flags overpour / spillage / theft. Applies to Category A & B.

### Audit Log
- Immutable log of all critical actions: order edits, stock adjustments, price changes, comps, voids, deletions, cash-method changes. Who / what / when.

### End-of-Shift Cashout
- **Scope (DR-014):** S1 after the 8 Nov gate; optional per venue (as in Loyverse). Opening float → staff count the drawer at close → manager/owner sees expected vs counted and the difference (also remotely on the phone).
- **Blind cash counting:** system does NOT show expected total; staff enters raw physical count first, then system compares → variance flagged.
- **Manager review** (in person or remote) locks the shift report; dual sign-off only when two people are on site.
- **Settle point (operational, not system-enforced):** bars force a settlement point at a cutoff (e.g. midnight) — staff manually go table-to-table settling all open tabs (hand off QR/bill to each). Cashout runs **against settled tabs**. The system's role is only to support fast per-session settle + close; the forcing is an operational practice, not a batch feature. New sessions open fresh afterward.

### Concurrency & state re-validation (cross-cutting principle)
Many collisions above share one root: **state can change between when an action starts and when it completes.** The consistent rule:
- **Re-validate at completion:** actions that span time (order awaiting acceptance, bottle-keep order, payment attempt) re-check the relevant state at the moment they complete; if it's no longer valid, route to `ISSUE` or block.
- **Freeze what must be frozen:** a payment attempt locks its amount; that amount is immune to later price/comp/void changes until the attempt completes or is cancelled.
- **Concurrent writes:** first-write-wins (or optimistic locking that forces a refresh) for simultaneous submits to the same session — no duplicate sessions, no lost updates. (Exact locking strategy is an implementation/architecture decision.)

---

## 9. Pricing & Promotion

### Phase 1 shape — time-windowed promo items (DR-010)
- A promotion is its own menu item in a promo category (e.g. "โปรโมชั่น"), e.g. "Leo ×4 + ice bucket — 390฿, before 21:00". It is not a price change of a regular item (matches field research: bars run a separate time-based promo menu).
- Each item may have availability windows (days + start/end time, venue time Asia/Bangkok; windows may cross midnight). No window = always available.
- Server clock decides. Eligibility is checked at order submit; the price is frozen by `unit_price_snapshot` (a 20:59 order keeps the promo price). A cart line whose window closed before submit is rejected (`409 ITEM_UNAVAILABLE`, `reason: out_of_window`) and shown like a sold-out line. `days_of_week` means the day a window starts. Menus refetch every 60 s while open.
- **Guest QR display (DR-014):** show the promo price as-is — **no crossed-out "was" price** on alcohol items. Thai alcohol law restricts promoting alcohol sales (Section 32 enforcement); legal compliance of a promotion is the venue's responsibility.
- **S1 can create promo items** in the back office (CD-12 R5); the window editor is S2 (seeded windows until then).
- Outside the window: **greyed out on every menu surface (customer web, POS, staff app)** with its window shown ("เริ่ม 17:00" / "ถึง 21:00"); it cannot be added. Not hidden (doubles as marketing).
- `is_promo` flag keeps promo sales separate in analytics (replaces the `[HH]` tag idea).
- Bundle contents are fixed (recipe ingredients, e.g. 4 × Leo). Mix-and-match is not in scope.

### Later phase (unchanged intent)
- Promotion engine: percentage/amount off, mix-and-match bundles, event-based, stacking.
- Manual discount → mandatory reason code, permission-gated (who can discount).
- Margin impact report (value surrendered vs volume lift).
- **Loyalty / stamp cards — NOT in scope.**

---

## 10. Guest Intelligence (Differentiator)

> **Superseded (DR-032):** → [`features/guest-intelligence/`](features/guest-intelligence/requirements.md) — recommendations from our own model, opt-in per venue + guest consent.

- **Guest profile (organic, not form-filled):** name, photo (both optional + consent), drink preferences, visit history, flags (allergy, VIP), color tags, linked bottle-keep.
- **Guest notes:** plain free text written by staff, opt-in with PDPA consent (S2). **The AI guest summary is dropped (DR-014)** — notes are short and read in seconds; AI moves to the owner (§12).
- **Role:** memory aid for staff. The system surfaces "has this person been here, what do they like"; the bartender decides how to use it.
- **Surfaces:** bartender screen (when a regular is identified).

---

## 11. Bottle Keep (Differentiator)

> **Superseded (DR-031 #7):** → [`features/bottle-keep/`](features/bottle-keep/requirements.md) — created from the bill, served at ฿0.

- **Simple record (DR-014):** guest, bottle, date kept, note, status `active | finished`. Bottle keep is for regulars, case by case — no fixed expiry, no level tracking, no reminders; the post-it on the bottle stays human work.
- **Separate from bar inventory** (already sold, not bar stock — excluded from variance).
- "Order from my bottle" on the guest menu → S2.

---

## 12. Analytics

> **Superseded in part (DR-031, DR-032):** "AI owner insight" via an LLM is replaced by own models → [`features/ml-insight/`](features/ml-insight/requirements.md); P&L → [`features/expenses-pnl/`](features/expenses-pnl/requirements.md). Business-day cut-off and dashboard intent still stand.

**Business day (DR-014):** reports, order numbers and "until end of tonight" memberships use a venue cut-off, default **06:00** Asia/Bangkok — a 01:30 sale belongs to the previous night.

### AI owner insight (DR-014 — the project's AI feature)
- **Core:** (1) sales summary, daily and weekly; (2) anomaly / fraud alerts — voids and comps by reason and person, voids after a payment attempt, manual vs verified payments, failed or reused slips, cash over/short per shift; (3) menu and stock suggestions — sold-out frequency, slow movers. **Next:** promo results, peak-hour load, payment-fee view. **Stretch:** "ask your data" through tool calling on fixed report endpoints only.
- **SQL calculates, AI explains:** every figure comes from fixed reports and rule checks; the model only ranks and explains them, and each insight shows its source numbers.
- **Privacy:** totals only — no guest data; staff sent as aliases and mapped back on our server. Alerts state facts and say "ควรตรวจสอบ" — never accuse.
- Generated by a scheduled job (daily/weekly) or on demand; stored (`ai_insight`) so cost stays bounded and history is visible.


### Owner dashboard ("money view")
Revenue (daily/weekly/monthly + trend), top & worst sellers, margin & pour cost %, variance (leakage), payment breakdown (cash vs PromptPay).

### Manager dashboard ("action view")
Today's live sales, low stock / reorder alerts, dead stock (slow movers), pending restock requests.

### Fraud view (not staff performance)
Comps/voids totals grouped by reason; flag abnormal spikes by person/reason. **No staff performance leaderboard** (surveillance, cut).

---

## 13. Notifications

- **Channels:** WebSocket (in-app, real-time, web + staff app), Expo push (staff app backgrounded, DR-003 `staff_push_token`), LINE OA (customer-facing, Semester 2).
- **Routing per surface:** see DR-009 Notifications table.
- **Triggers:** idle table (warning only), new table opened, restock request, low stock, payment confirmed, new QR order, food ready, **call staff (customer → POS via bell)**.
- **Priority (DR-014):** the POS sound + badge is the primary channel. Phone push only for new order, call staff and ready — staff can mute it.

---

## 14. Explicitly Cut / Deferred

> **Updated by DR-031:** staff time clock un-parked (attendance for pay only → [`features/staff-schedule/`](features/staff-schedule/requirements.md)); new cuts listed in *Out of scope* above.

**Cut (won't build):**
- Offline mode — venues have strong Wi-Fi; complexity (sync conflicts) not worth it. Keep only basic network-drop retry UX.
- Member QR — bad save/retrieve UX.
- Staff performance analytics — surveillance, low value.
- Item-level bill split — too complex.
- Multi-language, cross-border payments (WeChat/Alipay), card pre-auth, tip pooling.

**Deferred (Semester 2 or later):**
- LINE OA (customer): promo broadcast, reservation, business-day announcements, "My Bottle" button, bottle expiry reminders.
- Loyalty / stamp cards.
- Phone OTP identity (model is provider-agnostic to allow this later).
- EKS migration (after ECS is solid).

---

## 15. Frontend Surfaces

- **Web app, not a PWA (DR-002)** — no manifest / service worker; native install + push is the Expo staff app.
- **Staff (bartender/waiter):** mobile-responsive.
- **POS (owner/manager):** desktop + tablet.
- Two zones in counter bars: counter (direct bartender interaction, no QR needed) + tables (QR self-service or waiter).
