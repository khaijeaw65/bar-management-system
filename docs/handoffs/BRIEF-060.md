# Handoff — BRIEF-060 Staff app: order detail + report / resolve issue (M4)

| | |
|---|---|
| **Implementer** | methee (Claude Code on Metee's Mac — executor per DR-030) · **Brief revision** 1 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-060-mobile-detail-issue` (worktree `.worktrees/BRIEF-060`) — **stacked on `feat/BRIEF-059-mobile-queue-live-actions`** (see *Blockers*) |
| **Status** | **BLOCKED** — code, tests and the four mobile gates are green; AC-10 (device run), the AC-11 mock-mode app smoke, the result screenshots and the local Sonar scan are **not run** (see *Not run*) |

> After the push, **Work commit** and **CI run** are appended below (uncommitted — they land in the ship commit H).

## Brief check
2026-12-11 — `bash scripts/field-kit/check-brief.sh docs/briefs/BRIEF-060-mobile-detail-issue.md` → pass (no vague wording). Walk against `reviews.md` §2: BR-5 gap — *Depends on* BRIEF-059 not merged (Blocker 1); BR-7 run proof needs the dev stack + LINE sign-in (Blocker 2). No other gap; the brief was not edited.

## Blockers
1. **Depends on BRIEF-059 merged — it is not.** PR #158 (059) is open, CI green, waiting for `pr-review`. Metee asked to start 060 anyway ("ทำ brief-060", 2026-12-11), so this branch merges `origin/feat/BRIEF-059-mobile-queue-live-actions` at `a1a3c43` (merge commit `e31b3c2`) and builds on it. **This branch must not merge before 059.** If 059 changes during its review, merge `origin/main` again after 059 lands and re-run the gates. No DR raised: the brief and its contracts are unchanged; only the start order differs. Field to confirm.
2. **Run proof not run** — AC-10 needs the dev stack (Docker Postgres + Redis, backend, POS web, ngrok) and a LINE sign-in on the phone / emulator; Docker was not running and the sign-in is the owner's. Same for the AC-11 app smoke and the screenshots.
3. **Local Sonar not run** — `pnpm sonar` needs the local SonarQube container (Docker off). The brief requires it ("always for Metee").

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Unit / component | `pnpm --filter @bar/mobile test` | 0 | 24 suites, 130 passed (after both review rounds; 128 / 128 twice back to back before them). Jest prints act() / HeroUI colorKit `console.error` noise from the test environment; exit 0 |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | Android bundle exported to `.expo-export` |
| Sonar | `pnpm sonar` | — | **not run** (Blocker 3) |

Baseline on the untouched worktree (`e31b3c2` = origin/main `6d62154` + 059 `a1a3c43`): lint 0 · typecheck 0 · test 19 suites / 92 passed · export 0. Setup notes: a fresh worktree needs `pnpm --filter @bar/contracts build` before lint / typecheck resolve `@bar/contracts`; the first `expo lint` run cached the unresolved state, so lint stayed red until `npx expo lint --no-cache` once — no code change. No `--no-verify`.

## Acceptance lock
None — BRIEF-060 finishes under Rev 23 (workflow §6 *Finish under Rev 23*, `LEGACY_BRIEFS` in `ci.yml`). Tests were still written first: `65df358 test(BRIEF-060): acceptance (red)` (pushed). Red output: all three suites failed to run on `Cannot find module` (`lib/tickets/change-notices`, `app/ticket/[ticketId]`) — the modules did not exist yet, so the red is a missing-module red, not an assertion red.
After the lock-style commit the acceptance files changed once, **mechanics only, no assertion added, removed or loosened** — `2b0fe07`:
- `jest.mock('lucide-react-native')` (same pattern as `orders-live.test.tsx`);
- HeroUI `RadioGroup.Item` has no `onPress` for `fireEvent.press`, and `fireEvent.press` on a Button inside the `Modal` left its press feedback pending and broke the next test's render → those presses use `userEvent.press`;
- the AC-4 "footer + read-only" case split into two tests (a mid-test `cleanup()` aborts later `waitFor`);
- `findBy` for footer buttons, which wait on the permissions query (raced under the full parallel run).

## Owner approvals
| Trailer | Commit | What | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | this commit | Code was built on Rev 1 before Rev 3 was seeded: fix to Rev 4 on this branch; audit round-1 fixes stand only where they do not conflict with Rev 4; next audit is full, against Rev 4 | 2026-12-12 |
| `Approved-by: Field (session)` | this commit | Acceptance set §6 locked now, after most code exists (test-after deviation): red expected only on the Rev 4 deltas; after the lock, test changes need `Approved-by: Field (e2e-change)` | 2026-12-12 |
| `Approved-by: Field (session)` | this commit | Brief Rev 4: H7 reuse of 062's `formatClock` / `TicketStatusChip`; §6 times via `formatClock` | 2026-12-12 |

## Builder's choices
| Item | Chosen | Why |
|---|---|---|
| Issue sheet | React Native `Modal` (slide, `KeyboardAvoidingView`) | HeroUI Native 1.0.10 `BottomSheet` needs the optional peer `@gorhom/bottom-sheet`, which is not installed; brief §7 pre-decides the `Modal` fallback. No package added. |
| Report reason | no reason preselected; "รายงานปัญหา" disabled until one is chosen | avoids a wrong reason sent by an accidental tap |
| Picked line | optional `RadioGroup` of non-cancelled lines; cannot be cleared once picked (close and reopen the sheet) | HeroUI RadioGroup has no deselect; adding a "none" option would invent copy |
| Sheet validation | `FlagIssueRequestSchema.safeParse` (server's own rule); error text is CD-08's "กรอกรายละเอียดเมื่อเลือก อื่นๆ", not the schema's "ต้องระบุหมายเหตุ" | brief §6 "CD-08 §6 wins" |
| Issue Alert | one warning `Alert`: title "มีปัญหากับออเดอร์นี้", description "{item} · {reason}" (+ the note when given) — this is also the AC-5 "Alert {item} · {reason}" | CD-08 issue·2 shows both on one banner |
| Escalated badge | `Chip` in the making / info tone, "ส่งให้ POS แล้ว"; hint under the buttons switches to "ถ้าแก้เองได้แล้ว กดเพื่อทำต่อ — POS จะเห็นว่าแก้แล้ว" | CD-08 §8: badge tone info = making |
| POS cancel reason | AdjustmentReason → same Thai labels as the POS void dialog (`app/frontend/src/lib/api/void-comp.ts`); unknown reason string shown as is; no reason → "ยกเลิกโดย POS 20:41" only | one term per concept (mobile.md *Language*) |
| Change-notice Toasts | default duration; sold-out = `warning`, POS resolved = `default` (HeroUI has no `info`) | 059 convention; CD-08 asks persistent only for call-staff and 409 |
| When notices run | query-cache subscription on `['tickets','queue']`, fetch results only (`action.manual` skipped): the phone's own `setQueryData` after a tap moves the baseline but never notifies | otherwise "แก้แล้ว ทำต่อ" on an escalated ticket would announce "POS แก้ … แล้ว" |
| Detail data | queue cache first (live); not there → `GET /orders/:orderId` once the queue has answered; key `['orders','order',id]` | brief §2; mobile.md query keys |
| Shared code from 059 | `TicketStatusChip` extracted from `OrderCard` (same map, same testIDs); `useTicketAction` now exports `replaceTicket`, `handleActionError` (`action: NextAction \| null`, `null` = issue flow → never the "taken by" Toast) | detail reuses the M3 chip and the M3 error Toasts (AC-7 "M3 Toast rules apply") |
| Jest config | `app/mobile/jest.config.js`: `standard-navigation` added to `transformIgnorePatterns` | the queue now imports `expo-router` (card tap); 059's `orders*.test.tsx` render `OrdersScreen` without mocking the router, and `expo-router`'s dependency ships untranspiled ESM. Fixing the config keeps 059's tests untouched. |

## Questions the brief did not answer
1. **Sold-out on a ticket's last waiting line** — the ticket becomes `cancelled` and leaves `GET /tickets?status=pending,accepted,ready,issue`, so `changeNotices(before, after)` never sees the struck line and no "แจ้งลูกค้าโต๊ะ …" Toast shows. Fixing it needs either `cancelled` in the queue query or using the WS payload — both outside this brief (contract / M3 rule "events only notify"). Not built; Field to decide (CD-08 §4 row "Sold out (86)").
2. **Multiple newly cancelled lines in one POS resolution** — names joined with ", " in one Toast ("A, B ถูกยกเลิก — แจ้งลูกค้าโต๊ะ T2").
3. **Detail link params** — both `ticketId` and `orderId` must be UUIDs (parsed at the route); a bad link shows "โหลดออเดอร์ไม่สำเร็จ" with no retry. A future push deep link must pass `orderId` too.
4. **"POS แก้ #n แล้ว" when a colleague's phone resolved it** — an escalated `issue` → `accepted` is announced as a POS resolution even when another phone pressed "แก้แล้ว ทำต่อ"; the ticket snapshot carries no resolver, so the phone cannot tell (CD-08 R12). Needs a resolver field (contract) — Field to decide.
5. **Refetch racing the phone's own write** — a queue refetch started before the phone's own flag / resolve and finishing after it can reset the notice baseline to the older state, so the next refetch may raise one false Toast. Not seen in tests; fix would be `cancelQueries` in `onMutate`.
6. **Session expiry on detail** — `/ticket/[ticketId]` sits outside `(tabs)`, and the 059 `AuthGate` (`components/auth/AuthGate.tsx:17-18`) redirects only when `segments[0] === '(tabs)'`, so a session that expires on detail does not redirect to login·5. Not changed here — Field to decide.
7. **409 on flag / resolve with detail served from the order cache** — only the queue is refetched; a detail opened from `GET /orders` keeps its data until reopened.
8. **Split suffix** — from the order cache, `isSplit` counts all the order's tickets (sent ones too); from the queue it counts active tickets only, so card and detail can differ on the station suffix for a partly served split order.
9. **Skeleton flash after "เสิร์ฟแล้ว" from detail** — the sent ticket leaves the queue, so detail shows the skeleton until `GET /orders` answers, then the sent footer. Writing the updated ticket into the order cache on success would skip it.

## AC check
| AC | Proof | Result |
|---|---|---|
| AC-1 | `ticket-detail.test.tsx` — card tap opens detail, button acts without opening; header, seat line, chip, "3 รายการ · 4 ชิ้น", lines in entry order, modifiers, notes | ✅ test · screenshot **not taken** |
| AC-2 | `ticket-detail.test.tsx` — not cached → `GET /orders/:orderId` once; loading; network error → Alert + "ลองอีกครั้ง" → second call shows the ticket | ✅ test · screenshot **not taken** |
| AC-3 | `ticket-detail.test.tsx` — "ยกเลิกโดย POS 20:41 · ลูกค้าเปลี่ยนใจ" / "ยกเลิก · ของหมด (อัตโนมัติ)", both struck; summary excludes them | ✅ test · screenshot **not taken** |
| AC-4 | `ticket-detail.test.tsx` — sent "เสิร์ฟเมื่อ 20:41 น. · ไม่มีการทำงานต่อ" no buttons; next step + "รายงานปัญหา"; read-only notice no buttons; footer step → `/send`, sent footer "เสิร์ฟเมื่อ 20:50 น. · ไม่มีการทำงานต่อ", buttons gone, success Toast; a link without a valid `orderId` → load-failed Alert, no retry, no request | ✅ test · screenshot **not taken** |
| AC-5 | `issue-sheet.test.tsx` — reasons + non-cancelled lines only; อื่นๆ + blank → field error, no request; ของหมด + line → one `flag-issue {reason, itemId}`, sheet closes, chip มีปัญหา, Alert "จินโทนิค · ของหมด"; ยกเลิก → no request | ✅ test · screenshot **not taken** |
| AC-6 | `issue-sheet.test.tsx` — ส่งให้ POS → one `resolve {escalate}`, badge, only แก้แล้ว ทำต่อ; แก้แล้ว ทำต่อ → one `resolve {substitute}`, chip กำลังเตรียม; escalated ticket opens escalated | ✅ test · screenshot **not taken** |
| AC-7 | `issue-sheet.test.tsx` — 409 / network on flag: sheet stays with reason + note, warning / danger Toast; on resolve: buttons and issue state unchanged + Toast | ✅ test |
| AC-8 | `change-notices.test.ts` (a)–(d) + POS-cancel-not-system, non-escalated issue, brand-new ticket; `useChangeNotices.test.tsx` — first load silent, refetch → one Toast, same refetch → none, own cache write → none | ✅ test |
| AC-9 | `ticket-detail.test.tsx` — issue card "ดูปัญหา" opens detail | ✅ test · screenshot **not taken** |
| AC-10 | real device J2 + sold-out | ❌ **not run** (Blocker 2) |
| AC-11 | gates green; mock flag / resolve / order update the mock store (`mocks/ticket-issues.test.ts`); `EXPO_PUBLIC_USE_MOCKS=1` app smoke | gates ✅ · mock store ✅ · app smoke ❌ **not run** |

## Not run
| What | Needs | Next |
|---|---|---|
| AC-10 J2 on the dev stack + sold-out Toast, screen recording | Docker (Postgres + Redis), backend, POS web, ngrok, emulator / phone with LINE sign-in; a menu item set sold out on POS with a waiting order | Metee on the Mac (059 used emulator `Medium_Phone_API_36.1`, Field accepted emulator for 059) |
| AC-11 app smoke `EXPO_PUBLIC_USE_MOCKS=1` | emulator + dev client | same session |
| Result screenshots — detail (pending / accepted / issue / escalated / sent / read-only), sheet (default, อื่นๆ error with keyboard open), queue card "ดูปัญหา", dark + light → `.field-kit/proof/AC<n>-<screen>-<state>.png` | the running app | same session; also check the sheet above the Android keyboard (brief §7 *Likely DRs*) |
| `pnpm sonar` (+ mobile override scan as in 059) | local SonarQube | when Docker is up |

## Read beyond the Read list
The brief has no Read list (old template). Read: `docs/rules/mobile.md`; `docs/design/CD-08-handoff.md` §2, §4, §6–§9; `docs/design/CD-08-staff-app-core.md` prompts 3–4 and `docs/briefs/ui/staff-mobile.md` (detail / issue layout); `app/packages/contracts/src/schemas/orders.ts`; backend `ticket-transition.ts` + `ticket.service.ts` (issue rules and error codes, to mirror them in the mock); web `void-comp.ts` (reason labels); BRIEF-059 handoff (format, Rev 23 lock rule).

## Disclosures
- **Acceptance assertion changed after the red commit (one):** AC-8 (a) in `change-notices.test.ts` and its echo in `useChangeNotices.test.tsx` were written from brief §2's sold-out wording ("แจ้งลูกค้าโต๊ะ {seat}" / "{item} · ของหมด (อัตโนมัติ)"). CD-08 §6 (Strings, handoff line 121) says "{item} หมด — ยกเลิกอัตโนมัติ {n} รายการ" / "#{n} · {station} · แจ้งลูกค้าโต๊ะ {seat}", and brief §6 says CD-08 §6 wins. Code and both assertions moved to the CD-08 §6 string in `9b60ec0` (found by the pre-handoff review); "{station}" only on a split order (R18, same as the card), with one added split-order test, in `3062028`. Field to confirm. One Toast per item per ticket; `{n}` = number of lines of that item cancelled.
- **Learning-mode line in the brief** ("Metee writes ≥ 70 %… sheet validation, `changeNotices` and all tests himself") is superseded by DR-030 (agents write 100 % of app code; Metee reviews). All code and tests here were written by the agent. AI usage: **High** — everything; Metee reviews. Suggested G3 walkthrough topic stays: how `changeNotices` avoids duplicate Toasts (it diffs two snapshots, so an unchanged refetch yields nothing; the hook skips the phone's own cache writes).
- **Files outside the brief's §2 list** (the brief has no code map), each needed by an AC:
  | File | Why |
  |---|---|
  | `app/mobile/src/lib/api/orders.ts`, `mocks/orders.ts` | `getOrder` for the detail fallback (AC-2) and its mock (AC-11) |
  | `app/mobile/src/lib/utils/format.ts` (shared since BRIEF-010) | `clockTime()` for "ยกเลิกโดย POS 20:41" and "เสิร์ฟเมื่อ 20:41 น." |
  | `app/mobile/src/lib/tickets/seat-line.ts` (059) | `STATION_LABEL` exported for the sold-out Toast's "{station}" |
  | `app/mobile/jest.config.js` | `standard-navigation` transformed (see Builder's choices) |
  | `app/mobile/test/detailHarness.tsx` | test-only transport stub shared by the two detail suites |
- **Files from BRIEF-059 touched** (needed by this brief, behaviour unchanged, 059 tests green): `OrderCard.tsx` (wrapped in a `Pressable`, chip moved to `TicketStatusChip`), `QueueList.tsx` (card tap + "ดูปัญหา" footer), `useTicketAction.ts` (exports), `(tabs)/_layout.tsx` (mounts `useChangeNotices`), `mocks/tickets.ts` (issue mocks + snapshot), `lib/api/tickets.ts` (two calls).
- No backend, frontend or contracts change. No package added. No protected file touched.

## Pre-handoff review
Reviewer: subagent (fresh context, read-only, `reviews.md` §5) on `git diff e31b3c2..HEAD` · 2026-12-11 · **4 Must · 12 Suggest**.
- Must fixed (`9b60ec0` + this handoff): sold-out copy → CD-08 §6 (Disclosures) · files outside the brief disclosed (Disclosures) · AC-4 footer-step test asserts the outcome · route params parsed with `UuidSchema`, bad link → load-failed Alert, no fetch (new test).
- Suggest fixed: reason change clears the note error · copy literals ("ดูปัญหา", "เสิร์ฟเมื่อ … น.", "ไม่มีการทำงานต่อ") into `ISSUE_COPY` · `ShowToast` no longer exported.
- Suggest open (recorded, not built): see *Questions* 4–9; card a11y — this brief added the card `Pressable` with `accessibilityRole` / `accessibilityLabel` ("#0044 T3 · ต้น"), the CD-08 §9 summary label and `accessibilityActions` are not built; long JSX lines in `DetailFooter` / `IssueSheet` (style only); 409-on-flag test does not re-check the kept reason / line.
- Re-review (same subagent, fixed items only): 3 of 4 held; 2 new Must from the fixes — sold-out "{station}" shown on unsplit orders (R18) and `TicketDetailUnavailable` as a second component in `TicketDetailView.tsx` (mobile.md *Components*) — both fixed (station only when split + split test; `DetailBackBar`, `DetailLoadState`, `TicketDetailUnavailable` in their own files); 4 handoff-wording Suggests fixed.
- Reviewed: subagent · fresh context · 6 Must fixed · 4 Suggest open · 2026-12-11

## Commits
`65df358` acceptance (red) · `ea77e6f` changeNotices · `5b8ba4f` API + mock store · `0987afd` hooks + notices wiring · `2b0fe07` test mechanics · `56c48d4` detail, sheet, card tap · `9b60ec0` review fixes · `3062028` re-review fixes · this handoff = S.
