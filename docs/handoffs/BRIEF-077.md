# Handoff — BRIEF-077 Staff app: scan a PromptPay slip at the table

| | |
|---|---|
| **Implementer** | methee (Claude Code, Sonnet; step 0a/0/1 by Antigravity) · **Brief revision** 7 · **Date** 2026-12-14 |
| **Branch** | `feat/BRIEF-077-mobile-slip-verify` (worktree `.worktrees/BRIEF-077`) |
| **Status** | BLOCKED — run proof (AC 8) not run: needs a physical Android phone, a dev build, and two real ฿1 transfers |

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | no errors, no warnings |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |
| Unit | `pnpm --filter @bar/mobile test` | 0 | 65 suites / 300 tests passed |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | with `expo-camera`, `expo-image-manipulator`, `expo-file-system` |

## Acceptance lock
Lock commit `e3def074` (pushed after Step 0). Later locked-file changes are listed under Owner approvals.

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date |
|---|---|---|---|
| Approved-by: Metee (session) | `4945a4d5` | `@types/node ^24` devDependency + `tsconfig` `types: ["node","jest"]` (TypeScript 6 includes no `@types` by default; the locked `slip-copy.test.ts` uses `node:fs`) | 2026-12-14 |
| Approved-by: Metee (e2e-change) | `6de78d61` | `slip-scanner.test.tsx`: `await render` / `await fireEvent.press` (RNTL v14 is async — un-awaited press left later tests unrendered), `beforeEach` resets; `resize-slip-image.test.ts`: import order (lint) | 2026-12-14 |

## Builder's choices
| Item | Chosen | Why |
|---|---|---|
| Scanner single-read lock | `useRef` in `useSlipScanner` | camera fires several reads before a re-render |
| State machine split | `useSlipScanner` (phase, mode), `useSlipPermission`, `SlipCamera`, `SlipResult`, `SlipSuccess` | route ≤ 100 lines (90) |
| `PartPicker` | inside the same RN `Modal` as the summary sheet | no second native window |
| 0-parts / load-failure message | inline Alert in the sheet (not a Toast) | `ui.md` Rev 7 fix; Toast renders under the Modal |
| Tables refetch on 0 parts | `queryClient.prefetchQuery(TABLES_KEY, staleTime 0)` | fetches without a mounted observer, never rejects |

## Questions the brief did not answer
none

## Read beyond the Read list
`docs/rules/mobile.md` limits; TypeScript 6 `types` default (to make `@types/node` visible).

## Run proof
**Not run.** Mock-mode only (`EXPO_PUBLIC_USE_MOCKS=1` has `verifyMockSlip` + `setMockSlipOutcome`). Still to do on a phone: POS creates a PromptPay QR for T3 → real ฿1 transfer → scan → POS shows "ยืนยันสลิปแล้ว" within ~2 s; scan the same slip again → "สลิปนี้ใช้แล้ว"; second ฿1 confirmed with "ถ่ายรูปแทน". Screenshots dark + light per screen AC into `.field-kit/proof/`; screenshots of `LoginView`, `IssueAlert`, `ConnectionBanner` (F4: warning colours restyled).

## AC check
| AC | Met? | Evidence |
|---|---|---|
| 1, 2 | ✅ tests | `table-summary-slip.test.tsx`, `pending-parts.test.ts` |
| 3–7, 9 | ✅ tests | `slip-scanner.test.tsx`, `slip-copy.test.ts`, `resize-slip-image.test.ts` |
| 8 | ❌ not run | real device + real ฿1 transfers; screenshots for screen ACs also missing → BLOCKED |

## Disclosures
- **Compromises:** icons from the board are not drawn (result panels are text + HeroUI Alert); the photo/`ถ่ายรูปสลิป` shutter is a plain Pressable.
- **Files outside the code map:** `src/hooks/useSlipPermission.ts`, `src/components/payment/SlipSuccess.tsx`, `src/components/table/SummaryPaymentActions.tsx`, `src/lib/payments/discard-slip-files.ts` — split to keep route/component size limits; `tsconfig.json` (types).
- **Living docs / env / packages:** `expo-camera ~57.0.6`, `expo-image-manipulator ~57.0.23`, `expo-file-system ~57.0.7`, `@types/node ^24`; new Android dev build required.
