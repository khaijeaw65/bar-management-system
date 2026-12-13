# DR-069 — Keep one version of the React type definitions so a fresh install always typechecks

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Claude Code · 2026-12-14 |
| **Brief / Feature** | none — found while executing BRIEF-152, which changed no package or lockfile |
| **Category** | Dependency (root `package.json` and `pnpm-lock.yaml`) |

## Context
A fresh `pnpm install --frozen-lockfile` can leave the web app failing typecheck with `TS2322` at `app/frontend/src/app/pos/reports/pnl/_components/YearChart.tsx:59`. This also blocks `.githooks/pre-push` in that worktree. CI has passed with the same lockfile.

- The lockfile holds two versions of `@types/react` (the type definitions for React): 19.3.0 from `app/frontend` (`^19`) and 19.2.18 from `app/mobile` (`~19.2.2`).
- pnpm also links one of them into a shared folder (`node_modules/.pnpm/node_modules`, "hoisting") for packages that import `react` types without declaring them. `next`'s bundled `styled-jsx` is one.
- Which version gets linked is decided by the order of the workspace projects, and pnpm 10.0.0 builds that list in the order its file reads finish. So it can differ between two installs of the same lockfile.
- When 19.2.18 is linked, the web program loads both copies and they collide.

Reproduced on 2026-12-14 by delaying one project's read in a scratch copy of pnpm: with `app/frontend` listed last, the install links 19.2.18 and typecheck fails; with `app/mobile` listed last, it links 19.3.0 and passes. Nine ordinary installs on this machine all linked 19.3.0; the BRIEF-152 worktree linked 19.2.18.

## Options
All four were tried in scratch copies; web, mobile and backend typecheck passed in each. Unit tests were run for Option A only (contracts, backend, web and mobile all passed, after a frozen install; web typecheck also passed with either project read order).

### Option A — Force every package to `@types/react` 19.3.0
Add to the root `package.json`: `"pnpm": { "overrides": { "@types/react": "19.3.0" } }` and regenerate the lockfile.
- **Pros / Cons:** one line; the only package that leaves the lockfile is 19.2.18, none is added; the web app typechecks against what it uses today / the mobile app's types move from 19.2 to 19.3 while its React runtime stays 19.2.3 (Expo's dependency check, run offline, reported no issue); later upgrades of the types change this line.
- **Under the hood:**
  1. `pnpm install` reads the override and resolves every `@types/react` request to 19.3.0.
  2. The lockfile holds one copy, so either project order links the same version.
  - **Transaction boundary:** none (install time only; no runtime code changes).
  - **Failure & cleanup:** if a later upgrade needs other types, typecheck fails at that upgrade; fix by editing the override. Worktrees installed before the change pick it up on their next install.

### Option B — Force 19.2 everywhere, matching the React runtime
Override `@types/react` to `~19.2.18` and `@types/react-dom` to `~19.2.3`.
- **Pros / Cons:** types match the runtime (web 19.2.8, mobile 19.2.3) and the range Expo's template uses / two lines; the web app's types move down from 19.3 to 19.2; `@types/react-dom` 19.2.7 is new to the lockfile.
- **Under the hood:**
  1. `pnpm install` resolves both packages to 19.2.
  2. One copy of each remains.
  - **Transaction boundary:** none.
  - **Failure & cleanup:** as Option A.

### Option C — Change the mobile app's own version instead of an override *(familiar baseline)*
In `app/mobile/package.json` set `"@types/react": "~19.3.0"`.
- **Pros / Cons:** no override / nothing stops the split returning: a later Expo upgrade can set the range back to 19.2.
- **Under the hood:**
  1. `pnpm install` resolves both apps to 19.3.0.
  - **Transaction boundary:** none.
  - **Failure & cleanup:** if the range is reset, fresh installs start failing at random again until someone notices.

### Option D — Change no dependency
Keep the two copies; an affected worktree reinstalls until the link lands on 19.3.0, or pushes with `--no-verify` and says so in the handoff.
- **Pros / Cons:** no lockfile change / the failure keeps appearing at random and the pre-push gate gets skipped.

## Recommendation
Option A. It is the smallest lasting fix: one override, nothing new downloaded, and the web app is checked against the same types CI uses today. The trade-off is that the mobile app's types sit one minor version ahead of its React runtime; choose Option B if the types should follow the runtime.

## If Approved — Locks
- `@types/react` is pinned to one version for the whole workspace by `pnpm.overrides` in the root `package.json`; change the version there, not per app.

(Written for Option A or B. Options C and D lock `none`.)

---

## Decision — Field only
**Decision:** Approved: A
**Why:** Field answered "pick a" in the BRIEF-152 session, then "Yes, apply A" here after seeing the exact `package.json` diff.
**Date:** 2026-12-14
