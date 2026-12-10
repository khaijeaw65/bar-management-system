# Feature Map — current vs planned (re-scope after advisor review)

> 2026-11-08 · for a review session · source: repo `main` (merged PRs) + FRD + DR-031 / DR-032 (both **Pending** — nothing below in sections 4–5 is decided yet)
>
> Legend: ✅ built (merged) · 🔄 in progress · 📝 specced, not built · 🆕 proposed · ✂️ cut / parked

## Why the re-scope
- Advisor feedback: feature set too thin vs last year's **café POS** project; wants a POS that runs the **whole shop** (inventory etc.)
- Advisor feedback: AI must be **our own ML** — no LLM API (OpenAI / Claude / Gemini) at all
- Field: bring back **AI guest intelligence** as a venue-level opt-in (helps bartenders who join later)
- Position: don't copy café features — add **bar-specific** depth + ML

| | Café | Bar |
|---|---|---|
| จ่ายเงิน | จ่ายก่อน ทีละบิล | เปิด tab จ่ายตอนจบ บิลใหญ่ |
| เวลาอยู่ในร้าน | สั้น, takeaway | หลายชั่วโมง |
| สต็อกเสี่ยง | ของถูก | เหล้าแพง รั่วต่อแก้ว (รินเกิน, แจกฟรี) |
| ลูกค้าประจำ | stamp card | ฝากขวด, จำว่าดื่มอะไร |
| กฎหมาย | น้อย | เวลาขาย + วันห้ามขายแอลกอฮอล์ |
| รายได้เสริม | น้อย | event, cover charge, มัดจำโต๊ะ / minimum spend |

---

## 1. ✅ Built (merged to `main`)

**Platform**
- NestJS modular monolith · Next.js 16 web (POS + guest QR) · Expo staff app scaffold · shared `@bar/contracts`
- GitHub Actions CI + local SonarQube · Docker Compose dev · Terraform prepared (AWS deploy 9–20 Nov)
- Audit log (append-only) · idempotency keys · DB-owned `updated_at`

**Auth & IAM**
- LINE login (web) + JWT + refresh token rotation · dev demo login
- AWS-style IAM: groups + policies, most-permissive-wins, time-bound membership, Redis permission cache
- Permission-aware POS · staff access UI · groups / policies UI · default groups Owner / Manager / Staff

**Venue & tables**
- Venue settings: business-day cut-off (06:00), payment mode, PromptPay ID (PIN-protected change)
- Tables admin · floor view: open table / counter seat · session panel + close

**Menu**
- Menu editor: categories, variants, modifier groups / add-ons, photos (S3)
- Item types: simple / recipe / **charge** (puke fine, corkage, cover)
- Time-window promo items (DR-010)
- Sold-out (86) toggle → **auto-cancel waiting items** + "แจ้งลูกค้าโต๊ะ …" alert
- Name + price snapshot on order lines (menu changes never alter old orders)

**Orders**
- POS order entry · orders board (ticket model: ใหม่ → กำลังเตรียม → (พร้อม) → เสิร์ฟแล้ว; READY only with kitchen screen on)
- Issue flow (staff-reported problems) · **void / comp with PIN + reason + audit**

**Guest QR**
- Scan table QR → guest session · menu / cart / order · view tab · **call-staff bell** · guest pay

**Payment**
- Amount-locked **PromptPay QR** (EMVCo, free)
- **Slip verification** (EasySlip): reused slip, receiver account, amount checks → auto paid; manual confirm + reason fallback
- Checkout (merge bill) · payments-today page

**Notifications & reports**
- WebSocket real-time (POS + staff) · notification feed · Expo push delivery · POS sound / badge cues · call ack audit
- Reports API + owner dashboard

## 2. 🔄 In progress — staff mobile app (Metee)
- Branches open: shell + order queue, LINE login, queue live actions, ticket detail / issue, tables + call, push
- Drafts: order menu + cart, send order, open seat live, slip verify on phone

