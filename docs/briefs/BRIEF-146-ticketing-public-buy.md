# BRIEF-146 — Guest buys tickets on the public page, pays and opens the e-ticket (ticketing slice T⑤)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) — Source: Field, in session, 2026-12-14 · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R1 R2 R3 · [design](../features/ticketing/design.md) *Slices* T⑤ · [ui](../features/ticketing/ui.md) CD-23 |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | T③ BRIEF-142 (merged `8db8192` — hold, slip, e-ticket API) · events W2 + W3 BRIEF-150 (merged `301241b` — `(public)/events` shell, `TurnstileWidget`, `lib/api/public.ts`, public mocks, the `ซื้อตั๋ว` link `EventCard.tsx:47`) · DR-066 (Approved — `sale` on `GET /public/events`) · **Unblocks** none |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-23 rev 3, approved 2026-12-11, snapshot `docs/features/ticketing/design-source/CD-23/`) |
| **Run with** | build: standard / high (UI `screens`, 3+ e2e cases) · audit: standard / medium |
| **Flags** | none hard (web only, on merged API) · personal data the guest types (name, phone, consent) is sent once and never kept in the browser |

## 1. Goal
A guest taps ซื้อตั๋ว on an event card, enters name, phone and quantity, ticks consent and the bot check, and gets an amount-locked PromptPay QR held for 15 minutes. They pay, drop the slip image, and land on the e-ticket page: one QR + 6-character code per ticket. Every refusal the API can give has its own message. Requirements: R1 (form → QR → slip → e-ticket), R2 (15-min hold, late slip), R3 (caps, bot check).

## 2. Scope
**In:** the buy + pay page `app/frontend/src/app/(public)/events/[id]/tickets/page.tsx` (two steps on one page), the e-ticket page `(public)/events/[id]/tickets/[token]/page.tsx`, a public not-found block for both (PG3 — none exists on main), API client functions, MSW handlers, Playwright spec.
**Out:** LINE push (`ui.md` PG2) · the board's "บันทึกรูป QR" button (P-8) · any backend or contract change.

