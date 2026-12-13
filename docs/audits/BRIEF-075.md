# Audit — BRIEF-075 Staff app: take order ② — send the order, retry safely, sold-out / closed / no-permission (M6b)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — did not build or fix this brief; assigned by the brief header "Auditor Cowork") · **Date** 2026-12-13 |
| **Brief revision** | 5 · **Audited S** `ea0597a9` · **Lock commit** `77656807` |
| **Flags** | concurrency/tx (idempotent send) → TX-1…TX-6 · new pattern (safe send) — no checklist in `audit.md` §3 |
| **Recommendation** | CHANGES REQUIRED |

Read from the main checkout against `feat/BRIEF-075-mobile-order-send` (base = merge-base with `origin/main`, `84dcf6c`; local `main` is 76 commits behind `origin/main`, so `origin/main` was used). Screenshots opened from the **main checkout's** `.field-kit/proof/BRIEF-075/` (29 files, none duplicated; the worktree has no `.field-kit/proof/`). Compared with the CD-14 rev 5 snapshot `docs/design/source/CD-14/project/Cart.dc.html` and `docs/design/assets/CD-14/cart.png`. CI / gate exits not re-run (G2).

## Rows

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `order-send.test.tsx` "AC-1: one POST…" (one call, body parses, UUID key, `dismissTo('/(tabs)/orders')`, filter request `pending`, Toast "ส่งออเดอร์ T3 แล้ว · 3 รายการ", cart bar gone, queue + visit tickets invalidated) · `own-order-toast.test.tsx` `it.each` own / other / null · `AC1-sent-orders-tab-new-filter-real-dark.png` (ใหม่ selected, #0001 T1 on top) · `…-toast-mock-dark/light.png` (Toast + `#0045 · ฿…`) |
| A2 | pass | `usePlaceOrder.test.tsx` (3 sends in one tick → 1 call; stepper ignored; "กำลังส่ง…") · `AC2-pending-sending-label-mock-dark.png` (label, both buttons and steppers off) |
| A3 | pass | `order-send.test.tsx` AC-3 (same key on retry, total unchanged after + / ✕) and AC-4 (new key after removal) · `cart-send.test.ts` · run proof steps 2–3 · `AC3-airplane-mode-cart6-locked-real-dark.png` |
| A4 | pass | `order-send.test.tsx` AC-4 ×2 (2 void lines + "มีรายการที่หมดแล้ว 2 รายการ"; cart·9 body) · run proof step 4 · `AC4-sold-out-one-void-line-cart5-real-dark.png`, `AC4-promo-ended-void-line-cart9-mock-dark.png` — copy right; layout see #3 |
| A5 | pass | `order-send.test.tsx` AC-5 ×2 (cart·7 + back → cart empty, orders tab; cart·11, 2 lines kept, `getMyPermissions` +1, send disabled) · `AC5-*` shots |
| A6 | pass | `ItemSheet-charge.test.tsx` (title "คิดกับใคร?", FieldError, add disabled → enabled, chip "ค่าบริการ", `orderedByName: 'เอ'`) · `order-menu.test.tsx` U1 case · `AC6-*` shots |
| A7 | pass | `order-leave.test.tsx` ×2 (back: `router.back`, no dialog, same 2 lines on reopen; discard: อยู่ต่อ keeps, confirm → empty + orders tab) · `AC7-discard-dialog-mock-dark.png`, `AC7-back-keeps-cart-mock-dark.png` |
| A8 | fail → #1 | §7 step 1 "POS orders board shows it within ~2 s" not run (handoff *Status* / *Run proof* row 1: checked staff queue + `order_record`, web POS not opened, no timing) — yet handoff *Status* = Implemented |
| A9 | pass | `OrderFabGate.test.tsx` ×4 (with / without / loading / error) · `AC9-queue-fab-hidden-without-orders-create-mock-dark.png` (no FAB), `AC9-queue-fab-shown-*` |
| A10 | pass | `order-send.test.tsx` AC-10 (message shown, no retry, `+` changes total to ฿640.00, send enabled) · `AC10-*` shots |
| T1 | pass | every §6 row has a test in the named file; assertions are on rendered copy, disabled state, cart contents, request body / key; call counts only where the AC is a count at the mocked API port (AC 2, AC 5 "refetched once") |
| T2 | pass | lock `77656807` = first `test(BRIEF-075): acceptance (red)` in `origin/main..S`; red output in handoff = assertions (`Received: undefined`, Toast length 1, missing `testID`) + import errors accepted by C4; `git diff 77656807 S -- <9 locked files>` empty; no `.skip` / `.only` / `x(it|describe)` added; post-lock `jest.setup.js` change (`170cf596`, runner config) adds one `require` — weakens nothing, trailer + *Owner approvals* row |
| P1 | pass | protected paths in diff: `docs/briefs/BRIEF-075…md` (`7783abb2`, `Approved-by: Field (session)` + row) · `order-menu.test.tsx` (§9 U1, `77656807` `Approved-by: Field (e2e-change)` + row; diff = U1 exactly) · `jest.setup.js` pre-lock `507dcb42` (§9 Pre-decided) and post-lock `170cf596` (`Approved-by: Field (e2e-change)` + row). No root config, no package change |
| P2 | pass | runtime code ↔ `runproof` · screen files ↔ `ui` · §9 unlocks ↔ `guard` · no schema / contracts / backend in diff |
| P3 | fail → #2 | `app/mobile/src/hooks/useMyPermissions.ts` (new `useCanCreateOrders`) is not in §4 Code map and not under handoff *Files outside the code map* (only mentioned under *Callers affected*) |
| F: TX-1 | pass | three layers: ref guard `usePlaceOrder.ts:62-63` · store `sending` blocks `canSend` across remounts `cart.ts:65-68` · server `Idempotency-Key` always sent `lib/api/orders.ts:11-14` |
| F: TX-2 | pass | client read-then-write is synchronous in one JS tick (`inFlight` set before any await, `usePlaceOrder.ts:62-67`); no server code changed |
| F: TX-3 | n/a | no database code in the diff |
| F: TX-4 | n/a | no database transaction in the diff |
| F: TX-5 | pass | ambiguous failures keep key + lock edits (`send-failure.ts:19-22`, `cart.ts:60-63`); test AC-3 same key; run proof step 2 replay → same order id, 1 row; step 3 airplane → one new order |
| F: TX-6 | pass | handoff *Callers affected*: `useMyPermissions`, `useQueueFilter`, `MenuRow`/`ToneChip`, `QtyStepper` — suites named and re-run green |
| U1 | pass | `ui.md` / CD-14 §3 cart rows this brief owns: validation ·2, pending ·3, success ·4, failures ·5 ·6 ·7 ·9 ·11, disconnected (shared ·6) — all implemented. ·8 / ·10 are 074's cart layout (n/a). Action table: Send order (all failure branches), Charge item, Discard cart — implemented |
| U2 | fail → #3, #4 | 29 shots opened, each shows its named AC result (described per row above). Against the approved board: cart·6 / cart·7 action placement differs (#3); cart·5 / cart·9 void line differs (#4) |
| R1 | fail → #5 | CORE-01/03/04/05/07: no hit · CORE-02: `mocks/orders.ts:39,66` (Suggest #6) · mobile.md: route 82 lines, components ≤ 120, `useState` ≤ 3, API only via `lib/api` — **JSX in `[visitId].tsx` is 43 lines** (#5) · no known violation touched |
| D1 | n/a | brief asks for no `design.md` / living-doc change (`ui.md` C2 already updated at planning); no `INVARIANTS.md` in repo |
| D2 | fail → #1, #3 | gates with exits ✓, Builder's choices ✓, disclosures ✓ — but *Status* "Implemented" with a required run-proof step not run (#1), and the "Alert copy" Builder's choice is outside the brief's Builder's-choice bounds (#3) |

## Findings

| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A8 · D2 | brief §3 AC8 · §7 step 1 ("POS orders board shows it within ~2 s") · CLAUDE.md hard rule 3 (not run is never pass) | Must fix | handoff *Status*, *Run proof* row 1 | Order checked on the staff queue and in the DB, POS board not opened, latency not measured; status still Implemented → web POS orders board open during a phone send, the order seen there with the time from tap to appearance recorded (screenshot), or *Status* `BLOCKED` with the reason. |
| 2 | P3 | brief §4 Code map · handoff *Files outside the code map* | Must fix | handoff *Disclosures* | `src/hooks/useMyPermissions.ts` edited but not listed → listed with its reason (`useCanCreateOrders`, `refetchOnMount: false` for the FAB gate). |
| 3 | U2 · D2 | CD-14 rev 5 cart·6 / cart·7 (`Cart.dc.html:118` footer button, `:235` `sendLabel: 'ลองส่งอีกครั้ง'`) · brief §10 *Builder's choice* bounds · CLAUDE.md DR-057 (change to an approved design → Field) | Must fix | `components/order-entry/SendAlert.tsx:19-29` · `CartFooter.tsx:23-27` · handoff *Builder's choices* "Alert copy" | Board: cart·6 footer primary reads "ลองส่งอีกครั้ง"; cart·7 footer shows secondary "กลับไปคิวออเดอร์" in place of send; the Alert has no buttons. Built: the action is a button inside the Alert, footer keeps "ส่งออเดอร์" (enabled in cart·6, disabled in cart·7) → footer follows the board (cart·6 label "ลองส่งอีกครั้ง", cart·7 "กลับไปคิวออเดอร์"), **or** Field approves the current placement and that approval is recorded (*Owner approvals* row). |
| 4 | U2 | CD-14 rev 5 cart·5 / cart·9 (`Cart.dc.html:70-83`: void-tinted line, struck-through price, danger "ลบออก" with trash icon, no stepper) · CD-14 §6 string "ลบออก" | Must fix | `components/order-entry/CartLineRow.tsx:27,38-56` | Void line is a normal row with a void chip, a disabled stepper and ✕ → void line laid out as on the board (void tint, line-through price, "ลบออก" danger button, no stepper), **or** Field approves the current layout and it is recorded. |
| 5 | R1 | mobile.md Hard Limits (JSX ≤ 40 lines per component) · same rule as BRIEF-074 audit #8 | Must fix | `app/order/[visitId].tsx:38-80` | `OrderMenuScreen` returns 43 lines of JSX (29 on `main`) → split (e.g. the two sheets + discard dialog into one child component) so it returns ≤ 40. |
| 6 | R1 | CORE-02 (invented fallbacks) | Suggest | `mocks/orders.ts:39` (`?? ''`), `:66` (`?? 'T3'`) | Dev-only and the first is unreachable (`items` is `min(1)`), but both invent a value → throw when the first item / seat is missing. |
| 7 | D2 | DR-057 (run-proof method is Metee's call, recorded `Approved-by: Metee (session)`) | Suggest | handoff *Run proof* rows 2, 4 | Step 4 sold-out set by SQL instead of the POS, step 2 replay via ngrok inspector instead of curl → note both as Metee's run-proof-method decisions. |
| 8 | U2 | brief §3 AC7 | Suggest | handoff *AC check* AC7 | No shot of the confirm result (T3 cart empty after "ทิ้งตะกร้า") — test covers it; a shot would complete the AC. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O1 | `risk` | Adding an item while the cart is locked (pending / ambiguous failure) closes the item sheet and drops the item with no feedback; the menu stays tappable (builder's own open note). | `useOrderEntry.ts:33` · `app/order/[visitId].tsx:50-53` | fix now · accept · add to `audit.md` |
| O2 | `risk` | 403 re-enable: `forbiddenAt` is hook state, so after leaving and reopening the menu it is 0 and cached permissions that still list `orders:create` (e.g. the 403-triggered refetch failed) clear cart·11 without a newer fetch. Server still answers 403, so no wrong order. | `usePlaceOrder.ts:37,54-58` | fix now · accept · add to `audit.md` |
| O3 | `taste` | HeroUI `Alert` renders on a neutral dark surface without the board's tinted background and ⓘ icon; send button has no send icon. | `SendAlert.tsx:15` · `CartFooter.tsx:23` | — |
| O4 | `taste` | Proof screenshots saved in the main checkout, not the worktree the skill reads. | `.field-kit/proof/BRIEF-075/` | — |

## FIX
- #1 [A8 · D2] §7 step 1 shown on the web POS orders board with the tap-to-appear time recorded (or *Status* BLOCKED with the reason).
- #2 [P3] `src/hooks/useMyPermissions.ts` listed under *Files outside the code map* with its reason.
- #3 [U2 · D2] cart·6 / cart·7 actions in the footer as on the CD-14 board — or Field's approval of the current placement recorded in *Owner approvals*.
- #4 [U2] Void line laid out as CD-14 cart·5 / cart·9 (tint, struck price, "ลบออก", no stepper) — or Field's approval recorded.
- #5 [R1] `OrderMenuScreen` JSX ≤ 40 lines.

## Next
▶️ **Next → Claude Code (executor, brief worktree)** · model Opus 5.5 · effort high — hard flag concurrency/tx; #3 / #4 need Field's word first if Metee wants to keep the current layout instead of matching the board.
```
fix BRIEF-075 — audit round 1
```

## Re-audit — 2026-12-13 · `0ec08735` · round 1
Auditor: Cowork (separate tool — did not build or fix this brief)
Scope: the fixed findings + the fix commits' diff only (`docs/rules/audit.md` §4) — `93429f45`, `7a6e680b` (merge of `origin/main` `691c752c`), `e0ab6836`, handoff `0ec08735`. New screenshots opened from the main checkout's `.field-kit/proof/BRIEF-075/`.

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | A8 · D2 | fixed | Handoff *Run proof* row 1: web POS `/pos/orders` open during a phone send, `MutationObserver` timestamp → **1.63 s** tap → "#0004" on the board; *Status* no longer carries the limit. `AC1-pos-board-new-4-real.jpg` (column ใหม่ 4: #0001–#0003 T1), `AC1-pos-board-0004-T1-real.jpg` (#0004 · T1 · 1× ช้างดราฟต์ · 16:48), `AC1-phone-after-timed-send-real-dark.png` (phone queue on ใหม่, #0004 T1 at the bottom). |
| 2 | P3 | fixed | `src/hooks/useMyPermissions.ts` listed with its reason under *Files outside the code map*; `VoidLineRow`, `CartPanel` (new in the fix) listed too. |
| 3 | U2 · D2 | fixed | cart·6: `CartFooter.tsx` mode `retry` → primary "ลองส่งอีกครั้ง" (same `place.send`, same key); `SendAlert.tsx` has no buttons. cart·7: mode `closed` → only secondary lg "กลับไปคิวออเดอร์" (`cart-back-to-queue`), no send / discard — matches `Cart.dc.html:118`. Reproduce-then-pass: `CartSheet-board.test.tsx` cart·6 / cart·7 cases (red on the old components per handoff, green now). Shots `AC3-fix1-cart6-footer-retry-mock-dark.png`, `AC5-fix1-cart7-footer-back-only-mock-dark.png` show exactly that. "Alert copy" Builder's choice withdrawn. |
| 4 | U2 | fixed | `VoidLineRow.tsx`: void tint + border, "{qty}× name · variant" + "หมด" / "หมดเวลาโปร" chip, void message, struck faint price, danger "ลบออก", no stepper; keeps `cart-line-*` / `cart-remove-*` / `ลบ {name}` so locked tests still find it. `CartSheet-board.test.tsx` cart·5 case. Shot `AC4-fix1-cart5-void-card-mock-dark.png` (Jameson void card, ฿180.00 struck, "ลบออก"; live ช้าง line keeps its stepper). Trash icon not added (disclosed). |
| 5 | R1 | fixed | `OrderMenuScreen` JSX `[visitId].tsx:34-61` = 28 lines; route 62 lines, `useState` 2; `CartPanel` 48 lines (JSX 25), `useState` 1. |
| — | T2 | pass | Net `git diff 77656807 0ec08735 -- <locked files>` = one line, `order-send.test.tsx:175` `getByTestId('cart-send')…toBeDisabled()` → `queryByTestId('cart-send')…toBeNull()` — still asserts no send in cart·7 (absent ⊇ disabled), `e0ab6836` `Approved-by: Field (e2e-change)` + *Owner approvals* row. No `.skip` / `.only`. |
| — | merge `7a6e680b` | pass (code) | add/add conflicts kept both sides: `lib/api/orders.ts` (`getOrder` + `placeOrder`, 15 s timeout, key header intact), `mocks/orders.ts` (`fetchMockOrder` + `placeMockOrder`); `useStaffRealtime.ts:88-93` still marks the card and skips the Toast for the own `createdBy.staffId`. Gates after the merge: lint / typecheck / test (53 suites, 262) / export:check / bans — 0 (handoff). |
| R1-1 | P1 | **fail** | `7a6e680b` changes the protected `docs/briefs/BRIEF-075-mobile-order-send.md` (took main's version, re-appended the seed row) under `Approved-by: Metee (session)`, but the handoff has no *Owner approvals* row for it. Net content vs `main` = only the seed row already approved in `7783abb`, and the edit is inside DR-064's boundary — only the row is missing. |

### Findings (round 1 re-audit)
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| R1-1 | P1 | CLAUDE.md DR-064 (each Metee decision "plus an *Owner approvals* row") · `agent-boundaries.md` (protected-path edits need trailer + row) · same as BRIEF-074 audit R5-1 | Must fix | `docs/handoffs/BRIEF-075.md` *Owner approvals* | No row for `7a6e680b` → a row: `Approved-by: Metee (session)` · `7a6e680b` · brief: main's version taken in the merge, branch seed row re-appended; `lib/api/orders.ts` + `mocks/orders.ts` add/add kept both sides · 2026-12-13 |

Open from round 1, not in the FIX list (unchanged, never block): Suggest #6, #7, #8 · O1–O4.

### Outside the checklist (new, seen in round-1 code — `audit.md` §4)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O5 | `risk` | Cart total includes void lines (cart·5 shot: ฿300.00 with a struck ฿180.00 void line). The CD-14 board sums live lines only (cart·9 board ฿380.00 excludes the ฿390.00 void line). Builder found it too. | `lib/order/cart.ts:157-161` (`cartSummary`) | fix now · accept · add to `audit.md` |
| O6 | `risk` | cart·7 (visit closed) lines stay editable (stepper / ✕ active); the board sets `locked` for cart·7. Harmless now that the footer offers only "กลับไปคิวออเดอร์". Builder found it too. | `lib/order/cart.ts:61-63` (`editsLocked`) | fix now · accept · add to `audit.md` |

**Recommendation: CHANGES REQUIRED** — 1 `Must fix` (R1-1, a missing *Owner approvals* row); every round-1 finding is fixed and proven.

### FIX
- #R1-1 [P1] *Owner approvals* row for `7a6e680b` (`Approved-by: Metee (session)`, merge: brief took main's version + seed row; add/add in `lib/api/orders.ts`, `mocks/orders.ts` kept both sides).

### Next
▶️ **Next → Claude Code (executor, brief worktree)** · model Opus 5.5 · effort standard — a handoff-only fix (one row); decide O5 / O6 (fix now · accept) at the same time.
```
fix BRIEF-075 — audit round 2
```

## Re-audit — 2026-12-13 · `16b7b2b8` · round 2
Auditor: Cowork (separate tool — did not build or fix this brief)
Scope: R1-1 + the owner's "fix now" on O5 / O6 + the fix commits' diff (`0bcf1331`, handoff `16b7b2b8`). Shots opened: `AC4-fix2-cart5-total-live-lines-only-mock-dark.png` (live Jameson ฿180.00 + void ช้าง card, struck ฿120.00 → รวม ฿180.00, send off), `AC5-fix2-cart7-lines-locked-after-taps-mock-dark.png` (cart·7, stepper and ✕ dimmed, 1 line ฿120.00, footer "กลับไปคิวออเดอร์" only).

| # | Row | Result | Evidence |
|---|---|---|---|
| R1-1 | P1 | fixed | *Owner approvals* row for `7a6e680b` (`Approved-by: Metee (session)`, brief = main's version + seed row, add/add kept both sides, inside DR-064). |
| O5 | U2 (owner: fix now) | fixed | `cart.ts:157-164` `cartSummary` sums lines with `unavailable === null`; `cart-board.test.ts` O5 ×2 (red before per handoff: 420.00 vs 240.00). Matches the board total. |
| O6 | U2 (owner: fix now) | fixed | `cart.ts:61-63` `editsLocked` true for `closed`; `cart-board.test.ts` O6 (rejected 4xx still edits). |
| R2-1 | U1 | **fail** | New in `0bcf1331`: `cartSummary.count` now skips void lines, and `CartBar.tsx:17` hides the bar when `count === 0`. A cart whose lines are **all** void (e.g. a one-item order that sold out) has count 0 → after the waiter closes the cart sheet the bar is gone and the cart (`[visitId].tsx:39`, the only `onOpen`) cannot be reopened to remove the void line; the store still holds it and the `unavailable` failure. |

### Findings (round 2 re-audit)
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| R2-1 | U1 | CD-14 §4 action table, Send order → Recovery "remove void lines" · CD-14 §3 Cart *empty* "bar hidden when empty" (a cart holding void lines is not empty) · brief §2 failure table ("send disabled until every void line is removed") | Must fix | `components/order-entry/CartBar.tsx:17` · `lib/order/cart.ts:158-164` | All-void cart hides the cart bar, so the void lines can no longer be reached → the bar stays visible while the visit's cart holds any line (void included); the live-only total / count stay as they are. A test shows the bar (and the cart opening from it) with an all-void cart. |

Open, not in the FIX list (never block): Suggest #6, #7, #8 · O1–O4.

**Recommendation: CHANGES REQUIRED** — 1 `Must fix` (R2-1, a regression from the O5 fix); R1-1, O5, O6 done.

### FIX
- #R2-1 [U1] The cart bar stays reachable while the cart holds any line, void lines included; a test proves it for an all-void cart.

### Next
▶️ **Next → Claude Code (executor, brief worktree)** · model Opus 5.5 · effort standard — one visibility condition + one test.
```
fix BRIEF-075 — audit round 3
```

## Re-audit — 2026-12-13 · `da1bc7a1` · round 3
Auditor: Cowork (separate tool — did not build or fix this brief)
Scope: R2-1 + the fix commits' diff (`cfc7ce1e`, handoff `da1bc7a1`).

| # | Row | Result | Evidence |
|---|---|---|---|
| R2-1 | U1 | fixed | `CartBar.tsx:18` hides only when `!hasLines \|\| hidden`; route passes `hasLines={cart.lines.length > 0}` (`[visitId].tsx:41`); live-only total / count (O5) unchanged. Reproduce-then-pass: `CartSheet-board.test.tsx` "R2-1: an all-void cart keeps the cart bar…" (two void lines → `cart-bar` present, "ตะกร้า 0 รายการ · ฿0.00", "ลบออก" ×2; red before per handoff: no `cart-bar`). Shots: `AC4-fix3-all-void-cart-bar-stays-mock-dark.png` (sheet closed, bar "ตะกร้า 0 รายการ · ฿0.00" + "ดูตะกร้า"), `AC4-fix3-all-void-cart-reopens-mock-dark.png` (cart reopened on the void ช้างดราฟต์ card, รวม ฿0.00, send off, "ลบออก"). |
| — | R1 | pass | fix diff: no CORE-01…07 hit; route JSX 29 lines, `CartBar` 30 lines; one new non-locked test; no locked file touched. |
| — | D2 | pass | handoff *Fix round 3*: gates lint / typecheck / test (54 suites, 266) / export:check / bans — 0. |

Open, not in any FIX list (never block): Suggest #6, #7, #8 · O1–O4.

**Recommendation: PASS** — 0 open `Must fix`; every finding of rounds 1–2 fixed with proof.

### Next
▶️ **Next → Claude Code (executor, brief worktree)** · model Opus 5.5 · effort standard — commit this report with the ship step.
```
ship BRIEF-075
```
