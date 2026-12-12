# Handoff — BRIEF-062 Staff app: tables tab, table summary, acknowledge staff call (M5)

| | |
|---|---|
| **Implementer** | methee (Claude Code, Opus 5.5 — executor per DR-030) · **Brief revision** 1 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-062-mobile-tables-call` (worktree `.worktrees/BRIEF-062`) |
| **Status** | **Audit PASS** — `docs/audits/BRIEF-062.md` round 2 + addenda, Audited S `c43f25f`, zero open Must fix |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `c43f25f` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48933716416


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
| Trailer | Commit | What | Date |
|---|---|---|---|
| Approved-by: Field (session) | this commit | Summary-sheet ticket tap → detail (M4): owner = BRIEF-060 (BRIEF-060 Rev 3, H8); 062 rows stay not tappable (G5). Confirms 4b0937e. | 2026-12-12 |
| Approved-by: Field (session) | this commit | Dev-DB restore: test PromptPay 0800000000 reset to null / null (see *Dev-DB restore*); run proofs restore any dev-DB setting they change. Confirms 4b0937e. | 2026-12-12 |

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
   **Decision — Field, in session, 2026-12-12:** owner = BRIEF-060 (it owns the `ticket/[ticketId]` route and merges after 062). BRIEF-062 keeps the rows not tappable (G5) — no change here.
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
- ~~Recording `AC8-call-acknowledge.mp4`~~ — unplayable (pulled before `screenrecord` had written its `moov` atom); deleted in fix round 1, replaced by `AC8-phone-ack-clears-pos.mp4` (see *Fix round 1*).
- Guest calls are rate-limited per guest session (2nd call from T3 inside the window → 429 `RATE_LIMITED`), so each run used a fresh seat.

- **POS bell** (web app from this worktree, `cd app/frontend && NEXT_PUBLIC_API_URL=http://localhost:3012/api npx next dev -p 3010`, signed in with the built-in dev button "Demo ผู้จัดการ"): T4 guest call at 07:04:30 → POS shows the bell Toast "T4 เรียกพนักงาน · เช็คบิล" and the T4 tile call chip (`AC8-pos-bell-on.jpg`) → acknowledged → bell and chip gone (`AC8-pos-bell-cleared.jpg`). This acknowledge came from a second staff account ("Demo พนักงาน" via `POST /api/auth/demo-login {"role":"staff"}` then `POST /api/tables/:seatId/acknowledge-call`), not from the phone; the clear event is the same whoever acknowledges.
- **Second staff → phone (AC-4):** emulator re-pointed at this worktree's bundle (another session had switched it to BRIEF-074's). C4 guest call at 07:11:37 → phone shows the call Toast with รับทราบ (`AC4-tables-call-before-other-ack-dark.png`) → "Demo พนักงาน" (`POST /api/auth/demo-login {"role":"staff"}`) acknowledges via `POST /api/tables/:seatId/acknowledge-call` → phone closes the call Toast and shows "Demo พนักงาน รับเรียก C4 แล้ว" (`AC4-tables-answered-by-other-dark.png`) → tile back to free after the refetch (`AC4-tables-after-other-ack-dark.png`). Recording `AC4-answered-by-other.mp4` — unplayable, deleted in fix round 1, replaced by `AC4-answered-by-other-r2.mp4`. `audit_log`: `UPDATE · Demo พนักงาน · 2026-12-12 00:11:43Z`.

