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

## Re-audit — 2026-12-12 · 22bc1ee9 · round 4 (brief Rev 5 §9 B6)
Auditor: Cowork (separate tool)
Scope: `9aa68974..22bc1ee9` — the brief Rev 5 commit `66502b54`, fix commits `a9dc1109`, `7df807d0`, `2d019749`, DR-054 (`fd6d3166`, `7581df5f`) and the handoff commits. The ship commit `6f51aafd` (round 1–3 report, unchanged) sits inside this range; S..H integrity was broken by the new code, hence this round. Code that passed rounds 1–3 is not re-opened. Screenshots read from the main checkout's `.field-kit/proof/BRIEF-074/` (where the B6 shots are), mtimes 12:42–15:00.

**Recommendation: PASS** — 0 open `Must fix`, 2 `Suggest`.

| B6 item | Result | Evidence |
|---|---|---|
| Rev 5 / P1 | pass | brief diff = B6 block + Rev 5 + changelog row; `66502b54` carries `Approved-by: Field (session)` (own paragraph above `Co-Authored-By`; grep-based checks read it) + *Owner approvals* row. DR-054 created Pending in `fd6d3166`, Decision written in `7581df5f` with `Approved-by: Field (session)` + row. `docs/BACKLOG.md` is not protected and is named in B6 O8 |
| O1 | pass | `CartBar.tsx:21` `bg-surface-bar` → `bg-bg-app` (`--bg-app` #1C1610 / #F6EFE2 = `--surface-bar`'s colour at 100 %); `--surface-bar` unchanged. `B6-O1-cart-bar-opaque-dark/light.png` (font scale 1.8): ค่าเปิดขวด row cut cleanly at the bar, nothing shows through |
| O2 | pass | `SeatSheet.tsx:117-135` body in `SheetScrollView` (added to `ui/sheet-inputs.tsx:16`, DR-050 Amendment 1), fixed 92 % snap after the first version did not scroll (reproduced, 2 attempts, disclosed). `B6-O2-seat-sheet-9-seats-top/scrolled-dark/light.png`: C1 / C2 / C4 at top, scrolled to T7–T9. `B6-O2-seat-sheet-5-seats-*`: T3 tap path kept; sheet now always 92 % tall (empty space under 5 seats — disclosed for Field) |
| O3 | pass | `AuthGate.tsx:17-20` `needsSession = segments[0] !== undefined && segments[0] !== 'login'`. New non-locked `auth-gate-deep-link.test.tsx` asserts `replace('/login')` for `order/[visitId]` and `ticket/[ticketId]` and no redirect on `login` (red on the old gate per handoff). `B6-O3-signed-out-deep-link-login-dark/light.png`: login screen |
| O5(a) | closed by DR-054 A | gear = Expo dev-client tools button (native, debug only). `B6-O5a-seat-sheet-no-gear-*`, `B6-O5a-item-sheet-no-gear-*`: no gear with the tools button off |
| O5(b) | pass | `_layout.tsx:20,43` toast `insets.top = 104` with WHY comment (first try 56 reproduced as still covering: `OPEN-B6-O5b-toast-covers-header-dark.png`). `B6-O5b-toast-below-header-dark/light.png`: back button + "สั่งออเดอร์ — T3" visible, Toast below. Applies to every Toast (disclosed) |
| O5(c) | pass | `ItemSheet.tsx:45-53` stepper `md` (44 dp ≥ touch target), label `text-sm`, `numberOfLines={1}` + `adjustsFontSizeToFit`; copy unchanged. `B6-O5c-add-one-line-dark/light.png`: "เพิ่มลงตะกร้า · ฿780.00" on one line at 360 dp |
| O7 | pass | `font-bold` / `font-semibold` + `font-sans` → `font-sans-bold` / `font-sans-semibold` in the 4 named files only (`more.tsx`, `orders.tsx`, `LoginView.tsx`, `OrderCard.tsx`). `B6-O7-login-dark`, `-more-light`, `-orders-dark/light.png`: labels whole |
| O8 | pass | WHY comment `sheet-inputs.tsx:18-23` names heroui-native 1.0.10 `input.styles.js`; `docs/BACKLOG.md` line added |
| O4 · O6 · O9 · O10 · O11 | closed | *Owner approvals* rows: Field accepted / confirmed (2026-12-12) |
| T2 lock | pass | net `git diff 71896ba 22bc1ee9` on the 7 locked files: empty; runner config unchanged since `cc8c971` |
| P3 | pass | every touched file is in the code map, named in B6, a test path, or the brief's own docs |
| R1 | pass | no CORE-01…07 hit in the fix diff; mobile.md limits hold (`SeatSheet` / `ItemSheet` JSX < 40 lines, no hard-coded colours) |

### Findings — round 4
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| S1 | D2 | handoff template (header) | Suggest | `docs/handoffs/BRIEF-074.md:5` | "Brief revision 4" → 5 |
| S2 | D2 | handoff *Owner approvals* | Suggest | `docs/handoffs/BRIEF-074.md:40-43` | Commit column "this commit" → the SHA that carries each approval (`66502b54` for Rev 5 / O4·O10 / O6·O9·O11, `7581df5f` for DR-054) |

### Outside the checklist — round 4 (never blocks)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O12 | `risk` | The O3 gate now also covers the LINE sign-in return URL (`barapp://auth`, `session.ts:181`), which has no route; a LINE sign-in on a device after this change was not run (O3 proof used a restart, signed out). One real sign-in before merge would settle it | `AuthGate.tsx:19` | run it now · accept |
| O13 | `taste` | Seat sheet is now always 92 % tall (empty space with few seats); add-button label is `text-sm` and may shrink further on long totals (Android has no minimum scale); `md` stepper vs CD-14 §7 "stepper lg" — all within B6 "layout only", disclosed | `SeatSheet.tsx:122` · `ItemSheet.tsx:45-50` | — |
| O14 | `taste` | Two captures are used twice: `B6-O3-…-login-light.png` = `B6-O7-login-light.png`, `B6-O5a-item-sheet-no-gear-*` = `B6-O5c-add-one-line-*` (identical md5). Each shows both claimed states, so no gap — the handoff could say so | proof folder | — |
| O15 | `risk` | Found by the executor, not in B6: `TicketActionButton.tsx:28`, `QueueFilterChips.tsx:53` still synthetic bold; `SeatTile` state text overflows at font scale 1.8 | — | `/new-defect` · accept |

### Next
▶️ **Next → Claude Code (methee's executor)** · model Opus · effort medium — ship again (new H on top of `22bc1ee9`, this report unchanged); S1 / S2 may ride in the ship handoff:
```
ship BRIEF-074
```

## Re-audit — 2026-12-12 · 9e188251 · round 5 (merge of main, DR-056)
Auditor: Cowork (separate tool)
Scope: `22bc1ee9..9e188251` — DR-056 (`f06b950f`, `b2af803e`), the brief Decisions row (`a7266fe4`), merge `2ffb962e` (`origin/main` `c62eddd8`, incl. BRIEF-062) and handoff `9e188251`. Checked as the brief's diff against main (`git diff c62eddd8 2ffb962e`) versus round 4's (`git diff 8d60034c 22bc1ee9`). Screenshots `R5-merge-*` from the main checkout's proof folder.

**Recommendation: CHANGES REQUIRED** — 1 `Must fix` (a missing *Owner approvals* row); everything else in the merge checks out.

| Check | Result | Evidence |
|---|---|---|
| Brief diff vs main, before → after | pass | only differences: `components/table/SeatTile.tsx` (now 062's, not in the brief diff) → `components/order-entry/SeatPickTile.tsx` (byte-identical to the old tile apart from its name and doc comment), `lib/api/tables.ts` (062's), `mocks/tables.ts` (+2 exports), `order/TicketStatusChip.tsx:32` (+1 token), `DR-056` added. `SeatSheet.tsx:109` now `useTables(isOpen)` (062's `['tables','list']` key, still off while closed) |
| DR-056 | pass | Pending in `f06b950f`, Decision A in `b2af803e` with `Approved-by: Field (session)` + row; brief code map updated as its Locks say |
| DR-057 use | pass | DR-057 is Approved A (`71a740ba`, on `origin/docs/decision-delegation`). The 2 `Approved-by: Metee (session)` rows (062 fixture exports = "test fixtures"; `TicketStatusChip:32` font token = keeps B6 O7 inside the brief's scope) are in Metee's column; the locked-test change went to Field as DR-057 requires |
| T2 lock | pass | net `git diff 71896ba 9e188251` on the 7 locked files: only `SeatSheet.test.tsx`, 2 assertions re-pointed to 062's fixture (expected seat list; free tile C1 → C3), same `toEqual` strictness, nothing skipped. `Approved-by: Field (e2e-change)` on `2ffb962e` + row quoting Field's LINE OK |
| P1 | **fail → #R5-1** | `a7266fe4` edits `docs/briefs/BRIEF-074…md` (Decisions row, Open-questions title, changelog) with `Approved-by: Field (session)`, but the handoff *Owner approvals* table has no row for `a7266fe4` |
| R1 | pass | no CORE-01…07 hit in `SeatPickTile.tsx`, the `SeatSheet` change, `mocks/tables.ts`, `TicketStatusChip.tsx` |
| Device | pass | `R5-merge-seatsheet-dark/light.png`: `SeatPickTile` grid on 062's fixture, C3 / T5 "ให้ POS เปิด"; `R5-merge-order-T3-dark.png`: "สั่งออเดอร์ — T3"; `R5-merge-tables-tab-dark.png`: 062's own tile on the tab; `R5-merge-orders-fab-*`: FAB + tables tab in the bar |
| D2 | pass with Suggest | S1 / S2 from round 4 fixed (revision 5, real SHAs). Gates after the merge: lint 0 · typecheck 0 · jest 33 / 170 · export:check 0 |

### Findings — round 5
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| R5-1 | P1 | `agent-boundaries.md` *Field-approved edits* (every trailer has an *Owner approvals* row) | Must fix | `docs/handoffs/BRIEF-074.md` *Owner approvals* | no row for `a7266fe4` → a row: `Approved-by: Field (session)` · `a7266fe4` · brief Decisions row (in-design deviations → Metee, DR-057), Open-questions title, changelog row · 2026-12-12 |
| R5-2 | D2 | handoff *Builder's choices* | Suggest | `docs/handoffs/BRIEF-074.md:60` | query key `["tables"]` → `["tables","list"]` (062's `TABLES_KEY`, used since `2ffb962e`) |

### Outside the checklist — round 5 (never blocks)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O16 | `risk` | B6 O5(b)'s Toast offset is app-wide (`TOAST_TOP = 104`), so after the merge it also moves BRIEF-062's persistent call Toast: it now covers the seat sheet's title and locked-seat notice, the tables tab's top row (T1 / T2 — the calling table), and the queue's filter chips (`R5-merge-*.png`). The handoff puts the placement on CD-08, but the 104 dp offset comes from 074 | `app/_layout.tsx:20,43` | fix now (offset only on the order screen, or per-toast placement) · accept |
| O17 | `risk` | `origin/main` moved to `11ef0789` and now has its own `DR-056-stock-claim-per-ingredient.md` (BRIEF-114). The ship merge will hold two DR-056 files with different subjects → renumber this one (precedent: DR-048 → DR-050) and its references in the brief, handoff and `SeatPickTile.tsx` comment. DR-057 is still only on `docs/decision-delegation`; the brief's Decisions row points at it | `docs/decisions/DR-056-two-seat-tiles-074-vs-062.md` | renumber at ship · merge DR-057's branch first |
| O18 | `risk` | The locked seat-sheet test now reads 062's fixture, which is already in `sortOrder` inside each kind; the test still proves counters-before-tables grouping but no longer catches a missing sort within a kind (074's old fixture was shuffled on purpose) | `mocks/tables.ts:41-57` | add a non-locked test with a shuffled list · accept |
| O19 | `note` | O12 (LINE sign-in on a device after the O3 gate) is not mentioned in rounds 4–5 of the handoff — still open for Field | — | run it · accept |

### FIX — round 5
- #R5-1 [P1] *Owner approvals* has a row for `a7266fe4` (trailer, commit, what Field OK'd, date).

### Next
▶️ **Next → Claude Code (methee's executor)** · model Sonnet · effort low — one handoff row, then ship (the ship merge of `origin/main` must renumber DR-056, see O17):
```
fix BRIEF-074 — audit round 5
```

## Re-audit — 2026-12-12 · b51aa652 · round 6
Auditor: Cowork (separate tool)
Scope: the fixed finding #R5-1 + fix commit `9e188251..b51aa652` (handoff only, no code).

**Recommendation: PASS** — 0 open `Must fix`.

| # | Row | Result | Evidence |
|---|---|---|---|
| R5-1 | P1 | fixed | *Owner approvals* now has the row `Approved-by: Field (session)` · `a7266fe4` · brief Decisions row (DR-057), Open-questions title, changelog row 5 · 2026-12-12. Every trailer in `22bc1ee9..b51aa652` now has a row. The commit touches only `docs/handoffs/BRIEF-074.md`; no code, locked file or protected path changed, so the round-5 gates stand |

Still open, not blocking: R5-2 `Suggest` (query key `["tables","list"]` in *Builder's choices*), O17 (renumber DR-056 at the ship merge; DR-057 not on main yet), O18, O19 (O12 LINE sign-in on a device).

Note on O16: the uncommitted handoff records O16 as "accepted for now" by Metee under DR-057. `docs/rules/audit.md` §1 gives `risk` decisions to Field, and O16 changes how BRIEF-062's approved CD-08 screens look (the call Toast over the tables tab's top row), which DR-057 keeps in Field's column ("any change to an approved design"). Field should confirm it, or take the per-screen offset now. It does not block this PASS.

### Next
▶️ **Next → Claude Code (methee's executor)** · model Opus · effort medium — ship; the `origin/main` merge renumbers this brief's DR-056 (O17):
```
ship BRIEF-074
```

## Re-audit — 2026-12-12 · af9b08c9 · round 7 (compact, DR renumber)
Auditor: Cowork (separate tool)
Scope: `b51aa652..af9b08c9` — `44b862df` (handoff + the `git mv`), `d03a0ec4` (renumber edits, `Approved-by: Field (session)`), `af9b08c9` (handoff). Read from the main checkout by ref; `origin/main` = `ad746fd5` (confirmed with `git ls-remote`).

**Recommendation: CHANGES REQUIRED** — 1 `Must fix`: the new number DR-059 is already taken on `main`.

| Check | Result | Evidence |
|---|---|---|
| Renumber edits | pass | `44b862df`: `R100` rename `DR-056-two-seat-tiles…` → `DR-059-two-seat-tiles…`; `d03a0ec4`: title + one renumber note only, Status and Decision section unchanged (`check-decisions.sh` sees no Decision change); brief changelog row 216 "DR-059 (was DR-056)"; `SeatPickTile.tsx:12` comment only. No other `DR-056` reference left in the brief, the DR or app code (earlier handoff rounds keep it as history, as disclosed) |
| P1 / disclosure | pass | the rename sits in `44b862df` without a trailer; disclosed in *Fix round 7*, and the *Owner approvals* row names `d03a0ec4` (+ rename in `44b862df`) with Field's LINE OK. History not rewritten |
| O16 | closed | Field, LINE: "O16 ถ้าไม่กระทบ demo โอเค" — accepted on condition; the handoff's assessment (the call Toast clears with its own รับทราบ, which is the demo's next step) is to be checked on the demo run-through. Closes the round-6 note |
| Locked files · code | pass | no locked test, runner config or behaviour changed in this range; gates as reported (lint 0 · typecheck 0 · jest 33 / 170 · export:check 0); CI on S reported success (run 48967800619 — G2, not re-checked here) |
| Number free on `main` | **fail → #R7-1** | `origin/main` `ad746fd5` holds `docs/decisions/DR-059-shift-payment-check-soft-delete.md` (BRIEF-117; Ready 18:19, merged after this branch's 18:17 renumber). The ship merge would carry two DR-059 files with different subjects |

### Findings — round 7
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| R7-1 | P1 / D2 | Field's decision on O17 (LINE: "เปลี่ยนเลข DR ได้เลยไม่ให้ชน" — renumber so it does not collide; `audit.md` §1 *fix now*) | Must fix | `docs/decisions/DR-059-two-seat-tiles-074-vs-062.md` · brief changelog row 216 · `SeatPickTile.tsx:12` · handoff *Owner approvals* row | DR-059 collides with `main`'s DR-059 (BRIEF-117) → renumber to a number free on `main` and on open branches at the time of the ship merge (today: DR-060 — none of `DR-06x` exists on any remote branch), in the same 3 places + the approvals row. Do it right after `git merge origin/main` in `ship`, so the check and the merge see the same `main` |

Still open, not blocking: R5-2 `Suggest` (handoff line 62, query key `["tables"]` → `["tables","list"]`), O18, O19 (LINE sign-in on a device). `docs/BACKLOG.md` changed on both sides since `c62eddd8` but merges without conflict (`git merge-tree`: 0 conflict markers).

### FIX — round 7
- #R7-1 [P1] This brief's DR has a number no other DR on `main` or an open branch uses, in the DR file name and title, brief changelog row 216, `SeatPickTile.tsx:12` and the *Owner approvals* row.

### Next
▶️ **Next → Claude Code (methee's executor)** · model Sonnet · effort low — renumber right after merging `origin/main`, then ship (a compact re-audit of that fix commit comes back here):
```
fix BRIEF-074 — audit round 7
```

## Re-audit — 2026-12-12 · b802ec14 · round 8 (compact, #R7-1)
Auditor: Cowork (separate tool)
Scope: the fixed finding #R7-1 + `af9b08c9..b802ec14` — merge `436553d1` (`origin/main` `ad746fd5`), fix `3591b354`, handoff `b802ec14`. Remote refs confirmed with `git ls-remote` (branch `b802ec14`, `main` `ad746fd5`).

**Recommendation: PASS** — 0 open `Must fix`.

| Check | Result | Evidence |
|---|---|---|
| #R7-1 | fixed | `3591b354` (`Approved-by: Field (session)` + *Owner approvals* row): `DR-059-two-seat-tiles…` → `DR-060-two-seat-tiles…` (title + renumber note; Status / Decision unchanged), brief changelog row 216 "DR-060 (was DR-056)", `SeatPickTile.tsx:12` comment. No `DR-059` reference to this DR left in the brief, the DR or app code. `DR-060` exists nowhere else: not on `main`, not on any remote branch (`DR-06x` appears only on this branch); `main`'s `DR-059` is BRIEF-117's alone |
| Merge `436553d1` | pass | brief diff against `main` before (`c62eddd8..af9b08c9`) and after (`ad746fd5..436553d1`) is identical except `docs/BACKLOG.md` context, where the merge adds only this brief's O8 line next to `main`'s new rows. From `main` into `app/mobile`: `mocks/venue.ts` `bookingShowBeforeMin: 60`; contracts `menu.ts` adds `bookingShowBeforeMin` to the venue schema (DR-058) — not the menu item / variant / modifier shapes this brief reads |
| Locked files | pass | net `git diff 71896ba b802ec14`: still only the 2 approved `SeatSheet.test.tsx` assertions (round 5) and the `jest.setup.js` line (`cc8c971`) |
| Gates / CI | pass (as reported) | lint 0 · typecheck 0 · jest 33 / 170 · export:check 0 after rebuilding contracts `dist`; CI on S reported success (run 48990587640 — G2) |

Still open, not blocking: R5-2 `Suggest` (handoff line 62, query key `["tables","list"]`), O18, O19 (LINE sign-in on a device), O16 to be checked on the demo run-through (Field's condition).

### Next
▶️ **Next → Claude Code (methee's executor)** · model Opus · effort medium — ship; if `main` moved again before the merge, re-check that DR-060 is still free:
```
ship BRIEF-074
```

## Re-audit — 2026-12-12 · 3ae99169 · round 9 (pre-merge check)
Auditor: Cowork (separate tool — a planning session that wrote brief text and owner decisions, never code or fixes on this branch)
Scope: merge readiness of H `3ae99169` — `b802ec14..3ae99169` touches only the audit report and handoff; `origin/main` still `ad746fd5`; DR numbers this brief adds vs `main` and all 17 open branches. Code that passed rounds 1–8 is not re-opened.

**Recommendation: CHANGES REQUIRED** — 1 `Must fix`.

| Check | Result | Evidence |
|---|---|---|
| S..H content | pass | audit report + handoff only |
| CI on S | pass (as reported) | run 48990587640 |
| DR-060 free | pass | not on `main` or any open branch |
| DR-050, DR-054 free | **fail → #R9-1** | `main` holds DR-050 (receipt, BRIEF-098) and DR-054 (units, BRIEF-110); this branch adds DR-050 (bottom sheet) and DR-054 (dev-client tools button) |

| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| R9-1 | P1 / D2 | Field O17 (DR numbers must not collide) · #R7-1 | Must fix | `docs/decisions/DR-050-mobile-bottom-sheet-dependency.md` · `docs/decisions/DR-054-dev-client-tools-button-over-sheets.md` · `components/ui/sheet-inputs.tsx:8` · `components/order-entry/ItemSheet.tsx:120` · brief §9 B6 · handoff | two DR numbers shared with `main` → renumber to free numbers, update every reference in this brief's files |

### FIX — round 9
- #R9-1 [P1] Renumber this brief's DR-050 and DR-054 to free numbers, as in #R7-1.

## Re-audit — 2026-12-12 · 46df5629 · round 10 (compact, #R9-1)
Auditor: Cowork (separate tool)
Scope: the fixed finding #R9-1 + `3ae99169..46df5629` — fix `fbc7cd37` (`Approved-by: Field (session)`), handoff `46df5629`. Remote refs confirmed with `git ls-remote` (branch `46df5629`, `main` `ad746fd5`).

**Recommendation: PASS** — 0 open `Must fix`.

| Check | Result | Evidence |
|---|---|---|
| #R9-1 | fixed | `fbc7cd37`: `R097` `DR-050-mobile-bottom-sheet-dependency` → `DR-061-…`, `R095` `DR-054-dev-client-tools-button-over-sheets` → `DR-062-…`; each gets a new title number + one renumber note, Status and Decision sections unchanged. Comments `ui/sheet-inputs.tsx:8` and `order-entry/ItemSheet.tsx:120` → "DR-061 Amendment 1"; brief §9 B6 O2 → DR-061; changelog row 217 added. *Owner approvals* row for `fbc7cd37` present |
| Numbers free | pass | DR files this branch adds against `main`: only DR-060, DR-061, DR-062. None of `DR-06x` / `DR-07x` exists on `main` or any other remote branch |
| Stale references | pass | in the brief's own files (brief, its 3 DRs, app code, `jest.setup.js`) `DR-050` / `DR-054` remain only as history: changelog row 217, the two renumber notes, and DR-061's Date line ("…took the next free number, DR-050"). `main`'s DR-057 still names this brief's old numbers (`DR-057:11`) — `main`'s file, disclosed as found-not-fixed |
| `check-decisions.sh` | pass | DR-060 / 061 / 062 are new files against `main`; each path's history carries a `(session)` trailer (`3591b354`, `fbc7cd37`) |
| Locked files · code | pass | net `git diff 71896ba 46df5629` unchanged since round 5 (2 approved `SeatSheet.test.tsx` assertions + `jest.setup.js` line); code changes in range are 2 comment lines. Gates as reported (lint 0 · typecheck 0 · jest 33 / 170 · export:check 0); CI on S reported success (run 48996197011 — G2) |

Still open, not blocking: R5-2 `Suggest` (handoff line 62 query key), O18, O19 (LINE sign-in on a device), O16 to check on the demo run-through. Before the ship merge, if `main` moved: re-check that DR-060…062 are still free.

### Next
▶️ **Next → Claude Code (methee's executor)** · model Opus · effort medium:
```
ship BRIEF-074
```
