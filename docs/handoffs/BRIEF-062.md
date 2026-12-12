# Handoff — BRIEF-062 Staff app: tables tab, table summary, acknowledge staff call (M5)

| | |
|---|---|
| **Implementer** | methee (Claude Code, Opus 5.5 — executor per DR-030) · **Brief revision** 1 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-062-mobile-tables-call` (worktree `.worktrees/BRIEF-062`) |
| **Status** | **Implemented** — code, tests, gates, Sonar, and the device run on the real API for every screen AC and AC-8 (see *Run proof*) |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).



## Gates
Run in the worktree at `da0e42d` on Metee's Mac. No `--no-verify`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Unit / component | `pnpm --filter @bar/mobile test` | 0 | 23 suites, 129 passed (main baseline: 19 suites, 92) |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | Android bundle built |
| Sonar (local) | `node scripts/sonar.mjs` with a mobile-scope override | 0 | Quality Gate **OK** — see *Sonar* |

**Baseline on the untouched worktree** (after `git merge origin/main` → `7526771`): first run red on all four gates, only because `@bar/contracts` had no `dist/` in a fresh worktree (`import/no-unresolved`, `Cannot find module '@bar/contracts'`). After `pnpm --filter @bar/contracts build`: typecheck 0 · test 19 suites / 92 passed · export 0; lint stayed red with the same 9 `import/no-unresolved` until the stale `expo lint` cache `app/mobile/.expo/cache/eslint/` (written by the first run, before `dist/` existed) was deleted → lint 0. Not a code red; same family as DEFECT-016.

**Flake seen once** (not this brief's code): in one full `pnpm test` run, `orders-live.test.tsx` "AC-7: order.created …" hit jest's 5 s default timeout (it waits ~3 s for the highlight to fade). Green alone twice (3.1–3.2 s) and in every later full run. File is BRIEF-059's, so not touched.

## Acceptance lock
none — this brief is the pre-field-kit format (no *Sections on*, no e2e / repro section); its tests are component tests (brief §5). CI `lock` has nothing to check.

## Owner approvals
none

## Pre-handoff review
subagent (fresh context, read-only, Claude Code) · full diff `origin/main...HEAD -- app/mobile` against CORE-01..07, `mobile.md`, brief, CD-08 · 1 Must fixed · 3 Suggest fixed · 0 open · 2026-12-11 — all in `da0e42d`, each with a test:
- R1 Must: the call Toast was tracked per seat only → a seat cleared and calling again inside one refetch window lost its Toast. Now keyed by seat + `calledAt` (`tables-live` "AC-3: a seat cleared and calling again …").
- R2: `acked-here` reset on socket teardown and reconnect (a missed echo no longer silences a later "เอ รับเรียก …").
- R3: a failed background refetch keeps the grid instead of the error screen (`tables-live` "a failed live refetch keeps the grid …").
- R4: order / ticket events also refresh an open summary sheet (`tables-live` "an open summary sheet refreshes …").
Executor self-review before it (`/review`): CORE-02 `sentAt ?? updatedAt` → type guard; CORE-04 unused mock setter and file-local exports removed (`23d6d97`).

## Brief check
pass · 2026-12-11 — brief Rev 1 Ready (Field 2026-10-31). Depends on: BRIEF-059 merged (#158) ✓ · BRIEF-061 merged (`acknowledgedBy` in `TableStaffCallClearedPayloadSchema`, `POST /tables/:seatId/acknowledge-call` on `main`) ✓. Gaps found: 2 (below, *Questions*), not closed in session. Gate baseline on `main`: green after the contracts build (see *Gates*).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Summary sheet component | RN `Modal` sheet, as BRIEF-060's `IssueSheet` | HeroUI Native `BottomSheet` needs `@gorhom/bottom-sheet`, not installed; no new package (§7) |
| Where the call Toast lives | `useStaffCallToasts` mounted in the tabs layout, driven by `GET /tables` | "while any call is open" = on every tab, not only โต๊ะ; mock mode and live API take the same path (AC-9) |
| Own-echo of `table.staff_call_cleared` | `lib/tables/acked-here.ts` — seats this phone acknowledged; the echo is silent | the phone has no reliable own staff id (`StaffSession.id` is optional) |
| Live wiring | `onTableEvent` added to the one M3 socket module; one debounced (300 ms) `invalidateQueries(['tables','list'])` for the six events + reconnect | §2 "one listener set in the M3 socket module", §7 debounce |
| Query keys | `['tables','list']`, `['tickets','visit',visitId]` | web has no tables-list key to match |
| Status chip | `OrderCard`'s chip moved to `components/order/TicketStatusChip.tsx` and reused in the sheet | same labels on queue and summary (CD-00 §2) |
| Disconnect banner | `components/ui/ConnectionBanner.tsx`, now used by `QueueNotices` and the tables tab | §6 "reuse M3's banner" |

## Questions the brief did not answer
1. **"Tapping a ticket opens the M4 detail"** (§2) — the M4 detail route (`/ticket/[id]`) is BRIEF-060, **not merged**; with typed routes on, linking to it does not compile. Rows in the sheet are not tappable. Whoever merges second (060 or 062) should add the `router.push` — Field to say which.
2. **"Learning mode — Metee writes the screens … AI usage Low/Medium/High"** (§1 header, §6) — retired by DR-030 (agents write 100 % of app code). AI usage: **High** (all code and tests by the agent; Metee to review).

## Read beyond the Read list
- `docs/handoffs/BRIEF-059.md` — run-proof recipe, local Sonar override, gate history.
- BRIEF-060 worktree `IssueSheet.tsx` — the sheet pattern to mirror.
- `app/backend/.../tables.controller.ts`, `tickets.controller.ts`, `order.typeorm-repository.ts:88` — confirm the ack route, the `visitId`/`status` query, and that `sentAt` is set on every sent ticket.

## Run proof
**Automated:** the real-API branch is exercised by component tests that stub the axios transport (`/tables`, `/tickets?visitId=…&status=…`, `/me/permissions`, `POST /tables/:seatId/acknowledge-call`) and a fake socket.io client (all six events, drop / reconnect).

**Manual — run 2026-12-12 on commit `47fc284`** (Android emulator Medium_Phone_API_36.1, dev build, **real API, `EXPO_PUBLIC_USE_MOCKS=0`**):
- Backend from this worktree: `cd app/backend && pnpm build && PORT=3012 PGHOST=192.168.1.190 node --env-file=.env dist/main.js` → `GET /api/health` 200. Shared Docker Postgres already at main's latest migration (25/25). (`PGHOST` = LAN IP because a Homebrew Postgres also listens on `localhost:5432`.)
- Metro from this worktree: `cd app/mobile && EXPO_PUBLIC_USE_MOCKS=0 EXPO_PUBLIC_API_URL=http://10.0.2.2:3012/api npx expo start --dev-client --port 8090` · `adb reverse tcp:8090 tcp:8090` · dev client opened at `localhost:8090`. App already signed in as staff **Metee** (SecureStore session, same DB).
- Guest side (black-box, same routes the customer QR page calls): `POST /api/customer/sessions {qrToken of T3}` → 201, then `POST /api/customer/call-staff {"reason":"bill"}` → 201 at 06:52:17.
- Phone: T3 tile turned to the call skin with "เรียกเช็คบิล" and the Toast "T3 เรียกพนักงาน · เรียกเช็คบิล" + รับทราบ at the +2 s screenshot (`AC3-tables-bill-call-dark.png`). In the light run the tile was there at +2 s and the Toast finished sliding in by +4 s.
- Phone tapped รับทราบ → Toast closed, tile back to free, `table_seat.staff_called_at` = NULL (`AC3-tables-acknowledged-dark.png`).
- `audit_log` query and result:
  ```sql
  select a.entity, a.action, a.changed_fields, s.display_name, a.changed_at
  from audit_log a left join staff_user s on s.id = a.changed_by
  where a.entity = 'table_seat' and a.entity_id = (select id from table_seat where label = 'T3')
  order by a.changed_at desc limit 1;
  -- table_seat | UPDATE | {"staffCalledAt": {"to": null, "from": "2026-12-11T23:52:17.833Z"}, "staffCallReason": {"to": null, "from": "bill"}} | Metee | 2026-12-11 23:52:29+00
  ```
