# Handoff — BRIEF-126 Stock list fixes (DEFECT-019 / 020 / 021)

| | |
|---|---|
| **Implementer** | kj (Claude Code) · **Brief revision** 2 · **Date** 2026-12-12 |
| **Branch** | `fix/BRIEF-126-stock-list` (worktree `.worktrees/BRIEF-126`) |
| **Status** | Audit PASS |

**Work commit:** `f3923459022b32ce1dfe0413797ca8174018c3d2` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48977271562 (green; e2e skipped in CI)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/frontend lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Unit | `pnpm --filter @bar/frontend test` | 0 | 559 passed (114 files) |
| e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 292 passed (full run at `1fe3ee6`) |

An earlier full run at `2caf926` had 284 passed · 8 failed (load average ≈ 32): events-report AC 1 18:00 · menu-editor "adds an item" · order-entry-stock AC 4 · pos-permissions staff URL · purchasing-orders AC 1 owner · purchasing-receipts AC 14 blocked dialog · purchasing-receive AC 8 defaults · purchasing-reorder AC 7 owner — each a click whose page change did not arrive in time, in files this branch does not edit; alone: 108 passed. The full run above is the clean one.

**CI does not run e2e at the moment** (repo variable `SKIP_E2E=TRUE`, `ci.yml` "TEMP until 2026-12-14"), so brief §5's "CI on S is the clean full run" does not hold: the local run above is the only full e2e proof.

## Acceptance lock
CI run on the lock commit: https://github.com/khaijeaw65/bar-management-system/actions/runs/48975143361 — green, because e2e is skipped there; the red output below is from the local run.
Lock commit `4f3e1edfb932596333d8e6a096db5cce8a216256` (pushed right after Step 0) — 7 red on assertions, 13 passed:
```text
AC-1, stock-open AC-8 : toBeVisible — Gin's เปิดของใหม่ button: element(s) not found
AC-2                  : Expected "หมด — รอรับของ" · Received "หมด — รอรับของ (ปิดขายอัตโนมัติอยู่)"
AC-3 (bar, manager)   : Expected substring "−20 ml" · Received "…-20 ml…"
AC-4                  : name link width Expected >= 200 · Received 0
AC-6                  : list "รายการสต็อก": element(s) not found
```
Already true before the change: AC-5 (the 1280 table).

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `4f3e1ed` | `app/frontend/e2e/stock-open.spec.ts` AC-8: Gin moves out of the no-button list, gains a button assertion, new title (brief §9 P-7) | 2026-12-12 |

## Pre-handoff review
subagent · opus (builder: sonnet) · 0 Must · 4 Suggest: 1 fixed (S2, mock unit test), 3 open · 2026-12-12. Open: S1 the AC-6 Gin "หมด" check also matches the open text (locked file, badge is visible in `AC6-stock-owner-390.png`) · S3 the two 390 findings are not logged as a defect yet · S4 `StockCards.tsx` holds `StockCard` and `StockCards` (FE-03).

## Brief check
pass · 2026-12-12 — gaps found: 0. Gate baseline on `main`: green (CI run 48972252067 on cef6892).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Card markup | `li` card with a chevron, as `ListPhone.dc.html`; the figure reads "คงเหลือ <amount>" | a card has no column header to name the number; the board prefixes its own word |
| Mock control | `quantity` maps the item list; status follows on read | default data unchanged |
| Card / table switch | `StockList` picks `StockCards` or `StockTable` by `useIsPhone()` | same props |
| Below-1280 flag | `StockTable` reads `useIsBelowXl()` once and passes `belowXl` to each row | one media listener, not one per row |
| Spec helpers | rows found by name link (manager) or exact row header (bar) | brief §10 row locator bound |

## Questions the brief did not answer
none

## Read beyond the Read list
`CD-16/project/Screen.dc.html` phone card block (~:111-126) — the card's lines and spacing live there, `ListPhone.dc.html` only imports it.

## Run proof
Isolated stack (brief §7): Postgres 55126, Redis 56126, API 3261, web 3260; migrations + `seed:venue` + `seed:menu`; `GET /api/health` 200, db up. Data set through the API: Gin (A, ขวด 700, opening 700, auto-86), เนโกรนี = Gin 30, one open, 24 × เนโกรนี (Gin −20), claim 700 → 200. Demo names: Demo เจ้าของ / Demo พนักงาน.
- Bar row at 1280 (real app): `−20 ml`, "หมด — รอรับของ", button เปิดของใหม่, suffix count 0.
- Press: `POST /inventory/items/<Gin>/open {clientKey}` → 200, `soldBeyond: true` (720 ml sold on a 700 ml bottle) → Toast "Gin ขายเกิน 1 ขวด" with เลิกทำ.
- Owner `GET /api/inventory/overrides`: `"status":"met","resolvedByType":"container_open","resolvedAt":"2026-12-12T12:49:46.971Z"`.
- Owner list: name links 320 px at 1024, 192 px at 1280. At 390, cards.
- Teardown: servers stopped, both containers removed, `docker ps --filter name=bar-fix-126` empty.

Before shots: `.field-kit/proof/before-owner-1024.png` · `.field-kit/proof/before-owner-390.png` · `.field-kit/proof/before-bar-out-1280.png`.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `stock-list-fixes` AC-1 · `stock-open` AC-8 · live open 200 | `.field-kit/proof/AC1-stock-bar-out-button.png` · `.field-kit/proof/AC1-stock-bar-open-toast.png` |
| 2 | ✅ | AC-2 · `open-copy.test.ts` | `.field-kit/proof/AC2-stock-bar-no-suffix.png` |
| 3 | ✅ | AC-3 ×2 · `stock.test.ts` · live row text holds U+2212 | `.field-kit/proof/AC3-stock-bar-minus.png` |
| 4 | ✅ | AC-4 | `.field-kit/proof/AC4-stock-owner-1024.png` |
| 5 | ✅ | AC-5 · `stock-items`, `stock-open` unchanged apart from P-7 | `.field-kit/proof/AC5-stock-owner-1280.png` |
| 6 | ✅ | AC-6 (mock: list scrollWidth ≤ clientWidth, Jameson's button inside 0…390) | `.field-kit/proof/AC6-stock-owner-390.png` |
| 7 | ✅ | gates above (see the e2e note) | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** brief §5 expects CI to run the full e2e; it is skipped by `SKIP_E2E` (see Gates).
- **Compromises:** none.
- **Callers affected** (`formatStock` now writes U+2212 below zero): bar and manager rows, phone cards, editor `CurrentStock`, reorder desktop / phone / source cells, loss forms, `AdjustDrawer`, `useStockSave` Toast. Unit suite and e2e re-run.
- **Files outside the code map** (brief §4 / §9): none.
- **Out-of-scope defects found:** not fixed, not yet logged — at 390 the toolbar's เพิ่มรายการ button is clipped at the right edge (`StockToolbar.tsx`, visible in `before-owner-390.png` too), and the page is 610 px wide from the shell header (brief §2 *Out*).
- **Living docs updated / env keys / migrations to run:** `docs/features/stock/ui.md` R3-5 · no env keys · no migrations. The main checkout has uncommitted edits in `ui.md`; they do not touch the Rev 3 table.
