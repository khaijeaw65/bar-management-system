# Audit — BRIEF-074 Staff app: take order ① — pick seat, menu, item sheet, cart (M6a)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — did not build or fix this brief; assigned by the brief header "Auditor Cowork") · **Date** 2026-12-12 |
| **Brief revision** | 4 · **Audited S** `f602c42` · **Lock commit** `71896ba` |
| **Flags** | new pattern (route-scoped cart reducer) — hard flags 0 → no flag checklist applies |
| **Recommendation** | CHANGES REQUIRED — #1 and #2 first need a Field decision (see Next) |

Read from the main checkout against `feat/BRIEF-074-mobile-order-menu-cart` (base = merge-base with `origin/main`, `382bf3d`); screenshots opened from `.worktrees/BRIEF-074/.field-kit/proof/BRIEF-074/`. CI / gate exits not re-run (G2).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `OrderFab.test.tsx` "shows "+ ออเดอร์" and opens the seat sheet" · `AC1-queue-fab-dark/light.png`: queue, FAB "+ ออเดอร์" bottom-right above the tab bar |
| A2 | pass | `SeatSheet.test.tsx` (5 cases: groups by sortOrder, seated → `/order/{id}?seat=T3`, free "ให้ POS เปิด" + no push, skeleton, error + ลองอีกครั้ง) · `AC2-seat-sheet-dark/light.png`: เคาน์เตอร์ / โต๊ะ, seated tiles "มีแขก", free tiles "ให้ POS เปิด", seat-sheet·3 notice |
| A3 | pass | `order-menu.test.tsx` AC-3 cases (fixtures deliberately out of order, `mocks/menu.ts:15-18`) · `AC3-menu-dark/light.png` header "สั่งออเดอร์ — T1", "เริ่มต้น ฿260.00" · `AC3-menu-no-result-dark.png` "ไม่พบเมนูที่ค้นหา" |
| A4 | pass | `order-menu.test.tsx` "chips and search filter with no extra request" (spy call counts unchanged) · `AC4-menu-chip-cocktail-dark.png` |
| A5 | pass | `order-menu.test.tsx` AC-5 case (labels + no sheet, control row opens it) · `MenuRow.tsx:37` `opacity-50` · `AC3-menu-dark.png`: "ยังไม่เปิดขาย" and "หมด" rows muted |
| A6 | pass (tests) | `item-draft.test.ts` (preselect, required error + `toNewCartLine` null, 3rd topping disabled + max note, total ×2 in satang) · device shots: see #4 |
| A7 | pass (tests) | `cart.test.ts` (merge incl. reordered option ids, different note = own line, newest first, stepper / ✕ totals, bar label) · device shots: see #4 |
| A8 | fail → #3 | `menu-fixtures.test.ts` covers the schema part; no `EXPO_PUBLIC_USE_MOCKS=1` run of FAB → seat → menu → cart is recorded (run proof used `EXPO_PUBLIC_USE_MOCKS=0`) |
| A9 | pass (test) | `cart-store.test.tsx` (A kept across unmount, B empty) · `AC9-cart-kept-after-leaving-visit-dark.png` shows T1's cart kept; "other seat empty" not shown → #4 |
| T1 | pass | every §6 row has its file and asserts the outcome; failure cases present (error + retry for seats and menu, no-result, required error, max) |
| T2 | fail → #2 | lock = first `test(BRIEF-074): acceptance (red)` = `71896ba` (7 files = §6 list) · net `git diff 71896ba f602c42` on the 7 locked files: empty · runner config: `jest.setup.js` +1 line (`cc8c971`, `Approved-by: Field (e2e-change)` + Owner approvals row) · no `.skip/.only/xit` · **red output was `Cannot find module` / TS2307, not an assertion** (handoff *Acceptance lock*), accepted by Metee, not Field |
| P1 | pass | `docs/briefs/BRIEF-074…md` (`5174312`, trailer + row) · `docs/decisions/DR-050…md` (`6fd8be9`, trailer + row; `check-decisions.sh` accepts `(session)`) · `app/mobile/package.json` = app-level manifest, Approved DR-050 · `jest.setup.js` (above) · `orders-actions/-live.test.tsx` are BRIEF-059 executor tests (added in `c0321b0`, not Cowork-seeded) → not under the Rev 23 lock rule |
| P2 | pass | `e2e` `ui` `runproof` on ↔ runtime code + screens, no schema / contract change |
| P3 | fail → #7 | not in the code map, a code-map folder, a test path or the handoff's *Files outside the code map*: `src/hooks/useOrderEntry.ts`, `src/hooks/useOrderMenu.ts`, `app/mobile/package.json`, `pnpm-lock.yaml`, `app/mobile/jest.setup.js` |
| F | n/a | no hard flag on the brief |
| U1 | fail → #1 | CD-14 §3 rows for the brief's screens: seat sheet default / loading / error / locked ✓ · menu default / loading / error / no result / added Toast ✓ · item sheet default / validation ✓ · cart default ✓ · **item sheet "keyboard open" (rule §9: sheet rises above the keyboard, หมายเหตุ stays visible) ✗** — `OPEN-keyboard-covers-notes-input-dark.png`, `OPEN-keyboard-covers-name-input-dark.png` (disclosed as open bug) |
| U2 | fail → #4, #6 | opened all 31 AC / DR-050 / OPEN screenshots and the Field-approval image. AC1–AC5 match the boards (dark + light). Gaps: AC6 max-toppings state, AC7 merge, AC9 empty second seat not shown; DR-050 snap-back files duplicated |
| R1 | fail → #8 | CORE-01/02/03/04/05/07: no hit (`?? ''` in `cart.ts:43` is a merge key, mirrors web `cart.ts:80`) · mobile.md: route 53 lines, components ≤ 123, `useState` ≤ 2, API only via `lib/api`, no hard-coded colours · **CORE-06**: packed JSX lines |
| D1 | n/a | brief asks no `design.md` / living-doc update; no `INVARIANTS.md` row touched |
| D2 | fail → #5, #6 | gates with exits ✓ · Builder's choices inside bounds ✓ · disclosures thorough ✓ · run proof misses §7 "equals the POS price" · AC7 row says "merge ×2" but the device add was one add of qty 2 (`AC6-item-sheet-simple-dark.png` stepper = 2) · keyboard fix needs a locked-rule change but no DR was raised (Field Guard) → #1 |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | U1 · D2 | CD-14 §3 "keyboard open" row + §9 ("item sheet rises above the keyboard (หมายเหตุ field stays visible)") · brief §2 item sheet · CLAUDE.md Field Guard (bypassing a locked rule → DR) | Must fix | `components/order-entry/ItemSheet.tsx:53,76` · `NamePicker.tsx:48` | Keyboard covers หมายเหตุ and the new-name input (2 attempts failed; the likely fix needs DR-050's "no direct gorhom import" lock lifted; no DR raised) → a DR is raised and Field decides (allow `BottomSheetTextInput` / another fix, or explicitly defer this state to a named brief); then the fields stay visible above the keyboard on device with a screenshot, or the deferral is recorded. Whichever of the kept attempts has no effect is removed. |
| 2 | T2 | workflow §3.3 step 2 ("fails red on an assertion") · audit.md T2 · handoff template *Acceptance lock* | Must fix | handoff *Acceptance lock* | Red output = import errors, accepted by Metee in session → Field's explicit decision on this deviation recorded as an *Owner approvals* row (or assertion-red evidence for the locked files). Lock is not rewritten. |
| 3 | A8 | brief §3 AC8 ("`EXPO_PUBLIC_USE_MOCKS=1` runs FAB → seat → menu → cart with fixtures") | Must fix | handoff *Run proof* / *AC check* AC8 | No mocks-mode run recorded → app run with `EXPO_PUBLIC_USE_MOCKS=1` through FAB → seat → menu → cart, recorded with screenshots in the handoff. |
| 4 | U2 | audit.md U2 · brief §7 ("one result screenshot per screen AC") · AC6, AC7, AC9 | Must fix | `.field-kit/proof/BRIEF-074/` · handoff *AC check* | AC6: no shot of the max state (3rd topping disabled + "เลือกได้สูงสุด 2 …"; the dev item's add-on group is max 1) · AC7: no shot of a merged line from two identical adds or of a different-note separate line; the row's "merge ×2" describes one qty-2 add · AC9: no shot of the second seat starting empty → shots that show each of these results (the mocks run of #3 has the fixtures for AC6 max), and the AC7 text corrected. |
| 5 | D2 | brief §7 Run proof ("cart total equals the POS price for the same lines") | Must fix | handoff *Run proof* | Not compared → the same lines priced in the POS (or its order total) compared with the app's cart total, result recorded. |
| 6 | D2 · U2 | DR-050 Decision condition (sheets "opening, snapping and drag-dismissing" on device) | Must fix | `DR050-item-sheet-snapped-back-dark.png` = `DR050-item-sheet-open-dark.png`; `DR050-cart-sheet-snapped-back-dark.png` = `AC7-cart-remove-line-dark.png` (identical md5) | Snap-back for the item and cart sheets is shown by copies of other captures → a separate capture (or short screen recording) after each partial drag, and the handoff names it. |
| 7 | P3 | brief §4 Code map · handoff *Files outside the code map* | Must fix | handoff *Disclosures* | 5 files unlisted → `src/hooks/useOrderEntry.ts`, `src/hooks/useOrderMenu.ts`, `app/mobile/package.json`, `pnpm-lock.yaml`, `app/mobile/jest.setup.js` listed with a reason. |
| 8 | R1 | CORE-06 · mobile.md Hard Limits (JSX ≤ 40 lines per component) | Must fix | `ItemSheet.tsx:50` (161 chars), `:53` (241), `:76` (262); also `CartSheet.tsx:24`, `CartLineRow.tsx:26`, `NamePicker.tsx:48`, `OptionGroup.tsx:62`, `MenuRow.tsx:17` | Many props packed on one line (longest line in pre-existing `app/mobile/src` non-test files: 135 chars); `ItemForm`'s JSX is 18 lines as written and ≈ 44 laid out one prop per line like the rest of the app → long lines laid out like the existing code; `ItemForm` split (e.g. the sticky footer) so each component's JSX stays ≤ 40 lines. |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O1 | `risk` | `--surface-bar` is the tokens-v2 value at 90 % opacity, made for a blurred bar; with no blur (§8 "solid") the row behind shows through the bar text ("ถั่วทอดสมุนไพร" over "ตะกร้า 2 รายการ", `AC7-menu-cart-bar-toast-dark.png`, `AC3-menu-light.png`) | `global.css:19,71` · `CartBar.tsx:16` | fix now · accept · add to `docs/rules/audit.md` |
| O2 | `risk` | Seat sheet body has no scroll; a bar with more seats than fit cannot reach the lower tiles (AC2 shot ends at T4–T6 on the sheet edge) | `SeatSheet.tsx:113-117` | fix now · accept · add |
| O3 | `risk` | `/order/[visitId]` is outside AuthGate's `(tabs)` check, so a signed-out deep link reaches the screen (pre-existing gate design, noted in the Dry Run) | `AuthGate.tsx:18` | fix now (075?) · accept · add |
| O4 | `risk` | DR-050's Decision was written by the executor from Metee's relay, and its condition says "real device" while the run proof used the emulator on Field's chat OK (`field-approval-runproof-emu.png`) — Field confirms the DR text or amends the condition | `docs/decisions/DR-050…md` | confirm · amend |
| O5 | `taste` | The global gear button draws over the top edge of the 92 % sheets; the add Toast covers the header back button while shown; "เพิ่มลงตะกร้า · ฿380.00" wraps to 2 lines (disclosed) | screenshots AC6 / AC7 | — |
| O6 | `taste` | `--font-sans-semibold` / `--font-sans-bold` added beyond §8's two tokens (fixes Thai clipping; disclosed) | `global.css:122-123` | — |
| O7 | `risk` | Other screens still use `font-bold font-sans` and may clip the same way (handoff *Out-of-scope defects*, not logged) | e.g. `OrderCard.tsx` | `/new-defect` · accept |

Note: `origin/main` moved 15 commits past the branch base (BRIEF-104/105/106); none touch `app/mobile` — the ship merge picks them up.

## FIX
- #1 [U1] After Field's decision on a new DR: หมายเหตุ and the new-name input stay visible above the keyboard in the item sheet on device (screenshot), or the deferral to a named brief is recorded; ineffective keyboard attempts removed.
- #2 [T2] Field's decision on the import-error red output is recorded as an *Owner approvals* row (or assertion-red evidence is added).
- #3 [A8] An `EXPO_PUBLIC_USE_MOCKS=1` run through FAB → seat → menu → cart is recorded with screenshots.
- #4 [U2] Screenshots show the AC6 max state, an AC7 merged line from two identical adds plus a different-note line, and an AC9 second seat starting empty; the AC7 row text matches what was done.
- #5 [D2] The run proof records the cart total compared with the POS price for the same lines.
- #6 [D2] Item- and cart-sheet snap-back are separate captures (or a recording), named in the handoff.
- #7 [P3] The 5 unlisted files are under *Files outside the code map* with reasons.
- #8 [R1] Long JSX lines laid out like the existing code; `ItemForm` split so no component returns more than 40 lines of JSX.

## Next
Field first: (a) the DR for #1 (lift DR-050's import lock for the item-sheet inputs, or defer the keyboard state), (b) accept or reject the import-error red output (#2).

▶️ **Next → Claude Code (methee's executor)** · model Opus · effort high — fix round 1 from the `## FIX` list once Field has decided (a) and (b):
```
fix BRIEF-074 — audit round 1
```

## Re-audit — 2026-12-12 · c9d79e6 · round 2
Auditor: Cowork (separate tool)
Scope: the fixed findings #1–#8 + the fix commits' diff `f602c42..c9d79e6` only (`docs/rules/audit.md` §4). Fix commits: `3ca8ade` (#8) · `05b6595` (#3–#7) · `dbf03fe` (DR-050 Amendment 1) · `6616b26`, `99d765a` (#1) · `9a80b05`, `9252730`, `c9d79e6` (handoff, lesson).

**Recommendation: PASS** — 0 open `Must fix`.

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | U1 · D2 | fixed | Field decision recorded: DR-050 Amendment 1 (`dbf03fe`, `Approved-by: Field (session)`, *Owner approvals* row). `@gorhom/bottom-sheet` imported only in `src/components/ui/sheet-inputs.tsx:1-2` (grep over `app/mobile/src`). `ItemSheet.tsx:71,92` + `NamePicker.tsx:47` use `SheetScrollView` / `SheetTextInput`; `ItemSheet.tsx:61-63` scrolls to the end when the keyboard opens; `:124` `keyboardBlurBehavior="restore"`. Ineffective attempts removed (`useBottomSheetAwareHandlers`, `keyboardBehavior`, `android_keyboardInputMode`: 0 hits). Reproduced first (`OPEN-keyboard-covers-notes-input-dark.png`), then opened `U1-notes-keyboard-dark/light.png` (หมายเหตุ "less sweet" above the keyboard, footer visible), `U1-name-keyboard-dark/light.png` ("Mint" + ตกลง above the keyboard), `U1-restored-keyboard-dark/light.png` (sheet back at 92 %) — meets CD-14 §9 and the Amendment's condition. |
| 2 | T2 | fixed | *Owner approvals* row: Field accepted import-error red for this brief (2026-12-12); lesson L-004 logged in `docs/lessons.md` for the kit. Lock `71896ba` untouched; net diff on the 7 locked files still empty. |
| 3 | A8 | fixed | `EXPO_PUBLIC_USE_MOCKS=1` run recorded; opened `A8-mock-queue-fab-dark.png` (queue + FAB), `A8-mock-seat-sheet-dark.png` (C1 free, C2 / T3 / T5 seated, T6 free), `A8-mock-menu-dark.png` (เนโกรนี "หมด", มาร์การิต้า โปร "ยังไม่เปิดขาย", ค่าเปิดขวด "ค่าบริการ", โอลด์แฟชั่น "เริ่มต้น ฿280.00"), `A8-mock-item-sheet-dark.png`, cart below. |
| 4 | U2 | fixed | `AC6-item-sheet-max-toppings-mock-dark.png`: เชอร์รี่ + เปลือกส้ม checked, อบควัน disabled, "เลือกได้สูงสุด 2 — เอาออกก่อนเพื่อเลือกอันอื่น", qty 2 → ฿620.00 · `AC7-merged-two-adds-bar-mock-dark.png`: Toast "เพิ่ม ช้างดราฟต์ ×1 แล้ว", badge 2, bar "ตะกร้า 4 รายการ · ฿860.00" · `AC7-cart-merged-plus-note-line-mock-dark.png`: "no ice" line qty 1 ฿120 + merged line qty 2 ฿240 + โอลด์แฟชั่น ฿620, รวม ฿980.00 · `AC9-second-seat-empty-mock-dark.png` (C2, no cart bar) → `AC9-first-seat-kept-mock-dark.png` (T3 "ตะกร้า 5 รายการ · ฿980.00"). AC7 row text now matches. |
| 5 | D2 | fixed | `D2-pos-price-check.txt`: dev-DB catalog prices for the same lines = 620.00 = device bar ฿620.00. Compared against the data POS reads, not the POS screen (disclosed: web needs a LINE sign-in) — accepted as meeting §7. |
| 6 | D2 · U2 | fixed | New distinct stills `DR050-cart-sheet-mid-drag-r1-dark.png` → `DR050-cart-sheet-snapped-back-r1-dark.png` (sheet back at 92 %). `DR050-item-sheet-snap-r1.mp4` frames: 92 % → dragged down (footer off-screen) → back at 92 % with footer at 6.46 s. Item `open-r1` / `snapped-back-r1` are byte-identical, and the handoff says so; the recording carries the proof. |
| 7 | P3 | fixed | Handoff *Files outside the code map* lists the 5 files with reasons, plus the new `src/components/ui/sheet-inputs.tsx`. |
| 8 | R1 | fixed | `3ca8ade`: layout-only diff (`git diff -w` shows no logic change in `cart-store.tsx`, `menu-list.ts`, `mocks/menu.ts`, `[visitId].tsx`, `SeatSheet.tsx`, `MenuList.tsx`); `ItemFooter`, `NameChip`, `NewNameInput` extracted; `ItemForm` JSX now 37 lines (`ItemSheet.tsx:70-106`); longest line in the brief's source files 141 chars (`CartBar.tsx:20`). New `NamePicker.test.tsx` asserts outcomes (trimmed name selected, blank adds nothing). |

Fix-commit diff, other rows: P1 — protected paths in `f602c42..c9d79e6`: `docs/decisions/DR-050…md` (trailer + row); `docs/lessons.md` and the handoff are not protected · T2 — no change to locked files or runner config · R1 — no CORE-01…07 hit in `sheet-inputs.tsx`, `ItemSheet.tsx`, `NamePicker.tsx`.

### Outside the checklist — round 2 (never blocks)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O8 | `risk` | `SheetTextInput` copies HeroUI's internal class names (`input__input input__input--variant-primary`) to look like `Input`; a HeroUI upgrade can change them without a type error | `components/ui/sheet-inputs.tsx:25` | fix now · accept · add to `docs/rules/audit.md` |
| O9 | `taste` | `DR050-cart-sheet-snap-r1.mp4` ends while the sheet is still dragged down (last frame 5.36 s); the cart snap-back is shown by the separate still, not the recording | proof folder | — |
| O10 | `risk` | DR-050 Amendment 1 and the T2 acceptance were again recorded by the executor from Metee's relay, and both conditions say "device" while proof is on the emulator — same as O4 | `DR-050…md` Amendment 1 · handoff *Owner approvals* | confirm · amend |
| O11 | `taste` | Handoff notes 2 jest suites timed out once under host load (pass with `--maxWorkers=2` and alone) — watch CI on H | handoff *Fix round 2* | — |

Round-1 notes O1–O7 still wait for Field (fix now · accept · add); none blocks PASS.

### Next
▶️ **Next → Claude Code (methee's executor)** · model Opus · effort medium — commit this report unchanged with the final handoff as H, push, open the PR:
```
ship BRIEF-074
```

## Re-audit — 2026-12-12 · 9aa68974 · round 3 (compact, merge before ship)
Auditor: Cowork (separate tool)
Scope: `c9d79e6..9aa68974` only — merge commit `d6a9b6af` (`origin/main` `8d60034c` into the branch, workflow §3.4) and handoff commit `9aa68974`. Code that passed round 2 is not re-opened.

**Recommendation: PASS** — 0 open `Must fix`.

| Check | Result | Evidence |
|---|---|---|
| Merge brings nothing into the brief's diff | pass | `git diff 382bf3d c9d79e6` and `git diff 8d60034c d6a9b6af` (both excluding `docs/lessons.md`) are byte-identical; `8d60034c` is an ancestor of `9aa68974` |
| Main touched no brief file | pass | `git diff --stat 382bf3d 8d60034c -- app/mobile`: empty. Contracts on main: purchasing / reservations / stock / errors schemas + one `index.ts` export; `menu.ts`, `visits.ts`, `orders.ts`, `common.ts` unchanged, so the fixtures and the cart line shape are unaffected |
| Conflict resolution (`docs/lessons.md`) | pass | main's L-004 (BRIEF-104) kept unchanged; this brief's row added as L-005 with the same text as the round-2 L-004; handoff fix round 2 now points to L-005 |
| T2 lock | pass | net `git diff 71896ba 9aa68974` on the 7 locked files: empty; runner config still only the approved `jest.setup.js` +1 line (`cc8c971`) |
| P1 | pass | protected paths added by the merge (`docs/rules/**`, `scripts/field-kit/**`, …) come from `main` itself and are not in the brief's diff against main (identity above) |
| D2 handoff | pass | *Fix round 3* records the merge, the renumbering, and gates re-run after the merge (lint 0 · typecheck 0 · test 28 / 129 · export:check 0); the uncommitted worktree copy fills `<new S>` = `9aa68974` |

Outside the checklist: none new. O1–O11 still wait for Field; none blocks.

### Next
▶️ **Next → Claude Code (methee's executor)** · model Opus · effort medium — continue the ship: commit this report unchanged with the final handoff as H, push, open the PR:
```
ship BRIEF-074
```
