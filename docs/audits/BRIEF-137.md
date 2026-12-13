# Audit — BRIEF-137 Checkout takes a booking's paid deposit off the bill; refund of the rest; guest sent to the cashier (events W7)

| | |
|---|---|
| **Auditor** | Cowork (Claude app — separate tool from the builder's Claude Code; assigned by the brief header) · **Date** 2026-12-13 |
| **Brief revision** | 4 · **Audited S** `3b4f879` · **Lock commit** `f88009e` |
| **Flags** | none hard (web on the built E⑦ API) — no flag checklist applies · owner-accepted oversize (two surfaces) |
| **Recommendation** | **PASS** |

Read from the main checkout (on `main`) by ref: `git diff origin/main...3b4f879`, `git show 3b4f879:<path>`; the handoff, proof screenshots and this report by path in the worktree. Branch base: `47cf661` + merge of `e51d46f`; `origin/main` is now `0657a6e` — `git diff --name-only e51d46f origin/main` shares no file with the brief's diff (finance P&L web, mobile).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `checkout-deposit.spec.ts` "AC 1: no deposit → today's summary" — five rows, no หักมัดจำ, method cards, [สร้าง QR]; `AC1-checkout-no-deposit.png` |
| A2 | pass | "AC 2: deposit rows…" — line `getByText("มัดจำหักจากบิลนี้", exact)`, rows, accent class on ชำระเพิ่ม, label, no refund panel; `AC2-checkout-deposit-600.png` shows −฿600.00 / ฿640.00 / ชำระส่วนที่เหลือด้วย |
| A3 | pass | "AC 3: QR for the rest, resume on reopen, manual confirm" — body `toEqual` with `reservationPaymentId`, key header, ฿640.00 visible and ฿600.00 count 0, Escape → 0 dialogs → reopen → ฿640.00 QR, manual confirm → "ชำระแล้ว ฿640.00", drawer "ชำระครบแล้ว"; unit `CheckoutModal.test.tsx:328` (part 2 shown, visit re-read); `AC3-checkout-qr-640.png` (PromptPay QR ฿640.00), `AC3-checkout-paid-640.png`, `AC3-drawer-settled.png` |
| A4 | pass | "AC 4: cash against the rest" — 600 → disabled, 700 → "เงินทอน ฿60.00", cash body, dialog closed, drawer settled; `AC4-cash-short.png`, `AC4-cash-change-60.png` (เงินสด selected, 700, เงินทอน ฿60.00) |
| A5 | pass | "AC 5: deposit ฿1,360.00 → refund panel" — line, rows, accent on คืนลูกค้า, no method cards, panel heading, โอนคืน checked / คืนเงินสด not, note field, hint, both buttons; `AC5-refund-panel.png` matches board `CO.refund` |
| A6 | pass | "AC 6: empty note is refused inline…" — inline error with `creates() === 0`, then the exact refund body, Toast by name, 0 dialogs, drawer settled, `creates() === 1`; `AC6-refund-note-required.png`, `AC6-toast-refund-120.png` (Toast "ปิดบิลแล้ว · คืนลูกค้า ฿120.00", drawer คงเหลือ ฿0.00) |
| A7 | pass | "AC 7: deposit equal to the bill" — rows, no cards / panel, body without `refund`, Toast; `AC7-deposit-equals-bill.png` (ชำระเพิ่ม ฿0.00, [ปิดบิล (หักมัดจำ)]), `AC7-toast-deposit-taken.png` |
| A8 | pass | "AC 8: stale deposit → Alert…" — Alert title + description, ชำระแล้ว ฿600.00, คงเหลือ ฿640.00, หักมัดจำ count 0, still choose; `AC8-deposit-already-applied.png` |
| A9 | pass | "AC 9: bill changed…" — Alert, คืนลูกค้า ฿100.00, panel ฿100.00, คืนเงินสด checked and note kept, second body amount "100.00", Idempotency-Key differs, Toast; `AC9-bill-changed-100.png` (ยอดรวม ฿1,260.00) |
| A10 | pass | "AC 10: DEPOSIT_NEEDS_CASHIER…" — scoped to `main`: alert, failure line count 0, both buttons count 0, [เรียกพนักงานมาชำระ] opens the sheet; unit `PayScreen.test.tsx` P-8 case; `AC10-guest-needs-cashier.png`, `AC10-guest-call-staff-sheet.png` |
| A11 | pass | "AC 11: refund checkout fits 390 / 1024 px" — dialog `boundingBox` within the viewport, `scrollWidth <= clientWidth` on the dialog, button `toBeInViewport()` (Rev 4); `AC11-refund-390-top.png` (dialog fills 390, refund panel and buttons visible), `AC11-refund-1024-top.png` |
| T1 | pass | every §6 row has a test asserting the outcome (bodies with `toEqual`, request counts, row values, Toast / Alert by name); no shared-set counts |
| T2 | pass | first `test(BRIEF-137): acceptance (red)` in `git log origin/main..3b4f879` is `f88009e`; `git diff f88009e 3b4f879 -- app/frontend/e2e app/frontend/playwright.config.ts` empty; no `.only` / `.skip` / `fixme`; red log in the handoff (10 assertion failures + AC 10 TypeError, the red §6 allows); CI green on S (run 49111061677). The lock commit was rebuilt (`f2f667a` → `f88009e`, same content) on Field's in-session OK — disclosed |
| P1 | pass | protected paths in the diff: `docs/features/events-reservations/design.md` — §9 unlock, the three edits exactly as written (`design.md:15, 149`, W7 cell); `docs/briefs/BRIEF-137-…` — the execute seed (`d8bbd71`); `docs/handoffs/BRIEF-137.md` — handoff. No e2e, rule, config, schema or contract file |
| P2 | pass | triage matches the diff: web only, POS checkout + guest pay page, no backend / contract change |
| P3 | pass | outside the code map, each disclosed with a reason: `CheckoutModal.tsx` (`Modal.Body` scroll fix + controller prop), `CheckoutModal.test.tsx` (P-3 unit case), `PayScreen.test.tsx` (P-8 unit case) |
| F | n/a | no hard flag on the brief |
| U1 | pass | `ui.md` row *Checkout*: co·1 (AC 2), co·2 success refund (AC 6), co·3 `DEPOSIT_ALREADY_APPLIED` (AC 8), co·4 1024 (AC 11), pos390·7 (AC 11); Action table *Checkout with deposit* failure `DEPOSIT_ALREADY_APPLIED` 409 (AC 8). Board items left out are the ones §2 *Out* names |
| U2 | pass | every screenshot listed in *AC check* opened (20 of 26; the remaining 6 are byte-identical pairs — `AC3-qr-resumed` = `AC3-qr-640`, `AC11-*-button` = `*-top` — or live shots of the same states); each shows its AC's result and follows `Screen.dc.html` `CO` copy and the P-items. Live: `live-checkout-refund-filled.png`, `live-checkout-closed.png` (Toast "ปิดบิลแล้ว · คืนลูกค้า ฿100.00", C1 คงเหลือ ฿0.00) |
| R1 | pass | bans gate pass; no `as any` / `@ts-ignore` / silent catch; `PermissionsGuard` n/a (web); mock control `JSON.parse(…) as CheckoutControl` follows `mocks/reservations.ts:250`; two size notes as Suggests |
| D1 | pass | `design.md` synced per §9; no INVARIANTS row touched (I-2 is server-side, unchanged) |
| D2 | pass | handoff complete: gates with exits, lock and red output, run proof raw output (deposit `applied`, `payment_refund` 100.00 cash) and teardown, Builder's choices each inside a P-item, disclosures (branch rebuild, `Modal.Body`, callers affected), questions |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | FE-30 (size) | Suggest | `app/frontend/src/app/pos/tables/_components/checkout/useCheckout.ts` (261 lines) | The hook now holds the refund key rule and the deposit wiring beside today's flow → move `runCreate` / `editRefund` / the fault mapping into a small `useCheckoutCreate` (or `deposit-submit.ts`) when the next brief touches checkout |
| 2 | R1 | FE-30 (size) | Suggest | `app/frontend/src/mocks/handlers.ts` (1,007 lines) | The payment handlers and their bill helpers (`billOf`, `lockBill`, `releaseBill`, `payBill`, `depositParts`, `moveAttempt`) → a `mocks/payments.ts` module, as `checkout-deposit.ts` already is (same note as BRIEF-136 #1 for `mocks/reservations.ts`) |

`Suggest` never blocks PASS.

## Outside the checklist
| # | Kind | Note |
|---|---|---|
| 1 | risk | **Process — a planner edit to a seeded brief.** Rev 4 was written uncommitted into the worktree after the seed; the builder committed it as `b90e823` without `Approved-by: Field (session)`, `check-lock.sh` refused it, and the branch had to be rebuilt and force-pushed. Owner decides: add to `workflow.md` / the new-brief skill that a revision after the seed is committed by the builder with `Approved-by: Field (session)` (or the planner writes it only in the main checkout before the seed). Candidate for `/lesson`. |
| 2 | taste | The drawer keeps an enabled [ชำระเงิน] when คงเหลือ is ฿0.00 (`AC6-toast-refund-120.png`, `live-checkout-closed.png`) — today's behaviour (`BillFooter.tsx:41-44`), a press answers `NOTHING_TO_PAY` and closes; not this brief. |
| 3 | risk | Brief §2 lists the refund `VALIDATION_ERROR` with "each reloads the bill", while P-6 gives it only a danger Alert; the build follows P-6 (Builder's choices). The client blocks a blank note first, so this answer needs a server-side refusal the UI cannot produce today — accepted as built unless the owner wants a reload there too. |
| 4 | risk | DEFECT-023 (POS top bar 522 px at 390) is still untracked in the main checkout and unfixed; AC 11 measures the dialog because of it. A small brief (defect option A) would let 390 checks measure the page again. |

## Recommendation
**PASS.** Every AC is proven by a locked test with outcome assertions and a screenshot that shows its result; the lock is intact; the protected edits are the §9 unlock; the run proof shows the deposit applied and the refund row on a real stack. Two Suggests on file size, none blocking.
