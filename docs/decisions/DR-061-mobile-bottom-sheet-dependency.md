# DR-061 — Staff app sheets: add the bottom-sheet library HeroUI Native needs, or build sheets on the built-in Modal

> Renumbered from DR-050 — the number is taken on main (audit #R9-1, Field O17).

| | |
|---|---|
| **Status** | Approved (A, with condition) |
| **Raised by** | methee (Claude Code, executor) · 2026-12-11 |
| **Brief / Feature** | `BRIEF-074` (also needed by BRIEF-075, BRIEF-076, BRIEF-062) · `docs/features/staff-order-entry/` |
| **Category** | Dependency · Brief deviation |

> Headlines in plain words. "Bottom sheet" = a panel that slides up from the bottom of the phone screen and can be dragged down to close.

## Context
BRIEF-074 builds three bottom sheets — seat picker, item options, cart — and CD-14 §8 maps them to the HeroUI Native `BottomSheet` component. The brief also pre-decides **no new package** (§9).

HeroUI Native 1.0.10 does not draw the sheet itself: its `BottomSheet` loads the separate library `@gorhom/bottom-sheet` through an optional-peer loader (`heroui-native/lib/module/optional/gorhom-bottom-sheet.js` — a `try { require('@gorhom/bottom-sheet') } catch {}`). That library is **not installed** in `app/mobile` — BRIEF-002 listed it as "not installed yet" (`docs/briefs/BRIEF-002-expo-scaffold.md:38`). Without it, `BottomSheet` cannot render. The Rev 1 planner check saw the `bottom-sheet` folder in `heroui-native` and took it as shipped; the optional peer was missed.

So "use `BottomSheet`" and "no new package" cannot both hold. Steps 5–7 of BRIEF-074 (seat sheet, menu → item sheet, cart sheet) wait on this; steps 0–4 (tests, tokens, item draft, cart, API + mocks) do not.

## Options

### Option A — Add `@gorhom/bottom-sheet` 5.2.14 *(`[familiar baseline]` — the component CD-14 and HeroUI Native already expect)*
- **Pros / Cons:** HeroUI Native `BottomSheet` works as designed — drag to close, snap points, keyboard handling (CD-14 §9: the item sheet rises above the keyboard), backdrop, theming from HeroUI tokens; BRIEF-075/076/062 reuse it with no extra work. / One new dependency (JS-only, uses Reanimated + Gesture Handler, both already installed: `react-native-reanimated` 4.5.1, `react-native-gesture-handler` ~2.32.0). Needs a Jest mock in `jest.setup.js` (jest config is a locked runner file after the lock — any change needs `Approved-by: Field (e2e-change)`), and a native rebuild of the dev client is **not** needed (no native code).
- **Under the hood:**
  1. `npx expo install @gorhom/bottom-sheet` in `app/mobile` → pins 5.2.14 (latest; inside HeroUI Native's peer range `^5.2.9`) in `app/mobile/package.json` + `pnpm-lock.yaml`.
  2. Screen sets `isOpen` → `BottomSheet` (HeroUI) → `@gorhom/bottom-sheet` `BottomSheetModal` → animates on the UI thread with Reanimated.
  3. Sheet content is mounted only while open (`{isOpen && …}`), so the locked BRIEF-074 tests (which look for text / testIDs) are independent of the library.
  - **Transaction boundary:** none — client UI only, no server writes in BRIEF-074.
  - **Failure & cleanup:** if the install breaks `export:check` or the Android build, revert the one dependency commit (package.json + lockfile); nothing else depends on it until steps 5–7 land.

### Option B — Build the sheets on React Native's built-in `Modal` *(no new package)*
- **Pros / Cons:** no dependency, matches the brief's "no new package" literally. / A custom component (mobile.md: "name it in the PR"): no drag-to-close, no snap points, keyboard avoidance written by hand; differs from CD-14 §8 (HeroUI `BottomSheet`), so its look and feel need Field's OK; BRIEF-075/076/062 inherit the custom sheet.
- **Under the hood:**
  1. New `src/components/ui/Sheet.tsx` wraps `<Modal transparent animationType="slide">` + a backdrop `Pressable` + a bottom-aligned `View` (tokens, `rounded-t-xl`).
  2. Screen sets `isOpen` → `Modal visible` → content renders; backdrop press / Android back → `onClose`.
  - **Transaction boundary:** none — client UI only.
  - **Failure & cleanup:** custom component only; replacing it later with Option A means touching every sheet built on it.

## Recommendation
**Option A.** The sheets are the core of the staff order flow (three in this brief, more in 075/076/062), and CD-14 was designed and approved around HeroUI's `BottomSheet` behaviour — drag down to dismiss, and the item sheet staying above the keyboard. Option B saves one JS-only package but costs a hand-built sheet that every later brief inherits and that still needs a design OK. Metee (implementer) agrees with A, 2026-12-11.

## If Approved — Locks
- `app/mobile` dependency: `@gorhom/bottom-sheet` pinned exact `5.2.14` (no `^`), used only through HeroUI Native `BottomSheet` — never imported directly in app code. A Jest mock for it may be added to `jest.setup.js` with `Approved-by: Field (e2e-change)` if the locked tests need one.

---

## Decision — Field only
**Decision:** Approved: A — add `@gorhom/bottom-sheet`, pinned exact `5.2.14` (no `^`). **Condition:** the run proof on a real device must show the item, cart and seat sheets opening, snapping and drag-dismissing; component tests alone do not count.
**Why:** Field chose the recommended option; no further reason was given in the session.
**Date:** 2026-12-11 — Field, in session (relayed by Metee into the BRIEF-074 executor session). Raised as DR-048; renumbered at Field's request — DR-048 and DR-049 are both taken on `main`, so it took the next free number, DR-050.

## Amendment 1 — Field only
**Decision:** gorhom's `BottomSheetTextInput` and `BottomSheetScrollView` may be imported directly from `@gorhom/bottom-sheet`, but **only** in one wrapper file, `app/mobile/src/components/ui/sheet-inputs.tsx`. Every other direct gorhom import stays forbidden; screens use the wrapper.
**Why:** BRIEF-074 audit round 1 #1 [U1]: inside the HeroUI sheet, inputs low in the item sheet (notes, new name) stayed under the keyboard after two attempts with HeroUI's own handlers (`useBottomSheetAwareHandlers`, `keyboardBehavior`, `android_keyboardInputMode`). gorhom's keyboard handling tracks its own text input, and HeroUI's docs use these two components for scrolling and inputs inside the sheet. Fixed in BRIEF-074, not deferred (CD-14 §9).
**Condition:** device screenshots, dark + light, of both inputs (notes, new name) above the keyboard.
**Date:** 2026-12-12 — Field, in session (relayed by Metee into the BRIEF-074 executor session).
