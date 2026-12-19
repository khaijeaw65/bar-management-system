# Audit — BRIEF-148 Staff app scans the e-ticket QR at the door, with a typed-code fallback

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-19 |
| **Brief revision** | 3 · **Audited S** `324bba98` · **Lock commit** `edc21d2a` |
| **Flags** | none hard ("new pattern for ticketing (camera scan) · no hard flag") — no flag checklist applies |
| **Recommendation** | CHANGES REQUIRED · **re-audit round 1: PASS** (below) |

Read from the main checkout against `feat/BRIEF-148-ticketing-app-door-scan` (= `origin/…`, `324bba98`). CI was not read by the auditor (no GitHub access in this session); the handoff states `ci` green on `a23d642e`.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `more-door.test.tsx` (card texts, counter, title, primary → `/door/[eventId]`, row → `/door`, staff + logout); `more.tsx:49-62`; chevron from `ListGroup.ItemSuffix` default (heroui-native `list-group.d.ts:24`); `AC1-more-door-card-{dark,light}.png` |
| A2 | pass | `more-door.test.tsx` — without code · no event tonight · pending permissions |
| A3 | pass | `door-events.test.tsx` — header + back a11y, rows / sub lines / badges, empty copy, error + ลองอีกครั้ง refetch |
| A4 | pass | `door-scan.test.tsx`; `DoorScanBody.tsx:28-45`; `AC4-scan-camera-{dark,light}.png` |
| A5 | pass | `door-scan.test.tsx` (Spinner in flight, one request, card texts, "73 / 80", card gone after 2 s); `useDoorCheck.ts:35-39`, `useCheckIn.ts:17-22` |
| A6 | pass | `door-scan.test.tsx` (×5 → 1 request; +1 s after close → none); `useScanGate.ts:13-24` |
| A7 | pass | `door-scan.test.tsx` "AC 7: ใบถัดไป…"; `useDoorCheck.ts:64-69` (timer restarts on the new card) |
| A8 | pass | `door-scan.test.tsx` (used / wrong event / not found / URL → "—", no request; card stays until สแกนใบถัดไป); `copy.ts`; `AC8-{wrong-event,not-found}-dark.png` |
| A9 | **fail** → #1 | `door-camera-denied.test.tsx` passes, but it models a refusal only as `canAskAgain: false` |
| A10 | pass | `door-type.test.tsx` (upper-case value, one request, card + 2 s close, input cleared; `AB1` inline error, 0 requests; กลับไปสแกน → `router.back`) |
| A11 | pass | `door-denied.test.tsx` (3 routes + 403 → one extra `getMyPermissions`); header edge → Suggest #7 |
| A12 | pass | `door-scan.test.tsx` (`setMockDoorFailure('network')`); `copy.ts:72`; `copy.test.ts` |
| T1 | pass | every §6 row has its file with outcome assertions; hook tests `useDoorEvents/useDoorSummary/useCheckIn/useScanGate`; lib + mock schema tests present (the Android refusal case is part of #1) |
| T2 | pass | lock `edc21d2a` = first `test(BRIEF-148): acceptance (red)` (`Approved-by: Field (e2e-change)`, P-10); red at import only, every module named is new in §4; post-lock net diff = `25ec0ea9` only (`await fireEvent…`, a second `act` flush in `settle()`, real `queueMicrotask`, a stray 3rd arg dropped) — no expected value changed, *Owner approvals* row present; no `.skip` / `.only` / `xit` |
| P1 | pass | `tabs-more.test.tsx` (§9 unlock + Field e2e-change `edc21d2a`, only the provider wrap); `design.md` (§9 unlock — `:121` path and T⑦ row only); `docs/briefs/BRIEF-148…` (`Approved-by: Field (session)` `a23d642e`, approvals row); `app/mobile/app.config.ts` is §4 / P-1, text and flags exactly as P-1 |
| P2 | pass | runtime code ↔ `runproof` on · screen files ↔ `ui` on · no schema / contract change |
| P3 | **fail** → #2 | `hooks/useDoorPermission.ts`, `useDoorAccess.ts`, `useDoorCheck.ts` are outside §4 |
| F | n/a | no flag on the brief |
| U1 | **fail** → #3 | `ui.md` rows App อื่นๆ / pick event, App scan, App type code (app·1–10, J2-app·1) all implemented; P-3 icon missing |
| U2 | pass (partial, owner-accepted) | opened all 7: **AC1 dark/light** — card "คืนนี้มีงานขายตั๋ว", "เข้างาน 0 / 34", "ตรวจตั๋ว · Jazz & Gin", primary เปิดกล้องตรวจตั๋ว, row ตรวจตั๋ว / สแกน QR ตั๋วที่ประตู with chevron, staff card (light; dark has a staff-call toast over it), ออกจากระบบ, tab bar · **AC4 dark/light** — header ‹ "ตรวจตั๋ว · สแกน", event + "เข้างาน 0 / 34", live camera, hint pill, secondary พิมพ์รหัส · **AC10 dark** — type screen empty · **AC8 dark** — ผิดงาน (warning border + badge, "Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้") and ไม่พบ (neutral) cards with สแกนใบถัดไป, both on the type screen. Missing AC 3, 5, 7, 9, 11, 12 and light for 8 / 10 — accepted by Metee (decision, 2026-12-19, inside DR-064) |
| R1 | **fail** → #4 · Suggest #5, #6 | hard limits held (largest file 72 lines, `useState` ≤ 3, JSX < 40, no hex / `StyleSheet`, HeroUI); no type cheats, no silent catch |
| D1 | pass | `design.md` T⑦ ✅ built + Code map path; I-1 untouched (no backend change) |
| D2 | pass | gates with exits, partial run proof + owner decision, Builder's choices, disclosures — Suggest #8 |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A9 | AC 9 · §9 P-5 ("refused → app·9") | Must fix | `app/mobile/src/hooks/useDoorPermission.ts:30` | After the one request on entry, a refusal that leaves `canAskAgain: true` (Android's first "Don't allow" returns `{ granted: false, canAskAgain: true, status: 'denied' }`) returns `'loading'` → the camera area spins forever, no Alert, no พิมพ์รหัสแทน. The locked test only models `canAskAgain: false` (`test/doorCameraMock.tsx` `DENIED`). → Once the entry request has been made (or `status === 'denied'`), a non-granted permission returns `'denied'`; a new test (e.g. `src/__tests__/hooks/useDoorPermission.test.tsx`) where the request resolves `{ granted: false, canAskAgain: true, status: 'denied' }` shows the app·9 Alert with one request — red before the fix, green after |
| 2 | P3 | brief §4 · handoff *Files outside the code map* | Must fix | `docs/handoffs/BRIEF-148.md` *Builder's choices* | `hooks/useDoorPermission.ts` is not named anywhere in the handoff; `useDoorAccess.ts` / `useDoorCheck.ts` are named under *Builder's choices*, whose bound is `components/door/**` only → list the three under *Files outside the code map*, each with its reason |
| 3 | U1 | §9 P-3 (icon `scan-line`, chevron-right) | Must fix | `app/mobile/src/app/(tabs)/more.tsx:53-60` | The ตรวจตั๋ว row has no `scan-line` icon; handoff *Questions* #1 leaves it to Metee but no decision is recorded → restore the icon as P-3, **or** Metee records the drop (`Approved-by: Metee (decision)` + an *Owner approvals* row) |
| 4 | R1 | §9 P-9 ("300 ms delay") · `mobile.md` *Mocks* | Must fix | `app/mobile/src/mocks/ticket-door.ts:66-70` | `fetchMockDoorSummary` has no delay; handoff *Questions* #2 calls it unanswered, but P-9 answers it → add the 300 ms delay (and let the tests wait for it), **or** Metee records the deviation as a decision with an *Owner approvals* row |
| 5 | R1 | §9 P-9 (`{ 34, 0 }`) | Suggest | `app/mobile/src/mocks/ticket-door.ts:68-69` | Jazz & Gin's `checkedIn` = `used.size`, so Vinyl check-ins move the Jazz counter → count only that event's check-ins |
| 6 | R1 | CORE-02 | Suggest | `app/mobile/src/app/door/[eventId]/index.tsx:7` · `type.tsx:7` | `eventId = ''` default at the point of read → parse the params with a schema as `ticket/[ticketId].tsx:12` (behaviour unchanged — `UuidSchema` already routes '' to ไม่พบงานนี้) |
| 7 | A11 | AC 11 (header "ตรวจตั๋ว") | Suggest | `DoorScanBody.tsx:26` · `DoorTypeBody.tsx:27` | After a 403 whose permission refetch still lists the code, the denied body shows under "ตรวจตั๋ว · สแกน" → render `DoorDenied` (header "ตรวจตั๋ว") on `door.forbidden`; reachable only with stale permissions |
| 8 | D2 | handoff template | Suggest | `docs/handoffs/BRIEF-148.md` *Owner approvals* / *Gates* | The Metee (decision) row says "— (no commit)" but the trailer is on `324bba98`; *Gates* says "CI on S: not read yet" while *Status* says green on `a23d642e` → name the commit and record CI on the new S |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The accepted run proof never reached the real API (`/public/events`, `/tickets/door-summary`, check-in envelope / 409 `data`), a real QR read or the Android permission flow; #1 is the kind of gap a device run catches. Suggest re-running §7 steps 1, 5 (and 2–4 when the backend is up) before the demo | handoff *Run proof* | accept (already, Metee 2026-12-19) · fix now · add to `docs/rules/audit.md` |
| 2 | `taste` | AC 8 screenshots are on the type screen, not over the camera (same card) | `.field-kit/proof/AC8-*.png` | — |
| 3 | `taste` | AC 1 dark screenshot has a staff-call toast covering the staff card | `.field-kit/proof/AC1-more-door-card-dark.png` | — |

