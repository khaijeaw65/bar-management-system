# Handoff — BRIEF-095 Staff app: live menu while ordering, promo labels

| | |
|---|---|
| **Implementer** | methee (Claude Code, executor agent) · **Brief revision** 3 · **Date** 2026-12-19 |
| **Branch** | `feat/BRIEF-095-mobile-menu-live-promo` (worktree `.worktrees/BRIEF-095`) |
| **Status** | BLOCKED — §7 run proof not run (needs a real phone, POS and the seeded dev backend) |

**Work commit:** pending (this handoff commit) · **CI run:** pending

## Gates
Re-run after merging `origin/main` (merge commit `77e1cfd5`), from `.worktrees/BRIEF-095`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` (`expo lint --no-cache`) | 0 | clean. A cached run reported 28 stale `import/no-unresolved` on `@bar/contracts` in the fresh worktree; `--no-cache` after building contracts is clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean (needs `pnpm --filter @bar/contracts build` first in a fresh worktree) |
| Unit | `pnpm --filter @bar/mobile test` | 0 | 74 suites, 342 passed. One earlier full run failed `tables.test.tsx` AC-2 skeleton (timing under load); passes alone and in the next full run |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | Android export ok |

## Acceptance lock
Lock commit `7d562c97` (`test(BRIEF-095): acceptance (red)`). One later e2e change: `a3499999`, `Approved-by: Field (e2e-change)` (G2, `order-menu.test.tsx:137`).

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date | Lesson |
|---|---|---|---|---|
| Field (e2e-change) | `a3499999` | promo row shows its start time, not the not-on-sale chip (G2) | pre-merge, earlier session | — |

## Pre-handoff review
fresh subagent · standard · 0 Must fixed · 1 Suggest open (`cart.ts` 197 lines, already 184 on `main`) · 1 Suggest fixed (WHY comment at `cart.ts:87`) · 2026-12-19

## Files outside the code map
Test files and `test/menu-live.ts` (acceptance set, §6) · `src/components/order-entry/PromoLine.tsx` (extracted so `MenuRow.tsx` stays ≤ 150 lines). `src/lib/order/cart.ts` is 197 lines (184 on `main` before this brief). Not re-checked against `mobile.md` beyond that.

## Run proof
| Step (brief §7) | Result |
|---|---|
| Seed `pnpm --filter backend seed:menu`, phone menu open on T3 with ช้างดราฟต์ in the cart | not run — needs Metee's phone and dev backend |
| POS marks ช้างดราฟต์ sold out → phone row muted and cart line void within ~2 s (screen recording) | not run |
| Promo "ลีโอ 4 ขวด + ถังน้ำแข็ง" label before / after 21:00 | not run |
| Screenshots dark + light, one per screen AC | not run |

## AC check
| AC | Met? | Evidence | Screenshot |
|---|---|---|---|
| 1–4 | unit / component green | `order-menu-live`, `useMenuLive`, `promo-label`, `cart-*` tests | not captured |
| 5 | ❌ not run | run proof above | not captured |