## 3. Acceptance Criteria
Fixture: Vinyl Night vol.3 (`e1500000-0000-4000-8000-000000000002`, ฿300.00, caps 6 / 6, `available 8`).
| AC | When | Then |
|---|---|---|
| 1 | Guest opens `/events/<id>/tickets` | buy·1: event title, Bangkok date, price `฿300.00`, badge "เหลือ 8 ใบ", name / phone fields, stepper at 1 with "สูงสุด 6 ใบต่อครั้ง · 6 ใบต่อเบอร์ต่องาน", total `฿300.00`, consent row with the board text (P-6) and the privacy link, Turnstile, primary ไปชำระเงิน, hint "กดแล้วระบบถือที่ให้ 15 นาทีระหว่างชำระเงิน" |
| 2 | Steps up | total follows (2 → `฿600.00`); `+` disabled at min(`maxPerOrder`, `available`) = 6 |
| 3 | Submits with blank name, phone `123`, consent unticked | buy·2: Alert "ยังซื้อไม่ได้ — แก้ 3 จุด", inline `กรุณากรอกชื่อ` · `เบอร์โทรไม่ถูกต้อง` · consent row in danger; no request |
| 4 | Valid submit (`บี` / `081-234-5678` / 2 / consent / Turnstile) | button shows "กำลังถือที่…" while pending; one `POST /api/public/events/:id/holds` with `{ buyerName, buyerPhone, qty: 2, consent: true, turnstileToken }` and an `Idempotency-Key` uuid header; pay step: heading "ชำระเงิน · 2 ใบ", "PromptPay · ยอดล็อก ห้ามแก้จำนวน", QR from `qrPayload`, `฿600.00`, timer "ถือที่ เหลือ 14:5x" counting down |
| 5 | Buy refusals (P-4) | `BOT_CHECK_FAILED` → buy·3 + Turnstile reset · `HOLD_LIMIT per_phone remaining 1` → buy·4, qty set to 1 · `per_phone remaining 0` → "เบอร์นี้ซื้อครบแล้ว", submit disabled until the phone changes · `per_order` → buy·4b · `rate` and `RATE_LIMITED` → buy·5 with the wait from `Retry-After` · `SOLD_OUT available 3` → buy·6, qty set to 3 · `SOLD_OUT available 0` → buy·7 sold-out block · `VALIDATION_ERROR` → the API message · other → "ส่งไม่สำเร็จ — ลองอีกครั้ง" |
| 6 | Pay step, time passes | under 2 min: timer "เหลือ 01:05" in warning + Alert "เหลือเวลาไม่ถึง 2 นาที" · after `expiresAt`: "หมดเวลาถือที่" in danger + Alert "หมดเวลาถือที่แล้ว / ยังโอนและส่งสลิปได้…" (board `PE.expired`); slip drop stays open (late slip, R2) |
| 7 | Guest drops / picks a slip image (mock 200 `TicketPurchase`) | the image is sent at once (no extra button, board `PY`): "กำลังตรวจสลิป… อย่าปิดหน้านี้", drop zone disabled; exactly one `POST /api/public/holds/:holdId/slip` `{ image }`; then navigation to `/events/:id/tickets/<eTicketToken>` |
| 8 | Slip refusals (P-4) | `HOLD_EXPIRED_SOLD_OUT` → board `PE.expiredSold`, QR and drop hidden, refund contact · `SLIP_ALREADY_USED` → `PE.slipUsed` · `SLIP_AMOUNT_MISMATCH` → "ยอดในสลิปไม่ตรง — ติดต่อร้าน" with "ต้องโอน ฿600.00" + contact · `SLIP_INVALID` / `SLIP_PENDING` / `SLIP_SERVICE_UNAVAILABLE` / `SLIP_WRONG_RECEIVER` / `SLIP_RECEIVER_UNCLEAR` → the API message (receiver codes + contact) · `NOT_FOUND` → stored hold dropped, buy form · other → "ส่งไม่สำเร็จ — ลองอีกครั้ง"; except the first and `NOT_FOUND`, the hold stays and another slip can be dropped |
| 9 | E-ticket page (mock 200, 2 tickets, `K7Q2MD` checked in 20:14) | board `TK`: event title, Bangkok date, venue name, "ตั๋วอิเล็กทรอนิกส์ · คุณบี", "ตั๋วแต่ละใบมี QR + รหัส 6 ตัวของตัวเอง · เก็บลิงก์นี้ไว้"; one card per ticket: QR of the code, code in large type, "ใบที่ n / 2", status ใช้ได้ / "ใช้แล้ว 20:14" (card at opacity 0.6) |
| 10 | E-ticket with an unknown token (404) · buy page for an unknown id or an event not on sale | the public not-found block (P-7) with a link back to `/events` |
| 11 | Reload during the pay step · "เริ่มใหม่" under the pay step | same QR, amount and running timer · stored hold dropped, buy form back |
| 12 | Viewports 390 (J1) and 1280 | buy, pay, e-ticket with no horizontal scroll; 1280 uses the two-column layout of the desktop boards |
| 13 | Events request pending · failed | spinner · "โหลดไม่สำเร็จ" + ลองอีกครั้ง (refetch) |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/app/(public)/events/[id]/tickets/page.tsx` + `_components/**` + `_hooks/**` + `_lib/**` (new) | buy + pay steps (P-1 … P-6) |
| `app/frontend/src/app/(public)/events/[id]/tickets/[token]/page.tsx` + `_components/**` (new) | e-ticket (P-9) |
| `app/frontend/src/app/(public)/events/_components/PublicNotFound.tsx` (new) | not-found block (P-7) |
| `app/frontend/src/app/(public)/events/_lib/refusal.ts` · `request-form.ts` | export `waitText` and `joinPhrases` only (P-4) |
| `app/frontend/src/lib/api/public.ts` | `createTicketHold(eventId, body, idempotencyKey)`, `sendTicketSlip(holdId, body)`, `getETicket(token)` with the schemas of `app/packages/contracts/src/schemas/tickets.ts` |
| `app/frontend/src/mocks/public-site.ts` (+ `public-site.test.ts`) | hold / slip / e-ticket handlers and controls (P-10) |
| `app/frontend/e2e/ticket-buy.spec.ts` (new) | AC 1–13 |
| `docs/features/ticketing/design.md` | last step: *Slices* T⑤ row (`:157`) built; *Code map* web rows (`:115`, `:118`) — unlocked in §9 |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ticketing/ui.md` | *Screens* row "buy + pay (+ ต่อ 2)" · matrix rows Buy, Pay, Hold expired, E-ticket · *Action table* rows "Buy (hold)", "Send slip", "Open e-ticket" · *Messages* · *Behaviour decisions* 1, 3, 7 · *Design gaps* PG2, PG3 | states, copy |
| `docs/features/ticketing/design-source/CD-23/project/Buy.dc.html` · `Buy2.dc.html` · `Journey1.dc.html` · `Screen.dc.html` (`BY`, `PE`, `PY`, `TK` blocks — one long line, `grep -o`) | boards | look, copy |
| `docs/features/ticketing/design.md` | *Contract additions* PS1 PS2 PS3 PS6 · *Code map* web rows | endpoints, errors |
| `app/packages/contracts/src/schemas/tickets.ts` · `payments.ts:100-128` (`VerifySlipSchema`) · `app/backend/src/modules/ticketing/**/ticket-errors.ts` | schemas, error `data` | exact shapes |
| `app/frontend/src/app/(public)/events/_lib/refusal.ts` (`waitText` `:43`) · `_lib/event-lines.ts` (`saleLine` `:24`) · `components/turnstile/TurnstileWidget.tsx` · `lib/api/client.ts:204-213` (`idempotencyKey`, `timeout`) · `lib/payment/resize-slip-image.ts` | whole files | patterns to reuse |
| `app/frontend/e2e/public-site.spec.ts:61-117` · `e2e/booking-warnings.spec.ts:44,95` | helpers, clock | test conventions |

## 5. Gates
**Setup:** `pnpm install` · `pnpm --filter @bar/contracts build`
**Local gates:**
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e e2e/ticket-buy.spec.ts e2e/public-site.spec.ts
```
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e)*
Executor writes `ticket-buy.spec.ts` at Step 0, runs it red, commits it as `test(BRIEF-146): acceptance (red)`. Conventions from `public-site.spec.ts`: no login, `stubTurnstile(page)` (`:80`), controls preset in sessionStorage `mock-public-site` (`:104`), `track` spies (`:61`). Clock: AC 4, 6, 11 use `page.clock.install({ time: NOW })` + `page.clock.fastForward(...)` (`booking-warnings.spec.ts:44,95`); the rest `setFixedTime(NOW)`; `NOW = 2026-12-10T12:56:00Z`. Mock hold: `expiresAt` = now + 15 min, `qrPayload` = the static EMV string at `mocks/customer.ts:180`. Mock purchase: tickets `K7Q2MD`, `K7Q2ME`, token `'A'.repeat(43)`; e-ticket body with `K7Q2MD` `checkedInAt 2026-12-12T13:14:00Z`. Slip file: inline buffer via `setInputFiles` (`menu-photo.spec.ts:8`).
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1–2 | fixture | open, step to 2, step to 6 | AC 1 contents; `฿600.00`; `+` disabled at 6 | `ticket-buy.spec.ts` |
| 3 | — | name blank, phone `123`, submit | Alert + 3 inline errors, 0 hold requests | same |
| 4 | — | fill, submit | body + uuid header; pay step; timer `/14:5\d/` after `fastForward(1000)` | same |
| 5 | one refusal control per case; qty 2, except `SOLD_OUT available 3` → qty 4 | submit | each AC 5 state; qty after refusal; Turnstile resets +1 on every refusal | same |
| 6 | hold made | `fastForward` 13 min 55 s · then 2 min more | warning timer `01:05` + Alert · danger timer + Alert, drop enabled | same |
| 7 | hold made, slip mock delayed 500 ms | pick `slip.jpg` | checking line, drop disabled, 1 slip request; URL ends `/tickets/AAAA…` | same |
| 8 | slip refusal controls | pick a slip | each AC 8 message; drop available again (not for `HOLD_EXPIRED_SOLD_OUT`); `NOT_FOUND` → buy form | same |
| 9 | — | open e-ticket URL | 2 cards, codes, one QR `svg` per card, used card faded + "ใช้แล้ว 20:14", venue name | same |
| 10 | — | `/events/<id>/tickets/x` · `/events/<unknown>/tickets` · `/events/<Acoustic Thursday>/tickets` (not on sale) | not-found block ×3 | same |
| 11 | hold made | `fastForward(60_000)`, `reload()` · then เริ่มใหม่ | pay step, `฿600.00`, timer `/13:5\d/` · buy form | same |
| 12 | 390 · 1280 | buy, pay, e-ticket | `document.documentElement.scrollWidth <= clientWidth`; screenshot per viewport | same |
| 13 | events delayed · events failing (control) | open | spinner · error + ลองอีกครั้ง | same |
Unit (`*.test.ts` beside the file): refusal copy per code, countdown (ceil, thresholds), hold storage (keep / drop rules, broken JSON), unit price with early bird active and past (no early-bird fixture in e2e — the locked `public-site.spec.ts` lists the fixture events).

