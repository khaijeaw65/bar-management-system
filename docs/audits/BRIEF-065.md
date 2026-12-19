# Audit — BRIEF-065 Staff app: push notifications (permission, token, tap routing)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief — *Assigned auditor: Cowork (default)*) · **Date** 2026-12-19 |
| **Brief revision** | 2 · **Audited S** `6958c38c` · **Lock commit** `2befad0f` |
| **Flags** | none listed (pre-Rev 24 brief; *Audit depth: Full — device permissions, tokens*) — no flag checklist applies |
| **Recommendation** | **CHANGES REQUIRED** |

Read from the main checkout against `feat/BRIEF-065-staff-push` (local = origin, `6958c38c`). Uncommitted proof read from `.worktrees/BRIEF-065/.field-kit/proof/`.

## Rows

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `lib/push/push.test.ts` *enablePush (AC-1)* (one PUT, preference on; refused → no PUT; "later" → no prompt) · `app/notifications-onboarding.test.tsx` · `hooks/usePushBootstrap.test.tsx` *first run (unset) → onboarding*. Screenshot `AC1-notifications-onboarding-first-run.png`: first-run screen, buttons เปิดการแจ้งเตือน / ไว้ทีหลัง (copy issue → #2) |
| A2 | pass | `push.test.ts` *syncPushRegistration — on + permission kept → one PUT, no prompt* · `usePushBootstrap.test.tsx` *later starts → sync once* |
| A3 | pass | `push.test.ts` *disablePush (AC-3)* · `app/more-push.test.tsx` toggle off / on / refused. Screenshots `AC3-more-toggle-on.png` (อื่นๆ, การแจ้งเตือน เปิดอยู่) and `AC4-toggle-off-token-deleted.png` (same row, ปิดอยู่) |
| A4 | pass | `more-push.test.tsx` *logout (AC-4)* — order `['push','logout']`; *a failed token DELETE still logs out*. Not run on device (disclosed). Confirm copy already on `main` (`app/mobile/src/app/(tabs)/more.tsx:34`) |
| A5 | **fail → #1** | Warm/cold routing covered (`route-for-push.test.ts`, `tap-routing.test.ts`, `usePushBootstrap.test.tsx` *cold start*, `tables-push-seat.test.tsx`), but a second tap for the same seat does not open the sheet. Screenshot `AC5-tap-opens-table-sheet.png` shows the Tables tab with C3 *เรียกพนักงาน* and **no sheet open**; `AC5-tap-opens-ticket-detail.png` shows ticket detail (T3, 1× ช้างดราฟต์) |
| A6 | pass | `push.test.ts` *foreground notifications show no OS banner or list entry* · `lib/push/push.ts:27-35` |
| A7 | **fail → #3** | Run on an emulator, not a phone; screenshots instead of a screen recording; the emulator has no screen lock (`AC7-…` shade shows "Set a screen lock"); "toggle off → next order gives no push" has no screen evidence. No *Owner approvals* row changes AC-7 |
| A8 | pass | Handoff gates: lint 0 · typecheck 0 · test 0 (81 suites / 371) · export:check 0 (CI re-checks). Mocks: `push.test.ts` *mocks mode disables push*, `usePushBootstrap.test.tsx` *signed out, or mocks mode → nothing runs* |
| T1 | pass | Every §5 row has tests; failure cases present (refused, revoked, failed DELETE, failed order fetch, unknown refType / seatId). Assertions on outcomes (preference, route, render) alongside call assertions at the API boundary |
| T2 | pass | Lock `2befad0f` = first `test(BRIEF-065): acceptance (red)`; red = "Cannot find module" for modules new under §6 (`src/lib/push/*`). Net `git diff 2befad0f 6958c38c` on locked files: `more-push.test.tsx` mock return types only (no assertion changed) — `20d0f49e` `Approved-by: Metee (e2e-change)` + row. No `.skip` / `.only` |
| P1 | **fail → #6** | Protected paths: `docs/briefs/BRIEF-065-mobile-push.md` — `219f1175` trailer `Metee (session)` + row ✓; `c0e0a574` edits the brief with **no trailer**. `app/mobile/package.json` = exact §7 Pre-decided item ✓. Locked test ✓ (T2). `docs/handoffs/**` executor-owned ✓. `pnpm-lock.yaml`, `eas.json`, `app.config.ts` not protected |
| P2 | n/a | Pre-Rev 24 brief carries no triage flags |
| P3 | n/a | Brief has no Code map (pre-Rev 24); files beyond §2 text (`useSeatSheet`, `eas.json`, `extra.eas.projectId`) are disclosed under handoff *Decisions / deviations* |
| F | n/a | No flags on the brief |
| U1 · U2 | n/a (no `ui` flag) | Screenshots opened and recorded under A-rows; copy checked under #2 |
| R1 | pass | CORE-01: one plain `as` type narrowing (`lib/push/push.ts:39`), no `as any` / `as unknown as`. CORE-02: every catch logs and takes a defined path (`push.ts:69,86`, `tap-routing.ts:25`, `usePushToggle.ts:26`, `more.tsx:21`). CORE-03 / 07 see T1/T2. CORE-04: no dead code |
| D1 | n/a | No `design.md` / `INVARIANTS.md` rows for this brief |
| D2 | **fail → #4, #5** | Status "Implemented" while the required local Sonar scan is not run; stale lines; AC-7 row disagrees with the screenshots; EAS account deviation not recorded |

## Findings

| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A5 | AC-5 | Must fix | `app/mobile/src/hooks/useSeatSheet.ts:12-25` | Closing the sheet stores `handledId = seatId`. Tabs stay mounted, so a second `table_seat` push for the same seat navigates with the same `seatId` param, `pushedId` is `null`, and the tables tab shows no sheet → each tapped push opens its seat's sheet, also when the same seat calls again after the sheet was closed (e.g. key the "handled" marker on the notification, not the seat id); test for two taps on the same seat |
| 2 | A1 | Brief §6 *Copy exactly as CD-08* · References CD-08 notifications·a | Must fix | `app/mobile/src/app/notifications-onboarding.tsx:26-29` | Heading "รู้ทันทุกออเดอร์" and body "รู้ทันทีเมื่อมีออเดอร์ใหม่หรือโต๊ะเรียกพนักงาน แม้ล็อกหน้าจอ" are not CD-08 copy → heading "เปิดการแจ้งเตือน", body "รับแจ้งเมื่อมีออเดอร์ใหม่หรือลูกค้าเรียกพนักงาน แม้ไม่ได้เปิดแอป" (`docs/design/CD-08-staff-app-core.md:30`) |
| 3 | A7 | AC-7 · CLAUDE.md hard rule 3 | Must fix | `docs/handoffs/BRIEF-065.md` AC-7 row | Emulator without a screen lock, screenshots, no evidence for "toggle off → no push", AC marked ✅ → either run AC-7 as written (physical Android phone, locked, screen recording covering order push → detail, call-staff push → tables tab, toggle off → no push), or Metee changes AC-7 in the brief (Revision 3, changelog + *Owner approvals* `Metee (session)`, DR-064) and the evidence matches the revised AC — at least a screen lock set on the emulator and proof of the toggle-off step |
| 4 | D2 | Brief §5 *Local Sonar scan — Required: yes* · CLAUDE.md hard rule 3 · handoff template | Must fix | `docs/handoffs/BRIEF-065.md` header, *Gate Evidence*, *Owner steps*, AC-7 row | Sonar not run while status reads "Implemented — pending audit" → run the scan and report it (or status `BLOCKED`). Also: drop "Not run: … Android run proof / screenshots" (contradicts the AC-7 row) and the "Owner steps … not done by the agent" section (done); AC-7 row says "Tables tab with T3 sheet open" but the screenshot is C3 with no sheet → describe what each screenshot shows; `AC4-toggle-off-token-deleted.png` proves AC-3, not AC-4 (logout) → rename / relabel |
| 5 | D2 | Brief §7 *Pre-decided: EAS project under Field's Expo account* | Must fix (needs Field) | `docs/handoffs/BRIEF-065.md` *Decisions / deviations* | EAS project under Metee's account, backed by a relayed LINE screenshot; the handoff itself asks Field to confirm. An external account is outside DR-064's `app/mobile/**` boundary → Field's confirmation recorded (*Owner approvals* row `Field (decision)` or a brief revision with Field as Source) |
| 6 | P1 | `agent-boundaries.md` (`docs/briefs/**`; Metee's OKs carry a trailer + row) | Must fix | commit `c0e0a574` | Brief edited (Owner approvals row) with no `Approved-by:` trailer → add a handoff *Owner approvals* row naming `c0e0a574` as Metee's OK; no history rewrite |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | `AC5-tap-opens-ticket-detail.png` (4:26) still shows the dev error toast "expo-notifications: Custom sound 'default' not f…" — the bug fixed in `288bdc45`. Either a leftover LogBox entry or a pre-fix bundle; the proof should be retaken on S | `.field-kit/proof/AC5-tap-opens-ticket-detail.png` | fix now · accept |
| 2 | `risk` | `docs/rules/mobile.md` *Testing*: "Android dev build screenshots (dark + light) for each new screen" — only dark shots of `notifications-onboarding` and the changed อื่นๆ screen. Rule has no ID, so it cannot block | `.field-kit/proof/` | fix now · accept · add an ID to the rule |
| 3 | `risk` | Call-staff push for a seat with no open visit lands on Tables with no sheet (disclosed). AC-5 expects a sheet | `useSeatSheet.ts:18` | fix now · accept |
| 4 | `risk` | `getLastNotificationResponseAsync()` runs on every sign-in effect; after logout → login in the same process it can route the old cold-start push again (`handledId` resets with the effect) | `app/mobile/src/hooks/usePushBootstrap.ts:21,39` | fix now · accept |
| 5 | `taste` | Stale remote `feat/BRIEF-065-mobile-push` (Rev 1 history) left on origin | — | — |

## FIX
- #1 [A5] A tapped `table_seat` push always opens that seat's sheet, including a repeat push for the same seat after its sheet was closed; covered by a test.
- #2 [A1] `notifications-onboarding.tsx` heading = "เปิดการแจ้งเตือน", body = "รับแจ้งเมื่อมีออเดอร์ใหม่หรือลูกค้าเรียกพนักงาน แม้ไม่ได้เปิดแอป" (CD-08).
- #3 [A7] AC-7 evidence matches AC-7 as written (phone, locked, recording, toggle-off step), or AC-7 is revised by Metee in the brief (Rev 3 + Owner approvals row) and the evidence matches the revision.
- #4 [D2] Local Sonar scan run and reported (else status `BLOCKED`); handoff free of stale / contradicting lines; each screenshot described as it is and named for the AC it proves.
- #5 [D2] Field's confirmation of the EAS account change recorded (Owner approvals `Field (decision)` or brief revision with Field source).
- #6 [P1] Handoff *Owner approvals* row for the brief edit in `c0e0a574`.

## Next
▶️ **Next → Claude Code (executor, BRIEF-065 worktree)** · model Sonnet · effort medium — six findings, one code fix (#1) plus copy, evidence and handoff; #5 needs Field's confirmation in parallel.
```
fix BRIEF-065 — audit round 1
```

## Re-audit — 2026-12-19 · `3ba7203b` · round 2
Auditor: Cowork (separate tool)
Scope: findings #1–#6 + the fix commits `6958c38c..3ba7203b` (`audit.md` §4). Code that passed round 1 is not re-opened.

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | A5 | pass | `12623041` — `useSeatSheet.ts` clears `seatId` with `router.setParams({ seatId: undefined })` on close, so a repeat push is a new navigation. Test *a second push for the same seat opens the sheet again* (`tables-push-seat.test.tsx`, reactive params mock; handoff: red before, green after). `AC5-repeat-push-reopens-t3-sheet.png` (emulator, 4:54): โต๊ะ T3 sheet open over the grid. Phone recording frame `AC5-device-push-opens-t3-sheet.png` (17:23): T3 sheet open after the call-staff push. Other router mocks gained `setParams` only |
| 2 | A1 | pass | `31188f54` — heading "เปิดการแจ้งเตือน", body "รับแจ้งเมื่อมีออเดอร์ใหม่หรือลูกค้าเรียกพนักงาน แม้ไม่ได้เปิดแอป" = `CD-08-staff-app-core.md:30`. `AC1-notifications-onboarding-device-cd08.png` (phone, 17:19) shows exactly that. Locked `notifications-onboarding.test.tsx`: selector `getByText` → `getByTestId('push-enable')` (heading and button now share the label); same assertions — trailer `Approved-by: Metee (e2e-change)` + *Owner approvals* row |
| 3 | A7 | pass | Physical Android phone, EAS dev build. `AC7-device-recording.mp4` (2 min 12 s, sampled every 12 s): T3 sheet after the call-staff push (17:23) → ticket detail T3, 1× ช้างดราฟต์ · ปกติ (17:24) → อื่นๆ การแจ้งเตือน เปิดอยู่ → ปิดอยู่ (17:24–17:25); black frames at both ends where the screen is locked. Lock-screen pushes and "no push after toggle off" are Metee's observation, accepted by Metee in place of video (*Owner approvals* `Metee (session)`, within DR-064); AC-7 text unchanged |
| 4 | D2 | **fail → #7** | Sonar run and reported (`12623041`: 0 issues in the brief's `app/mobile` files; repo-wide gate ERROR from 175 issues outside the brief + no coverage import, reason written — `docs/quality/README.md` step 4). Stale lines removed, screenshots described and renamed. **But** the *Gate Evidence* table still reads "81 suites · 371 tests" — the count from before the fix commits; `12623041` added one test, so the gates were not re-run on the fixed code. Fix line #2 also still says "AC-1 screenshot still to be retaken" while #4 says it was retaken |
| 5 | D2 | pass (see risk 6) | *Owner approvals* row `Field (decision)`: LINE reply 17:34 "ยืนยัน BRIEF-065 ใช้บัญชี Expo ของ metee" to a direct question (`.field-kit/proof/AUDIT5-field-line-confirmation.png`) |
| 6 | P1 | pass | *Owner approvals* row for the brief edit in `c0e0a574`. Fix commits touch no protected path except the locked test above (trailer + row) |

### Findings — round 2
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 7 | D2 | handoff template *Gates* · CLAUDE.md hard rule 3 | Must fix | `docs/handoffs/BRIEF-065.md` *Gate Evidence* · *Fix round 1* #2 | Gate results predate `12623041` / `31188f54` (371 tests; the suite now has one more) → re-run lint · typecheck · test · export:check on the current head and report exits and counts; drop "AC-1 screenshot still to be retaken" |

### Outside the checklist — round 2
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 6 | `risk` | Field's EAS confirmation is a relayed LINE screenshot: the reply bubble has an avatar but no sender name, and its text is the exact phrase the question asked for. The audit cannot verify the sender. Field's own GitHub approval on the PR (`main-review`) is where Field sees and confirms it | `.field-kit/proof/AUDIT5-field-line-confirmation.png` | Field: accept on PR approval · ask in session |

**Recommendation (round 2): CHANGES REQUIRED** — #7 only (handoff gate evidence); every round-1 code and evidence finding is closed.

### FIX — round 2
- #7 [D2] Gate Evidence shows lint · typecheck · test · export:check re-run on the fixed head with exits and the new test count; the stale "still to be retaken" line removed.

### Next — round 2
▶️ **Next → Claude Code (executor, BRIEF-065 worktree)** · model Sonnet · effort low — re-run the four gates and update two handoff lines; no code change expected.
```
fix BRIEF-065 — audit round 2
```

## Re-audit — 2026-12-19 · `27b18cfe` · round 3
Auditor: Cowork (separate tool)
Scope: finding #7 + the fix commits `3ba7203b..27b18cfe` (`608f0f12`, `27b18cfe` — `docs/handoffs/BRIEF-065.md` only).

| # | Row | Result | Evidence |
|---|---|---|---|
| 7 | D2 | pass | *Gate Evidence* re-run on head `3ba7203b`: lint 0 · typecheck 0 · test 0 (81 suites / 372 tests — matches the one test added in `12623041`) · export:check 0. `3ba7203b..27b18cfe` changes no code, so the run covers the audited code. "AC-1 screenshot still to be retaken" removed |

No new findings. Outside-checklist risk 6 (Field's EAS confirmation by a relayed LINE screenshot) stays open for Field: it is confirmed by Field's own approval on the PR.

**Recommendation (round 3): PASS**

### Next — round 3
▶️ **Next → Claude Code (executor, BRIEF-065 worktree)** · model Sonnet · effort low — package the audit report and open the PR.
```
ship BRIEF-065
```

## Re-audit — 2026-12-19 · `73125029` · round 4
Auditor: Cowork (separate tool)
Scope: the commits after round 3's PASS — `7afc0021` (merge `origin/main` = `678a9258`, BRIEF-148) and `73125029` (locked test). Read from the local branch: `origin/feat/BRIEF-065-staff-push` is still `27b18cfe` (not pushed yet).

| Row | Result | Evidence |
|---|---|---|
| Merge resolution | pass | `git show --cc 7afc0021`: only `(tabs)/more.tsx` needed resolving — keeps both sides (push imports, `pushAvailable`, `{pushAvailable && <PushToggle />}` above main's door shortcut + ตรวจตั๋ว list). Against `main`, the branch still differs only in this brief's files (`app.config.ts` +5, `more.tsx` +10 — the push lines) |
| T2 | pass | `73125029` `more-push.test.tsx`: wraps the screen in a `QueryClientProvider` (main's More screen now runs door queries); no assertion changed. Trailer `Approved-by: Metee (e2e-change)` |
| P1 | **fail → #8** | The `73125029` locked-test change has its trailer but no *Owner approvals* row — the handoff did not change after round 3 |
| D2 | **fail → #9** | *Gate Evidence* still says "re-run on head `3ba7203b`"; after merging BRIEF-148 (53 files, incl. `more.tsx`) the gates have not been reported for the new head. The merge itself is not in the handoff |

### Findings — round 4
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 8 | P1 | `agent-boundaries.md` *Field-approved edits* (trailer **and** *Owner approvals* row) | Must fix | `docs/handoffs/BRIEF-065.md` *Owner approvals* | No row for `73125029` → row "Locked `more-push.test.tsx`: QueryClientProvider wrapper after merging main (provider only, no assertion changed) · Metee (e2e-change) · `73125029`" |
| 9 | D2 | handoff template *Gates* · CLAUDE.md hard rule 3 | Must fix | `docs/handoffs/BRIEF-065.md` *Gate Evidence* | Gates reported for `3ba7203b`, before the merge → re-run lint · typecheck · test · export:check on the merged head and report exits and counts; one line on the merge (`7afc0021`, `more.tsx` keeps both the push toggle and the door shortcut) |

### Outside the checklist — round 4
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 7 | `risk` | `docs/rules/mobile.md` *Hard Limits*: JSX returned by one component ≤ 40 lines. `more.tsx`'s return is already 42 on `main` (BRIEF-148); the merge makes it 43 with the push toggle. The limit has no rule ID, so it cannot block | `app/mobile/src/app/(tabs)/more.tsx:48-90` | accept · split the More list into a component (BRIEF-148 owner's call) |

**Recommendation (round 4): CHANGES REQUIRED** — #8 and #9, handoff only plus a gate run; the merge resolution itself is correct.

### FIX — round 4
- #8 [P1] *Owner approvals* row for the `73125029` locked-test change.
- #9 [D2] Gates re-run on the merged head with exits and counts; the merge recorded in the handoff. Push the branch so the PR head matches.

### Next — round 4
▶️ **Next → Claude Code (executor, BRIEF-065 worktree)** · model Sonnet · effort low — one approval row, a gate run, a handoff line, then push.
```
fix BRIEF-065 — audit round 4
```

## Re-audit — 2026-12-19 · `40af868f` · round 5
Auditor: Cowork (separate tool)
Scope: findings #8, #9 + the fix commits `73125029..40af868f` (`10b034ad`, `40af868f` — `docs/handoffs/BRIEF-065.md` only). Local branch = `origin/feat/BRIEF-065-staff-push` = `40af868f`.

| # | Row | Result | Evidence |
|---|---|---|---|
| 8 | P1 | pass | *Owner approvals* row for `73125029` (`Metee (e2e-change)`, provider only, no assertion changed) — matches the commit trailer |
| 9 | D2 | pass | *Gate Evidence* re-run on the merged head `73125029`: lint 0 · typecheck 0 · test 0 (96 suites / 421 tests — main's BRIEF-148 suites included) · export:check 0. `73125029..40af868f` changes the handoff only, so the run covers the audited code. Merge `7afc0021` recorded; branch pushed |

Outside-checklist #7 (`more.tsx` JSX length) recorded as accepted in the handoff. Risk 6 (Field's EAS confirmation by relayed screenshot) stays for Field's PR approval. No new findings.

**Recommendation (round 5): PASS**

### Next — round 5
▶️ **Next → Claude Code (executor, BRIEF-065 worktree)** · model Sonnet · effort low — package this report and open the PR.
```
ship BRIEF-065
```
