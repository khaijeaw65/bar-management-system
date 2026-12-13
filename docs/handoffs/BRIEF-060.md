# Handoff — BRIEF-060 Staff app: order detail + report / resolve issue (M4)

| | |
|---|---|
| **Implementer** | methee (Claude Code on Metee's Mac — executor per DR-030) · **Brief revision** 4 · **Date** 2026-12-11 (Rev 1 build) · 2026-12-12 (Rev 4 rework) |
| **Branch** | `feat/BRIEF-060-mobile-detail-issue` (worktree `.worktrees/BRIEF-060`) — on `main` @ `29301a8` (059 and 062 merged in) |
| **Status** | **Audit PASS** — round 4 PASS on `672c7a7`; round 5 (compact, `672c7a7..ecd5df0`: `main` merge `cd91de2` + Field-approved locked-test stub `f72ba7ae`) passed with B5 closed by the copy of Field's approval in *Owner approvals* |

> After the push, **Work commit** and **CI run** are appended below (uncommitted — they land in the ship commit H).

## How this branch got here
1. Built on Rev 1 (2026-12-11, `65df358` … `b507b83`), stacked on 059 before 059 merged.
2. Cowork audit round 1 → CHANGES REQUIRED. Field (LINE, 2026-12-11 18:01, relayed by Metee): B1 AC-10 may run on the emulator · fix B2 and B3 in this brief → `21c710f` (B2), `3f8828a` (B3).
3. Field seeded Rev 3 (`fbec6dc`) and Rev 4 (`1b79c70`) on this branch, 2026-12-12: fix to Rev 4 here; round-1 fixes stand only where they do not conflict with Rev 4; next audit is full, against Rev 4.
4. Rev 4 rework: acceptance set §6 written and locked red (`46252c1`), then one commit per build step for each Rev 1 → Rev 4 delta.

## Brief check
2026-12-12 — `bash scripts/field-kit/check-brief.sh docs/briefs/BRIEF-060-mobile-detail-issue.md` → pass. *Depends on*: 059 ✅ (#158, merged `80133f4`), 062 ✅ (merged on `main`, in this branch since `8ec041d`). The brief was not edited by the executor.

## Blockers
1. ~~059 not merged~~ — **resolved**: 059 merged (#158); `origin/main` merged into this branch twice (`49ae4df`, `8ec041d` with 062). Conflicts with 062 resolved by keeping both sides (one `formatClock`, one `TicketStatusChip`, both socket handlers) — Rev 4 H7 then confirmed reuse of 062's helpers.
2. ~~§7 run proof~~ — **done** 2026-12-12 17:33–17:50 after BRIEF-074 released the shared emulator (*Run proof*).
4. ~~B4 (audit round 2 #4)~~ — **decided** 2026-12-13: Field handed the decision to Metee (LINE 11:29, "Field ให้ metee ตัดสินใจเอง" — copy `.field-kit/proof/BRIEF-060/B4-line-field-delegates-to-metee.png`); Metee: accept the RN `Modal` + keyboard inset for 060, as 062 shipped (*Owner approvals*). No code change.
3. ~~Read-only footer without a screenshot~~ — **done** 2026-12-12 18:10–18:15 with Metee's approval ("Do the IAM change"): temporary policy + group, owner moved and restored (*Dev-DB changes*).

## Gates (Rev 4 code, `e81f802`)
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Unit / component | `pnpm --filter @bar/mobile test` | 0 | 30 suites, 169 passed. Under machine load one real-time test from 059 / 062 times out now and then (*Found, not fixed* 1); re-run green |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | Android bundle exported |
| Sonar (off per H2) | `pnpm sonar` + mobile override | 0 | run for audit #4 before Rev 4: gate **OK** — new-code coverage 92.9 %, 0 violations (after `fe00254` fixed 2 × S6754). Not re-run on the Rev 4 code |

## Acceptance lock
`46252c1 test(BRIEF-060): acceptance (red)` — brief Rev 4 §6, locked after most code existed (test-after deviation, Field 2026-12-12, *Owner approvals*). Rev 1 acceptance files moved to the §6 names (`issue-sheet` → `ticket-issue`, `useChangeNotices` → `useStaffRealtime-notices`, `ticket-issues` → `ticket-issue-mocks`); new `queue-card-tap`, `summary-tap`. 059's `orders-live` / `socket` tests restored to `main` (the Rev 1 B2 tests there are replaced by §6 8e). The fixed-time fixture export (`getTicketDetailFixtures`, `FIXTURE_AT`) is in the same commit — data only, so rows the code already met stay green.
Red at the lock: **12 of 169, each a Rev 1 → Rev 4 delta** — AC 2 (detail fetched the queue) · AC 3 ×2 (strings) · AC 4 H4 · AC 8b ×2 (`at > escalatedAt`, ", " join) · AC 8e (payload Toast) · AC 9 ×2 (testID) · AC 10 (mock `acceptedBy`) · AC 11 ×2. Typecheck red only on 059's `socket.test` (handler had to become optional, H3). No acceptance file changed after `46252c1`.

## Rev 1 → Rev 4 deltas
| # | Delta | Commit | Green |
|---|---|---|---|
| 1 | H3 sold-out Toast from `menu.availability_changed` `autoVoided[]` (replaces the B2 diff + `GET /orders`) | `7105886` | AC 8e |
| 2 | H4 "เสิร์ฟแล้ว" in detail → `router.back` + 059 served Toast | `2482c02` | AC 4 |
| 3 | AC 3 strings "ยกเลิกโดย POS {HH:MM} น. · …" (unknown / null reason → no suffix), "ยกเลิก {qty}× {name} · ของหมด (อัตโนมัติ)" | `fdd89f4` | AC 3 |
| 4 | AC 9 testID `ticket-issue-{id}` (shown to read-only too) | `7547710` | AC 9 |
| 5 | AC 11 summary-sheet rows → close, then push (H8) | `7547710` | AC 11 |
| 6 | H7 reuse 062's `formatClock` / `TicketStatusChip` | `8ec041d` (merge) | AC 3, AC 4 |
| 7 | §6 acceptance set | `46252c1` | all |
| 8 | §7 run proof | — (proof, no code) | ✅ (*Run proof*) |
Also: R12 rule `at > escalatedAt` + ", " join (`fdd89f4`); mock flag → `acceptedBy: null`, substitute → mock staff (`3a581f7`); detail reads the queue cache with `enabled: false`, split on the order path counts station tickets only (`2482c02`); 400 / 404 on flag / resolve → danger Toast with the server message (`16daafb`).

## Audit round 1 — where each item stands
| Item | Now |
|---|---|
| #1 AC-10 on the dev stack, recording | ✓ §7 run proof + 4 recordings (*Run proof*) |
| #2 mock-mode app smoke | ✓ re-run on Rev 4 (`AC10-mock-*`) |
| #3 screenshots dark + light | ✓ 44 on Rev 4 (*AC check*) |
| #4 Sonar | ✓ gate OK (*Gates*) |
| #5 merge main, gates, Blocker 1 | ✓ (*Blockers* 1) |
| B2 sold-out on a ticket's last line | superseded by H3 (payload-built Toast covers it — the payload lists the auto-voided ticket even when it left the queue) |
| B3 session expiry on detail | ✓ kept — `AuthGate` treats `ticket` as signed-in (`3f8828a`) + test in `auth-gate.test.tsx` |

## Owner approvals
| Trailer | Commit | What | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | `1b79c70` | Code was built on Rev 1 before Rev 3 was seeded: fix to Rev 4 on this branch; audit round-1 fixes stand only where they do not conflict with Rev 4; next audit is full, against Rev 4 | 2026-12-12 |
| `Approved-by: Field (session)` | `1b79c70` | Acceptance set §6 locked now, after most code exists (test-after deviation): red expected only on the Rev 4 deltas; after the lock, test changes need `Approved-by: Field (e2e-change)` | 2026-12-12 |
| `Approved-by: Field (session)` | `1b79c70` | Brief Rev 4: H7 reuse of 062's `formatClock` / `TicketStatusChip`; §6 times via `formatClock` | 2026-12-12 |
| `Approved-by: Metee (session)` — decision **delegated by Field** for this item (LINE 2026-12-13 11:29: "Field ให้ metee ตัดสินใจเอง / ส่งอันนี้ได้เลย"; copy `.field-kit/proof/BRIEF-060/B4-line-field-delegates-to-metee.png`, sender name not visible — same as row 4) | — (no code change) | B4 / audit round 2 #4 (a change to an approved design, so outside DR-057's standing table — Field delegated this one): issue sheet = React Native `Modal` + keyboard inset (`useKeyboardInset`) for 060, as 062 shipped; do not wait for BRIEF-074's DR-050 sheet — Metee: "Accept RN Modal" | 2026-12-13 |
| `Approved-by: Field (e2e-change)` — **Field's approval relayed by Metee in session** ("Field approved", 2026-12-13); copy of Field's LINE message "Approve แก้ได้เลย" (14.55 น.) kept as `.field-kit/proof/BRIEF-060/B5-field-e2e-change.png` (audit round 5 · B5) | `f72ba7ae` | After the `main` merge, 074's `SeatSheet` on the orders screen calls `useRouter()`: add `useRouter: () => ({ push: jest.fn(), back: jest.fn() })` to the `expo-router` mock of the locked `queue-card-tap`, `ticket-detail`, `useStaffRealtime-notices` tests. No assertion / fixture change — same stub 074 gave 059's tests | 2026-12-13 |
| `Approved-by: Metee (session)` | `48e5e83` + this handoff | Audit round 2 #2: the 8 code-map / §2 deviations in *Deviations from the code map* (DR-057 — file split, naming, in-scope brief deviations) — "Approve all 8" | 2026-12-12 |
| — (LINE, relayed by Metee; sender name not visible in the screenshot) | `21c710f`, `3f8828a` | B1 AC-10 may run on the emulator · B2 and B3 fixed in this brief | 2026-12-11 18:01 |

## Deviations from the code map / §2 — `Approved-by: Metee (session)` (DR-057), 2026-12-12
Moved to the brief's wording in round 2 (`48e5e83`): detail footer uses `TicketActionButton`'s `footer` variant (also gives it `accessibilityState busy`, audit O4) · order query key `['orders','detail',orderId]`.

| # | Brief | Built | Why |
|---|---|---|---|
| 1 | `components/ticket/{TicketDetail,TicketLines,DetailFooter,IssueSheet,IssuePanel}` | `components/order/{TicketDetailView,DetailLine,DetailFooter,IssueSheet,IssueAlert,DetailBackBar,DetailLoadState,TicketDetailUnavailable}` | next to the 059 / 062 order components they reuse (`OrderCard`, `TicketStatusChip`, `OrderItemLines`); split further to stay ≤ 150 lines / JSX ≤ 40; the issue panel is a HeroUI `Alert` → `IssueAlert` |
| 2 | `pieceCount` in `lib/tickets/copy.ts` | `lineSummary(items)` → "n รายการ · m ชิ้น" in new `lib/tickets/issue-copy.ts` | detail strings grouped with the issue / cancel labels; `copy.ts` stays 059's queue copy |
| 3 | R12 runs `changeNotices` on every new success incl. 059's own `setQueryData` | every queue success moves the baseline; a cache write from this phone's own action never shows the notice | otherwise "แก้แล้ว ทำต่อ" on this phone would announce "POS แก้ #n แล้ว" on the same phone |
| 4 | — | `lib/tickets/open-detail.ts` | one push call for card tap, "ดูปัญหา", summary row (AC 1, 9, 11) |
| 5 | — | `mocks/orders.ts` | mock `getOrder` for mock mode (`mobile.md` Mocks: same signature as `lib/api/orders.ts`) |
| 6 | — | `test/detailHarness.tsx` | shared transport stub + fixtures for the §6 tests |
| 7 | — | `hooks/useKeyboardInset.ts`; issue sheet: only the choices scroll, note + error + buttons pinned | audit round 2 #1 |
| 8 | — | `TicketActionButton` takes `action` / `isPending` / `onPress` from its caller; private `QueueCard` in `QueueList` owns the mutation | audit round 2 #3: the button and the card's screen-reader action share one mutation |

## Builder's choices
| Item | Chosen | Why |
|---|---|---|
| Issue sheet | React Native `Modal` (slide); keyboard inset from the keyboard event (round 2) — **accepted — B4, Metee by Field's delegation, 2026-12-13** | HeroUI Native 1.0.10 `BottomSheet` needs `@gorhom/bottom-sheet` (not installed); 074's sheet is not on `main`. No package added |
| Report reason | none preselected; submit disabled until one is chosen | no wrong reason from a stray tap |
| R12 call site | private `usePosFixedNotices` inside `useStaffRealtime`; every queue success moves the baseline, the phone's own `setQueryData` (`action.manual`) never notifies | otherwise "แก้แล้ว ทำต่อ" on an escalated ticket would announce "POS แก้ … แล้ว" on the same phone |
| Sold-out payload | `MenuAvailabilityChangedPayloadSchema.safeParse`; failure → refetch only; one Toast per `autoVoided` entry | brief §2 |
| `onMenuAvailabilityChanged` | optional, receives the payload | brief H7 "handlers optional"; 059's socket test needs no stub |
| Summary rows | `Pressable` with no button role | 062's locked "no buttons in the sheet" test stays untouched and green (H8) |
| 400 / 404 on flag / resolve | handled in `useIssueActions`; 059's `handleActionError` unchanged | 059's card step keeps its own mapping |
| Detail data | `useQuery(QUEUE_KEY, enabled:false)` reads + subscribes to the cache, never fetches; else `GET /orders/:id` once | brief §2 Data, AC 2 "no `GET /tickets`" |
| AC 8d pull-to-refresh | test calls `refetchQueries(QUEUE_KEY)` — what `RefreshControl.onRefresh` runs | RNTL 14 has no `UNSAFE_getByType`; the RefreshControl has no testID |
| Card accessibility (CD-08 §9, Rev 4 §10) — round 2 | card label = "#n · seat · status · lines"; actions `activate` (open detail) + `status` (label = the step, e.g. รับออเดอร์) when the account can act; no visual change | TalkBack treats the `Pressable` card as one element, so the inner button was not reachable on its own |
| Jest config | `standard-navigation` in `transformIgnorePatterns` | `expo-router` dependency ships untranspiled ESM; keeps 059's tests untouched |

## Questions the brief did not answer
1. **"POS แก้ #n แล้ว" when a colleague's phone resolved it** — the snapshot carries no resolver (CD-08 R12); needs a contract field.
2. **Refetch racing the phone's own write** — a refetch started before the phone's flag / resolve and finishing after it can reset the baseline to older data → one false Toast possible. Fix: `cancelQueries` in `onMutate`.
3. **409 with detail served from the order cache** — only the queue is refetched; detail from `GET /orders` keeps its data until reopened.
4. **Detail link params** — `ticketId` and `orderId` must be UUIDs; a future push deep link must pass `orderId`.
5. **400 / 404 row of the §2 error table** has no §6 test (set locked) — covered by code review only.

## Run proof (§7) — 2026-12-12, emulator `Medium_Phone_API_36.1` (Field accepted emulator, round 1 B1)
Stack: Docker Postgres + Redis · backend `dist` of this branch on :3011 (`PGHOST=192.168.1.181`, 0 pending migrations) · ngrok `ebay-ride-everybody.ngrok-free.dev` → :3011 · POS web this branch :3010 (Demo ผู้จัดการ) · Metro :8081 `EXPO_PUBLIC_USE_MOCKS=0` · phone signed in with Metee's LINE (staff "Metee"). Files: `.field-kit/proof/BRIEF-060/` (gitignored).
| # | Did | Saw | Proof |
|---|---|---|---|
| 1 | POS "สั่งแทนลูกค้า" T2 → #1 ช้างดราฟต์ + ไฮบอลมะนาวโซดา · phone opens #0001 · รายงานปัญหา → ของหมด + ไฮบอล → ส่งให้ POS | phone: chip มีปัญหา, Alert "ไฮบอลมะนาวโซดา · ของหมด", then badge "ส่งให้ POS แล้ว" + only "แก้แล้ว ทำต่อ". POS board: #0001 · T2 under มีปัญหา "ของหมด" only **after** escalate (BRIEF-034 Q1 = A) | `rp1-report-escalate.mp4`, AC1/AC5/AC6 dark |
| 2 | POS T2 drawer → ยกเลิก / Comp on #1 ไฮบอล → ยกเลิก · ของหมด (manager) → POS board จัดการปัญหา → ทำต่อ | POS: T2 ฿960 → ฿780, toast "ทำต่อ #0001 แล้ว" | `rp2-pos-fix.mp4` |
| 3 | (phone on #0001 detail) | Toast "POS แก้ #0001 แล้ว" / "ไฮบอลมะนาวโซดา ถูกยกเลิก — แจ้งลูกค้าโต๊ะ T2" (UI dump + recording); detail "กำลังเตรียม · Demo ผู้จัดการ", line struck "ยกเลิกโดย POS 17:38 น. · ของหมด", "1 รายการ · 1 ชิ้น" | `rp2-pos-fix.mp4`, `AC3-detail-pos-cancelled-dark.png` |
| 4 | POS #2 สิงห์ดราฟต์ + ช้างดราฟต์ (pending) → เมนู → สิงห์ดราฟต์ switch off | Toast "สิงห์ดราฟต์ หมด — ยกเลิกอัตโนมัติ 1 รายการ" / "#0002 · แจ้งลูกค้าโต๊ะ T2" (UI dump + recording); #0002 detail "ยกเลิก 1× สิงห์ดราฟต์ · ของหมด (อัตโนมัติ)" | `rp3-soldout.mp4`, `AC3-detail-system-cancelled-dark.png` |
| H4 | #0002 รับออเดอร์ in detail → เสิร์ฟแล้ว | Toast "เสิร์ฟ #0002 แล้ว · T2" on detail, then back on the queue with the Toast; card gone after the refetch | `rp4-serve-h4.mp4`, `AC4-served-*` |
| light | #3 ช้าง + ไฮบอล: same J2 in light; POS cancel reason ลูกค้าเปลี่ยนใจ | Toast "POS แก้ #0003 แล้ว" + "ยกเลิกโดย POS 17:48 น. · ลูกค้าเปลี่ยนใจ" in one frame | `AC8-toast-posfixed-light.png` |
| AC 11 | Tables tab → T2 sheet → served row #0001 | sheet closes, detail "เสิร์ฟเมื่อ 17:39 น. · ไม่มีการทำงานต่อ", no buttons | `AC11-*`, `AC4-detail-sent-*` |
| mock | Metro :8085 `EXPO_PUBLIC_USE_MOCKS=1`, mock sign-in → #0047 → อุปกรณ์มีปัญหา + หมูมะนาว → ส่งให้ POS → แก้แล้ว ทำต่อ | issue → escalated → "กำลังเตรียม · บีม" (mock `acceptedBy`) | `AC10-mock-*` |
Toasts in dark were seen in the UI dump and the recordings; the screenshot came ~2 s later, after they faded (`AC8-after-*-no-toast-dark.png`). Light Toasts were caught with burst screenshots. Keyboard check: with the keyboard up, the อื่นๆ field error and both buttons stay above it (`AC5-sheet-other-error-keyboard-dark.png`).

## AC check
| AC | Proof | Result |
|---|---|---|
| 1 | `ticket-detail.test.tsx` (card tap push · detail #0044 · split #0042 "บาร์") · `queue-card-tap.test.tsx` (button acts, no push) | ✅ test · ✅ device `AC1-queue-card-*`, `AC1-detail-pending-*` |
| 2 | `ticket-detail.test.tsx` — one `GET /orders/…` with a charge ticket, no `GET /tickets` · network → Alert → retry · no `orderId` → not-found, 0 requests | ✅ test · ✅ device: backend stopped → "โหลดออเดอร์ไม่สำเร็จ" + "ลองอีกครั้ง" (`AC2-detail-load-error-dark/light`) → backend back → retry → sent detail (`AC2-detail-retry-ok-light`) |
| 3 | `ticket-detail.test.tsx` — POS / null-reason / system strings via `formatClock`, struck | ✅ test · ✅ device `AC3-detail-pos-cancelled-*`, `AC3-detail-system-cancelled-dark` |
| 4 | `ticket-detail.test.tsx` — sent (order path) · read-only · "เสิร์ฟแล้ว" → `router.back` + served Toast | ✅ test · ✅ device `AC4-*` incl. read-only "บัญชีนี้ดูได้อย่างเดียว — ให้ผู้จัดการตรวจสิทธิ์", no buttons (`AC4-detail-readonly-dark/light`) |
| 5 | `ticket-issue.test.tsx` — #0043 อื่นๆ "" / "   " → error, 0 POSTs · #0044 ของหมด + จินโทนิค → one POST, no `note`, chip, Alert | ✅ test · ✅ device `AC5-*` |
| 6 | `ticket-issue.test.tsx` — #0048 escalate → Chip, one button · substitute (plain + escalated) → "กำลังเตรียม · บีม" | ✅ test · ✅ device `AC6-detail-escalated-*`, `AC10-mock-substituted-dark` |
| 7 | `ticket-issue.test.tsx` — 409 (stale Toast + queue refetch) · 403 (read-only Toast + permissions refetch) · network (saveFailed, re-enabled) | ✅ test |
| 8 | `change-notices.test.ts` 8a–8c (+ early cancel, ", " join, gone ticket) · `useStaffRealtime-notices.test.tsx` 8d, 8e | ✅ test · ✅ device (run proof 3, 4, light) |
| 9 | `queue-card-tap.test.tsx` — with / without `orders:update_status` | ✅ test · ✅ device `AC9-queue-issue-card-*` ("ดูปัญหา" opened detail) · read-only queue: banner "บัญชีนี้ดูคิวได้อย่างเดียว…", no card buttons (`AC9-queue-readonly-dark/light`); "ดูปัญหา" on read-only = test only |
| 10 | gates ✅ · `ticket-issue-mocks.test.ts` ✅ · §7 run proof ✅ · mock-mode app run ✅ | ✅ |
| 11 | `summary-tap.test.tsx` — waiting and served rows: `onClose` before push | ✅ test · ✅ device `AC11-summary-sheet-*` → `AC4-detail-sent-*` |

## Not run
| What | Needs | Next |
|---|---|---|
| "ดูปัญหา" on a read-only account (AC 9 sub-state) | an open issue ticket while read-only — needs a second owner move | covered by `queue-card-tap.test.tsx`; not repeated to keep the owner change to one round |
| Sonar on the Rev 4 code | — (off per H2) | — |

## Dev-DB changes
| What | Before → after | Restored |
|---|---|---|
| Menu item **สิงห์ดราฟต์** availability (run proof 4) | พร้อมขาย → หมด → พร้อมขาย | ✅ 17:43 (POS toast "สิงห์ดราฟต์ พร้อมขายแล้ว") |
| Test orders on T2 (visit `f423ccbd…`): **#1** ช้าง + ไฮบอล (ไฮบอล cancelled ของหมด, served) · **#2** สิงห์ + ช้าง (สิงห์ auto-voided, served) · **#3** ช้าง + ไฮบอล (ไฮบอล cancelled ลูกค้าเปลี่ยนใจ, accepted — still on the queue) | new rows | test data, left in place (T2 total ฿1,020); close T2 on POS when done |
| Emulator night mode (shared with BRIEF-074) | yes → no → yes (twice) | ✅ ends on yes; density / font / rotation untouched |
| Backend :3011 (this session's own) stopped ~1 min for the AC 2 load error | up → down → up | ✅ health 200, db up |
| **IAM — staff Metee** (`390c07c5…`, the phone's LINE account), via POS settings signed in as Demo เจ้าของ | group เจ้าของ (membership `b2d2d17f…`, from 2026-12-11 07:44:55Z, no end) → temporary group "ทดสอบดูอย่างเดียว BRIEF-060" only (policy of the same name: `menu:read` `orders:read` `tables:read` `visits:read` `venue:read`) → เจ้าของ | ✅ 18:14 — new membership `fa6af542…` (from 2026-12-12 11:14:05Z, no end; the UI deletes the old row, so the id and `valid_from` changed); `orders:update_status` back; temporary group + policy deleted (3 groups, 3 policies as before); phone shows action buttons again |
| POS web session (this session's browser) | Demo ผู้จัดการ → Demo เจ้าของ → Demo ผู้จัดการ | ✅ |

## Found, not fixed
1. **Real-time test flakes under load** — 059 `orders-live` AC-7 / AC-8 and 062 `tables-live` tables·7 wait > 3 s in real time; they time out now and then when the Mac is loaded (load 6–15 with the emulator), pass alone and on re-run.
2. **LINE sign-in failure deep link** — `barapp://auth?error=login_failed` lands on expo-router "Unmatched Route" instead of the login screen with a message (BRIEF-022 area).
3. **Stale worktrees vs the shared dev DB** — permissions added by later briefs make an un-merged worktree's POS fail Zod on `/me/permissions` ("โหลดสิทธิ์ไม่สำเร็จ").
4. ~~Issue sheet with the keyboard open~~ — **wrong in round 1**: the Rev 4 shot showed the keyboard covering the field and buttons. Fixed in round 2 (#1).
6. **POS drawer shows the raw cancel reason** — `SessionDrawer` prints `out_of_stock` / `guest_changed` under a cancelled line instead of the Thai label (web, not 060). The phone shows the Thai label.
7. **Android back on the issue sheet closes it** together with the keyboard (one press). Expected for a modal; noted because the typed note is lost.
5. **One emulator, several sessions** — sessions stop each other's apps; no coordination today.
8. **Phone signs out when the API's DB is down** — the Mac's LAN IP changed (.181 → .190), the backend lost Postgres, `/api/auth/mobile/refresh` failed and the app cleared the session (any refresh failure = sign out; BRIEF-022 area). A 5xx might better keep the session.
10. **Font weight classes** — `main` (074) moved some text to the real-weight families `font-sans-bold` / `font-sans-semibold` (Android draws Thai wider than it measures on synthesised bold). The merge applied them in the 2 conflicted files only; 060's new screens (`DetailLine`, `IssueSheet`, `DetailFooter`, …) and `main`'s own tables files still use `font-bold` / `font-semibold font-sans`. A sweep is a visual change for its own brief.
9. **Emulator's LINE browser session is another account** ("MFLUCK|{", the pending access request) — not Metee's; real-API runs need Metee to sign in on the emulator.

## Read beyond the Read list
`docs/rules/mobile.md`; 062's `table-summary.test.tsx` (formatClock pattern, "no buttons" assertion); BRIEF-059 handoff (Sonar override). Rev 1 reads (CD-08 §2, §4, §6–§9; staff-mobile UI brief; web `void-comp.ts`) carried over.

## Disclosures
- **Files from 059 / 062 touched** (each needed by an AC; their tests green): `OrderCard.tsx` (card `Pressable`), `QueueList.tsx` ("ดูปัญหา"), `TicketStatusChip.tsx` (062's, + optional `testID` / `size`), `SummarySections.tsx` / `TableSummarySheet.tsx` (H8), `socket.ts` (optional handler), `useStaffRealtime.ts` (sold-out + R12), `useTicketAction.ts` (exports `replaceTicket`, `handleActionError`), `mocks/tickets.ts`, `lib/api/tickets.ts`, `AuthGate.tsx` (B3 — auth behaviour, Field-approved) + one test in `auth-gate.test.tsx`, `jest.config.js`.
- Agent wrote all code and tests (DR-030). No backend, frontend or contracts change. No package added. No protected file touched.

## Commits
Rev 1: `65df358` … `b507b83` · round 1: `49ae4df` merge main · `21c710f` B2 · `3f8828a` B3 · `fe00254` Sonar S6754 · `8ec041d` merge main (062) · Field `fbec6dc` Rev 3, `1b79c70` Rev 4 · Rev 4: `46252c1` acceptance (red) · `fdd89f4` step 1 · `3a581f7` step 2 · `2482c02` step 3 · `7547710` step 4 · `7105886` step 6 · `16daafb` §2 errors · `e81f802` cleanup · this handoff (run proof) · `643a562` read-only proof = round-2 audited S · round 2: `48e5e83` fixes #1–#3 · this handoff = S.

### Fix round 2 — 2026-12-12 · code `48e5e83`, S = this commit
- #1 [U1 · U2] ✓ Repro on device: sheet lifted but the error line clipped under the field (Android scrolls the focused field's bottom to the viewport edge); Rev 4 shot showed no lift at all. Fix: keyboard height from the keyboard event (`useKeyboardInset`), only the choices scroll. 6 runs on #0045 / #0046 / #0047 (3, 2, 1 lines): field, error "กรอกรายละเอียดเมื่อเลือก อื่นๆ" (y 1323) and both buttons (y 1438) above the keyboard (top 1517) every time. Proof: `AC5-sheet-other-error-keyboard-dark/light`, `-long-dark`, `-short-dark`, `AC5-sheet-default-r2-light` (no keyboard: layout unchanged); old shot kept as `…-round1-covered`. Mock mode (`:8085`): the real-API app was signed out (*Found, not fixed* 8–9); the sheet code is the same in both modes. *Found, not fixed* 4 corrected
- #2 [P3] ✓ footer variant + query key moved to the map; 8 remaining deviations listed in *Deviations from the code map*, `Approved-by: Metee (session)` ("Approve all 8")
- #3 [U1 · D2] ✓ `card-a11y.test.tsx` ×2 (label = summary; `status` action → one `/accept`, no push; read-only → `activate` only, opens detail, 0 POSTs) — fails on the round-1 code (label was "#0043 T3", no actions). Device: queue dump shows the content-desc "#0045 · C5 · กำลังเตรียม · บีม · 1× เฟรนช์ฟรายส์, …"; TalkBack itself not switched on (shared emulator settings). Footer after the variant change: `AC4-detail-footer-variant-r2-dark` (unchanged look). In *Builder's choices*
- #4 [D2] ✗ **open — Field's B4 decision** (Blockers 4)
- #5 [D2] ✓ CI on round-2 audited S `643a562`: run 48967669181 success. CI on this S: appended below after the push
- Gates on `48e5e83`: lint 0 · typecheck 0 · test 0 (31 suites / 171) · export:check 0
- Not touched: S1 (Suggest — locked set needs `Approved-by: Field (e2e-change)`), O1–O3 (Field)
- Dev changes this round: backend :3011 restarted with `PGHOST=192.168.1.190` (was .181, IP changed); mock Metro :8085 + `adb reverse 8085` started and removed; app back on :8081 (signed out — *Found, not fixed* 8); night mode yes → no → yes

### Fix round 3 — 2026-12-13 · S = this commit
- #4 [D2] ✓ B4 recorded in *Owner approvals*: Field delegated it to Metee (LINE 11:29, screenshot copy kept), Metee accepted the RN `Modal` + keyboard inset (`Approved-by: Metee (session)`). Code already follows it: no change
- #5 [D2] ✓ round-2 S `054413f` → CI https://github.com/khaijeaw65/bar-management-system/actions/runs/48994742758 success (`checks`, `lock`, `ci`). This S's run is appended below after the push
- No code change this round; gates unchanged since `48e5e83` (lint 0 · typecheck 0 · test 0 — 31 / 171 · export:check 0)
- Not touched: S1 (Suggest), O1–O3, O6 (Field)

### Ship check — 2026-12-13 · `main` merged before H
Round 4 audit PASS on `672c7a7`. Ship step 1: `main` had changed files shared with this branch since the merge base (`AuthGate.tsx`, `OrderCard.tsx`, `TicketStatusChip.tsx` — BRIEF-074 `a9dc110`, `2ffb962`) → merged as a fix commit, compact re-audit requested.
- `cd91de2` merge `origin/main` (`bd75520`). Conflicts: **AuthGate** — main's rule "every route but `login` needs a session" covers `/ticket/…` (B3), our `SIGNED_IN_ROOTS` dropped (B3 test `auth-gate.test.tsx` green); **OrderCard / TicketStatusChip** — ours, with main's `font-sans-bold` / `font-sans-semibold`. `card-a11y.test.tsx` (not locked): `useRouter` stub
- `f72ba7ae` locked tests: `useRouter` stub only (`Approved-by: Field (e2e-change)`, *Owner approvals*)
- Typecheck was red until this worktree's `@bar/contracts` `dist` and expo-router typed routes were rebuilt (stale vs `main`'s `bookingShowBeforeMin` / `/order` route) — build state, no code
- Gates on `f72ba7ae`: lint 0 · typecheck 0 · test 0 (41 suites / 211) · export:check 0
- Not re-run on device: the merge changes no 060 screen behaviour (fonts in the card header / chip only)

Work commit: `ecd5df0` · CI run: https://github.com/khaijeaw65/bar-management-system/actions/runs/49073853223 — **success on attempt 2** (`checks`, `lock`, `ci`). Attempt 1 failed only on `app/frontend` `PoliciesScreen.test.tsx` AC-1 (15 s timeout) — a file from `main`, no frontend diff vs `main` (`main` green on the same tree); mobile 41 / 211 green in both attempts.
