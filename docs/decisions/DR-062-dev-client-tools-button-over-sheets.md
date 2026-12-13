# DR-062 — The gear over the sheets is Expo's developer tools button, not app code

> Renumbered from DR-054 — the number is taken on main (audit #R9-1, Field O17).

| | |
|---|---|
| **Status** | Approved — A |
| **Raised by** | methee (Claude Code, executor) · 2026-12-12 |
| **Brief / Feature** | `BRIEF-074` §9 B6 O5(a) · `docs/features/staff-order-entry/` |
| **Category** | Brief deviation |

## Context
B6 O5(a) asks that "the global gear button never draws over an open sheet", by z-order or by hiding it while a sheet is open. The gear in the screenshots is not part of the app. It is the floating "tools" button of the Expo development client (the debug-only app shell used to load the app from Metro): `expo-dev-menu` `android/src/debug/.../fab/MovableFloatingActionButton.kt`, shown when the dev menu's *Show tools button* preference (`DevMenuPreferences.showFab`) is on. It is drawn by native code above the whole React Native view, so no app z-index can go above it, and app code has no API to hide it. It exists only in debug builds; a release / preview build has no gear. So O5(a) cannot be met as written.

## Options

### Option A — Close O5(a) as "not app code" *[familiar baseline]*
- **Pros / Cons:** no code; the demo build (release / preview) has no gear / the gear still overlaps sheets while developing.
- **Under the hood:**
  1. No app change. Proof screenshots are taken with the dev menu's *Show tools button* switched off (the dev menu is opened by shaking or `adb shell input keyevent 82`).
  - **Transaction boundary:** none (UI only).
  - **Failure & cleanup:** none — a device setting of the dev client, turned back on after the proof.

### Option B — Hide it from app code while a sheet is open
- **Pros / Cons:** matches the B6 wording / needs a native call into `expo-dev-menu` internals that are not a public JS API (an unlisted import, likely a patch or config plugin → itself a dependency / Guard decision), dead in release builds.
- **Under the hood:**
  1. Sheet opens → app calls a native method to set `showFab = false` → sheet closes → set it back.
  - **Transaction boundary:** none.
  - **Failure & cleanup:** if the app crashes while a sheet is open, the preference stays off until changed in the dev menu.

## Recommendation
Option A: the gear is a developer tool that release builds never show; hiding it from app code means reaching into dev-client internals for no user-visible gain. O5(b) and O5(c) are fixed in the app as B6 asks.

## If Approved — Locks
none

---

## Decision — Field only
**Decision:** Approved: A — close BRIEF-074 B6 O5(a) as "not app code". Proof screenshots
are taken with the dev menu's *Show tools button* off; no app change.
**Why:** the gear is the Expo dev client's native tools button, drawn above the whole
React Native view and absent from release / preview builds; hiding it from app code would
need dev-client internals (a dependency / Guard decision) for no user-visible gain.
**Date:** 2026-12-12 — Field, in session.