## 3. 📝 Already in FRD / DRs, not built yet
- **Bottle keep** — simple record (guest, bottle, date, note, active / finished)
- **Shift & cash close** — opening float → blind count → expected vs counted → manager review (DR-014 #7)
- Guest profile + plain-text staff notes (S2, PDPA opt-in)
- Printed bill with PromptPay QR (ใบแจ้งยอด)
- Payment gateway webhook (GB Prime Pay, BRIEF-026)
- LINE OA for guests (S2) · split-equal bill (deferred, DR-019)
- Inventory tables exist in `schema.sql` only — no migration, no code

---

## 4. 🆕 Proposed — full shop management (DR-031, Pending, interview in progress)

Build order (cut from the bottom if time runs short):

1. **Inventory**
   - Stock items (category A precise / B loose / C untracked)
   - Recipe deduction on sale (many menu items → one stock item, e.g. M / L pour from one keg)
   - Goods received · stock count → **variance** (expected vs counted = loss)
   - **Liquor variance per bottle** — open bottles counted in tenths at close → loss per brand
   - Low-stock alert + restock request (bartender)
2. **Shift & cash close** — DR-014 #7 (moves into this scope)
3. **Purchasing** — suppliers, purchase order → receive against PO, reorder suggestion (from ML forecast)
4. **Expenses + P&L** — cost per drink + margin from recipes, shop expenses by category, monthly profit
5. **Events + table reservation**
   - Event calendar: live music / DJ / theme / guest bartender / sports / private party, performer + fee (→ expense)
   - **Cover charge** via existing charge item, auto-added at seat open on event nights
   - Event promo (links DR-010 time-window promo) · "คืนนี้มีอะไร" on guest QR menu
   - Reservation with PromptPay **deposit** + optional **minimum spend**, deducted at checkout
   - **Event report**: revenue / avg bill / covers vs same weekday without event, minus performer fee → "คุ้มไหม"
6. **Compliance lock** — venue-set alcohol sale hours + no-sale calendar (major Buddhist holidays, election days) → alcohol items locked on POS + guest QR
7. **Bottle keep from the bill** — bottle sets stay normal menu items (recipe: bottle + mixers); at checkout one tap turns an unfinished bottle into a bottle-keep record (already deducted at sale → never counted in variance)

**Rules proposed**
- Negative stock never blocks a sale (shows as variance)
- Orders are not tagged with an event — reports join on business day + event time window

## 5. 🆕 Proposed — own ML, no LLM (DR-032, Pending)

| Model | Does what | Method |
|---|---|---|
| Demand forecast | sales per item / ingredient per day → reorder suggestion, event-night prep | LightGBM vs seasonal-naive baseline; features: weekday, payday window, holidays, no-sale days, promo, event type |
| Anomaly detection | unusual shifts: voids / comps, void after payment attempt, manual vs verified payments, cash over/short, stock variance | Isolation Forest (no labels needed) + fixed rule checks |
| Recommendation | "คนที่ชอบ A มักชอบ B" → guest intelligence + upsell | item-based collaborative filtering |

- Sales summary = SQL report + Thai text template (no model) · all explanations = Thai templates, facts + "ควรตรวจสอบ", never accuse
- **Architecture (recommended):** Python batch job (daily) → writes results to Postgres → NestJS reads; no Python API service. Local: Docker Compose; AWS: ECS scheduled task
- **Data plan (no real bar data available):** synthetic generator with planted fraud cases + public sales dataset for validation; metrics = backtest MAPE vs baseline, precision / recall on planted anomalies, hit-rate@k
- **Guest intelligence:** venue opt-in (default off) **and** guest PDPA consent; bartender sees usual order, recommended items, flags, bottle keep, notes; never spend or judgments; cold start → popular items; risk = only identified guests (needs fast guest attach on POS)
- Replaces DR-014 #11 (OpenAI owner insight — never built)

## 6. ✂️ Cut / parked
- **Cut:** offline mode, member QR, staff performance analytics, item-level split, payroll, full accounting, multi-branch, e-Tax, customer credit tab (แปะไว้)
- **Parked (if time):** ticket presale + QR door check-in, performer schedule, keg yield, bucket / buy-N-get-M promos, staff time clock
- **S2:** LINE OA (incl. event broadcast), loyalty, phone OTP, EKS

## 7. Open for the review session
- Inventory: tracking optional per item? auto-86 from stock or manual only? who counts at close? deduction point (`sent` vs payment)?
- Workload: 7 modules + 3 ML models in Semester 2 for a 2-person team — what is the must-have line?
- Events: is reservation in the same module or separate?
- Presentation: feature map + café-vs-bar slide for the advisor