- Recording `.field-kit/proof/AC8-call-acknowledge.mp4` (untracked, 20 s, `adb shell screenrecord`): T6 guest call at 06:54:04 → tile + Toast → รับทราบ; audit row `UPDATE · bill→null · Metee · 23:54:10`.
- Guest calls are rate-limited per guest session (2nd call from T3 inside the window → 429 `RATE_LIMITED`), so each run used a fresh seat.

- **POS bell** (web app from this worktree, `cd app/frontend && NEXT_PUBLIC_API_URL=http://localhost:3012/api npx next dev -p 3010`, signed in with the built-in dev button "Demo ผู้จัดการ"): T4 guest call at 07:04:30 → POS shows the bell Toast "T4 เรียกพนักงาน · เช็คบิล" and the T4 tile call chip (`AC8-pos-bell-on.jpg`) → acknowledged → bell and chip gone (`AC8-pos-bell-cleared.jpg`). This acknowledge came from a second staff account ("Demo พนักงาน" via `POST /api/auth/demo-login {"role":"staff"}` then `POST /api/tables/:seatId/acknowledge-call`), not from the phone; the clear event is the same whoever acknowledges.
- **Second staff → phone (AC-4):** emulator re-pointed at this worktree's bundle (another session had switched it to BRIEF-074's). C4 guest call at 07:11:37 → phone shows the call Toast with รับทราบ (`AC4-tables-call-before-other-ack-dark.png`) → "Demo พนักงาน" (`POST /api/auth/demo-login {"role":"staff"}`) acknowledges via `POST /api/tables/:seatId/acknowledge-call` → phone closes the call Toast and shows "Demo พนักงาน รับเรียก C4 แล้ว" (`AC4-tables-answered-by-other-dark.png`) → tile back to free after the refetch (`AC4-tables-after-other-ack-dark.png`). Recording `AC4-answered-by-other.mp4`. `audit_log`: `UPDATE · Demo พนักงาน · 2026-12-12 00:11:43Z`.

