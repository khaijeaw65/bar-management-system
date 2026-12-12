# Handoff — BRIEF-074 Staff app: take order ① — pick seat, menu, item sheet, cart (M6a)

| | |
|---|---|
| **Implementer** | methee (Claude Code, Opus 5.5) · **Brief revision** 5 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-074-mobile-order-menu-cart` (worktree `.worktrees/BRIEF-074`) |
| **Status** | Audit PASS — round 10 (Cowork) at `46df5629`, 0 open `Must fix`; `main` `ad746fd5` unchanged at ship, DR-060 / 061 / 062 free on every branch |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `46df5629` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48996197011 (pull_request, success)

## Gates
Branch with the `jest.setup.js` mock committed (`cc8c971`), after merging `origin/main`:

| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Unit | `pnpm --filter @bar/mobile test` | 0 | 27 suites, 127 passed |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | bundles |
| e2e | none (mobile acceptance = jest component / unit, brief §6) | n/a | n/a |

`--no-verify`: not used.

## Acceptance lock
Lock commit `71896ba` (7 test files, pushed right after Step 0). CI run 48766906857 (`lock` red: no seed commit, fixed by the seed commit `5174312`; `checks` red).

Red output was **import errors, not assertions**: every suite failed with `Cannot find module` (jest) / TS2307 (typecheck), because the modules under test did not exist yet and the lock commit may hold test files only. Metee accepted this in session on 2026-12-11. It is a deviation from "red on an assertion" and is listed for Field.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | `6fd8be9` | DR-048 renumbered to **DR-050** (now DR-061) (048 and 049 already on main); Decision A recorded: `@gorhom/bottom-sheet` exact 5.2.14, with a run-proof condition (sheets open, snap, drag-dismiss on a device) | 2026-12-11 |
| `Approved-by: Field (session)` | `5174312` | Seed commit: one brief Changelog row (seeded from main 00ccdd8), no scope / AC change | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `cc8c971` | `app/mobile/jest.setup.js`: one added line `jest.mock('@gorhom/bottom-sheet', () => require('@gorhom/bottom-sheet/mock'));`; no other line, no locked test or assertion changed (diff shown first) | 2026-12-12 |
| — | — | Run proof on the emulator instead of a physical phone: Field, in session ("Run proof บน emu จากนั้น hand กลับมาหลังทำเสร็จ"), screenshot `.field-kit/proof/BRIEF-074/field-approval-runproof-emu.png` | 2026-12-11 |
| — (handoff record) | — | Acceptance lock red on import errors (`71896ba`): Field, in session, 2026-12-12 — new modules cannot exist in a test-only lock commit, so import-error red is accepted for this brief. | 2026-12-12 |
| `Approved-by: Field (session)` | `dbf03fe` | DR-050 (now DR-061) Amendment 1: gorhom `BottomSheetTextInput` / `BottomSheetScrollView` may be imported directly only in `src/components/ui/sheet-inputs.tsx`; fix the item-sheet keyboard in 074 (audit #1) | 2026-12-12 |
| `Approved-by: Field (session)` | `66502b54` | Brief Rev 5: B6 fix round 4 scope (O1, O2, O3, O5, O7, O8) | 2026-12-12 |
| `Approved-by: Field (session)` | `66502b54` | O4 / O10 confirmed: DR-050 (now DR-061) Decision A and Amendment 1 stand as written; emulator run proof accepted for merge; a physical-phone check of the sheets and Toasts before the demo | 2026-12-12 |
| `Approved-by: Field (session)` | `66502b54` | O6 (real-weight font tokens), O9 (cart snap shown by stills), O11 (watch CI on H) accepted | 2026-12-12 |
| `Approved-by: Field (session)` | `7581df5f` | DR-054 (now DR-062) → Approved A: B6 O5(a) closed as dev-client tools button (not app code); O5(b), O5(c) stay fixed in the app | 2026-12-12 |
| `Approved-by: Field (session)` | `b2af803e` | DR-056 (now **DR-060**) → Approved A: 074's tile moves to `order-entry/SeatPickTile.tsx`; 062's `table/SeatTile.tsx` untouched; brief code map updated | 2026-12-12 |
| `Approved-by: Field (session)` | `a7266fe4` | Brief Decisions row (in-design deviations on this brief → Metee, DR-057), Open-questions section title, changelog row 5; no scope / AC change (commit by KJ) | 2026-12-12 |
| `Approved-by: Field (session)` | `d03a0ec4` (+ rename in `44b862df`) | DR-056 renumbered to **DR-059** (`main` took DR-056 for BRIEF-114, DR-058 is on BRIEF-116): `git mv` of the DR file + a renumber note, brief changelog row 216 "DR-059 (was DR-056)", `SeatPickTile.tsx:12` comment. Field, LINE: "เปลี่ยนเลข DR ได้เลยไม่ให้ชน" | 2026-12-12 |
| `Approved-by: Field (session)` | `3591b354` | Audit #R7-1: DR-059 → **DR-060** (`main` took DR-059 for BRIEF-117), same 3 places: DR file name + title + note, brief changelog row 216, `SeatPickTile.tsx:12` comment. Same Field OK: "เปลี่ยนเลข DR ได้เลยไม่ให้ชน" | 2026-12-12 |
| `Approved-by: Field (session)` | `fbc7cd37` | Field O17: renumber so DR numbers do not collide (#R9-1). DR-050 → DR-061, DR-054 → DR-062: `git mv` + title + one renumber note each (Status / Decision untouched), comments `ui/sheet-inputs.tsx:8` and `order-entry/ItemSheet.tsx:120`, brief §9 B6 + changelog row | 2026-12-12 |
| `Approved-by: Metee (session)` | `2ffb962e` | DR-057 test fixtures: `app/mobile/src/mocks/tables.ts` (BRIEF-062's fixture, unchanged) gains two exports for 074's tests — `setMockTablesDelayMs(ms)` (the delay becomes `let`) and `mockTables` (= `getFreshMockTables()`) | 2026-12-12 |
| `Approved-by: Metee (session)` | `2ffb962e` | DR-057 in-scope deviation: `app/mobile/src/components/order/TicketStatusChip.tsx:32` (BRIEF-062's file) `font-semibold font-sans` → `font-sans-semibold` — O7's OrderCard chip text moved there in 062, so this keeps B6 O7 | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `2ffb962e` | Locked `app/mobile/src/__tests__/components/order-entry/SeatSheet.test.tsx` (lock `71896ba`), 2 assertions only, to BRIEF-062's tables fixture now on `main`: the seat list → C1, C2, C3, C5, T1, T2, T3, T4, T5; the free-tile case C1 → C3. Behaviour checked is unchanged. Field, LINE 17:43: "E2e ยอมได้ เลย" (+ "read the code too") | 2026-12-12 |

## Pre-handoff review
self-review (`/review`, same session as the builder) · CORE-01–07 + mobile.md limits · 0 Must · 1 Suggest open (add-button label wraps, see Disclosures) · 2026-12-12. The repo has subagents available; an independent check of the diff is still due at audit.

## Brief check
pass · 2026-12-11. Gaps found: 2 (seed commit, DR number collision), both sent to Field. Gate baseline on `main`: green.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Qty stepper | `QtyStepper.tsx`: two HeroUI Buttons + text | HeroUI Native has no NumberField |
| Checkbox group | Checkbox rows composed in `OptionGroup.tsx` | no CheckboxGroup in heroui-native 1.0.10 |
| Names locked at Step 0 | API: `getTables`, `getMenuCategories`, `getMenuItems` · query keys `["tables"]`, `["menu","categories"]`, `["menu","items"]` · testIDs `order-fab`, `seat-tile-<label>`, `seat-sheet-loading`, `menu-row-<id>`, `menu-row-name`, `menu-loading`, `menu-search-input`, `category-chip-all`, `category-chip-<id>`, `item-sheet` | same key shape as web |
| Fixture names / prices | CD-14 sample data (โอลด์แฟชั่น, ช้างดราฟต์ …) | brief bound |
| `--shadow-raised` | used as `shadow-(--shadow-raised)`; not checked for exact rendering on Android | — |
| Private split | `lib/order/{item-draft,cart,menu-list,money}.ts`, `cart-store.tsx` | code-map folders |
| Unavailable label | `out_of_window` → "ยังไม่เปิดขาย"; every other reason → "หมด" | same split as web POS `catalog.ts` |
| Back icon | react-native-svg chevron | lucide is ESM-mocked per test file; the locked menu test does not mock it |
| Sheet scrolling and inputs | `SheetScrollView` / `SheetTextInput` from `src/components/ui/sheet-inputs.tsx` (item sheet); seat / cart sheets keep RNGH `ScrollView` (no inputs) | DR-061 Amendment 1 allows gorhom's two components only through that wrapper |
| Data into sheets | passed as props | the HeroUI portal renders above the Query / Cart providers |
| FAB mount | in all 3 queue states (loading / error / list) | 059 had already merged, so the B4 one-line concern no longer applied |

## Questions the brief did not answer
- HeroUI `BottomSheet` slides in only when `isOpen` flips false → true. A sheet mounted already open never shows on a device, and the jest mock hides this.
- On Android, Thai text set `font-bold` on the Regular family (synthetic bold) is measured narrower than it is drawn, so content-sized labels clip ("+ ออเดอร์" showed as "+ ออเด"). The fix was real-weight font tokens.
- gorhom lays content out at the tallest snap point, so a lower detent hides a sticky footer.

## Read beyond the Read list
- `heroui-native` source `bottom-sheet-content-container.tsx` and the BottomSheet docs: to find why sheets did not open, and the keyboard props.
- `@gorhom/bottom-sheet` README (mock, keyboard behaviour).

## Run proof
- **Stack:** Android emulator `Medium_Phone_API_36.1` (Field OK'd the emulator), raised to 3 GB RAM / 2 cores because 2 GB froze System UI · Expo dev client against Metro on :8082 with `EXPO_PUBLIC_USE_MOCKS=0` · real backend from this worktree on :3111 (dev DB, migrations `MlInsightCore` + `EventsCore` applied, `/api/health` 200) · signed-in staff.
- **Exercised:** queue → FAB → seat sheet (real seats) → T1 → menu, chip filter, search, no-result state → ช้างดราฟต์ ×2 added (Toast, row badge, cart bar ฿240.00) → โอลด์แฟชั่น: required-ice error, ดับเบิล + ก้อนใหญ่ + เชอร์รี่ + new name "Ploy" = ฿380.00 → cart sheet: stepper ช้างดราฟต์ 2→3 (total ฿740.00), ✕ removes the line (฿380.00) → left the visit and came back: cart kept → light theme repeat.
- **DR-061 condition (sheets on device):**
  - Open: seat, item and cart sheets all open (`DR050-seat-sheet-open-dark.png`, `DR050-item-sheet-open-dark.png`, `AC7-cart-sheet-dark.png`).
  - Snap: a partial drag springs back on all three (`DR050-seat-sheet-mid-drag-dark.png` → `DR050-seat-sheet-snapped-back-dark.png`, `DR050-item-sheet-mid-drag-dark.png` → `DR050-item-sheet-snapped-back-dark.png`, `DR050-cart-sheet-mid-drag-dark.png` → `DR050-cart-sheet-snapped-back-dark.png`).
  - Drag-dismiss: all three close on a full drag down (`DR050-seat-sheet-drag-dismissed-dark.png`, `DR050-item-sheet-drag-dismissed-dark.png`, `DR050-cart-sheet-drag-dismissed-dark.png`).
- **Bugs the run proof found and fixed (jest mocks gorhom, so tests missed all four):**
  - `9f29056`: sheets never opened (mounted with `isOpen` already true); FAB label clipped (synthetic Thai bold).
  - `e20f287`: item-sheet footer hidden at the 70% detent (now one 92% snap point); category chips clipped (wrapper View).
- Screenshots in `.field-kit/proof/BRIEF-074/` (untracked).
- **POS price check (brief §7, audit #5):** dev DB catalog that POS reads (`.field-kit/proof/BRIEF-074/D2-pos-price-check.txt`): ช้างดราฟต์ ปกติ 120.00 · โอลด์แฟชั่น ดับเบิล 360.00 · ก้อนใหญ่ +0.00 · เชอร์รี่ +20.00. Same lines as the device run: 2 × 120.00 + (360.00 + 0.00 + 20.00) = **620.00**; the device cart bar showed "ตะกร้า 3 รายการ · ฿620.00" (`AC7-menu-cart-bar-3-items-toast-dark.png`) — equal. The POS web screen itself was not opened (needs a LINE sign-in on web); the comparison is against the price data POS uses.
- **Mock run (`EXPO_PUBLIC_USE_MOCKS=1`, audit #3):** Metro restarted with mocks on, mock sign-in, FAB → seat → menu → item sheet → cart, screenshots `A8-mock-*` (see AC 8).
- **Snap recordings (audit #6):** `DR050-cart-sheet-snap-r1.mp4` and `DR050-item-sheet-snap-r1.mp4` (screenrecord, 7 s each: the sheet is dragged part-way and springs back to the 92% snap) plus separate stills taken mid-drag and after release (`DR050-cart-sheet-mid-drag-r1-dark.png` → `DR050-cart-sheet-snapped-back-r1-dark.png`, `DR050-item-sheet-mid-drag-r1-dark.png` → `DR050-item-sheet-snapped-back-r1-dark.png`). The after-release still is pixel-identical to the open still (`DR050-item-sheet-open-r1-dark.png`) because the sheet returns to exactly the same position, which is the expected result; the recordings show the motion.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs)* |
|---|---|---|---|
| 1 | ✅ | `OrderFab.test.tsx` · device: FAB opens the seat sheet | `AC1-queue-fab-dark.png`, `AC1-queue-fab-light.png` — queue with "+ ออเดอร์" |
| 2 | ✅ | `SeatSheet.test.tsx` · device: real seats grouped เคาน์เตอร์ / โต๊ะ, free seats "ให้ POS เปิด", T1 navigates | `AC2-seat-sheet-dark.png`, `AC2-seat-sheet-light.png` |
| 3 | ✅ | `order-menu.test.tsx` · device: "สั่งออเดอร์ — T1", "เริ่มต้น ฿260.00", no-result state | `AC3-menu-dark.png`, `AC3-menu-light.png`, `AC3-menu-no-result-dark.png` |
| 4 | ✅ | `order-menu.test.tsx` (no refetch) · device: chip ค็อกเทล filters | `AC4-menu-chip-cocktail-dark.png` |
| 5 | ✅ | `order-menu.test.tsx` · device: "หมด", "ยังไม่เปิดขาย" muted, ค่าเปิดขวด charge row | `AC3-menu-dark.png` (rows visible) |
| 6 | ✅ | `item-draft.test.ts`, `ItemSheet.test.tsx` · device (real): required-ice error, options total ฿380.00 · device (mock): 2 toppings chosen, 3rd (อบควัน) disabled with "เลือกได้สูงสุด 2 — เอาออกก่อนเพื่อเลือกอันอื่น", qty 2 → ฿620.00 = (280 + 20 + 10) × 2 | `AC6-item-sheet-max-toppings-mock-dark.png` (max state), `AC6-item-sheet-simple-dark.png`, `AC6-item-sheet-options-dark.png`, `AC6-item-sheet-options-filled-dark.png`, `AC6-item-sheet-required-error-dark.png`, `AC6-item-sheet-options-light.png`, `AC6-item-sheet-required-error-light.png` |
| 7 | ✅ | `cart.test.ts` · device (mock, T3): ช้างดราฟต์ added twice with qty 1 and the same options → one line qty 2 (฿240.00); added again with note "no ice" → a separate line qty 1 (฿120.00); total ฿980.00 = 120 + 240 + 620 · device (real, T1): stepper 2→3 and ✕ update the total | `AC7-merged-two-adds-bar-mock-dark.png` (bar after the 2nd identical add), `AC7-cart-merged-plus-note-line-mock-dark.png` (merged + note lines), `AC7-cart-stepper-plus-dark.png`, `AC7-cart-remove-line-dark.png`, `AC7-cart-sheet-dark.png`, `AC7-cart-sheet-light.png` |
| 8 | ✅ | `menu-fixtures.test.ts` · `EXPO_PUBLIC_USE_MOCKS=1` run on the emulator: mock sign-in → queue + FAB → seat sheet (C1 / C2 / T3 / T5 / T6 fixtures) → T3 menu (sold-out เนโกรนี, out-of-window มาร์การิต้า โปร, charge ค่าเปิดขวด, multi-variant โอลด์แฟชั่น "เริ่มต้น ฿280.00") → item sheet → cart | `A8-mock-queue-fab-dark.png`, `A8-mock-seat-sheet-dark.png`, `A8-mock-menu-dark.png`, `A8-mock-item-sheet-dark.png`, `AC7-cart-merged-plus-note-line-mock-dark.png` |
| 9 | ✅ | `cart-store.test.tsx` · device (mock): T3 has 5 items ฿980.00 → C2 opens with no cart bar (empty) → back to T3: 5 items ฿980.00 kept · device (real): left T1 and came back, cart kept | `AC9-second-seat-empty-mock-dark.png` (C2 empty), `AC9-first-seat-kept-mock-dark.png` (T3 kept), `AC9-cart-kept-after-leaving-visit-dark.png` |

## Disclosures
- **Spec vs reality gaps:**
  - DR-061 said "no direct gorhom import", but HeroUI's own Input handlers could not keep inputs low in the item sheet above the keyboard (two attempts, audit #1). Field amended DR-061 (Amendment 1, `dbf03fe`): gorhom's `BottomSheetScrollView` / `BottomSheetTextInput` only through `src/components/ui/sheet-inputs.tsx`. Fixed in fix round 2 (see there).
- **Compromises:**
  - The cart and item sheets have a single 92% snap point. CD-14 draws the cart at top 56; the item sheet's lower detent hid its footer.
  - "Snap" was proven as a partial drag that springs back.
  - The add-button label "เพิ่มลงตะกร้า · ฿380.00" wraps to 2 lines (Suggest).
- **Callers affected:** `orders-live.test.tsx`, `orders.test.tsx`, `orders-actions.test.tsx` (BRIEF-059, not locked by this brief) now mock `useRouter` in their existing expo-router mock, because the FAB is mounted in the queue.
- **Files outside the code map:**
  - `src/components/ui/sheet-inputs.tsx`: the one wrapper allowed to import gorhom directly (DR-061 Amendment 1); `SheetScrollView` + `SheetTextInput` for the item sheet (audit #1).
  - `src/hooks/useOrderMenu.ts`: React Query hooks for the menu route (`["menu","categories"]`, `["menu","items"]`); mobile.md puts query hooks in `hooks/`.
  - `src/hooks/useOrderEntry.ts`: wires the item sheet's add to the cart store and the "เพิ่ม … แล้ว" Toast (CD-14 J1 E4), so the route file stays under 100 lines.
  - `app/mobile/package.json`, `pnpm-lock.yaml`: `@gorhom/bottom-sheet` exact 5.2.14 (DR-061, `02d456a`).
  - `app/mobile/jest.setup.js`: one-line gorhom mock (DR-061 Locks, `Approved-by: Field (e2e-change)`, `cc8c971`).
  - `src/hooks/useKeyboardVisible.ts`: hides the cart bar while the keyboard is open (§5).
  - `src/global.css` `--font-sans-semibold` / `--font-sans-bold` tokens and `src/components/table/SeatTile.tsx` weight classes: fix the Thai label clipping.
- **Out-of-scope defects found:** other briefs' files still use `font-bold font-sans` (e.g. OrderCard) and may clip the same way on Android. Not changed, not logged yet.
- **Living docs / env keys / migrations:** none new. Running against the dev DB needed `MlInsightCore` + `EventsCore` applied (already on main).

### Fix round 1 — 05b6595
- Implementer: methee (Claude Code, Opus 5.5)
- `#3 [A8] ✓` no mock-mode run recorded → `EXPO_PUBLIC_USE_MOCKS=1` run FAB → seat → menu → item → cart, `A8-mock-*` screenshots (AC 8 row).
- `#4 [U2] ✓` AC6 max state, AC7 merged line from two identical adds + a note line, AC9 second seat empty → `AC6-item-sheet-max-toppings-mock-dark.png`, `AC7-merged-two-adds-bar-mock-dark.png`, `AC7-cart-merged-plus-note-line-mock-dark.png`, `AC9-second-seat-empty-mock-dark.png`, `AC9-first-seat-kept-mock-dark.png`; AC7 row text now says what was done.
- `#5 [D2] ✓` no POS comparison → dev DB catalog vs device cart: 620.00 = ฿620.00 (`D2-pos-price-check.txt`, Run proof).
- `#6 [D2] ✓` snap-back stills were hash-identical to other files → screen recordings of the item and cart sheet snap plus new mid-drag / after-release stills (Run proof).
- `#7 [P3] ✓` 5 files missing → listed under *Files outside the code map* with reasons.
- `#8 [R1] ✓` lines up to 299 chars / ItemForm over 40 JSX lines → prettier (single quotes, width 120) on this brief's new files; `ItemFooter`, `NameChip`, `NewNameInput` extracted; widest JSX return now 39 lines; remaining > 120-byte lines are Thai string literals (≤ 120 characters) — `3ca8ade`.
- Not in this round (waiting on Field): `#1 [U1]` keyboard / DR-061 import lock, `#2 [T2]` import-error red output — both done in fix round 2.
- Found, not fixed: none.
- Gates re-run: lint 0 · typecheck 0 · test 28 suites / 129 passed · export:check 0.
- Run proof: mock run above re-shot the item sheet after the #8 split (`A8-mock-item-sheet-dark.png`, `AC6-item-sheet-max-toppings-mock-dark.png`). The new-name input split out of `NamePicker` was not re-shot on the device: the BRIEF-062 session force-stopped the app on the shared emulator at 07:30 to take it back, so its behaviour is pinned by a new unit test instead (`src/__tests__/components/order-entry/NamePicker.test.tsx`, not locked: adds a trimmed name and selects it; a blank name adds nothing).

