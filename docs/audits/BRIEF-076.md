# Audit — BRIEF-076 Staff app: take order ③ — open a free seat, order from the table summary sheet (M6c)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — did not build, fix or pair on this brief; assigned by the brief header "Auditor Cowork") · **Date** 2026-12-13 |
| **Brief revision** | 5 · **Audited S** `1ce9f247` · **Lock commit** `95bc6100` |
| **Flags** | concurrency/tx (first-write-wins open / attach) → TX-1…TX-6 |
| **Recommendation** | CHANGES REQUIRED |

Read from the main checkout against `feat/BRIEF-076-mobile-order-open-seat` (local branch = `origin/…` = `1ce9f247`; merge-base with `main` and `origin/main` = `a2844e1b`). Worktree files equal S except the uncommitted handoff append (*Work commit* + CI run 49121494411, "in progress when written"). No screenshots exist — neither `.worktrees/BRIEF-076/.field-kit/proof/` nor the main checkout's `.field-kit/proof/BRIEF-076/`. CI / gate exits not re-run (CI's job); green CI on H is checked at `pr-review`.

## Rows

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass (tests) | `SeatSheet-open.test.tsx` "AC 1: one POST with via "app"…" — two presses → `openVisit` called once with `{ tableSeatId: C3, via: 'app' }`; C3 caption "กำลังเปิด…"; T5 and T3 `accessibilityState.disabled`; no push before resolve; on 201 push `/order/{id}?seat=C3` + Toast "เปิดโต๊ะ C3 แล้ว". No screenshot (→ #1) |
| A2 | pass (tests) | `JoinDialog.test.tsx` "AC 2: shows opener, time and guest label…" (title, "POS-แคชเชียร์", `formatClock(openedAt)`, "แขก เอ", no push; join → push + Toast "สั่งเข้าโต๊ะ C3 ของกลุ่มเอ", 1 call) · "AC 2: "เลือกโต๊ะอื่น" keeps the sheet…" (C3 "มีแขก", `getTables` +1, dialog gone, 1 call, no push). No screenshot (→ #1) |
| A3 | pass (tests) | `JoinDialog.test.tsx` "AC 3: no guest label and no opener…" — button "สั่งเข้าโต๊ะเดิม", no "เปิดโดย", no "null" / "undefined" · `JoinDialog.tsx:23,25,32` render rows only when present |
| A4 | pass (tests) | `SeatSheet-open.test.tsx` "without visits:open…" (caption "ให้ POS เปิด" + seat-sheet·3 notice, no call) · "a 403 locks…" (Toast "บัญชีนี้เปิดโต๊ะไม่ได้แล้ว", C3 back to "ให้ POS เปิด", permissions +1, no push) · "a network error…" (Toast "เปิดโต๊ะไม่สำเร็จ ลองอีกครั้ง", sheet stays, C3 enabled) |
| A5 | pass (tests) | `table-summary-order.test.tsx` "with orders:create the button opens the T3 menu directly" (push `/order/{T3 visit}?seat=T3`) · "without orders:create the button is absent" · `TableSummarySheet.tsx:59-62` closes the Modal before push (H8) |
| A6 | **fail → #1** | §7 two-device race (POS + phone, same free seat within 1 s, one visit, loser sees the dialog, screen recording) not run — handoff *Status* BLOCKED, *Not run* ¶1. Hard rule 3 |
| T1 | pass | every §6 row has a test in the named file; assertions are on rendered copy, disabled state, navigation target and the mocked API port (call count only where the AC is a count: one POST, one `GET /tables`, one permissions refetch). §2 "retry after a network error → dialog" has no test (Suggest #7) |
| T2 | pass | lock `95bc6100` = only / first `test(BRIEF-076): acceptance (red)` in `main..S`; red output = assertions (`Unable to find an element…`, `toHaveBeenCalled(): 0 calls`). Net `git diff 95bc6100 1ce9f247 -- <locked>`: `JoinDialog.test.tsx:73` `getByText(/เอ/)` → `getByText('แขก เอ')` (stricter — the regex also matched the button "(กลุ่มเอ)", so it could never pass) · `{ virtual: true }` removed from `jest.mock('…/lib/api/visits')` in both files (mock now applies to the real module — stricter) · 062-locked `table-summary.test.tsx:65-71` absence case runs with `setMockPermissions(['orders:read','tables:read'])` + `resetMockPermissions()` in `afterEach` = D4; positive case covered by `table-summary-order.test.tsx`. Each change: trailer `Approved-by: Metee (e2e-change)` (`0314dac6`, `e026cc76`, `7b5f9a5c`) + *Owner approvals* row. No `.skip` / `.only` / `xit`. D4 provenance: see O5 |
| P1 | pass | protected paths in the diff: `docs/briefs/BRIEF-076-…md` only in the seed `5be6ae76` (Ready Rev 5 hunks moved in per workflow §3.3 step 1; main checkout copy restored — `git status` clean for it) · locked tests `JoinDialog.test.tsx`, `SeatSheet-open.test.tsx` (own lock), `table-summary.test.tsx` (062 lock) — each change has trailer + row, all inside `app/mobile/**` (DR-064 boundary). 074-locked `SeatSheet.test.tsx` untouched. No root config, package, backend, contracts or schema |
| P2 | pass | runtime code ↔ `runproof` on · screen files ↔ `ui` on · no schema / contracts → no `guard` unlock needed (§9 "none") |
| P3 | **fail → #2** | `app/mobile/src/hooks/useOpenSeat.ts` (new, 91 lines — the brief's `useOpenVisit()`) is not in §4 Code map and the handoff has no *Files outside the code map*. Test paths `__tests__/lib/api/visits.test.ts`, `test/open-visit.ts` are fine |
| F: TX-1 | pass (same device) · cross-device unproven (#1) | client: `inFlight` ref checked and set in the tap's tick `useOpenSeat.ts:66-67` + every tile disabled while pending `SeatSheet.tsx:62-63`, `SeatPickTile.tsx:21`; test AC 1 double press → 1 call. Server (unchanged): `uq_visit_live_per_seat` `docs/schema.sql:1257` + insert `ON CONFLICT` → attach `visit.service.ts:46,123` |
| F: TX-2 | pass | the only client read-then-write is the ref guard, synchronous before the first await (`useOpenSeat.ts:66-69`); server open is one insert with `ON CONFLICT` |
| F: TX-3 | n/a | no database code in the diff |
| F: TX-4 | n/a | no database transaction in the diff |
| F: TX-5 | pass (code reading) | a lost response → `onFailed` network Toast, `finally` clears `inFlight` / `pendingSeatId` (`useOpenSeat.ts:55-62,71-74`) → the retry tap sends exactly one new POST; the server attaches (`200 attached:true`, nothing created twice) and `onOpened` opens the dialog (`:46-48`) — accepted in brief §2. Not covered by a test (Suggest #7) |
| F: TX-6 | n/a | no transaction boundary or shared repository changed; shared hook `useMyPermissions` refactor (`useHasPermission`) — callers' suites green per handoff gates |
| U1 | pass | `ui.md` seat-sheet rows owned here: default J2·2, pending J2·3 (spinner + others disabled), success J2·4a (Toast + menu), conflict J2·4b → 5b (dialog, join / choose other), failure ·3 (403 → locked via refetch), network row (Toast, stay, retry) — all implemented; loading / error are 074's. Action-table row "Open free seat" fully implemented. CD-08 R8 "สั่งออเดอร์" hidden without `orders:create` (R7). Copy matches `ui.md:76` / CD-14 §6 |
| U2 | **fail → #1** | no result screenshot for any screen AC (1–5), dark or light; nothing to compare against the CD-14 rev 5 J2 / seat-sheet boards or CD-08 tables·3 |
| R1 | **fail → #4, #5, #6** | CORE-01 / 03 / 04 / 05 / 07: no hit · **CORE-02**: `JoinDialog.tsx:21` `offer?.seat.label ?? ''` (#4) · mobile.md Hard Limits: **`SeatSheet.tsx` 157 lines** (141 on `main`) > 150 (#5); JSX ≤ 40 and `useState` ≤ 3 hold · mobile.md Components "primary actions ≥ 52 px": **`TableSummarySheet.tsx:77`** primary "สั่งออเดอร์" is `min-h-11` (44) while the app's primary actions use `size="lg"` `min-h-13` (#6); `JoinDialog.tsx:31` dialog primary 44 px (Suggest #8 — same size as 075's passed `DiscardCartDialog`) · mobile.md Mocks: open-visit mock output not schema-checked (Suggest #9) · no known violation touched |
| D1 | pass | brief asks for no `design.md` / living-doc change; INV-08 (one live visit per seat) still enforced server-side (`uq_visit_live_per_seat`), no backend change |
| D2 | **fail → #1, #3** | gates with exits ✓, lock red proof ✓, owner approvals ✓, *Read beyond the Read list* ✓, BLOCKED reason ✓ — missing: *AC check* table, *Disclosures* (spec gaps, files outside the code map, callers affected, out-of-scope defects), *Builder's choices* for all three §10 items, *Brief check* line, lock CI run (#3) |

## Findings

| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A6 · U2 · D2 | brief §3 AC 6 · §7 Run proof (race + "one result screenshot per screen AC", dark + light) · CLAUDE.md hard rule 3 · mobile.md Testing (Android screenshots dark + light) | Must fix | handoff *Not run* · no `.field-kit/proof/` | Race not run, no screenshots → POS browser and Android dev build open the same free seat within 1 s against the real backend: one visit row, the loser's phone shows the J2·4b dialog (screen recording) · one result screenshot per screen AC 1–5 (dark + light) listed in *AC check* with what each shows. Or, if AC 6 cannot be run this semester, Metee changes AC 6 under DR-064 (it stays inside `app/mobile/**`) and records it — the status stays BLOCKED until one of the two. |
| 2 | P3 | brief §4 Code map · handoff template *Files outside the code map* | Must fix | handoff *Disclosures* | `src/hooks/useOpenSeat.ts` not listed → listed with its reason (holds the brief's `useOpenVisit()`: ref guard, pending seat, join offer; not `useMutation` — see `9d9b314e`). |
| 3 | D2 | handoff template (*AC check*, *Disclosures*, *Builder's choices*, *Brief check*, lock CI run) · brief §10 *Builder's choice* ("report in handoff") · brief §4 (`TABLES_COPY.posNote`) | Must fix | `docs/handoffs/BRIEF-076.md` | Sections missing → add: *AC check* table (AC 1–6, test + screenshot each); *Builder's choices* table for the three §10 items — mock switch (`setMockOpenVisitForbidden`, 200 from a seated seat), refetch method (`invalidateQueries(PERMISSIONS_KEY)`), lock wording after 403 (reuses the seat-sheet·3 notice once the refetch drops `visits:open`); *Disclosures* incl. `TABLES_COPY.posNote` left unchanged and why (already "ชำระเงินและปิดโต๊ะทำที่ POS", the CD-08 / CD-29 non-pending footer), callers of the `useMyPermissions` refactor, files outside the code map (#2); *Brief check* line; lock CI run URL or "not run". |
| 4 | R1 | CORE-02 (no invented `?? ''` fallback) | Must fix | `components/order-entry/JoinDialog.tsx:21` | Title renders `${offer?.seat.label ?? ''} เพิ่งถูกเปิดไปแล้ว` — while closing (`offer` null) it shows " เพิ่งถูกเปิดไปแล้ว" and the plain button → content rendered only from a non-null offer (e.g. keep the last offer for the exit animation, or return the content only when `offer` is set); no invented label. |
| 5 | R1 | mobile.md Hard Limits (component file ≤ 150 lines) · same rule as BRIEF-074 #8 / BRIEF-075 #5 | Must fix | `components/order-entry/SeatSheet.tsx` (157 lines) | 141 → 157 lines → split by responsibility (e.g. `SeatSection` + `rowsOf` / `bySortOrder` into their own file) so the file is ≤ 150 without packing lines (CORE-06). |
| 6 | R1 | mobile.md Components ("primary actions ≥ 52 px") · CD-14 §8 "primary lg = 52" · CD-08 R8 ("primary สั่งออเดอร์") | Must fix | `components/table/TableSummarySheet.tsx:77` | `min-h-11` (44 px) → `size="lg"` + `min-h-13` like the app's other primary actions (`CartFooter.tsx:40`, `ItemFooter.tsx:20`). |
| 7 | T1 · F: TX-5 | brief §2 "Retry after a network error" · TX-5 | Suggest | `__tests__/components/order-entry/` (new case, outside the locked files) | No test for network error → second tap → `200 attached:true` → dialog, two calls total (one per tap). |
| 8 | R1 | mobile.md Components ("primary actions ≥ 52 px") | Suggest | `components/order-entry/JoinDialog.tsx:31` | Dialog primary "สั่งเข้าโต๊ะเดิม" is 44 px; 075's `DiscardCartDialog` passed at the same size, so not blocking — `lg` / `min-h-13` if the board shows it larger. |
| 9 | R1 | mobile.md Mocks ("fixtures must pass the contracts Zod schema — a test asserts it") | Suggest | `mocks/tables.ts:105-144` · `__tests__/lib/api/visits.test.ts` | Mock-mode answers are not parsed → `OpenVisitResponseSchema.parse(first)` / `(second)` in the mock test. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O1 | `risk` | After a 403 the tiles lock only when the permissions refetch comes back without `visits:open`. If `/me/permissions` still lists it (ACL cache lag, or the refetch fails), the free tiles re-enable and every tap 403s again. Brief §2 says "lock free tiles", the test covers only the revoked-refetch case. | `useOpenSeat.ts:56-59` · `SeatSheet.tsx:148` | fix now · accept · add to `audit.md` |
| O2 | `risk` | Every non-403 failure (Zod parse error, 404 retired seat, 5xx, timeout) shows the network copy "ยังไม่มีโต๊ะถูกเปิด — ลองซ้ำได้" — not true after a timeout where the server already opened the seat (the retry then shows the dialog with the user's own name, accepted in §2). | `useOpenSeat.ts:61` | fix now · accept · add to `audit.md` |
| O3 | `taste` | Closing the sheet while the POST is pending still navigates to the menu when the 201 arrives. | `useOpenSeat.ts:52` | — |
| O4 | `taste` | "สั่งเข้าโต๊ะเดิม" does not invalidate `TABLES_KEY`, so the tables tab keeps C3 free until the realtime refetch. | `useOpenSeat.ts:77-83` | — |
| O5 | `risk` | D4 provenance: the uncommitted `table-summary.test.tsx` edit has mtime 14:01 UTC — the minute of the lock commit `95bc6100` (14:01:40) — so it was written at Step 0, as §11 Step 0 asks, but left out of the lock commit and committed post-lock in `7b5f9a5c`. Content = D4 exactly; trailer + row present, so T2 holds. The handoff says the builder did not write it — Metee to confirm it was his Step 0 work. Rewriting the lock would be worse. | `table-summary.test.tsx:68` · `7b5f9a5c` | accept (recommended) · fix now |
| O6 | `taste` | The three *Owner approvals* rows were written by the builder; Metee confirms they are his OKs (DR-064 — silence is never approval). Content checked: all three weaken nothing. | handoff *Owner approvals* | — |
| O7 | `taste` | Locked test comment now false ("mocked as a virtual module") after `e026cc76`; changing it needs another `e2e-change`. | `SeatSheet-open.test.tsx:25` | — |
| O8 | `taste` | `design.md` code map still lists `useMenuLive.ts` under 076 (moved to 095) and Q-076 as open; `useOpenSeat.ts` not listed. | `docs/features/staff-order-entry/design.md:80,105` | — |

## FIX
- #1 [A6 · U2 · D2] Two-device race recorded (one visit, loser sees the dialog) and one result screenshot per screen AC 1–5 (dark + light) listed in *AC check* — or AC 6 changed by Metee under DR-064 and recorded; status BLOCKED until then.
- #2 [P3] `src/hooks/useOpenSeat.ts` listed under *Files outside the code map* with its reason.
- #3 [D2] Handoff has *AC check*, *Builder's choices* (all three §10 items), *Disclosures* (posNote unchanged + why, callers, files outside the code map), *Brief check*, lock CI run.
- #4 [R1] `JoinDialog` renders no invented label when `offer` is null (CORE-02).
- #5 [R1] `SeatSheet.tsx` ≤ 150 lines by splitting, not packing.
- #6 [R1] "สั่งออเดอร์" on the summary sheet is a 52 px primary (`size="lg"`, `min-h-13`).

## Next
▶️ **Next → Claude Code (executor, Metee's machine, brief worktree)** · model Opus 5.5 · effort high — hard flag concurrency/tx; #1 needs the POS browser + Android dev build + real backend (or Metee's DR-064 decision on AC 6).
```
fix BRIEF-076 — audit round 1
```

## Re-audit — 2026-12-13 · `b24e6f0c` · round 1
Auditor: Cowork (separate tool — did not build or fix this brief)
Scope: the fixed findings + the fix commits' diff only (`docs/rules/audit.md` §4) — `3ff7e23c`, `cee6c4dc`, `6b85af1b`, `b24e6f0c`. Screenshots and the recording opened from `.worktrees/BRIEF-076/.field-kit/proof/` (14 files) and compared with the CD-14 rev 5 board `docs/design/assets/CD-14/journey-2.png` / `docs/design/source/CD-14/project/Main.dc.html:160-180`. CI run 49126658308 on `b24e6f0c` (job `ci`): `lock` ✓ success; `checks` ✓ success — run concluded **success** at 15:22 UTC (green CI on H is still checked at `pr-review`).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | A6 · U2 · D2 | **partly fixed → R2-1, R2-2, R2-3** | Run proof on the Android emulator against the real backend (handoff *Run proof*). Opened and described: `AC1-seat-sheet-free-open-dark/light` (free tiles "เปิดโต๊ะและสั่ง", seated "มีแขก") · `AC1-open-success-toast-dark` (Toast "เปิดโต๊ะ C3 แล้ว / เลือกเมนูเพื่อเริ่มสั่งได้เลย" over "สั่งออเดอร์ — C3") · `AC1-open-menu-C3-dark` · `AC2-join-dialog-dark` (C4, "เปิดโดย Demo ผู้จัดการ", "เวลา 22:06", no guest row, plain "สั่งเข้าโต๊ะเดิม", over the sheet) · `AC2-join-dialog-C8-light` (same, light, over the sheet) · `AC2-join-dialog-light` (C6 — dialog over the **orders queue**: the sheet had already closed — pre-fix, see O9) · `AC2-join-menu-toast-dark` (Toast "สั่งเข้าโต๊ะ C4 / ออเดอร์จะเข้าบิลเดียวกัน", screen mid-transition with the dev "Refreshing…" bar) · `AC2-join-menu-C4-dark` · `AC2-choose-other-sheet-light` (sheet stays, every tile "มีแขก") · `AC5-summary-sheet-order-button-dark/light` (52 px primary "สั่งออเดอร์" above "ชำระเงินและปิดโต๊ะทำที่ POS") · `AC5-summary-order-opens-T1-menu-dark`. AC 3 shown by the real `guestLabel: null` answer. **Open:** `AC6-race-screen-recording.mp4` does not play — `ftyp` + `free` + `mdat` with no `moov` atom (recording not finalised; `ffprobe`: "moov atom not found"), so AC 6's required recording is missing (R2-1) · AC 4 has no screenshot (R2-2) · the join dialog differs from the approved board (R2-3) |
| 2 | P3 | fixed | handoff *Disclosures* → *Files outside the code map*: `useOpenSeat.ts` (reason given) and `SeatSection.tsx` (split for #5) |
| 3 | D2 | fixed | *Brief check*, *Builder's choices* (all three §10 items, inside their bounds), *AC check*, *Disclosures* (posNote unchanged + why, callers of `useHasPermission`, O8 noted) present; lock CI run stated "not recorded (superseded)" |
| 4 | R1 | fixed | `JoinDialog.tsx` renders `JoinBody` only from a non-null `offer`; no `?? ''` / `?.` fallback left in the dialog. `JoinDialog-closing.test.tsx` was written after the fix and not seen red (handoff) — the fix is shown by the code; the test is a guard, not a reproduction |
| 5 | R1 | fixed | `SeatSheet.tsx` 102 lines, `SeatSection.tsx` 59 lines (moved code unchanged; `bySortOrder` / `SeatActions` exported); no packed lines |
| 6 | R1 | fixed | `TableSummarySheet.tsx:77` `size="lg"` `min-h-13`; dialog actions also `lg` / `min-h-13` (closes Suggest #8). Seen at 52 px in `AC5-summary-sheet-order-button-*` and the dialog shots |
| — | T2 | pass | `git diff 1ce9f247 b24e6f0c` touches no locked file; the two new test files have no `.skip` / `.only` |
| — | `6b85af1b` (new) | pass on the rows · risk O9 | A2: device defect ("เลือกโต๊ะอื่น" closed the sheet) reproduced before and gone after on the emulator — `AC2-choose-other-sheet-light`; the hook test `useOpenSeat-guard.test.tsx` checks only the timer. Inside brief scope (AC 2), no trigger, no file outside the code map, no rule hit (`useOpenSeat.ts` 108 lines, 2 `useState`) |

### Findings (round 1 re-audit)
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| R2-1 | A6 | brief §3 AC 6 ("screen recording") · §7 | Must fix | `.field-kit/proof/AC6-race-screen-recording.mp4` | 341 KB file with no `moov` atom — no player can open it → a finalised recording (stop `adb shell screenrecord` with Ctrl-C or `--time-limit`, then `adb pull`) of POS open → phone tap → J2·4b dialog, plus the one-visit DB check, listed in *AC check*. |
| R2-2 | U2 | brief §7 ("one result screenshot per screen AC", dark + light) · AC 4 | Must fix | handoff *AC check* row 4 | "n/a — not exercised on the device" → AC 4 screenshots: free tiles locked "ให้ POS เปิด" + seat-sheet·3 notice, and the 403 Toast with the tiles locked after the refetch. Mock mode is enough (§7 "mocks can return 201 / 200"): D4 default mock permissions already lack `visits:open`; `setMockOpenVisitForbidden(true)` gives the 403. |
| R2-3 | U2 | CD-14 rev 5 journey-2 4b (`Main.dc.html:162-170`) · `ui.md` journey-2 row (J2·4b) | Must fix | `components/order-entry/JoinDialog.tsx:17-24` | Built: title only, then plain lines "เปิดโดย Demo ผู้จัดการ" / "เวลา 22:06". Board: users icon in a warning circle next to the title; the three rows in a raised box, label muted on the left and value on the right, tabular; time "21:02 น. (เมื่อกี้)"; opener "ต้น · POS". → dialog follows the board, **or** Metee records the current layout as his design decision (DR-064, inside `app/mobile/**`) with `Approved-by: Metee (decision)` and an *Owner approvals* row. |
| R2-4 | A6 | DR-064 (run-proof method is Metee's call) · brief §7 ("POS browser") · same as BRIEF-075 Suggest #7 | Suggest | handoff *Run proof* | The POS side was `curl POST /visits {via:'pos'}` with a manager cookie, sequential (~1 s), not the POS browser → note it as Metee's run-proof-method decision. |
| R2-5 | U2 | brief §7 | Suggest | handoff *AC check* row 2 | `AC2-join-dialog-light.png` is described as "dialog over the sheet" but shows the dialog over the orders queue (sheet already closed, before `6b85af1b`) → retake after the fix or correct the description; `AC2-join-dialog-C8-light.png` already covers light mode. |

### Outside the checklist (round 1 re-audit)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O9 | `risk` | `6b85af1b` hides the symptom with a time window (ignore every sheet close while the offer is up and for 600 ms after); the cause (touch passing through the dialog, or HeroUI firing `onOpenChange(false)`) is not identified. If the bottom sheet closes itself on that press, the parent keeps `isOpen = true` and the "+ ออเดอร์" FAB can no longer reopen it (state out of sync) — not tested at component level, and the device run was not repeated with the guard removed. `AC2-join-dialog-light.png` shows a second symptom (sheet closed while the dialog opened) that the "offer is up" half also covers. | `useOpenSeat.ts:82-93` · `SeatSheet.tsx:74` | fix now · accept · add to `audit.md` |

Open from round 1, not in the FIX list (unchanged, never block): Suggest #7, #9 · O1–O8.

## FIX (round 2)
- R2-1 [A6] A playable, finalised AC 6 recording (POS open → phone tap → dialog) with the one-visit check, listed in *AC check*.
- R2-2 [U2] AC 4 screenshots (locked tiles + notice; 403 Toast + locked tiles), dark + light — mock mode is fine.
- R2-3 [U2] Join dialog laid out as CD-14 J2·4b (icon, label/value rows box, "น. (เมื่อกี้)", opener · via) — or Metee's DR-064 design decision recorded (trailer + *Owner approvals* row).

## Next (round 2)
▶️ **Next → Claude Code (executor, Metee's machine, brief worktree)** · model Opus 5.5 · effort high — hard flag concurrency/tx; R2-1 needs the emulator + real backend again; R2-3 is Metee's call (match the board or record the decision).
```
fix BRIEF-076 — audit round 2
```

### Owner decisions on round 2 (Metee, in session, 2026-12-13 22:25 — DR-064, all inside `app/mobile/**`)
| Item | Decision |
|---|---|
| R2-3 | Match the CD-14 J2·4b board (no layout decision recorded) |
| O9 | **fix now** → becomes Must fix R2-6 (reference: Metee's decision, this row) |
| Suggest #7, #9, R2-4, R2-5 | close in this round |

## FIX (round 2 — replaces the list above; the executor works from this one)
Each item says what the round-3 re-audit will check. A fix without its proof is not fixed (`audit.md` §4).
- **R2-1 [A6]** `AC6-race-screen-recording.mp4` plays (has a `moov` atom — check with `ffprobe` before handing off): POS-side open (curl `via:'pos'` is fine once R2-4 records it) → phone taps the same seat within ~1 s → J2·4b dialog; the one-live-visit DB check for that seat written in *Run proof*. Record after R2-3 and R2-6 so the recording shows the final dialog.
- **R2-2 [U2]** AC 4 screenshots, dark + light, in mock mode: (a) free tiles "ให้ POS เปิด" + the seat-sheet·3 notice (default D4 permissions); (b) after `setMockOpenVisitForbidden(true)` + tap: Toast "บัญชีนี้เปิดโต๊ะไม่ได้แล้ว" and the tiles locked. Listed in *AC check* row 4 with what each shows.
- **R2-3 [U2]** `JoinDialog` matches `docs/design/source/CD-14/project/Main.dc.html:160-180`: users icon in a warning circle beside the title · the three rows in a raised box, label muted left / value right, tabular numerals · time "HH:MM น. (เมื่อกี้)" · opener "{displayName} · POS" when `openedVia` is `pos` (the board shows only POS — the label for other `openedVia` values is Metee's copy call, written under *Builder's choices*) · rows the server did not send stay out (AC 3) · actions `lg`. Locked tests stay green unchanged (`'แขก เอ'` and `/POS-แคชเชียร์/` still have to match — if a locked query can no longer match, that is an `e2e-change` with trailer + row, not a silent edit). New dark + light dialog screenshots over the seat sheet.
- **R2-6 [O9 · owner decision]** The sheet stays open after "เลือกโต๊ะอื่น" without a time window: `SHEET_CLOSE_GUARD_MS` / `offerEndedAt` / `ignoreSheetClose()` removed. In heroui-native 1.0.10 the sheet's `onOpenChange(false)` comes from three places — overlay press `src/primitives/bottom-sheet/bottom-sheet.tsx:129-146`, the position reaction `src/helpers/internal/components/bottom-sheet-content-container.tsx:49-58`, hardware back `:65-80` (that one also calls the imperative `close()`, so swallowing its `onOpenChange` leaves the sheet shut while `isOpen` stays true). Handoff names which source fired on the device (a temporary log is fine, removed before S) and the fix acts at that cause. Proof: (1) a jest test that is red on `b24e6f0c` and green after, if the cause can be reached in jest; else (2) device before / after on the same build with only the fix toggled. Both paths of the dialog-up symptom covered: sheet closing when the dialog opens (`AC2-join-dialog-light.png`) and when "เลือกโต๊ะอื่น" is pressed. After the fix, on the device: "เลือกโต๊ะอื่น" → sheet stays; swipe the sheet down → "+ ออเดอร์" reopens it.
- **R2-4 [A6]** *Run proof* / *Owner approvals*: the POS side done with `curl POST /visits {via:'pos'}` (manager cookie), sequential ~1 s, recorded as Metee's run-proof-method decision (`Approved-by: Metee (decision)` on the handoff commit + row).
- **R2-5 [U2]** `AC2-join-dialog-light.png` replaced by a shot taken after R2-3 / R2-6 (dialog over the sheet), description matches the picture.
- **#7 [TX-5]** new test (not in a locked file): network error → tile enabled → second tap → `200 attached:true` → dialog; `openVisit` called exactly twice.
- **#9 [R1]** `visits.test.ts` mock cases: `OpenVisitResponseSchema.parse` on the first (201) and second (200) answers.
- Gates re-run (lint via `pnpm --filter @bar/mobile lint` too, not only `eslint --no-cache`), CI green on the new S, and a *Fix round 2* block in the handoff with one line per item above.

### Owner decisions amended (Metee, in session, 2026-12-13 22:28 — DR-064; time-boxed)
Replaces the 22:25 decisions above.
| Item | Decision |
|---|---|
| R2-3 | **Keep the current dialog layout** — Metee's design decision; the executor records it with `Approved-by: Metee (decision)` on the handoff commit + an *Owner approvals* row naming the differences from CD-14 J2·4b (icon, rows box, "น. (เมื่อกี้)", "· POS") |
| O9 | **accept** — the 600 ms guard stays; the risk (cause unknown; a swallowed close can leave the sheet shut with `isOpen` true) written under the handoff's *Disclosures → Compromises* |
| Suggest #7, #9, R2-5 | not in this round (stay open, never block) |

## FIX (round 2 — final; replaces both lists above)
- **R2-1 [A6]** A playable AC 6 recording (`ffprobe` shows a duration): POS-side open (`curl` `via:'pos'`) → phone taps the same seat within ~1 s → J2·4b dialog; the one-live-visit DB check for that seat in *Run proof*.
- **R2-2 [U2]** AC 4 screenshots, dark + light, mock mode: (a) free tiles "ให้ POS เปิด" + seat-sheet·3 notice; (b) `setMockOpenVisitForbidden(true)` + tap → Toast "บัญชีนี้เปิดโต๊ะไม่ได้แล้ว", tiles locked. In *AC check* row 4.
- **R2-3 [U2]** closed by the recorded Metee decision above (trailer + row).
- **R2-4 [A6]** curl-as-POS, sequential ~1 s, recorded as Metee's run-proof-method decision (same trailer, own row).
- Handoff: *Fix round 2* block, one line per item; O9 under *Compromises*; gates re-run if any code changed (none expected); CI green on the new S.

## Re-audit — 2026-12-13 · `a714be48` · round 2
Auditor: Cowork (separate tool — did not build or fix this brief)
Scope: the round-2 FIX items (final list) + the fix commit's diff only (`docs/rules/audit.md` §4) — `a714be48` changes only `docs/handoffs/BRIEF-076.md`; `git diff 6b85af1b a714be48 -- app/` is empty, and every tracked file under `app/mobile/src` and `app/mobile/test` in the worktree is byte-identical to `a714be48` (the temporary mock edit is reverted; `app/mobile/.env` back to `EXPO_PUBLIC_USE_MOCKS=1`). New proof opened from `.worktrees/BRIEF-076/.field-kit/proof/`. CI run 49130370427 on `a714be48` (`ci`): `lock` ✓, `checks` ✓ — concluded **success** at 15:59 UTC.

| # | Row | Result | Evidence |
|---|---|---|---|
| R2-1 | A6 | fixed | `AC6-race-screen-recording.mp4` plays: `ffprobe` → h264 1080×2400, duration 8.45 s. Frames: seat sheet with C3 "เปิดโต๊ะและสั่ง" → tap → C3 "กำลังเปิด…", every other tile dimmed → J2·4b dialog "C3 เพิ่งถูกเปิดไปแล้ว", "เปิดโดย Demo ผู้จัดการ", "เวลา 22:40", no guest row, over the seat sheet. POS side `curl via:'pos'` (201) ~0.75 s before the phone tap, DB one live C3 visit `opened_via = pos` — handoff *Run proof (fix round 2)* |
| R2-2 | U2 | fixed | `AC4-locked-tiles-notice-dark/light.png`: notice "บัญชีนี้สั่งได้เฉพาะโต๊ะที่เปิดแล้ว — โต๊ะว่างให้ POS หรือผู้จัดการเปิด" under the title, free C3 / T5 dimmed "ให้ POS เปิด", seated tiles "มีแขก" · `AC4-403-toast-locked-dark/light.png`: Toast "บัญชีนี้เปิดโต๊ะไม่ได้แล้ว / ให้ POS หรือผู้จัดการเปิดโต๊ะแทน", C3 / T5 locked. The 403 shots use a disclosed temporary mock edit that also drops `visits:open` (stands in for the refetch) — matches the server behaviour AC 4 tests; reverted |
| R2-3 | U2 | closed by decision | *Owner approvals* row, trailer `Approved-by: Metee (decision)` on `a714be48`; names all four differences from `Main.dc.html:160-180`; inside `app/mobile/**` (DR-064) |
| R2-4 | A6 | closed by decision | own *Owner approvals* row, same trailer; curl-as-POS, sequential ~1 s |
| O9 | — | accepted | handoff *Disclosures → Compromises*: guard kept, cause not found, the hardware-back desync risk stated |
| — | P1 | pass | `a714be48` touches only the handoff; trailers match the two new rows |
| — | D2 | pass | *Fix round 2* block one line per item; *AC check* rows 4 and 6 updated; gates not re-run in full (no code change since `6b85af1b`, whose gates and CI run 49126658308 were green), `expo lint` re-run clean |

No new findings. Open, never blocking: Suggest #7, #9, R2-5 · O1–O8 (O9 accepted).

**Recommendation (round 2 re-audit): PASS**

## Next (after round 2 re-audit)
▶️ **Next → Claude Code (executor, Metee's machine, brief worktree)** · model Opus 5.5 · effort high — commits this report with the handoff (ship commit H), opens the PR; merge stays Field's (`approve merge BRIEF-076`).
```
ship BRIEF-076
```
