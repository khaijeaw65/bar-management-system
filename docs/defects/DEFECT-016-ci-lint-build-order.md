# DEFECT-016 — CI flake: mobile lint runs before `@bar/contracts` is built

| | |
|---|---|
| **Status** | In progress |
| **Fixed by** | `BRIEF-086` |
| **Surface** | CI (`.github/workflows/ci.yml` job `checks`, step *Affected lint, typecheck, test*) · `turbo.json` · `@bar/mobile#lint` · **Severity** Medium (blocks the merge gate at random; no runtime impact) |
| **Found** | 2026-12-11 · kj (Claude Code) · `pr-review` of BRIEF-085, PR #150 |
| **Should have been caught at** | not catchable — a timing race between two turbo tasks; it passes whenever `@bar/contracts:build` happens to finish first, which it did on every run until now |

## 1. Summary
Expected: `pnpm turbo run lint typecheck test --filter="...[origin/main]"` is deterministic for the same code.
Actual: `@bar/mobile#lint` fails at random with `Unable to resolve path to module '@bar/contracts'  import/no-unresolved`. The same code passed CI at BRIEF-085 S `86fc23c` (run 48659405626) and failed at H `c9c6fed` (run 48661132217). H differs from S only in `docs/audits/BRIEF-085.md` and `docs/handoffs/BRIEF-085.md`.

## 2. Steps to reproduce
1. Fresh install, so `app/packages/contracts/dist/` is missing (or move it aside).
2. `cd app/mobile && npx eslint --no-cache src/__tests__/mocks/tickets.test.ts src/lib/api/client.ts src/lib/api/auth.ts`
3. → 3 errors `import/no-unresolved '@bar/contracts'`, exit 1. With `dist/` present → exit 0.

## 3. Evidence
- CI run 48661132217, job `checks`: `app/mobile/src/__tests__/mocks/tickets.test.ts 1:34 error Unable to resolve path to module '@bar/contracts' import/no-unresolved` → `Failed: @bar/mobile#lint`. Only 1 of the 3 value-importing files failed, consistent with `dist/` being half-written when ESLint resolved it.
- Local repro (worktree `.worktrees/BRIEF-085`, 2026-12-11): dist present → exit 0; dist absent → exit 1, 3 errors (`tickets.test.ts:1:34`, `lib/api/auth.ts:6:8`, `lib/api/client.ts:2:43`). `import type` lines are not reported.
- Frontend lint with dist absent (`src/mocks/customer.ts`, `menu.ts`, `iam.ts`) → exit 0: `eslint-config-next` does not enable `import/no-unresolved`. Backend and contracts lint use oxlint, which does not resolve modules. Only mobile is exposed.

## 4. Root cause
`turbo.json` `"lint": {}` has no `"dependsOn": ["^build"]`, unlike `test` and `typecheck`. So turbo may start `@bar/mobile#lint` in parallel with `@bar/contracts#build`. `eslint-config-expo` enables `import/no-unresolved`, which resolves `@bar/contracts` through its `package.json` `main` / `types` → `./dist/index.js` / `./dist/index.d.ts` (`app/packages/contracts/package.json:7-16`). The lint passes only if the build has already written `dist/`. The race has existed since `turbo.json` was added (`3be5646`); the mobile value imports of `@bar/contracts` came later (BRIEF-010 and the mobile auth brief).

## 5. Fix options
- **A (chosen by Field, in session, 2026-12-11):** `turbo.json` → `"lint": { "dependsOn": ["^build"] }`. Every lint waits for its workspace dependencies' build, like `test` and `typecheck`. One line. CI cost is near zero: the contracts build already runs for `typecheck` / `test`, and turbo runs it once. `turbo.json` is protected root config, so it needs the brief's unlock or Field's OK on the exact diff.
- **B:** Make mobile ESLint resolve `@bar/contracts` from source (a TypeScript import resolver pointed at the workspace, or an `import/ignore` / `import/core-modules` entry). Fixes only mobile, needs `eslint-import-resolver-typescript` (a new dependency → DR) or hides a real rule, and leaves the next linted package exposed the same way.
