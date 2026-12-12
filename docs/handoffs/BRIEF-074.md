# Handoff — BRIEF-074 Staff app: take order ① — pick seat, menu, item sheet, cart (M6a)

| | |
|---|---|
| **Implementer** | methee (Claude Code, Opus 5.5) · **Brief revision** 4 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-074-mobile-order-menu-cart` (worktree `.worktrees/BRIEF-074`) |
| **Status** | Implemented — awaiting audit |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `<S>` · **CI run:** <url>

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
| `Approved-by: Field (session)` | `6fd8be9` | DR-048 renumbered to **DR-050** (048 and 049 already on main); Decision A recorded: `@gorhom/bottom-sheet` exact 5.2.14, with a run-proof condition (sheets open, snap, drag-dismiss on a device) | 2026-12-11 |
| `Approved-by: Field (session)` | `5174312` | Seed commit: one brief Changelog row (seeded from main 00ccdd8), no scope / AC change | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `cc8c971` | `app/mobile/jest.setup.js`: one added line `jest.mock('@gorhom/bottom-sheet', () => require('@gorhom/bottom-sheet/mock'));`; no other line, no locked test or assertion changed (diff shown first) | 2026-12-12 |
| — | — | Run proof on the emulator instead of a physical phone: Field, in session ("Run proof บน emu จากนั้น hand กลับมาหลังทำเสร็จ"), screenshot `.field-kit/proof/BRIEF-074/field-approval-runproof-emu.png` | 2026-12-11 |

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
| Sheet scrolling | RNGH `ScrollView` | DR-050 forbids direct gorhom imports (see Disclosures) |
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
- **DR-050 condition (sheets on device):**
  - Open: seat, item and cart sheets all open (`DR050-seat-sheet-open-dark.png`, `DR050-item-sheet-open-dark.png`, `AC7-cart-sheet-dark.png`).
  - Snap: a partial drag springs back on all three (`DR050-seat-sheet-mid-drag-dark.png` → `DR050-seat-sheet-snapped-back-dark.png`, `DR050-item-sheet-mid-drag-dark.png` → `DR050-item-sheet-snapped-back-dark.png`, `DR050-cart-sheet-mid-drag-dark.png` → `DR050-cart-sheet-snapped-back-dark.png`).
  - Drag-dismiss: all three close on a full drag down (`DR050-seat-sheet-drag-dismissed-dark.png`, `DR050-item-sheet-drag-dismissed-dark.png`, `DR050-cart-sheet-drag-dismissed-dark.png`).
- **Bugs the run proof found and fixed (jest mocks gorhom, so tests missed all four):**
  - `9f29056`: sheets never opened (mounted with `isOpen` already true); FAB label clipped (synthetic Thai bold).
  - `e20f287`: item-sheet footer hidden at the 70% detent (now one 92% snap point); category chips clipped (wrapper View).
- Screenshots in `.field-kit/proof/BRIEF-074/` (untracked).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs)* |
|---|---|---|---|
| 1 | ✅ | `OrderFab.test.tsx` · device: FAB opens the seat sheet | `AC1-queue-fab-dark.png`, `AC1-queue-fab-light.png` — queue with "+ ออเดอร์" |
| 2 | ✅ | `SeatSheet.test.tsx` · device: real seats grouped เคาน์เตอร์ / โต๊ะ, free seats "ให้ POS เปิด", T1 navigates | `AC2-seat-sheet-dark.png`, `AC2-seat-sheet-light.png` |
| 3 | ✅ | `order-menu.test.tsx` · device: "สั่งออเดอร์ — T1", "เริ่มต้น ฿260.00", no-result state | `AC3-menu-dark.png`, `AC3-menu-light.png`, `AC3-menu-no-result-dark.png` |
| 4 | ✅ | `order-menu.test.tsx` (no refetch) · device: chip ค็อกเทล filters | `AC4-menu-chip-cocktail-dark.png` |
| 5 | ✅ | `order-menu.test.tsx` · device: "หมด", "ยังไม่เปิดขาย" muted, ค่าเปิดขวด charge row | `AC3-menu-dark.png` (rows visible) |
| 6 | ✅ | `item-draft.test.ts`, `ItemSheet.test.tsx` · device: required error, options total ฿380.00 | `AC6-item-sheet-simple-dark.png`, `AC6-item-sheet-options-dark.png`, `AC6-item-sheet-options-filled-dark.png`, `AC6-item-sheet-required-error-dark.png`, `AC6-item-sheet-options-light.png`, `AC6-item-sheet-required-error-light.png` |
| 7 | ✅ | `cart.test.ts` · device: merge ×2, stepper, ✕, totals | `AC7-menu-cart-bar-toast-dark.png`, `AC7-menu-cart-bar-3-items-toast-dark.png`, `AC7-cart-sheet-dark.png`, `AC7-cart-stepper-plus-dark.png`, `AC7-cart-remove-line-dark.png`, `AC7-cart-sheet-light.png` |
| 8 | ✅ | `menu-fixtures.test.ts` | n/a (no screen) |
| 9 | ✅ | `cart-store.test.tsx` · device: left T1 and came back, cart kept | `AC9-cart-kept-after-leaving-visit-dark.png` |

## Disclosures
- **Spec vs reality gaps:**
  - DR-050 says "no direct gorhom import", but HeroUI's docs use gorhom's `BottomSheetScrollView` / `BottomSheetTextInput` for scrolling and keyboard handling. A plain RNGH ScrollView is used instead.
  - **Open bug: the keyboard covers inputs low in the item sheet** (notes field on โอลด์แฟชั่น: `OPEN-keyboard-covers-notes-input-dark.png`, `OPEN-keyboard-covers-name-input-dark.png`).
    - Attempt 1: HeroUI `useBottomSheetAwareHandlers` + `keyboardBehavior="interactive"`.
    - Attempt 2: `android_keyboardInputMode="adjustResize"`.
    - Both failed, so the 2-attempt stop applies and the attempts are kept in the code.
    - Inputs high in the sheet stay visible (`AC6-name-input-above-keyboard-dark.png`), and typing still works when the field is hidden.
    - The likely fix is gorhom's `BottomSheetTextInput`, which needs a Field decision on DR-050's import lock.
- **Compromises:**
  - The cart and item sheets have a single 92% snap point. CD-14 draws the cart at top 56; the item sheet's lower detent hid its footer.
  - "Snap" was proven as a partial drag that springs back.
  - The add-button label "เพิ่มลงตะกร้า · ฿380.00" wraps to 2 lines (Suggest).
- **Callers affected:** `orders-live.test.tsx`, `orders.test.tsx`, `orders-actions.test.tsx` (BRIEF-059, not locked by this brief) now mock `useRouter` in their existing expo-router mock, because the FAB is mounted in the queue.
- **Files outside the code map:**
  - `src/hooks/useKeyboardVisible.ts`: hides the cart bar while the keyboard is open (§5).
  - `src/global.css` `--font-sans-semibold` / `--font-sans-bold` tokens and `src/components/table/SeatTile.tsx` weight classes: fix the Thai label clipping.
- **Out-of-scope defects found:** other briefs' files still use `font-bold font-sans` (e.g. OrderCard) and may clip the same way on Android. Not changed, not logged yet.
- **Living docs / env keys / migrations:** none new. Running against the dev DB needed `MlInsightCore` + `EventsCore` applied (already on main).
