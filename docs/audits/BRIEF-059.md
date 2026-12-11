# Audit — BRIEF-059 Staff app: queue on the real API, live updates, card actions (M3)

| | |
|---|---|
| **Auditor** | Claude Code (desktop app, Metee's Mac) — run on Metee's request in session; the brief names Cowork (default). Field to confirm the substitution (workflow §1). This session did not implement, seed, fix or pair on BRIEF-059 · **Date** 2026-11-20 |
| **Brief revision** | 2 · **Audited S** `91615d2` (`origin` head = `91615d2`; `origin/main` `e83b1d8` already merged in) · **Lock commit** none — Rev 23 legacy brief (workflow §8, CI `LEGACY_BRIEFS`) |
| **Flags** | none on the brief (Rev 23 format, no `Flags` line) · Audit depth Full (writes order state; realtime) |
| **Recommendation** | CHANGES REQUIRED  ← Field makes the final call |

> Findings describe code and documents, not people. "Current → Updated" framing.
> Read from the main checkout against the branch ref (`git diff main...feat/BRIEF-059-mobile-queue-live-actions`) and the clean worktree at S. Jest / gates not re-run (CI's job); gate results taken from the handoff.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `orders-actions.test.tsx` "AC-1" — `GET /tickets` called once with `{ params: { status: 'pending,accepted,ready,issue' } }`, card order asserted; FIFO sort `hooks/useQueueFilter.ts:13`; real branch `lib/api/tickets.ts:18-19` (`TicketListSchema.parse`) |
| A2 | pass | `orders-actions.test.tsx` "AC-2" — no `filter-ready`, chip "กำลังเตรียม · บีม", button "เสิร์ฟแล้ว", served Toast "เสิร์ฟ #0044 แล้ว · T3", card gone, `postedActions()` = `['accept','send']` (no `/ready`); `lib/tickets/next-action.ts:15` |
| A3 | pass | `orders-actions.test.tsx` "AC-3" (table #0044 "พร้อมแล้ว", counter #0045 "เสิร์ฟแล้ว", ready #0046 "เสิร์ฟแล้ว"); `next-action.test.ts` |
| A4 | pass | `lib/tickets/seat-line.ts:9-21`; split detected on the unfiltered list `components/order/QueueList.tsx:22`; `seat-line.test.ts` · `orders-actions.test.tsx` "AC-4" |
| A5 | pass | `hooks/useTicketAction.ts:21-36` (refetch via `fetchQuery`, toast built from the refetched ticket); `orders-actions.test.tsx` "AC-5" ×2 — info (`default`) Toast "เอ รับออเดอร์ #0043 แล้ว" + refetched chip, warning Toast for `issue`; `postSpy` called once in both |
| A6 | pass | No buttons + notice: `QueueList.tsx:33`, `QueueNotices.tsx:23-29`; 403 → warning Toast + invalidate permissions + queue `useTicketAction.ts:45-51`; refetch on foreground `hooks/useMyPermissions.ts:13-20`; tests "AC-6" ×2 · `useVenueAndPermissions.test.tsx` |
| A7 | pass | `hooks/useStaffRealtime.ts:37-49`; `orders-live.test.tsx` "AC-7" ×2 (refetch +1, one highlighted card, Toast "ออเดอร์ใหม่ T9", badge 1, highlight gone ≤ 4.5 s; `ticket.status_changed` → refetch, no Toast / highlight / badge) |
| A8 | pass | `hooks/useConnectionBanner.ts:14-22`, `lib/realtime/socket.ts:35-61`; `orders-live.test.tsx` "AC-8" (no banner immediately, banner after > 3 s, hidden + refetch on connect); `socket.test.ts` "AC-8" (one refresh, `auth.token` = new token, one `connect()`) |
| A9 | fail → #3 | Code is right (`next-action.ts:18-19` → `null`; issue chip `OrderCard.tsx:32`), but the test does not prove the chip — see #3 |
| A10 | fail → #1 | Handoff *Not run* item 1 — real-device run and screen recording not done |
| A11 | pass | Handoff gates: lint 0 · typecheck 0 · test 0 (19 suites / 92) · export:check 0 · Sonar QG OK; `orders-live.test.tsx` "AC-11" (mock mode: no socket, no banner after 3.2 s) |
| T1 | fail → #3 | Tests otherwise assert outcomes (rendered copy, posted action list, refetch counts, Toast payloads); failure cases present: 409 ×2, 403, network, refresh failure, signed out. Gap: AC-9 chip assertion |
| T2 | n/a · pass | No lock: Rev 23 legacy (workflow §8; `.github/workflows/ci.yml:106` lists BRIEF-059 in `LEGACY_BRIEFS`); the brief seeds no e2e file. No `.skip` / `.only` / `xit` / `xdescribe` in the diff (CORE-07) |
| P1 | pass | Protected paths in `main...S`: `app/mobile/package.json` (app manifest) — only `socket.io-client ^4.8.4` added = brief §7 Pre-decided exactly; `docs/briefs/BRIEF-059-…md` = seed commits `4f31cfb` / `399cfe0` (`Approved-by: Field (session 2026-10-31)`), unchanged since (`git diff 399cfe0 S -- <brief>` empty); `docs/handoffs/BRIEF-059.md` = executor. No other protected path; nothing in `app/backend`, `app/frontend`, `app/packages` (Scope *Out*) |
| P2 | pass | Legacy brief has no triage block; Affected apps = mobile ↔ diff = `app/mobile/**` + `pnpm-lock.yaml` + brief/handoff |
| F | n/a | No flags on the brief. (Double-tap safety rests on the server's conditional transition + 409, covered by A5) |
| U1 | pass | CD-08 §3/§4 rows for the queue: loading / empty / error + retry kept (`orders.tsx:23-50`, `QueueList.tsx:38-42`) · pending = button disabled + Spinner (`TicketActionButton.tsx:22-27`) · success = in-place chip + served Toast · 409 taken (queue·7) / stale (warning) · network → danger Toast "บันทึกไม่สำเร็จ", state unchanged (`useTicketAction.ts:53`) · disconnected queue·6 · read-only queue·8 · 401 → login·5 via the client. Deferred by the brief: detail / issue flow (M4), sold-out Toast (M4). Highlight ~3 s instead of "until acted on" = brief §7 Pre-decided (disclosed) |
| U2 | fail → #2 | No screenshots: `.worktrees/BRIEF-059/.field-kit/proof/` does not exist; handoff *AC check* says "pending (device)" for AC-1…9 |
| R1 | pass | CORE-01: no new `any` / `as unknown as` / `@ts-ignore` / non-null `!` (the one `as` at `lib/api/client.ts` is BRIEF-022 code moved unchanged) · CORE-02: both new `.catch` handlers surface a Toast or the banner (`useTicketAction.ts:40-42`, `socket.ts:44`) — see O1 · CORE-03: see #3 · CORE-04: no dead code, refresh logic moved not duplicated (`client.ts` `refreshAccessToken()`) · CORE-07: clean |
| D1 | pass | No contract, schema or living-doc change; INV-03 (one ticket per station per order) only read. `mobile.md` names `lib/socket.ts`, brief names `lib/realtime/socket.ts` — brief followed, disclosed for Field (O4) |
| D2 | fail → #1, #2 | Handoff complete on gates (exits), Sonar (counts + reason per remaining issue), Builder's choices (all inside CD-08 §6/§8 or brief bounds), disclosures, *Callers affected*. Status self-declared **BLOCKED**: run proof and screenshots outstanding |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A10 · D2 | AC-10 · brief §5 Test Gate (AC-10 manual) | Must fix | `docs/handoffs/BRIEF-059.md` *Not run* 1 | Current: real-device run not done; handoff status BLOCKED. → Updated: run AC-10 exactly as brief §4 — Android dev build, `EXPO_PUBLIC_USE_MOCKS=0`, dev backend over the tunnel: POS creates an order → card + Toast on the phone within ~2 s → รับออเดอร์ → POS shows "กำลังเตรียม · {name}" → เสิร์ฟแล้ว → gone on both → POS and phone tap รับออเดอร์ on one order within 1 s → one wins, the other gets the info Toast. Screen recording linked in the handoff; AC-10 row ✅. If socket.io fails over the tunnel on Android → stop and tell Field (brief §7 Likely DR), no transport switch |
| 2 | U2 | `audit.md` U2 · workflow §3.3 step 4 (result screenshot per screen AC) · `mobile.md` *Manual evidence* (dark + light) | Must fix | `.field-kit/proof/` (missing) · handoff *AC check* | Current: no screenshots. → Updated: the six files the handoff already names (`AC2-orders-kitchen-off`, `AC3-orders-kitchen-on`, `AC5-orders-conflict-toast`, `AC6-orders-read-only`, `AC7-orders-new-order`, `AC8-orders-disconnected`), dark + light, from the Android dev build, each showing that AC's result; *AC check* Screenshot column filled |
| 3 | A9 · T1 | AC-9 · CORE-03 | Must fix | `app/mobile/src/__tests__/app/orders-actions.test.tsx:225` | Current: `expect(screen.getAllByText('มีปัญหา').length).toBeGreaterThan(0)` is already true from the "มีปัญหา" filter chip (`QueueFilterChips.tsx:15`), so the test passes even if the issue card has no chip. → Updated: scope the assertion to the #0048 card (e.g. a per-ticket card `testID` and `within(card)`) and assert the "มีปัญหา" chip there, plus no `ticket-action-<id>` |
| S1 | T1 | CORE-03 | Suggest | `orders-actions.test.tsx:175-182` | Current: "no action button" is asserted once the read-only notice shows; buttons are also hidden while `/venue` is still loading, so the assertion could pass for the wrong reason. → Updated: wait until venue is known (e.g. render once with full permissions to see a button, or assert a venue-dependent element) before asserting zero buttons |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O1 | `risk` | After `connect_error` "unauthorized", if the one refresh fails for a **non-auth** reason (offline / 5xx on phone wake), `authRetried` stays `true` and only resets on a successful `connect`. socket.io does not auto-reconnect after a middleware refusal, and `ensureStaffSocketConnected()` on foreground hits "unauthorized" again → `recoverAuth` returns early. Live updates stay off until logout / app restart while the banner says "กำลังเชื่อมต่อใหม่". CD-08 §4 *Recovery* for this row is "reconnect + refetch". Possible fix: reset `authRetried` when the refresh fails with a non-401, or on app foreground | `app/mobile/src/lib/realtime/socket.ts:16, 35-45, 78-80` | fix now · accept · add to `docs/rules/audit.md` |
| O2 | `risk` | If `/venue` or `/me/permissions` fails, `kitchenOn` stays `null` / `isSuccess` false → every action button is hidden and no notice or retry shows; a full-permission bartender sees a queue they cannot act on with no reason given (the read-only notice only shows on success) | `app/mobile/src/app/(tabs)/orders.tsx:20-21` · `components/order/QueueList.tsx:33` | fix now · accept · add to `docs/rules/audit.md` |
| O3 | `taste` | The highlight timer starts when `order.created` arrives, before the refetch lands; on a slow tunnel (> 3 s) the new card appears un-highlighted. The tab badge also counts up while the user is already on ออเดอร์ (cleared only on focus / tab press) | `hooks/useStaffRealtime.ts:42` · `lib/realtime/new-orders.ts:21-33` · `app/(tabs)/_layout.tsx:34` | — |
| O4 | `taste` | `mobile.md` names `lib/socket.ts`; the brief's `src/lib/realtime/socket.ts` was followed. `sonar-project.properties` leaves out `app/mobile` (mobile scan needed a one-off override). Both Field-owned — handoff already flags them | `docs/rules/mobile.md:76` · `sonar-project.properties` | — |

## FIX
- #1 [A10] AC-10 run on an Android dev build against the dev backend over the tunnel, every step of brief §4 shown, screen recording linked in the handoff, AC-10 ✅ and handoff status no longer BLOCKED
- #2 [U2] Six result screenshots (dark + light) in `.field-kit/proof/` as listed in the handoff, each showing its AC's result; *AC check* Screenshot column filled
- #3 [A9] The AC-9 test asserts the "มีปัญหา" chip inside the issue ticket's own card (not anywhere on screen) and no action button on it

## Next
`Next → in Claude Code (Metee's Mac): fix BRIEF-059 — audit round 1`
Field first: confirm this audit stands in for the assigned Cowork audit, and decide O1 / O2 (fix now · accept · add to the checklist) so they can ride in the same fix round.

## Re-audit — 2026-12-11 · `776770c` · round 2

| | |
|---|---|
| **Auditor** | Claude (Cowork session linked to Metee's Mac). This session did not implement, fix or pair on BRIEF-059 and did not run round 1 · **Date** 2026-12-11 |
| **Audited S** | `776770c` (= `origin/feat/BRIEF-059-mobile-queue-live-actions`) · fix commits `6ca01ed` (code + test) and `776770c` (handoff) · no `main` merged during the fix round |
| **Scope** | `audit.md` §4: findings #1, #2, #3 and `git diff 91615d2 776770c` (`OrderCard.tsx` +testID · `orders-actions.test.tsx` AC-9 · handoff). Gates and CI not re-run (CI's job); gate exits taken from the handoff |
| **Recommendation** | **BLOCKED** — one owner decision: is an Android **emulator** run acceptable for AC-10? ← Field makes the final call |

### Rows (changed since round 1; every other row stands as in round 1)
| Row | Result | Evidence |
|---|---|---|
| A9 | pass | `orders-actions.test.tsx:226` now asserts `within(getByTestId('ticket-status-<id>')).getByText('มีปัญหา')`; testID on the status Chip `OrderCard.tsx:56`; `queryByTestId('ticket-action-<id>')` null `:227`. Reproduce-then-pass recorded in handoff *Fix round 1* #3 (issue label broken → old test passes, new test fails "Unable to find an element with text: มีปัญหา"; real code passes) |
| T1 | pass | Gap from #3 closed. S1 not taken (Suggest, does not block) |
| A10 | fail → #1 (open) | The flow is done and recorded — see *Recording* below — but on emulator `Medium_Phone_API_36.1`, not a phone. AC-10 is titled "(real device)" and its *Then* says "on the phone" |
| U2 | pass | 12 screenshots opened (6 ACs × dark + light) — see *Screenshots* below. Each shows its AC's result; copy matches CD-08 (queue·5/6/7/8/10, R14, §6 read-only string). CD-08 board images are not in the repo (`docs/design/assets/` holds CD-01 only), so the comparison is against `docs/design/CD-08-*.md` |
| R1 | pass | Fix diff adds one `testID` prop and scopes one assertion — no CORE-01/02/04/07 issue; CORE-03 now satisfied for AC-9 |
| D2 | pass | Status *Implemented — awaiting audit*; gates re-run at `6ca01ed` (lint 0 · typecheck 0 · test 19 suites / 92 · export:check 0); run-proof setup, steps and times written; *AC check* Screenshot column filled; emulator caveat disclosed. *Work commit* / *CI run* placeholders are filled at ship (by design) |

### Recording — `AC10-ac10-1…5.mp4` (540×1200; 3:26 · 3:26 · 3:12 · 3:13 · 0:03)
- **1** — empty queue "ยังไม่มีออเดอร์" for the whole clip; nothing happens.
- **2** — ~0:40 #0001 C1 appears highlighted (accent border) with Toast "ออเดอร์ใหม่ C1 / 1 รายการ · ต่อท้ายคิวแล้ว" and tab badge → ~0:50 chip "กำลังเตรียม · Metee", button "เสิร์ฟแล้ว" → ~1:00 card gone. (phone accept → phone served)
- **3** — ~2:30 #0002 T1 (3 lines + "+ 1 รายการ") appears → "กำลังเตรียม · Demo ผู้จัดการ" (accepted at the POS) → gone.
- **4** — #0003 C2 and #0004 T2 accepted by Demo ผู้จัดการ, then gone; ~2:30 #0005 C1 appears with Toast (pull-to-refresh spinner visible during the refetch — O6).
- **5** — race: phone taps รับออเดอร์ on #0005 → button pending spinner → info Toast "Demo ผู้จัดการ รับออเดอร์ #0005 แล้ว / ไม่ต้องทำซ้ำ — ข้ามไปออเดอร์ถัดไปได้เลย", chip "กำลังเตรียม · Demo ผู้จัดการ", button "เสิร์ฟแล้ว". One winner, the other gets the info Toast ✓.
- Only the emulator screen is recorded. The POS side ("กำลังเตรียม · Metee" on the POS board, "gone on both") and the ~2 s latency rest on the handoff's written account (event times 15:01:15.679 / 15:27:42.109), not on the recording.

### Screenshots (dark · light)
- **AC2** — filters ทั้งหมด · ใหม่ · กำลังเตรียม · มีปัญหา, **no** พร้อมเสิร์ฟ; accepted cards (#0005 "· Demo ผู้จัดการ", #0006 / #0009 "· Metee") each with "เสิร์ฟแล้ว". Served Toast not in the shot (covered by test AC-2).
- **AC3** — พร้อมเสิร์ฟ filter present; #0007 **T1** accepted → "พร้อมแล้ว"; #0008 **C1** (counter) accepted → "เสิร์ฟแล้ว". Ready→"เสิร์ฟแล้ว" case not on screen (covered by test AC-3).
- **AC5** — info Toast "Demo ผู้จัดการ รับออเดอร์ #0005 แล้ว" (light: "Demo เจ้าของ … #0010") + "ไม่ต้องทำซ้ำ — ข้ามไปออเดอร์ถัดไปได้เลย"; card refetched to "กำลังเตรียม · {name}" with "เสิร์ฟแล้ว".
- **AC6** — notice "บัญชีนี้ดูคิวได้อย่างเดียว — เปลี่ยนสถานะไม่ได้ ให้ผู้จัดการตรวจสิทธิ์" above the filters; #0007 / #0008 with no action button.
- **AC7** — Toast "ออเดอร์ใหม่ C1 / 1 รายการ · ต่อท้ายคิวแล้ว"; new card (#0006 dark, #0009 light) with accent border + tint, chip ใหม่, "รับออเดอร์"; tab badge (6 / 1). Dark shot also shows the refetch spinner over #0005's chip (O6).
- **AC8** — airplane-mode icon; banner "การเชื่อมต่อขาด / ข้อมูลอาจไม่อัปเดต กำลังเชื่อมต่อใหม่" above the filters; cards kept.
- The floating gear in every frame is the Expo dev-client menu button, not app UI.

### Findings — status
| # | Row | Reference | Status | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A10 | AC-10 "(real device)" · "on the phone" · brief §5 Test Gate | **Open — BLOCKED on Field** | handoff *Run proof* · *AC check* row 10 | Current: every AC-10 step run on an Android **emulator** dev build against the dev backend over the ngrok tunnel; recording linked; executor asked Field to accept it. → Updated: **either** Field accepts the emulator for AC-10 (an *Owner approvals* row in the handoff naming the decision) → A10 pass, **or** the same steps on a physical Android phone with its recording |
| 2 | U2 | `audit.md` U2 · `mobile.md` *Manual evidence* | Closed | `.field-kit/proof/` | 12 screenshots present and described above |
| 3 | A9 · T1 | AC-9 · CORE-03 | Closed | `orders-actions.test.tsx:226` · `OrderCard.tsx:56` | Assertion scoped to the issue ticket's own chip; reproduce-then-pass shown |

### Outside the checklist — new this round (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O5 | `risk` | On real network loss the banner showed only ~15–18 s after airplane mode, and reconnect took ~65 s after the network returned (handoff *Disclosures*). AC-8 is met as written (banner > 3 s after socket.io's `disconnect`), but socket.io notices a dead link only at its ping timeout, so the bartender works on a stale queue meanwhile with no banner. Possible fix: listen to NetInfo / AppState and disconnect/reconnect the socket at once | `app/mobile/src/lib/realtime/socket.ts` · `hooks/useConnectionBanner.ts` | fix now · accept · add to `docs/rules/audit.md` |
| O6 | `taste` | `RefreshControl refreshing={isRefetching}` shows the pull-to-refresh spinner on every refetch, including socket-triggered ones (AC7 dark screenshot; recording 4 ~2:30). CD-08 queue·5 describes the card sliding in, with no spinner | `app/mobile/src/components/order/QueueList.tsx:37` | — |
| O7 | `taste` | Toasts sit over the header and filter chips; the 409 Toast is persistent (CD-08 §8), so the filters stay hidden until it is swiped (already in handoff *Disclosures*) | — | — |

Carried over, still waiting on Field (correctly not touched in the fix round): **O1** (socket stuck after a non-auth refresh failure), **O2** (no notice/retry when `/venue` or `/me/permissions` fails).

## Next (round 2)
BLOCKED → **Field decides AC-10:** accept the emulator run (add an *Owner approvals* row to the handoff) → re-audit #1 only → PASS → `Next → in Claude Code (Metee's Mac): ship BRIEF-059`; **or** require a phone run → `Next → in Claude Code (Metee's Mac): fix BRIEF-059 — audit round 2` (FIX = #1 only). Also decide O1 / O2 / O5 (fix now · accept · add to the checklist).

## Re-audit — 2026-12-11 · `776770c` · round 3 (owner decision on #1)

| | |
|---|---|
| **Auditor** | Same session as round 2 (did not implement, fix or pair on BRIEF-059) · **Date** 2026-12-11 |
| **Audited S** | `776770c` — unchanged since round 2 (branch = origin head) |
| **Scope** | Finding #1 only. No code change since round 2 |
| **Recommendation** | **PASS** ← Field makes the final call at `pr-review` |

### Owner decision
Field (KJ), LINE chat "Field", 2026-12-11 16.10 น., replying to Metee's request (16.09) to accept the emulator run for AC-10: **"run ac10 บน emu ได้เลย ตรวจก่อน ship"**. Relayed by Metee in this audit session as a screenshot; copy kept at `.worktrees/BRIEF-059/.field-kit/proof/AC10-field-approval-line.png` (gitignored, not committed).

### Rows
| Row | Result | Evidence |
|---|---|---|
| A10 | pass | Every AC-10 step on the Android emulator dev build over the ngrok tunnel (round 2 *Recording*), with the emulator accepted by Field's decision above in place of "real device" |
| D2 | pass — condition for ship | The handoff's *Owner approvals* still reads "none". At ship, add the row: AC-10 run on Android emulator instead of a physical phone · approved by Field (KJ) · LINE 2026-12-11 16.10 · proof `AC10-field-approval-line.png`. That edit belongs in ship commit H, which may only touch the handoff and this report |

### Findings — status
| # | Status |
|---|---|
| 1 | **Closed** by Field's decision (2026-12-11 16.10) |
| 2 · 3 | Closed in round 2 |

Open, non-blocking, still waiting on Field: O1 · O2 · O5 (risk) · O6 · O7 (taste).

## Next (round 3)
`Next → in Claude Code (Metee's Mac): ship BRIEF-059` — add the *Owner approvals* row above to the handoff as part of ship.