### Fix round 2 — c9d79e6
- Implementer: methee (Claude Code, Opus 5.5)
- `#1 [U1] ✓` reproduced on the emulator first: notes field (bottom of โอลด์แฟชั่น's sheet) under the keyboard, sheet not lifted (`OPEN-keyboard-covers-notes-input-dark.png`). Fix (Field: DR-061 Amendment 1, `dbf03fe`):
  - `6616b26` new `src/components/ui/sheet-inputs.tsx` (only gorhom import): `SheetScrollView` + `SheetTextInput` (gorhom's TextInput with HeroUI's Input classes); item sheet scroll + notes + new-name input use them; removed `useBottomSheetAwareHandlers` and `keyboardBehavior`.
  - `99d765a` on device the sheet still did not move with `adjustResize` (Android 15+ is edge-to-edge, the window is not resized) → dropped it so gorhom lifts the sheet; the form scrolls to its end when the keyboard opens (both inputs are the last fields); `keyboardBlurBehavior="restore"` returns the sheet to the 92% snap when the keyboard closes.
  - Proof (emulator, mock mode, T3 โอลด์แฟชั่น scrolled to the bottom): notes "less sweet" above the keyboard with the footer visible: `U1-notes-keyboard-dark.png`, `U1-notes-keyboard-light.png`; new name "Mint" above the keyboard: `U1-name-keyboard-dark.png`, `U1-name-keyboard-light.png`; sheet back at 92% after the keyboard closes: `U1-restored-keyboard-dark.png`, `U1-restored-keyboard-light.png`.
  - Emulator note: Gboard had switched to its stylus toolbar (adb motion events registered as a stylus); `stylus_handwriting_enabled` set to 0 on the emulator so the normal keyboard shows.
- `#2 [T2] ✓` Field accepted the import-error red at the lock → *Owner approvals* row (2026-12-12); kit lesson logged: `docs/lessons.md` L-005 (Target kit, export text handed to the owner for field-kit).
- Found, not fixed: none.
- Gates re-run: lint 0 · typecheck 0 · test 28 suites / 129 passed (`jest --maxWorkers=2`; with default workers 2 suites timed out once while the host load average was ~10, both pass alone) · export:check 0.

### Fix round 3 — 9aa68974 (merge before ship)
- Implementer: methee (Claude Code, Opus 5.5)
- Round-2 re-audit PASS on `c9d79e6`; at ship, `origin/main` had moved 143 commits and shared one file with the branch (`docs/lessons.md`) → merged as fix commit `d6a9b6af` (`ship` §1). Conflict: both sides added L-004 → this brief's lesson renumbered **L-005** (main's L-004 is BRIEF-104). No `app/mobile` file changed on main; contracts changed (rebuilt).
- Gates re-run after the merge: lint 0 · typecheck 0 · test 28 suites / 129 passed (`jest --maxWorkers=2`) · export:check 0.
- Found, not fixed: none.

