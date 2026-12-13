# Audit — BRIEF-146 Guest buys tickets on the public page, pays and opens the e-ticket (ticketing slice T⑤)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the builder was Claude Code; assigned by the brief header) · **Date** 2026-12-14 |
| **Brief revision** | 4 · **Audited S** `63a22a8` · **Lock commit** `d809bb9` |
| **Flags** | none hard (web only, on merged API) · personal data typed by the guest |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main`): `git diff 7781653...63a22a8` (41 files; `7781653` = BRIEF-151's merge, the seed base). Screenshots opened in `.field-kit/proof/`.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | e2e "AC 1" · `AC1-buy-default.png`: date line, เหลือ 8 ใบ, ฿300.00 ต่อใบ, name / phone, stepper 1, "สูงสุด 6 ใบต่อครั้ง · 6 ใบต่อเบอร์ต่องาน", รวม ฿300.00, consent text of P-6 + privacy link, ไปชำระเงิน, hint (Turnstile stub draws nothing; the real widget is in `RP-buy-real-api.png`) |
| A2 | pass | e2e "AC 2" · `maxQty = min(maxPerOrder, available, cap)` (`useBuyTicket.ts:66`) · `AC2-buy-capped.png` |
| A3 | pass | e2e "AC 3" (0 hold requests) · `checkBuy` unit · `AC3-buy-invalid.png` |
| A4 | pass | e2e "AC 4" — body, uuid `idempotency-key` header (`ticket-buy.spec.ts:250`), timer after `fastForward(1000)` · key reused only after `NETWORK_ERROR` with the same name / phone / qty (`useBuyTicket.ts:28-45`) + unit `28e6cc5` · `AC4-pay-default.png`: "ชำระเงิน · 2 ใบ", QR, ฿600.00, "PromptPay · ยอดล็อก ห้ามแก้จำนวน", "ถือที่ เหลือ 14:59" |
| A5 | pass | e2e "AC 5" (10 cases) · `buyRefusal` / `seatCap` (`ticket-refusal.ts:48-101`); rate wait from `retryAfterSeconds` via `waitText`; per_phone 0 blocks until the phone changes (`useBuyTicket.ts:68,73`); Turnstile reset on every refusal (`:76-77`) · `AC5-buy-few.png` "ตั๋วเหลือ 3 ใบ" |
| A6 | pass | e2e "AC 6" (`pauseAt(expiresAt − 65 s)`, disclosed — same Then) · `countdown` ceil, near < 120 s (`countdown.ts:10-18`) · `AC6-pay-near.png` |
| A7 | pass | e2e "AC 7" — one slip request, body keys `["image"]`, JPEG base64, URL `/tickets/<token>`, storage cleared · `resizeSlipImage` → `TicketSlipSchema` (`useTicketSlip.ts:42-55`); drop input disabled while busy, busy kept after 200 until navigation (`:61`) · `AC7-pay-checking.png` |
| A8 | pass | e2e "AC 8" — every code incl. receiver codes with contact, `INTERNAL_ERROR` fallback, a dropped file, `NOT_FOUND` → form + storage empty, `HOLD_EXPIRED_SOLD_OUT` → no QR / no drop / contact (`useTicketSlip.ts:25-29`) · `AC8-pay-mismatch.png`: "ยอดในสลิปไม่ตรง — ติดต่อร้าน" / "ต้องโอน ฿600.00" / LINE · 081-234-0000 |
| A9 | pass | e2e "AC 9" · venue from `usePublicVenue` (P-9, `ETicketScreen.tsx:18`) · `AC9-ticket-used.png`: header "ตั๋วอิเล็กทรอนิกส์ · คุณบี", title, "ส. 12 ธ.ค. 2569 · 20:00 · THE LOFT BAR", board line, 2 cards, used card faded with "ใช้แล้ว 20:14" |
| A10 | pass | e2e "AC 10" (3 cases) · `PublicNotFound` P-7 copy · `ETicketScreen.tsx:23` (404) · `buyView` (`ticket-sale.ts:31-36`) |
| A11 | pass | e2e "AC 11" · `readHold` / `saveHold` / `dropHold` with try / catch, 24 h drop (`hold-storage.ts`); only the 201 body (no name / phone) is stored · `AC11-pay-reloaded.png` |
| A12 | pass | e2e "AC 12" (`scrollWidth ≤ clientWidth`) · `AC12-buy-390.png`, `AC12-pay-1280.png` (QR beside amount at `md`) |
| A13 | pass | e2e "AC 13" · `TicketScreen.tsx:34-37` · `AC13-*.png` |
| T1 | pass | every §6 row asserts copy, request counts and bodies; failure cases present for each refusal |
| T2 | pass | lock `d809bb9` = first `test(BRIEF-146): acceptance (red)`; red 27 / 27 on missing elements (handoff); `git diff d809bb9 63a22a8 -- app/frontend/e2e/ticket-buy.spec.ts` empty; no `.only` / `.skip` |
| P1 | pass | protected: brief (seed `c0a21fe`, Rev 4 edit OK'd — `04b169d` `Approved-by: Field (session)` + *Owner approvals* row) · `ticketing/design.md` (§9 unlock: T⑤ row, Code map rows — rows moved to `:118`, `:121`, `:160` after BRIEF-151, disclosed) · locked `public-site.spec.ts` not changed |
| P2 | pass | screens ↔ `ui`; runtime ↔ `runproof`; `guard` = design.md only |
| P3 | pass | outside the Rev 4 code map: `PublicFooter.tsx` (one privacy button per page — disclosed with reason) |
| F | n/a | no hard flag. Personal data: name / phone sent once in the hold body, never written to storage (`hold-storage.ts:3`) |
| U1 | pass | `ui.md` buy / pay / e-ticket rows: buy·1–9, ·12–17, J1·1–4 states each covered by an AC; PG2 out, PG3 = `PublicNotFound` |
| U2 | pass | screenshots above match the boards' structure and copy; §8 deviations as listed (no masked phone, mismatch shows amount to transfer, no "บันทึกรูป QR" button, เริ่มใหม่ link) |
| R1 | pass | no type cheats (`JSON.parse(raw) as unknown` widens, `hold-storage.ts:29`); storage catches log a warning (CORE no silent catch); `?? null` fallbacks removed (`3fff7c8`); `encodeURIComponent` on every path segment (`public.ts:44,49,53`); components within size limits |
| D1 | pass | `ticketing/design.md` T⑤ built + Code map rows |
| D2 | pass | gates (lint, typecheck, unit 876, e2e 49, bans), run proof on own stack (hold 201 at ฿500.00 early bird, slip 503 message, reload, 404), owner approvals, Builder's choices, disclosures, questions settled |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| — | | | | | none |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Frontend e2e not run in CI (`SKIP_E2E`, "TEMP until 2026-12-14"); Field accepted the local run (handoff *Gates*). Today is the variable's end date. | `ci.yml:80-84` | merge on the local run (accepted) · unset `SKIP_E2E` before the next merge |
| 2 | `risk` | Worktree in `.claude/worktrees/brief-146-3ec590`, not `.worktrees/BRIEF-146` (AGENTS hard rule 7). | handoff *Disclosures* | accept · amend the rule for this tool |
| 3 | `risk` | A slip that times out after the server issued tickets: the guest sends it again and BRIEF-142's re-token gives a new link — fine — but the first link (if ever seen) dies. Same as BRIEF-142 audit risk 1. | `useTicketSlip.ts:42-55` | accept |
| 4 | `taste` | Each e-ticket card adds "แสดง QR นี้ที่ประตู · สแกนไม่ได้ให้บอกรหัส 6 ตัว" — not on the board or in AC 9. | `TicketCard.tsx:43` | keep · drop |
| 5 | `taste` | Mock controls `eventsFail` (this brief) and `eventsDown` (BRIEF-150) do the same thing. | `mocks/public-site.ts` | — |
| 6 | `taste` | Pre-handoff Suggests left open: slip 429 shows the general fallback without the wait; early-bird end while the form is open shows the old total until the pay step (the server's amount is shown there); slip contact missing if the venue has not loaded. | handoff *Pre-handoff review* | — |
