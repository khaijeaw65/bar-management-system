# Audit — BRIEF-107 The manager runs purchasing on the POS (slices ⑤ ⑥ ⑦) + MenuEditor CI flake chore

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 3 · **Audited S** `b030a27` · **Lock commit** `3557a0f` |
| **Flags** | none hard (owner-accepted oversize) — no flag checklist applies |
| **Recommendation** | PASS |

Read by ref from the main checkout (`git diff origin/main...origin/feat/BRIEF-107-purchasing-web`); handoff + 37 screenshots read from the worktree. Implementer in the handoff is Claude Code (kj), not the brief's named agy — independence holds either way (Cowork built nothing).

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `purchasing-orders.spec.ts` AC 1 ×3 (tab, redirect, staff "ไม่มีสิทธิ์") · `AC1-purchasing-denied.png` |
| A2 | pass | orders spec AC 2 ×4 · `AC2-suppliers-list.png` four rows per P-3 (เครดิต 30 / 7 วัน, เงินสด, "ไม่มี LINE") |
| A3 | pass | orders spec AC 3 ×6 (bodies, "กรุณากรอกชื่อผู้ขาย", PG3 inline, archive) · `AC3-supplier-drawer.png` (เครดิต default 30) |
| A4 | pass | orders spec AC 4 ×6 · `AC4-po-list.png` chips with counts incl. รับไม่ครบ, PO-0010 "รับแล้ว · ขาด", PO-0009 void tone |
| A5 | pass | orders spec `:353-368` prefill 1050.00 / 700.00 and the exact body · `AC5-po-editor.png`, `AC5-po-invalid.png` (มากกว่า 0 + Alert) |
| A6 | pass | orders spec AC 6 ×5 (PATCH body, both cancels, read-only PO-0010 / PO-0009) |
| A7 | pass | orders spec `:453-511` (clipboard text = message, unsend POST, rejecting `writeText` fallback, PG1 URL) · `AC7-send-sheet.png`, `AC7-sent-toast.png` |
| A8 | pass | receive spec `:120-143` body (`lineTotal "9480.00"`, `dueDate` today + 30, `photoKey null`) · `AC8-receive-default.png`, `AC8-receive-shortfall.png` (+฿120.00 จากราคาที่สั่ง, ขาด 2 ลัง), Toast in `AC8-receipts-after-receive.png` |
| A9 | pass | receive spec AC 9 ×7 incl. `:200-210` same `clientKey` · `AC9-receive-invalid.png`, `AC9-receive-saving.png` |
| A10 | pass | receive spec `:224-237` + fail case · `AC10-cash-photo-error.png` |
| A11 | pass | receive spec AC 11 ×5 · `AC11-cash-empty.png`, `AC11-cash-filled.png` (ปีกไก่ 3, น้ำแข็ง → ค่าใช้จ่าย, ฿480.00), `AC11-cash-invalid.png` |
| A12 | pass | receipts spec `:128-146` (page size 1, เลยกำหนด followed `cursor`), `:175-181` โหลดเพิ่ม · `AC12-receipts-all.png`, `-unpaid.png`, `-empty.png` |
| A13 | pass | receipts spec `:213-224` (`{ paidAt: "<yesterday>T12:00:00+07:00" }`) · `AC13-mark-paid.png` (DateField วันที่จ่าย, en-GB) |
| A14 | pass | receipts spec AC 14 ×2, link to ปรับยอดสต็อก `:266` · `AC14-cancel-confirm.png`, `-cancelled-row.png`, `-cancel-blocked.png` (API message verbatim) |
| A15 | pass | receipts spec AC 15 1024 + 390 · 8 size screenshots (see U2) |
| A16 | pass | commit `9d343c0`, 10 `userEvent.setup({ delay: null })`, before 1069 ms / after 902–1075 ms over 4 runs, exits 0 (handoff §12) |
| A17 | pass | handoff gates: unit 97 files / 471, e2e 169 / 169, lint + typecheck 0 |
| T1 | pass | every §6 row has a spec with outcome assertions (write-log bodies, URLs, texts) and failure cases. §6 row 12 says page size 3; the spec uses 1 (2 unpaid seeds cannot exercise the cursor at 3) — disclosed under *Brief check*, same control, the lock carries it |
| T2 | pass | lock `3557a0f` = first `acceptance (red)`; red = 61 assertion failures. Net `3557a0f..S` on locked files: `cashBuy()` exact match; 390 test `noHorizontalScroll` → `contentFits` (`main` only); `stock-loss.spec.ts:90, :339` tab lists + "จัดซื้อ" — all in `13fdbb9` with `Approved-by: Field (e2e-change)` and an *Owner approvals* row. The 390 change narrows a check AC 15 does not require at 390 (its Then is one-column / bottom sheet). No `.skip` / `.only` |
| P1 | pass | protected paths in the diff: the three purchasing specs + `stock-loss.spec.ts` (trailer above) · `docs/features/purchasing/design.md` (§4 row: status cells only — diff is exactly the three " · **status: built — BRIEF-107**" appends) |
| P2 | pass | web-only diff ↔ `e2e` `runproof` `ui`; no backend / contracts / schema file |
| P3 | pass | one file outside §4: `app/frontend/src/test/setup.ts` (+2, `resetPurchasing()` next to `resetInventory()`), disclosed with its P-14 reason |
| F | n/a | no flag checklist (no hard flag) |
| U1 | pass | Screen × State rows for PO list / editor / Send / Receive / Cash buy / Receipts / Suppliers: default, loading, empty, error, validation, pending, success, PG1 / PG3 / PG4 / cancel-blocked, denied — each has an AC 2–14 case; LINE OA, reorder and stats tiles deferred by §8 / P-12 |
| U2 | pass | all 37 opened. Match the boards and Pre-decided copy; cancelled badges use the DS void tokens (`ToneBadge.tsx:10`, board `PL` tone `void`). Notes: `AC8-receipts-after-receive.png` shows the list still loading under the Toast (the `?new=` highlight is proven by AC 12's case, `RP-step4-receipts-live.png`); `AC15-*-390.png` are full-page shots with the sticky footer drawn mid-page (capture artifact — see Outside #2); the shared top bar overflows at 390 (outside this brief, disclosed) |
| R1 | pass | no type cheats or silent catches in app code: `useSendPo.ts:65` catch is the P-6 fallback with a WHY comment; `?? ""` hits are nullable fields seeding text inputs (`po-form.ts:27,36`, `supplier-form.ts:19-24`), not invented values. FE-32 ≤ 3 `useState` everywhere; no app file > 150 lines except `_lib/receipt-form.ts` (160, a `.ts` logic module — FE-30 limits component and page files). Open Suggests from the pre-handoff review (FE-03, FE-06, FE-27) acknowledged |
| D1 | pass | `design.md` ⑤ ⑥ ⑦ status appended as §4 says; no invariant touched |
| D2 | pass | gates with exits, lock CI link, run proof raw output, Builder's choices inside §10 bounds, disclosures, the run-proof mismatch explained (Outside #1) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | T1 | §4 code map row `lib/api/purchasing.ts (new, + test)` · P-2 | Suggest | `app/frontend/src/lib/api/purchasing.ts:59-68` | `findPurchaseOrder` has no unit test; its multi-page and not-found paths are never exercised (mock page size stays above the seed) → a small test with two pages (found on page 2) and a miss (`null`) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | **`units_per_purchase` has two meanings (pre-existing, not caused by this brief).** Schema and the stock editor store *base units per purchase unit* (`docs/schema.sql:358`; stock `_lib/draft.ts:69, :119-123` converts typed containers → base). Purchasing X3 treats it as *containers* and multiplies by `container_size` again (`docs/features/purchasing/design.md:29`; backend `receipt-math.ts:61-69`, `po-message.ts:38-39`). Real data: Gin "1 ลัง = 12 ขวด" saved as `8400.000` → receive puts 5,880,000 ml on hand, average ฿0.0014, PO message "(8400 ขวด)" (handoff run proof). This brief follows X3 as written, so its screens repeat it with real data: `_lib/money.ts:32-36` (price prefill ×700), `_lib/receipt-copy.ts:19` ("Gin +8400 ขวด", `RP-receive-live.png`), PO editor "= สต็อก". Mock data uses the X3 meaning, so tests stay green. | as listed | fix now (recommended, before purchasing is used with real stock items) · accept. Suggested path: `/new-defect` + a DR — A: `units_per_purchase` = base units (matches the locked schema and the stock editor; change purchasing `receipt-math.ts`, `po-message.ts`, and this brief's `money.ts` / `receipt-copy.ts` / "=" label to divide by `container_size` for display) · B: = containers (change the stock editor, schema comment, and existing rows). A touches no data and keeps `schema.sql` true. |
| 2 | `risk` | At 390 the receive / cash-buy sticky footer (`ReceiptFooter.tsx:17`) holds a 3-line note + two buttons, about a fifth of the phone height; full-page screenshots cannot show whether the last fields scroll clear of it. | `_components/receipt/ReceiptFooter.tsx:17` | accept, or check on a phone at the next run proof |
| 3 | `taste` | Mark-paid line keeps the board's "(ใบรับแก้ได้เฉพาะวันที่จ่าย)" beyond P-11's wording — matches `Screen.dc.html:340`. | mark-paid dialog | — |

## Next
PASS — the work meets the brief. Outside #1 is a separate decision for Field (defect + DR); it does not block this merge, because main already receives stock this way through the BRIEF-098 API.

▶️ **Next → Claude Code** · standard · low — the implementer named in the handoff
```text
ship BRIEF-107
```