## 7. Run proof  *(runproof)*
Needs internet (Cloudflare test keys). Local Postgres + Redis up (`docker compose -f infra/docker-compose.yml up -d postgres redis`).
```bash
cd app/backend && TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA EASYSLIP_API_KEY= pnpm start:dev > /tmp/api.log 2>&1 &
until curl -sf localhost:3011/api/health >/dev/null; do sleep 2; done
cd app/frontend && NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3011/api NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA pnpm dev > /tmp/web.log 2>&1 &
until curl -sf localhost:3010 >/dev/null; do sleep 2; done
```
Then: publish a ticketed event (BRIEF-140 §7 block without `pnpm seed:staff`, then publish), set the venue PromptPay (BRIEF-141 §7 SQL), open `localhost:3010/events`, tap ซื้อตั๋ว, buy 2 → screenshot of the pay step; expected amount = 2 × the unit price the buy page shows (early bird ฿250 while active). Drop any JPEG → `SLIP_SERVICE_UNAVAILABLE` message (no EasySlip key — the live slip check is narrowed out, BRIEF-142 §7) → screenshot. E-ticket proven on mocks (AC 9).

## 8. UI  *(ui)*
`screens` — CD-23 rev 3: `buy + pay (+ ต่อ 2)` boards buy·1–17, `Journey1` J1·1–4. Public shell, tokens and font from BRIEF-150. Deviations from the boards (each a P-item): no masked phone on the e-ticket header (the API has none — BRIEF-142 P-5) · mismatch Alert names the amount to transfer, not the slip's (`SLIP_AMOUNT_MISMATCH` has no data) · sold-out block without the "ขาย 80 / 80" count (capacity not public) · no "บันทึกรูป QR" button · a "เริ่มใหม่" link under the pay step (not drawn) · no LINE toast (PG2).