## FIX
#1 [A9] A refusal after the entry request — including Android's `canAskAgain: true` — shows the app·9 Alert + พิมพ์รหัสแทน, proven by a new test that is red before and green after.
#2 [P3] `hooks/useDoorPermission.ts`, `useDoorAccess.ts`, `useDoorCheck.ts` are listed under the handoff's *Files outside the code map* with reasons.
#3 [U1] The ตรวจตั๋ว row on อื่นๆ has the `scan-line` icon (P-3), or Metee's decision to drop it is recorded with a trailer and an *Owner approvals* row.
#4 [R1] The door-summary mock has the 300 ms delay (P-9), or Metee's decision to keep it without one is recorded with a trailer and an *Owner approvals* row.

## Next
▶️ **Next → Claude Code (Metee, in `.worktrees/BRIEF-148`)** · model standard · effort medium — one hook fix + its test, two items that are either a small change or a recorded Metee decision, and handoff updates.
```
fix BRIEF-148 — audit round 1
```

## Re-audit — 2026-12-19 · `c768ce77` · round 1
Auditor: Cowork (separate tool)
Scope: findings #1–#4 and the fix commits `6e924eff`, `c768ce77` only (`docs/rules/audit.md` §4).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | A9 | fixed | `useDoorPermission.ts:13,18,31-32` — the entry request sets `answered` when it settles; a non-granted permission is then `denied` even with `canAskAgain: true`. New `src/__tests__/hooks/useDoorPermission.test.tsx`: request resolves `{ granted: false, canAskAgain: true, status: 'denied' }` → `denied`, one request; plus loading / granted and refused-for-good. Reproduce-then-pass in handoff *Fix round 1* (red: stayed `loading`, timeout; green after). Read against the old line 30 the same case returns `loading`, so the red is real. Screen tests unchanged; no locked file touched |
| 2 | P3 | fixed | handoff *Files outside the code map* lists `useDoorPermission.ts`, `useDoorAccess.ts`, `useDoorCheck.ts`, each with its reason |
| 3 | U1 | fixed (decision) | `Approved-by: Metee (decision)` on `6e924eff` + *Owner approvals* row: the `scan-line` icon stays dropped. Inside DR-064 (`app/mobile/**` design, Metee's brief) |
| 4 | R1 | fixed (decision) | same trailer + *Owner approvals* row: the summary mock stays without the 300 ms delay. Inside DR-064 |

Fix diff against the other rows: `app/mobile/src/hooks/useDoorPermission.ts`, one new hook test, `docs/handoffs/BRIEF-148.md` — no protected path, no locked test, no ban pattern. Suggest #8 done; Suggests #5–#7 left as listed (they never block). `origin/main` is at `820726f3`; no file changed on both sides since the merge base. CI on the new S not read by the auditor (no GitHub access) — handoff gates: lint 0 · typecheck 0 · test 84 / 376 · export:check 0; the `ci` check on H is pr-review's gate.

**Recommendation: PASS.**

▶️ **Next → Claude Code (Metee, in `.worktrees/BRIEF-148`)** · model standard · effort low — audit PASS; commit this report + the final handoff as H, open the PR.
```text
ship BRIEF-148
```