- **Transfer call (AC-5):** the dev venue had no PromptPay ID, so on the owner's go-ahead in session a test number was set as "Demo เจ้าของ": `PATCH /api/venue/payment-settings {"promptpayId":"0800000000","promptpayIdType":"mobile"}` → 200 (`XXX-XXX-0000`). Reset after the run on Field's decision (*Dev-DB restore* below). T2 guest: `POST /api/customer/payments` → 201 (฿660.00), `POST /api/customer/payments/:id/notify-transfer` → 200 at 07:13:55 → phone T2 tile shows "แจ้งโอนแล้ว" in the call skin, **no** Toast and no รับทราบ, still none after > 10 s (`AC5-tables-transfer-dark.png`, `AC5-tables-transfer-light.png`). Test payment then cancelled by the guest (`payment.status = cancelled`; T2's transfer flag cleared with it).

**Not run:** nothing required.

**Dev-DB restore — Field, in session, 2026-12-12** ("run proofs restore any dev-DB setting they change"): the AC-5 run set the venue PromptPay. Value before the run, from its own `audit_log` row (`entity = 'venue'`, 2026-12-12 00:13:46Z): `promptpay_id` null, `promptpay_id_type` null. Reset on 2026-12-12 04:36:16Z. The API cannot clear it (`PATCH /api/venue/payment-settings` requires a non-empty ID), so with SQL on the dev DB:
```sql
update venue set promptpay_id = null, promptpay_id_type = null
where id = 'e84a5474-6053-4ef1-bb55-540454c0084f' and promptpay_id = '0800000000';
-- UPDATE 1
```
before → after: `0800000000` / `mobile` → null / null. No other dev-DB setting was changed by the run proof (guest calls were acknowledged and the test payment cancelled through the app).

## Sonar
Local SonarQube Community Build (`http://localhost:9000`). `sonar-project.properties` does not cover `app/mobile`, so — as in BRIEF-059 — a one-off override ran (`SONAR_SCANNER_JSON_PARAMS`: project `bar-management-mobile`, sources `app/mobile/src` minus `__tests__`, tests `app/mobile/src` + `app/mobile/test`, `sonar.javascript.lcov.reportPaths` = a jest lcov written outside the repo). Nothing committed was changed for it.
- First scan (`bbfc661`-era code): Quality Gate **FAILED** — `new_violations` 1 (S6478, inline `tabBarIcon` for โต๊ะ) and `new_coverage` 0.0 (no lcov passed).
- Fixed in `4f84f85` (tab icons at module level, also the two old ones).
- **Final scan at `da0e42d`** (after the review fixes), with a fresh lcov (`jest --coverage --testTimeout=20000`, 129 passed): Quality Gate **OK** — new coverage 95.7 % · new violations 0 · new duplication 0.0 % · bugs 0 · vulnerabilities 0 · hotspots 0 · overall coverage 89.5 % · 13 open code smells, all on lines from before this brief (`client.ts`, `pkce.ts`, `LoginView.tsx`, `QueueFilterChips.tsx`).
- An earlier coverage run at the default 5 s timeout had 6 tests time out under instrumentation (4 in pre-existing suites); the plain gate run (no coverage) is green.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ (tests) | `tables.test.tsx` "AC-1" ×2: tab between ออเดอร์ / อื่นๆ with `tables:read`; hidden (`href: null`) and no call Toast without it | `AC1-tabs-tables-tab-dark.png` · `AC1-tabs-tables-tab-light.png` (same images as AC2's grid: the grid screen shows the โต๊ะ tab; light retaken in fix round 1) (tab shown with `tables:read`; hidden case not shot — no staff without it signed in) |
| 2 | ✅ (tests) | `tables.test.tsx` "AC-2" ×4: order T1…T5, C1…C5 by `sortOrder`, "ใช้งาน 7 · ว่าง 2", loading skeleton, "ยังไม่มีโต๊ะ", error Alert + ลองอีกครั้ง reloads | `AC2-tables-grid-dark.png` · `AC2-tables-grid-light.png` (light retaken in fix round 1) (real 6 tables + 8 counters, "ใช้งาน 4 · ว่าง 10") |
| 3 | ✅ (tests) | `tables.test.tsx` "AC-3" ×2: call skin + "เรียกเช็คบิล", persistent Toast "T2 เรียกพนักงาน"; รับทราบ pressed twice → exactly one `POST /tables/:id/acknowledge-call`, Toast hidden, tile back to normal | `AC3-tables-bill-call-dark.png` · `AC3-tables-acknowledged-dark.png` · `AC3-tables-call-light.png` |
| 4 | ✅ (tests) | `tables-live.test.tsx` "AC-4" ×3: other staff → Toast hidden + "เอ รับเรียก T2 แล้ว"; `acknowledgedBy: null` → hidden, nothing shown; own echo → silent | `AC4-tables-call-before-other-ack-dark.png` · `AC4-tables-answered-by-other-dark.png` · `AC4-tables-after-other-ack-dark.png` · `AC4-answered-by-other-r2.mp4` |
| 5 | ✅ (tests + run) | `tables.test.tsx` "AC-5": "แจ้งโอนแล้ว" on T4, no Toast / no รับทราบ for it | `AC5-tables-transfer-dark.png` · `AC5-tables-transfer-light.png` |
| 6 | ✅ (tests) | `table-summary.test.tsx` ×5: ยังไม่เสิร์ฟ with status chips, "#0039 · เสิร์ฟ HH:MM น.", served newest first, "ไม่มีออเดอร์ค้าง", sheet error + retry, no button at all in the sheet (no close / pay / void / สั่งออเดอร์), free tile does not open | `AC6-table-summary-dark.png` · `-light.png` (T1: ไม่มีออเดอร์ค้าง, #0007 / #0002 เสิร์ฟ HH:MM น.) |
| 7 | ✅ (tests) | `tables-live.test.tsx` "AC-7" ×8: each of the six events → exactly one `GET /tables` after 300 ms; a burst → one; reconnect → one; tables·7 banner after > 3 s | n/a (no screen result) |
| 8 | ✅ (run) | real API: guest call → phone tile + Toast within ~2 s → phone รับทราบ → seat cleared → `audit_log` names Metee; phone รับทราบ clears the POS bell and chip (fix round 1); second staff acknowledges → phone shows "Demo พนักงาน รับเรียก C4 แล้ว" (*Run proof*) | `AC3-*`, `AC4-*`, `AC8-pos-bell-on.jpg`, `AC8-pos-bell-cleared.jpg`, `AC8-phone-ack-clears-pos.mp4`, `AC8-phone-call-before-ack-dark.png`, `AC8-phone-after-ack-dark.png`, `AC8-pos-bell-on-0735.jpg`, `AC8-pos-bell-cleared-0736.jpg` |
| 9 | ✅ | gates above · `tables.test.tsx` "AC-9" (mock call → รับทราบ → tile clears in mock mode) | — |

## Disclosures
- **Spec vs reality gaps:** ticket rows in the summary do not open the M4 detail (BRIEF-060 not merged — *Questions* 1).
- **Compromises:** none in code. Run-environment side effects on the shared dev DB: test PromptPay `0800000000` set during the run and since reset to unset (*Dev-DB restore*); guest calls / acknowledges on T3, T4, T5, T6, C3, C4, C5, C6 (all cleared); one cancelled test payment on T2.
- **Callers affected:** `OrderCard` (chip extracted) and `QueueNotices` (banner extracted) — queue suites re-run green; `useStaffRealtime` / `socket.ts` gained a handler — `socket.test.ts`, `orders-live.test.tsx` green.
- **Files outside the code map:** the brief has no code map; every file is under `app/mobile/src`. `mocks/permissions.ts` now includes `tables:read` (staff have it), so mock mode shows the tab.
- **Out-of-scope defects found:** none logged. Observed: a fresh worktree's first `expo lint` caches `import/no-unresolved` until `.expo/cache/eslint` is deleted (DEFECT-016 family).
- **Living docs updated / env keys / migrations to run:** none.

### Fix round 1 — `5417866` (code) · handoff in the commit after it
Audit `docs/audits/BRIEF-062.md` round 1. Servers re-run from this worktree: backend `:3012`, Metro `:8090` (`EXPO_PUBLIC_USE_MOCKS=0`), POS web `:3010` (signed in as "Demo ผู้จัดการ", `/pos/tables` open for the whole run); emulator re-pointed at `localhost:8090`, signed in as Metee.
- #1 [A8 · D2] ✓ Reproduced: both old files had no `moov` atom (`b'moov' in file` → False) — they were pulled while `screenrecord` was still writing. Re-recorded with `adb shell screenrecord --time-limit 60` / `--time-limit 30` and pulled **only after the recorder process exited 0**. `ffprobe` is not installed on this machine (installing it is outside the brief), so the duration was read two other ways: the MP4 `mvhd` header (the value ffprobe prints) → `AC8-phone-ack-clears-pos.mp4` 46.08 s; macOS AVFoundation `AVURLAsset.load(.duration/.isPlayable)` → 46.08 s `playable=true`, and `AC4-answered-by-other-r2.mp4` 24.97 s `playable=true`. Old `AC8-call-acknowledge.mp4` and `AC4-answered-by-other.mp4` deleted; *Run proof* / *AC check* now point to the new files. Re-check: `ffprobe -v error -show_entries format=duration -of csv=p=0 .field-kit/proof/AC8-phone-ack-clears-pos.mp4`.
- #2 [A8] ✓ Phone รับทราบ clears the POS bell, no curl acknowledge: C5 guest call 07:35:48 (`calledAt 00:35:48.581Z`) → POS shows the bell Toast "C5 เรียกพนักงาน · เช็คบิล" and the C5 chip, header clock 07:35 (`AC8-pos-bell-on-0735.jpg`); phone shows the C5 tile in call skin and the Toast with รับทราบ (`AC8-phone-call-before-ack-dark.png`) → **phone tapped รับทราบ at 07:36:12** → phone Toast gone, tile free (`AC8-phone-after-ack-dark.png`) → POS bell and C5 chip gone, clock 07:36 (`AC8-pos-bell-cleared-0736.jpg`). The phone part is in `AC8-phone-ack-clears-pos.mp4`. Audit row:
  ```sql
  select a.entity, a.action, a.changed_fields, s.display_name, a.changed_at
  from audit_log a left join staff_user s on s.id = a.changed_by
  where a.entity = 'table_seat' and a.entity_id = (select id from table_seat where label = 'C5')
  order by a.changed_at desc limit 1;
  -- table_seat | UPDATE | {"staffCalledAt": {"to": null, "from": "2026-12-12T00:35:48.581Z"}, "staffCallReason": {"to": null, "from": "bill"}} | Metee | 2026-12-12 00:36:13.46882+00
  ```
  Seen in this run: the phone tile turned to the call skin within ~2 s, but the call Toast only finished appearing ~10 s after the call (the emulator was also recording and taking screenshots); in the first run it was ≤ 4 s.
- #3 (suggest) ✓ `AC2-tables-grid-light.png` retaken in real light theme (`uimode night no`, 8 s wait); `AC1-tabs-tables-tab-light.png` is the same image (the grid shows the โต๊ะ tab) — stated in *AC check*.
- #4 [U1] (suggest) ✓ `app/mobile/src/lib/tables/copy.ts:19` `ackFailedBody` → "สถานะยังไม่เปลี่ยน ตรวจการเชื่อมต่อแล้วกดอีกครั้ง" (CD-08 §6). New test `tables.test.tsx` "AC-3: a failed acknowledge shows the CD-08 danger Toast and keeps the call open": red on the old text (`Expected … สถานะยังไม่เปลี่ยน …`), green on the new. Gates after the change: `pnpm --filter @bar/mobile lint` 0 · `typecheck` 0 · `test` 0 (23 suites / 130 tests) · `export:check` 0. Code commit `5417866`.