## 9. Pre-decided items  *(Source: Field, in session, "Approve all", 2026-12-14 — P-1 … P-10 and the Guard unlock)*
**Guard — unlocks:** `docs/features/ticketing/design.md` — *Slices* T⑤ row and *Code map* web rows only .
- **P-1 Steps on one page:** the page (server) passes `id` to a client screen; the event comes from `usePublicEvents()`; unknown id, `sale === null` or `startsAt` past → `PublicNotFound`; `sale.available === 0` → the buy·7 sold-out block. No route for the pay step. A hold kept for this event (P-3) shows the pay step first, ahead of the sold-out block and the `startsAt`-past rule (the guest's own hold may have taken the last seats); an id missing from the list, or `sale === null`, still shows `PublicNotFound`. The sold-out block's ลองอีกครั้ง refetches the events.
- **P-2 Buy request:** body from `CreateTicketHoldSchema`; `Idempotency-Key` = one uuid per submit, reused only when that submit is retried after a network error or timeout; Turnstile token from `TurnstileWidget`, reset after every refusal. Unit price = `earlyBirdPrice` while `earlyBirdUntil > now`, else `price` (same rule as `saleLine`); total = qty × unit price.
- **P-3 Hold kept across reload:** the 201 body is kept in `sessionStorage` `ticket-hold:<eventId>` (try / catch around each read / write; broken JSON = none). Dropped on slip 200, `HOLD_EXPIRED_SOLD_OUT`, slip `NOT_FOUND`, เริ่มใหม่, or when `expiresAt` is more than 24 h past. Name and phone are not stored. The timer counts from the stored `expiresAt` (a replayed 201 never restarts it — BRIEF-141 audit).
- **P-4 Refusal copy** (`_lib/ticket-refusal.ts`, the `refusal.ts` pattern): buy — `BOT_CHECK_FAILED` buy·3 text; `HOLD_LIMIT per_phone` title "เกินจำนวนที่ซื้อได้", body "เบอร์นี้ซื้อได้อีก {remaining} ใบ" (0 → "เบอร์นี้ซื้อครบแล้ว"); `per_order` buy·4b with `maxPerOrder` / `maxPerPhone` substituted (shown only on the API refusal — the client cap just disables `+`); `rate` / `RATE_LIMITED` title "ลองบ่อยเกินไป", body `waitText(retryAfterSeconds)`; `SOLD_OUT` buy·6 / buy·7 by `available`; after per_phone / SOLD_OUT the qty is set to the cap. Slip — `PE.expiredSold`, `PE.slipUsed`, mismatch as AC 8 with the venue contact; provider and receiver codes show the API message (receiver codes add the contact); fallbacks as AC 5 / AC 8. Check summary (AC 3): title "ยังซื้อไม่ได้ — แก้ {n} จุด", body joined by `joinPhrases` from ใส่ชื่อ · แก้เบอร์โทร · ติ๊กยินยอม · ติ๊กยืนยันว่าไม่ใช่บอท (a missing Turnstile token counts as a point, as on the request forms).
- **P-5 Slip:** board drop zone, sent on pick (no button): `resizeSlipImage(file)` → base64 → `VerifySlipSchema.parse({ image })` (its message inline) → send; drop zone disabled while in flight; on 200 navigate to that response's `eTicketToken` (BRIEF-142 audit). Request timeout = the existing `REQUEST_TIMEOUT_MS` (15 s; EasySlip times out at 10 s server-side, `easyslip-slip-verifier.ts:44`).
- **P-6 Copy from the boards:** consent "ยินยอมให้ร้านเก็บชื่อและเบอร์โทรเพื่อออกตั๋วและตรวจที่ประตู · ลบเบอร์โทร 30 วันหลังวันงาน" (new row, not `ConsentRow`); contact = "LINE" link to `lineOaUrl` and the phone as a `tel:` link formatted `081-234-0000`, each left out when null.
- **P-7 Not found:** `PublicNotFound` — title "ไม่พบหน้านี้", body "ลิงก์อาจไม่ถูกต้องหรืออีเวนต์นี้ไม่ได้เปิดขายแล้ว", link "ดูอีเวนต์ทั้งหมด" → `/events`, inside the public shell.
- **P-8 No "บันทึกรูป QR" button** — guests screenshot the QR; not built.
- **P-9 E-ticket:** event, buyer name and tickets from `GET /public/tickets/:token`; venue name from `usePublicVenue()`; QR = `QRCodeSVG` (`qrcode.react`, already a dependency) of `shortCode`; tickets in the API's order; N = `tickets.length`; header without phone. While the ticket request is pending: spinner. A failure other than 404: "โหลดไม่สำเร็จ" + ลองอีกครั้ง (as AC 13). 404: `PublicNotFound`.
- **P-10 Mock:** three handlers in `mocks/public-site.ts`; controls `holdRefusal` and `slipRefusal` (`{ code, data?, retryAfter? }`, persistent until cleared), `eventsFail`, `eventsDelayMs`, `slipDelayMs`; the hold handler keeps an idempotency map (same key → same hold); `getETicket` returns 200 for `'A'.repeat(43)`, 404 otherwise.

## 10. Dry Run
`Reviewed: subagent · standard · BR gaps 14 closed · 2026-12-14` (walk against `origin/main` 301241b).
| Step | Walk result | Closed by |
|---|---|---|
| 0 | `stubTurnstile` `:80`, `preset` `:104`, `track` `:61` exist; `setFixedTime` freezes `Date.now()` so timer cases cannot pass; no frontend `promptPayPayload`; no not-found page; a second click on a disabled button times out | §6 clock rule (`install` + `fastForward`); static `qrPayload` `mocks/customer.ts:180`; P-7; AC 7 is pick-to-send with a request count |
| 1 | `apiPost(..., {idempotencyKey, timeout})` `client.ts:204-213`; `ApiError.data` / `retryAfterSeconds`; handlers registered via `handlers.ts:752` | P-10 control shapes; P-5 timeout |
| 2 | `waitText` `refusal.ts:43`, `saleLine` `event-lines.ts:24` exist; rate copy, per_order numbers, receiver copy, slip fallback, contact format, countdown rounding not given | P-4, P-6, §6 unit list (ceil) |
| 3 | `TurnstileWidget`, `PromptPayQr`, `usePublicEvents/Venue`, `PrivacyDialog` exist; `ConsentRow` hard-codes reservation text (`ConsentRow.tsx:5`); board has no ส่งสลิป button; early bird, pending label, buy·2 Alert, badges, sold-out count, loading / error unassigned | P-1, P-2, P-5, P-6, P-8; AC 1, 3, 4, 13 |
| 4 | `PublicETicketSchema` has no venue / phone | P-9 (`usePublicVenue`) |
| 5 | `design.md` protected, no unlock; run proof only pointed at other briefs | §9 Guard unlock; §7 inline block |
Contract checked: routes, `HOLD_LIMIT {reason, remaining}` + `Retry-After` on `rate` (`ticket-errors.ts:20-28`), `SOLD_OUT {available}` (`:15`, only when qty > available), slip body raw base64 JPEG/PNG ≤ 1 MB (`payments.ts:100-128`). Checks A–E: gates exist; depends-on merged; boards present; run proof feasible with internet; Read list filled. `public-site.spec.ts` counts no set this brief changes (`PublicSiteControlsSchema` non-strict).

**Builder's choice**
| Item | Bound |
|---|---|
| Component split inside `(public)/events/[id]/tickets/**` | no new shared component outside it except `PublicNotFound` |
| Unit-test structure | `*.test.ts` beside the file |

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | Write `ticket-buy.spec.ts` → red → lock commit `test(BRIEF-146): acceptance (red)`, push | red output in handoff |
| 1 | API client + mock handlers + controls (+ tests) | unit green |
| 2 | `_lib`: refusal copy, countdown, hold storage, unit price (+ tests) | unit green |
| 3 | `PublicNotFound`, buy step, pay step | AC 1–8, 10 (buy), 11, 13 green |
| 4 | E-ticket page | AC 9–10 green |
| 5 | AC 12 viewports, gates, run proof, screenshots, `design.md` rows | all green |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork) — Blocked on events W2 |
| 1 | 2026-12-13 | DR-066 approved; BRIEF-141 / 142 audit notes carried in |
| 2 | 2026-12-14 | Full draft (Cowork) — BRIEF-150 merged: ACs, test plan, code map, P-1 … P-7 |
| 3 | 2026-12-14 | Dry Run (subagent, 14 gaps) closed: e2e clock, not-found block, pick-to-send slip, venue from venue API, refusal copy and fallbacks, hold drop rules, design.md unlock, inline run proof |
| 3 | 2026-12-14 | Ready — Field approved P-1 … P-10 and the design.md unlock in session; implementer KJ |
| 4 | 2026-12-14 | Brief check gaps (5): stored hold ahead of sold-out / started rules, e-ticket pending / failure, AC 3 summary body, two export-only files in the code map, compose command · Source: Field, session, 2026-12-14 |
