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
Android emulator `Medium_Phone_API_36.1` (not a real phone), dev client against branch `4cf5dc6d`, backend on a throwaway Postgres (port 5433, `seed:menu` + `seed:venue`), ngrok tunnel, web POS on `localhost:3010` as the Demo owner account. Not run on a real device.

| Step (brief §7) | Result |
|---|---|
| Seed menu, phone menu open on T3 with ช้างดราฟต์ in the cart | done — cart bar "ตะกร้า 1 รายการ · ฿120.00", badge 1 on the row |
| POS marks ช้างดราฟต์ sold out → phone row muted and cart line void within ~2 s | **partial** — run 1 (with a 1-frame/s capture loop running): POS 12:16:27.6, app refetched 12:16:37, row muted by 12:17:02 (~35 s). Run 2 (light measurement): POS 12:19:35.6, app refetch 12:19:36 (≤ 1 s), row still normal at +3.2 s, muted at +6.6 s. Cart bar shows "0 รายการ · ฿0.00" after the update. Not within ~2 s as measured; emulator and screencap load may account for part of it — not separated |
| Promo label before / after its window | done — out-of-window "โปร · เริ่ม 17:00" / "โปร · เริ่ม 22:00" at 12:00, then in-window "โปร · ถึง 21:00" (full-colour row) after I widened the first window to 11:00–21:00 directly in the throwaway proof DB (not shared data), picked up by the 60 s refetch |
| Cart void copy "หมดแล้ว — ลบออกเพื่อส่งต่อ" on the cart line | done — cart panel shows the red void line, price struck through, "ลบออก" button, send-order button disabled (dark + light) |
| Socket-down notice after > 3 s (AC4) | done — Wi-Fi + data off 12 s: banner "การเชื่อมต่อขาด …" shown; network restored: banner gone, menu refetched (200/304 at 12:22:48) |
| Screenshots dark + light, one per screen AC | AC1 dark + light, AC4 light, AC3 out-of-window dark, AC3 in-window light (`.field-kit/proof/`); in-window dark capture taken but not reviewed |

## AC check
| AC | Met? | Evidence | Screenshot |
|---|---|---|---|
| 1 | yes for behaviour (row muted "หมด", cart 0, void copy + disabled send); timing 3–7 s (light run) / ~35 s (loaded run), see AC5 | tests + run proof above | `AC1-before-soldout-dark.png`, `AC1-t+9s-row-muted-dark.png`, `AC1-t+35s-row-muted-cart-0-dark.png`, `AC1-cart-void-copy-dark.png`, `AC1-cart-void-copy-light.png`, `AC1-row-muted-light.png` |
| 2 | unit only (60 s refetch seen in the tunnel log: 304 every ~60 s while the route was open); unmount case not run | `useMenuLive.test.tsx` | n/a |
| 3 | yes — both labels seen on device | `promo-label.test.ts` + run proof | `AC3-menu-promo-outwindow-dark.png`, `AC3-menu-promo-inwindow-light.png` |
| 4 | yes — banner after > 3 s offline, cleared on reconnect with a refetch | `order-menu-live.test.tsx` + run proof | `AC4-socket-down-banner-light.png`, `AC4-reconnected-light.png` |
| 5 | ❌ not met as measured on emulator (~2 s needs a real phone) | run proof above | n/a |

Environment notes: `adb input tap` did not open menu rows in the emulator (a hand tap did), so the cart step was done by the owner by hand. The proof stack (throwaway Postgres 5433, API, ngrok, Metro, web) was started from this session and is stopped at the end.
