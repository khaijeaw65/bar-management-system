# DEFECT-017 — Frontend e2e red on `main`: rail counts, a link-name collision and a duplicate drawer line

| | |
|---|---|
| **Status** | In progress |
| **Fixed by** | BRIEF-099 |
| **Surface** | `app/frontend` Playwright suite (`pnpm --filter @bar/frontend test:e2e`) · **Severity** Medium — no user-facing bug; the suite is red, so every web brief's baseline fails |
| **Found** | 2026-12-11 · kj (Claude Code, BRIEF-099 seed baseline, execute §2.4) · e2e |
| **Should have been caught at** | e2e — the briefs that broke these specs ran only their own spec (BRIEF-070 handoff *Gates*: `test:e2e e2e/pos-void-comp.spec.ts`), and CI has no frontend e2e step (`.github/workflows/ci.yml:77-87` runs backend e2e only), so nothing ran the full suite before merge |

## 1. Summary
Expected: the full frontend e2e suite is green on `main`. Actual: 4 cases fail deterministically on `origin/main` `382bf3d` (re-run alone). The app behaves correctly in every case; the specs assert an older screen.

## 2. Steps to reproduce
1. `pnpm install && pnpm --filter @bar/contracts build` on `origin/main` `382bf3d`.
2. `pnpm --filter @bar/frontend test:e2e` (mocks, port 3100).

## 3. Evidence
| # | Spec | Failure |
|---|---|---|
| 1 | `e2e/pos-permissions.spec.ts:17` (staff) | rail links: expected 3, received 4 |
| 2 | `e2e/pos-permissions.spec.ts:70` (owner) | rail links: expected 5, received 6 |
| 3 | `e2e/settings.spec.ts:17` and `:28` (test at `:3`) | `getByRole('link', { name: 'โต๊ะ' })` strict-mode violation — 2 links; `:28` clicks the same link after saving and fails the same way once `:17` is fixed |
| 4 | `e2e/order-entry.spec.ts:26` (test at `:5`) | drawer `getByText(/สิงห์/)` strict-mode violation — "2× สิงห์" twice; `:27` (โมฮิโต้) has the same cause and would fail next |

Source: BRIEF-099 executor state, baseline run 2026-12-11.

## 4. Root cause
- **#1, #2** — BRIEF-073 `d8b18a4` gave the rail item ชำระเงิน an `href` (`PosRail.tsx:33`) and a route rule (`pos-routes.ts:8`, `payments:read`). Staff holds `payments:read` (`mocks/permissions.ts:20`), so staff now sees 4 links and owner 6. The spec's counts were not updated.
- **#3** — BRIEF-069 `0a4b071` added the SettingsNav tab "โต๊ะและ QR". `getByRole` matches names as substrings by default, so `{ name: 'โต๊ะ' }` now hits the rail link and the tab.
- **#4** — BRIEF-070 `07afe06` seeds T3 with an initial order whose ticket holds "2× สิงห์" and "โมฮิโต้" (`mocks/handlers.ts:228-231`, `seedInitialOrders` `:290-303`). The spec sends another สิงห์ and โมฮิโต้, so the drawer shows two matching lines for each.

## 5. Fix options
- **A (chosen by Field, 2026-12-11 — inside BRIEF-099):** fix the four assertions without weakening them, as e2e-changes with Field's approval:
  - `pos-permissions.spec.ts:17` 3 → 4 · `:70` 5 → 6
  - `settings.spec.ts:17` and `:28` `{ name: 'โต๊ะ', exact: true }`
  - `order-entry.spec.ts:26` and `:27` `toHaveCount(2)` (the seeded line plus the new one)
- **B (chosen by Field, 2026-12-11 — also inside BRIEF-099):** A, plus a frontend e2e step in CI (`.github/workflows/ci.yml` — protected, host tool, Field's OK on the exact diff), so a red suite blocks the merge next time.