- **Transfer call (AC-5):** the dev venue had no PromptPay ID, so on the owner's go-ahead in session a test number was set as "Demo เจ้าของ": `PATCH /api/venue/payment-settings {"promptpayId":"0800000000","promptpayIdType":"mobile"}` → 200 (`XXX-XXX-0000`). **It is still set on the shared dev venue.** T2 guest: `POST /api/customer/payments` → 201 (฿660.00), `POST /api/customer/payments/:id/notify-transfer` → 200 at 07:13:55 → phone T2 tile shows "แจ้งโอนแล้ว" in the call skin, **no** Toast and no รับทราบ, still none after > 10 s (`AC5-tables-transfer-dark.png`, `AC5-tables-transfer-light.png`). Test payment then cancelled by the guest (`payment.status = cancelled`; T2's transfer flag cleared with it).

**Not run:** nothing required.

## Sonar
Local SonarQube Community Build (`http://localhost:9000`). `sonar-project.properties` does not cover `app/mobile`, so — as in BRIEF-059 — a one-off override ran (`SONAR_SCANNER_JSON_PARAMS`: project `bar-management-mobile`, sources `app/mobile/src` minus `__tests__`, tests `app/mobile/src` + `app/mobile/test`, `sonar.javascript.lcov.reportPaths` = a jest lcov written outside the repo). Nothing committed was changed for it.
- First scan (`bbfc661`-era code): Quality Gate **FAILED** — `new_violations` 1 (S6478, inline `tabBarIcon` for โต๊ะ) and `new_coverage` 0.0 (no lcov passed).
- Fixed in `4f84f85` (tab icons at module level, also the two old ones).
- **Final scan at `da0e42d`** (after the review fixes), with a fresh lcov (`jest --coverage --testTimeout=20000`, 129 passed): Quality Gate **OK** — new coverage 95.7 % · new violations 0 · new duplication 0.0 % · bugs 0 · vulnerabilities 0 · hotspots 0 · overall coverage 89.5 % · 13 open code smells, all on lines from before this brief (`client.ts`, `pkce.ts`, `LoginView.tsx`, `QueueFilterChips.tsx`).
- An earlier coverage run at the default 5 s timeout had 6 tests time out under instrumentation (4 in pre-existing suites); the plain gate run (no coverage) is green.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ (tests) | `tables.test.tsx` "AC-1" ×2: tab between ออเดอร์ / อื่นๆ with `tables:read`; hidden (`href: null`) and no call Toast without it | `AC1-tabs-tables-tab-dark.png` · `-light.png` (tab shown with `tables:read`; hidden case not shot — no staff without it signed in) |
| 2 | ✅ (tests) | `tables.test.tsx` "AC-2" ×4: order T1…T5, C1…C5 by `sortOrder`, "ใช้งาน 7 · ว่าง 2", loading skeleton, "ยังไม่มีโต๊ะ", error Alert + ลองอีกครั้ง reloads | `AC2-tables-grid-dark.png` · `-light.png` (real 6 tables + 8 counters, "ใช้งาน 4 · ว่าง 10") |
| 3 | ✅ (tests) | `tables.test.tsx` "AC-3" ×2: call skin + "เรียกเช็คบิล", persistent Toast "T2 เรียกพนักงาน"; รับทราบ pressed twice → exactly one `POST /tables/:id/acknowledge-call`, Toast hidden, tile back to normal | `AC3-tables-bill-call-dark.png` · `AC3-tables-acknowledged-dark.png` · `AC3-tables-call-light.png` |
| 4 | ✅ (tests) | `tables-live.test.tsx` "AC-4" ×3: other staff → Toast hidden + "เอ รับเรียก T2 แล้ว"; `acknowledgedBy: null` → hidden, nothing shown; own echo → silent | `AC4-tables-call-before-other-ack-dark.png` · `AC4-tables-answered-by-other-dark.png` · `AC4-tables-after-other-ack-dark.png` · `AC4-answered-by-other.mp4` |
| 5 | ✅ (tests + run) | `tables.test.tsx` "AC-5": "แจ้งโอนแล้ว" on T4, no Toast / no รับทราบ for it | `AC5-tables-transfer-dark.png` · `AC5-tables-transfer-light.png` |
| 6 | ✅ (tests) | `table-summary.test.tsx` ×5: ยังไม่เสิร์ฟ with status chips, "#0039 · เสิร์ฟ HH:MM น.", served newest first, "ไม่มีออเดอร์ค้าง", sheet error + retry, no button at all in the sheet (no close / pay / void / สั่งออเดอร์), free tile does not open | `AC6-table-summary-dark.png` · `-light.png` (T1: ไม่มีออเดอร์ค้าง, #0007 / #0002 เสิร์ฟ HH:MM น.) |
| 7 | ✅ (tests) | `tables-live.test.tsx` "AC-7" ×8: each of the six events → exactly one `GET /tables` after 300 ms; a burst → one; reconnect → one; tables·7 banner after > 3 s | n/a (no screen result) |
| 8 | ✅ (run) | real API: guest call → phone tile + Toast within ~2 s → phone รับทราบ → seat cleared → `audit_log` names Metee; POS bell on → cleared on screen; second staff acknowledges → phone shows "Demo พนักงาน รับเรียก C4 แล้ว" (*Run proof*) | `AC3-*`, `AC4-*`, `AC8-pos-bell-on.jpg`, `AC8-pos-bell-cleared.jpg`, `AC8-call-acknowledge.mp4` |
| 9 | ✅ | gates above · `tables.test.tsx` "AC-9" (mock call → รับทราบ → tile clears in mock mode) | — |

## Disclosures
- **Spec vs reality gaps:** ticket rows in the summary do not open the M4 detail (BRIEF-060 not merged — *Questions* 1).
- **Compromises:** none in code. Run-environment side effects on the shared dev DB: test PromptPay `0800000000` left set on the venue; guest calls / acknowledges on T3, T4, T5, T6, C3, C4 (all cleared); one cancelled test payment on T2.
- **Callers affected:** `OrderCard` (chip extracted) and `QueueNotices` (banner extracted) — queue suites re-run green; `useStaffRealtime` / `socket.ts` gained a handler — `socket.test.ts`, `orders-live.test.tsx` green.
- **Files outside the code map:** the brief has no code map; every file is under `app/mobile/src`. `mocks/permissions.ts` now includes `tables:read` (staff have it), so mock mode shows the tab.
- **Out-of-scope defects found:** none logged. Observed: a fresh worktree's first `expo lint` caches `import/no-unresolved` until `.expo/cache/eslint` is deleted (DEFECT-016 family).
- **Living docs updated / env keys / migrations to run:** none.