### Fix round 4 — 22bc1ee9 (brief Rev 5 §9 B6)
- Implementer: methee (Claude Code, Opus 5.5) · fix commits `a9dc1109`, `7df807d0` (O5b, O5c), `2d019749` (O2) · DR-062 decision `7581df5f` (KJ, `Approved-by: Field (session)`)
- Handoff repair: `899b28f7` copied Fix rounds 1–4 a second time (a bad scripted edit of this file); the copy is removed in this S — rounds 1–3 text checked identical to `fd6d3166`.
- `O1 ✓ (device)` `CartBar` background `bg-surface-bar` → `bg-bg-app` (the opaque token `--surface-bar` is derived from: same colour, 90 % alpha); `--surface-bar` unchanged. Proof at font scale 1.8 so a row sits under the bar (ค่าเปิดขวด, price hidden): `B6-O1-cart-bar-opaque-{dark,light}.png`.
- `O2 ✓ (device)` `SeatSheet` body in `SheetScrollView` (added to `ui/sheet-inputs.tsx`, DR-061 Amendment 1). **The `a9dc1109` version did not scroll on device**: with 9 seats (mock `tables.ts` + C4, T7, T8, T9 — local only, reverted, not committed) in landscape, T7–T9 sat below the screen edge and no swipe moved the list. Attempt 1 `enableOverDrag={false}` alone: still no scroll. Attempt 2 (HeroUI's documented scrollable recipe, same setup as `ItemSheet`): `snapPoints={['92%']}`, `enableDynamicSizing={false}`, `enableOverDrag={false}`, `contentContainerClassName="h-full"`, fix commit `2d019749` → list scrolls to T9. **Visible change for Field:** the seat sheet is now a fixed 92 % tall sheet, so with few seats (5 in the mocks) it shows empty space under the tiles where it used to fit its content (`B6-O2-seat-sheet-5-seats-{dark,light}.png`). Tapping T3 still opens สั่งออเดอร์ — T3. Proof: `B6-O2-seat-sheet-9-seats-top-{dark,light}.png`, `B6-O2-seat-sheet-9-seats-scrolled-{dark,light}.png`.
- `O3 ✓ (test)` `AuthGate`: signed out on any route except `login` → `/login` (root index still redirects itself). New non-locked test `src/__tests__/app/auth-gate-deep-link.test.tsx`: red first on the old gate (`order/[visitId]`, `ticket/[ticketId]` not redirected), green after; `auth-gate.test.tsx` and `layout-auth-gate.test.tsx` still green. Device: signed out (app restarted), `barapp://order/<visitId>` → the order screen shows for a moment, then login: `B6-O3-signed-out-deep-link-login-{dark,light}.png`. (`/ticket/…` has no route on this branch yet; the deep link shows expo-router's "Unmatched Route" page — not a gate case.)
- `O5(a) ✓ DR-062 Approved A` (Field, 2026-12-12: closed as not app code; proof shots with *Show tools button* off) the gear is the Expo dev client's native "tools" button (`expo-dev-menu` `MovableFloatingActionButton`, debug builds only), drawn above the whole React Native view — no app z-order or hide is possible. With the dev menu's *Tools button* off, no gear over the sheets: `B6-O5a-seat-sheet-no-gear-{dark,light}.png`, `B6-O5a-item-sheet-no-gear-{dark,light}.png`.
- `O5(b) ✓ (device)` Builder's choice: toast top offset in `HeroUINativeProvider` config (`src/app/_layout.tsx`, file outside the code map). First try `insets.top: 56` still covered the back button on device (`OPEN-B6-O5b-toast-covers-header-dark.png`): HeroUI's custom top inset **replaces** safe area + 12, it does not add to it → `TOAST_TOP = 104` (screen `pt-12` 48 + header row 48 + 8), fix commit `7df807d0`. Applies to every toast, so queue toasts also sit lower. Proof: `B6-O5b-toast-below-header-{dark,light}.png` (back button + title visible; the toast covers the search field while shown).
- `O5(c) ✓ (device)` copy unchanged. First try (`adjustsFontSizeToFit` + `minimumFontScale 0.8`) shrank the label to ~60 % on Android (`OPEN-B6-O5c-label-shrinks-dark.png`; `minimumFontScale` is iOS-only) → footer stepper `md` (44 dp, still ≥ 44 touch target) + label `text-sm`, still `numberOfLines={1}` + `adjustsFontSizeToFit`. Proof (โอลด์แฟชั่น ดับเบิล + 2 toppings ×2 = ฿780.00): `B6-O5c-add-one-line-{dark,light}.png`.
- `O7 ✓ (code)` `font-bold` / `font-semibold` + `font-sans` → `font-sans-bold` / `font-sans-semibold` in `(tabs)/more.tsx`, `(tabs)/orders.tsx`, `auth/LoginView.tsx`, `order/OrderCard.tsx`. Device (360 dp width): `B6-O7-login-{dark,light}.png`, `B6-O7-orders-{dark,light}.png`, `B6-O7-more-light.png`.
- `O8 ✓` WHY comment at `SheetTextInput` (heroui-native 1.0.10 `input.styles.js`) + `docs/BACKLOG.md` Carry-over line.
- **Run proof — done** for O1, O2, O3, O5 a–c, O7, dark + light (emulator `Medium_Phone_API_36.1`, mock mode, `wm density 480` = 360 × 800 dp; O2 9-seat shots in landscape so the list overflows; O1 at font scale 1.8). First session on 2026-12-12 was blocked by emulator trouble (system_server crash on `wm size`, ANR dialogs, stalled JS timers); after a cold boot it worked. Emulator restored after: density 420, font scale 1.0, auto-rotate on, dark, dev-menu Tools button on.
- Found, not fixed: `components/order/TicketActionButton.tsx:28`, `components/order/QueueFilterChips.tsx:53` still use `font-semibold font-sans` (not in B6's O7 list). At font scale 1.8 the seat tiles' state text (ให้ POS เปิด) overflows the tile (`SeatTile`, fixed height) — not in B6.
- Gates: lint 0 · typecheck 0 · test 29 suites / 132 passed (`jest --maxWorkers=2`; one full run had `order-menu.test.tsx` time out at load ~18, passes alone) · export:check 0. After the O2 fix (`2d019749`): lint 0 · typecheck 0 · test 29 / 132 passed · export:check 0.

### Ship attempt — 2026-12-12 (stopped before H)
- Round-4 re-audit: PASS at `22bc1ee9` (Cowork), 0 `Must fix`, S1 / S2 `Suggest` (handoff header revision; *Owner approvals* SHAs).
- `main` moved since the merge base. BRIEF-062 (PR #179) and later merges changed 6 files this branch also changes; `git merge-tree` reports conflicts in all 6: `components/order/OrderCard.tsx`, `components/table/SeatTile.tsx` (add/add), `lib/api/tables.ts` (add/add), `mocks/tables.ts` (add/add), `docs/BACKLOG.md`, `docs/lessons.md`.
- `SeatTile`: 062 shipped its own tile (CD-08 §8, `seat` / `onPress` props) at the path BRIEF-074's code map says 062 would reuse. Choosing between the two designs is a code-map deviation → **DR-056 (Pending)**. The other 5 conflicts are mechanical and are listed in the DR.
- No merge done, no code changed. Next after Field decides DR-056: merge `origin/main` as a fix commit → gates + seat-sheet / tables device check → compact re-audit → ship.

### Fix round 5 — merge `origin/main` (DR-056) · S `9e188251`
- **Merge:** `2ffb962e` = `a7266fe4` + `origin/main` `c62eddd8` (BRIEF-062 tables tab, BRIEF-107…115). Trailers: `Approved-by: Field (session)` (DR-056 A), `Approved-by: Field (e2e-change)`, `Approved-by: Metee (session)` (DR-057).
- **Conflicts (6) and how each was resolved:**
  - `components/table/SeatTile.tsx`, `lib/api/tables.ts`, `mocks/tables.ts`: main's (BRIEF-062) versions. 074's compact tile is now `components/order-entry/SeatPickTile.tsx` (same code, renamed; DR-056 A), used only by `SeatSheet`.
  - `mocks/tables.ts`: plus 2 exports for 074's tests, `setMockTablesDelayMs` and `mockTables`. 062's fixture rows are unchanged (Metee, DR-057).
  - `components/order/OrderCard.tsx`: main's `TicketStatusChip` structure with B6 O7's `font-sans-bold` heading token. The chip label moved to 062's `TicketStatusChip.tsx`, so line 32 is now `font-sans-semibold` to keep O7 (Metee, DR-057).
  - `docs/BACKLOG.md`: both lines kept. `docs/lessons.md`: main had already taken L-005, so 074's lesson is renumbered **L-006**.
- **Locked test** (`SeatSheet.test.tsx`, lock `71896ba`): only 2 assertions changed, to match 062's fixture: the seat list (C1, C2, C3, C5, T1–T5) and the free tile (C1 → C3). Field's e2e-change OK is in *Owner approvals*. No other locked file changed.
- **Code read after the merge (Field asked):** `SeatSheet` queried `['tables']` while 062's tab uses `TABLES_KEY = ['tables','list']`, which 062's realtime hooks invalidate. With 2 keys, the seat sheet would miss seat events. `SeatSheet` now calls `useTables(isOpen)`, sharing 062's cache. Also checked:
  - `seat-tile-*` testIDs exist in both tiles, but on different screens (sheet vs tab), so no clash.
  - The tabs layout is main's.
- **Gates** (`app/mobile`, after the review edit): `pnpm lint` 0 · `pnpm typecheck` 0 · `npx jest --maxWorkers=2` 33 suites / 170 tests passed · `pnpm export:check` 0. Prettier (120 / single quote) is clean on every file touched except the locked `SeatSheet.test.tsx`, which already failed the same check at `a7266fe4` and was not reformatted.
- **Device check** (emulator, mock mode, Metro :8082; files in `.field-kit/proof/BRIEF-074/`, untracked):
  - `R5-merge-orders-fab-dark/light.png`: FAB + 062's call toast + tables tab in the bar.
  - `R5-merge-seatsheet-dark/light.png`: `SeatPickTile` grid on 062's fixture; C3 and T5 show "ให้ POS เปิด".
  - `R5-merge-order-T3-dark.png`: tapping T3 opens "สั่งออเดอร์ — T3".
  - `R5-merge-tables-tab-dark.png`: 062's tab with its own `SeatTile`.
  - Emulator settings before → after: density 420, font 1.0, night yes, auto-rotate 1 (light shots taken, then restored).
- **Found, not fixed:** 062's call Toast (top, persistent until รับทราบ) covers the seat sheet's title "สั่งให้โต๊ะไหน?" while a call is open (`R5-merge-seatsheet-*.png`). The Toast is 062's and its placement is CD-08's. Recorded for Field; not changed here.
- **Audit Suggest from round 4:** S1, header "Brief revision" → 5. S2, *Owner approvals* "this commit" → real SHAs (`66502b54`, `7581df5f`, `b2af803e`, `2ffb962e`).

### Fix round 6 — audit round 5 · S `b51aa652`
- `#R5-1 [P1] ✓` Before the fix, *Owner approvals* had 0 rows naming `a7266fe4`, though the commit carries `Approved-by: Field (session)` (KJ, Decisions row / DR-057). Now it has 1 row: trailer, commit, what Field OK'd, date.
- Found, not fixed (outside the FIX list, left for the owner):
  - R5-2 `Suggest`: *Builder's choices* still names the query key `["tables"]`.
  - O16: the app-wide `TOAST_TOP = 104` also moves 062's call Toast.
  - O17: DR-056 number clash with `main`'s `DR-056-stock-claim-per-ingredient.md`, to renumber at ship.
  - O18: the seat-sheet sort is no longer covered within a kind.
  - O19: the O12 LINE sign-in check on a device is still open.
- O16: Metee accepted it for now (2026-12-12). **Field, LINE: "O16 ถ้าไม่กระทบ demo โอเค"**, i.e. accepted provided it does not affect the demo. Assessment: the call Toast covers the seat-sheet title and the tables tab's top row only while a call is open. Tapping its own รับทราบ clears it, and that tap is the demo's next step for a call (AC of BRIEF-062), so no demo step is blocked. Check this on the demo run-through. The app-wide `TOAST_TOP = 104` stays; a per-screen offset goes to a later brief if the demo shows otherwise.
- Gates: no code changed in this round (handoff only), so the round-5 run stands: lint 0 · typecheck 0 · jest 33 / 170 · export:check 0.

### Fix round 7 — DR renumber before ship (O17) · S `af9b08c9`
- `main` (`11ef0789`) has its own `DR-056-stock-claim-per-ingredient.md` (BRIEF-114), and DR-058 is on BRIEF-116's branch. With Field's OK this brief's DR becomes **DR-059**:
  - `git mv docs/decisions/DR-056-two-seat-tiles-074-vs-062.md → DR-059-…`: title renumbered, plus a one-line renumber note. Status and Decision unchanged.
  - Brief changelog row 216 now reads "DR-059 (was DR-056)".
  - `app/mobile/src/components/order-entry/SeatPickTile.tsx:12`: the comment now names DR-059. Comment only, no behaviour change.
- Earlier rounds (Ship attempt, Fix round 5) keep the DR-056 name as history.
- `main` changed no file this branch changes since `c62eddd8` (`git merge-tree` clean), so there is no merge this round.
- O16: Field's answer is recorded above.
- Disclosure: the `git mv` rename was already staged, so it went into the handoff commit `44b862df`. That commit has no trailer and its approvals row named the wrong SHA. `d03a0ec4` holds the content edits with `Approved-by: Field (session)`, and the row now names both commits. History was not rewritten.
- Gates (`app/mobile`): `pnpm lint` 0 · `pnpm typecheck` 0 · `npx jest --maxWorkers=2` 33 suites / 170 tests passed · `pnpm export:check` 0. Prettier is clean on `SeatPickTile.tsx`.

### Fix round 8 — audit round 7 · S `b802ec14`
- `#R7-1 [P1] ✓` Reproduced: `origin/main` `ad746fd5` holds `DR-059-shift-payment-check-soft-delete.md` (BRIEF-117), the same number as this brief's DR.
  - Fix: first merged `origin/main` `ad746fd5` (`436553d1`, clean; only `docs/BACKLOG.md` auto-merged). Then renumbered to **DR-060** in `3591b354` with `Approved-by: Field (session)`. The rename is in that commit this time.
  - Proof: no `DR-06x` file exists on `origin/main`, any remote branch, the main checkout or any local worktree. `git grep DR-059` now finds only BRIEF-117's own backend references.
- Gates (`app/mobile`, after the merge and the fix):
  - First run: typecheck 2, jest 1 failed (`getVenue … validates VenueSettings`). Cause: this worktree's `@bar/contracts` `dist` (gitignored) was built before `main` added `bookingShowBeforeMin` (DR-058) to `VenueSettingsSchema`.
  - After `pnpm build` in `app/packages/contracts`: `pnpm lint` 0 · `pnpm typecheck` 0 · `npx jest --maxWorkers=2` 33 suites / 170 tests passed · `pnpm export:check` 0. No source change was needed.
- Found, not fixed: R5-2 `Suggest` (query key in *Builder's choices*), O18, O19, unchanged.

### Fix round 9 — audit round 9 · S `46df5629`
- `#R9-1 [P1] ✓` Reproduced: `origin/main` `ad746fd5` holds `DR-050-receipt-payment-method-schema-name.md` (BRIEF-098) and `DR-054-units-per-purchase-base-units.md` (BRIEF-110). The branch also carried this brief's `DR-050-mobile-bottom-sheet-dependency.md` and `DR-054-dev-client-tools-button-over-sheets.md`, so two numbers were each used twice.
  - Fix `fbc7cd37` (`Approved-by: Field (session)`, Field O17):
    - DR-050 → **DR-061** and DR-054 → **DR-062**. Both numbers are free on `origin/main`, on every remote branch and in every local checkout; the only `DR-06x` on any ref is this brief's DR-060.
    - Each DR file gets `git mv`, a new title and one renumber note; Status and the Decision section are untouched.
    - Comments in `ui/sheet-inputs.tsx:8` and `order-entry/ItemSheet.tsx:120` point at the new numbers.
    - Brief §9 B6 updated, plus changelog row 217.
  - Handoff: current text now names DR-061 / DR-062; older *Owner approvals* rows keep the old number with "(now DR-0xx)".
  - Pass: `grep -rn "DR-050\|DR-054"` over `app/` and `docs/` now finds only:
    - `main`'s two DRs and the briefs, code and audits that mean them (BRIEF-098, -110, -113, -127);
    - the two renumber notes, changelog row 217 and the "(now …)" annotations;
    - DR-061's own Decision-section date line, left as is ("Do NOT touch … the Decision section").
- Found, not fixed: `docs/decisions/DR-057-metee-decides-in-design.md:11` (`main`'s file, not this brief's) still names "DR-054 dev-client tools button", which is now DR-062. Field / the planner may update it on `main`. R5-2 `Suggest`, O18 and O19 are unchanged.
- Gates (`app/mobile`): `pnpm lint` 0 · `pnpm typecheck` 0 · `npx jest --maxWorkers=2` 33 suites / 170 tests passed · `pnpm export:check` 0. Prettier is clean on both touched comment files. The code change is comments only.
