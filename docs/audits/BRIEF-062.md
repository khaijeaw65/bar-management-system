# Audit — BRIEF-062 Staff app: tables tab, table summary, acknowledge staff call (M5)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by the brief — *Assigned auditor: Cowork (default)*). This session did not implement, seed, fix or pair on BRIEF-062 · **Date** 2026-12-12 |
| **Brief revision** | 1 · **Audited S** `af443a9` (`origin/feat/BRIEF-062-mobile-tables-call` head; last code commit `da0e42d`, later commits docs-only) · **Lock commit** none — Rev 23 legacy brief (workflow §8; `.github/workflows/ci.yml:106` `LEGACY_BRIEFS`) |
| **Flags** | none on the brief (Rev 23 format, no `Flags` line) · Audit depth Full (writes a seat state) |
| **Recommendation** | **CHANGES REQUIRED** — AC-8 evidence only; code and tests pass. Plus one open Field decision (handoff *Questions* 1) |

> Findings describe code and documents, not people. "Current → Updated" framing.
> Read from the main checkout against the branch ref (`git diff origin/main...feat/BRIEF-062-mobile-tables-call`, merge-base `097802f`) and the worktree only for the uncommitted handoff and `.field-kit/proof/`. Gates not re-run (CI's job); results taken from the handoff. Every screenshot opened; both `.mp4` files probed with `ffprobe`.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `app/(tabs)/_layout.tsx:57-61` (`href: canReadTables ? undefined : null`, between ออเดอร์ and อื่นๆ); `hooks/useMyPermissions.ts:23` from `/me/permissions`; `tables.test.tsx` "AC-1" ×2 (tab order asserted; hidden + no call Toast without `tables:read`). Screenshot `AC1-tabs-tables-tab-dark.png`: tab bar ออเดอร์ · โต๊ะ (active) · อื่นๆ |
| A2 | pass | `components/table/SeatGrid.tsx:19-22` (kind sections, `sortOrder`), `lib/tables/copy.ts:24-27` (busy = `currentVisit`), states `app/(tabs)/tables.tsx:18-46`; `tables.test.tsx` "AC-2" ×4 (order T1…T5, C1…C5; "ใช้งาน 7 · ว่าง 2"; skeleton; "ยังไม่มีโต๊ะ"; Alert + ลองอีกครั้ง reloads). Screenshot `AC2-tables-grid-dark.png`: โต๊ะ T1–T6 2/row, เคาน์เตอร์ C1–C8 3/row, "ใช้งาน 4 · ว่าง 10", busy tiles "n รายการ", free tiles muted |
| A3 | pass | Call skin `SeatTile.tsx:12-16,44-47`; sticky Toast `hooks/useStaffCallToasts.ts:24-38` (`duration: 'persistent'`); one POST per call `hooks/useAcknowledgeCall.ts:35-40`; `tables.test.tsx` "AC-3" ×2 (รับทราบ pressed twice → `post` called once with `/tables/:id/acknowledge-call`, Toast hidden, tile loses `bg-accent-soft`); `tables-live.test.tsx` "AC-3: a seat cleared and calling again …". Screenshots `AC3-tables-bill-call-dark.png` (T3 accent tile "เรียกเช็คบิล" + Toast "T3 เรียกพนักงาน / เรียกเช็คบิล" + รับทราบ), `AC3-tables-call-light.png` (light: T5 "เรียกพนักงาน · ขอน้ำแข็ง" + Toast), `AC3-tables-acknowledged-dark.png` (T3 back to free) |
| A4 | pass | `hooks/useCallCleared.ts:21-31` (hide at once; `acknowledgedBy` null or own echo → silent); `tables-live.test.tsx` "AC-4" ×3. Device: `AC4-tables-call-before-other-ack-dark.png` (C4 Toast + รับทราบ) → `AC4-tables-answered-by-other-dark.png` (call Toast gone, info Toast "Demo พนักงาน รับเรียก C4 แล้ว") → `AC4-tables-after-other-ack-dark.png` (C4 free) |
| A5 | pass | `lib/tables/copy.ts:30-39` (`transfer` → "แจ้งโอนแล้ว", `canAcknowledge` false); `tables.test.tsx` "AC-5". Screenshots `AC5-tables-transfer-dark.png` / `-light.png`: T2 accent tile "แจ้งโอนแล้ว", no Toast, no รับทราบ |
| A6 | pass | `components/table/SummarySections.tsx:17-27` (waiting oldest first; served newest first, "#n · เสิร์ฟ HH:MM น."), `TableSummarySheet.tsx:47-66` (no buttons; POS note); `table-summary.test.tsx` ×5. Screenshots `AC6-table-summary-dark.png` / `-light.png`: "โต๊ะ T1", ยังไม่เสิร์ฟ "ไม่มีออเดอร์ค้าง", เสิร์ฟแล้ว "#0007 · เสิร์ฟ 15:24 น." above "#0002 · เสิร์ฟ 14:57 น.", footer "ชำระเงินและปิดโต๊ะทำที่ POS", no close / pay / void / สั่งออเดอร์ |
| A7 | pass | `lib/realtime/socket.ts:16,78-80` (4 seat events on the one M3 socket) + `hooks/useStaffRealtime.ts:49-73` (order / ticket / reconnect) → `hooks/useTablesRefetch.ts:6,20-26` (300 ms debounce); `tables-live.test.tsx` "AC-7" ×8 (each event → +1 `GET /tables` after 300 ms; burst → 1; reconnect → 1). Backend joins every staff socket to `pos` + `staff` (`notifications.gateway.ts:60-61`), so `visit.*` (emitted to `pos`) reaches the phone |
| A8 | **fail → #1, #2** | Done on device: guest call → phone tile + Toast at +2 s; phone รับทราบ → `audit_log` row names Metee (query in handoff *Run proof*). Not proven: (a) the required screen recordings do not play; (b) the POS bell was shown clearing only for an acknowledge sent by `curl` as "Demo พนักงาน", never for the phone's รับทราบ |
| A9 | pass | Handoff *Gates*: lint 0 · typecheck 0 · test 0 (23 suites / 129) · export:check 0 at `da0e42d`; `tables.test.tsx` "AC-9" (mock call → รับทราบ → tile clears) |
| T1 | pass | No Acceptance test plan (Rev 23); brief §5 Test Gate followed — files at the expected paths. Tests assert rendered copy, tile classes, Toast payloads, request counts; failure cases present (load error + retry, sheet error + retry, failed live refetch keeps the grid, ack failure path via `onError`). Mocks only at the axios client, socket.io client and `useToast` boundaries (CORE-03) |
| T2 | n/a · pass | No lock: Rev 23 legacy (workflow §8, `ci.yml:106`). No `.skip` / `.only` / `xit` / `xdescribe` in the diff (CORE-07) |
| P1 | pass | Protected paths in `main...S`: only `docs/briefs/BRIEF-062-mobile-tables-call.md` = seed commit `501d331` (Field-approved Rev 1), unchanged since (`git log -- <brief>` = `501d331` only). Nothing in `app/backend`, `app/frontend`, `app/packages` (Scope *Out*); no `package.json` change (§7 no new package) |
| P2 | pass | Legacy brief, no triage block; Affected apps = mobile ↔ diff = `app/mobile/src/**` + brief + handoff; runtime + screen code ↔ run proof + screenshots present |
| P3 | pass | Brief has no code map; every changed file is under `app/mobile/src` and listed by the handoff (*Files outside the code map*, *Builder's choices*, *Callers affected*) |
| F | n/a | No flags on the brief. (Double-tap idempotency is covered by A3 anyway.) |
| U1 | pass | No `ui.md` (Rev 23); CD-08 `tables` board states: ·1 loaded, ·2 call-staff, ·3 summary (สั่งออเดอร์ hidden per brief §2), ·4 Skeleton (`tables.tsx:18-29`), ·5 empty (`:63`), ·6 Alert + retry (`:32-46`), ·7 banner (`:59`, `tables-live.test.tsx` "tables·7"); sheet loading / error + retry (`TableSummarySheet.tsx:16-40`); permission-denied = tab hidden; guest line 1 line (`SeatTile.tsx:39`); tile a11y label seat + state (`SeatTile.tsx:30`). ·8 (360×780) is layout-only (`w-[48%]` / `w-[31%]`), not shot. Copy note → #4 |
| U2 | pass (with #3) | Every screen AC (1, 2, 3, 4, 5, 6) has a result screenshot that shows its result (described in A rows); tiles 2/row 104 and 3/row 84, accent call skin, sheet with grab bar — match CD-08 §7–§9. Labelling issues → #3 |
| R1 | pass | CORE-01 no casts / `@ts-*` / `!`; CORE-02 no silent catch (`safeParse` drop mirrors the existing `order.created` handling); CORE-04 unused exports removed in `23d6d97`; CORE-05/06 n/a; CORE-07 above. `mobile.md`: route file 70 lines (≤ 100), components ≤ 150, ≤ 3 `useState`, no hex / inline colour, tokens only, axios only via `lib/api`, listeners removed in cleanup, mock fixtures schema-checked (`lib/api/tables.test.ts` "fixtures pass TableListSchema …"). RN `Modal` instead of HeroUI `BottomSheet` reported in *Builder's choices* (no new package, §7) |
| D1 | pass | Brief names no living-doc update; no contract change (Scope *Out*); no INVARIANTS row touched |
| D2 | **fail → #1, #2** (· #3 Suggest) | Handoff complete in form (gates with exits, Sonar QG OK with counts, run proof, Builder's choices, disclosures, Work commit + CI run appended), but *AC check* row 8 and *Not run: nothing required* rest on recordings that do not play |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A8 · D2 | AC-8 "Screen recording in the handoff" · hard rule 3 (not run is never pass) | **Must fix** | `.field-kit/proof/AC8-call-acknowledge.mp4`, `.field-kit/proof/AC4-answered-by-other.mp4`; handoff *Run proof* line 83, *AC check* rows 4 and 8 | Current: both files have an `ftyp` header and `mdat` data but **no `moov` atom** — `ffprobe` → "moov atom not found / Invalid data found when processing input"; they cannot be played (typical of `adb shell screenrecord` killed instead of stopped). → Updated: re-record the AC-8 run (stop `screenrecord` with Ctrl-C or `--time-limit`, then `adb pull`), confirm `ffprobe -show_entries format=duration` prints a duration, and list it in *Run proof* / *AC check* |
| 2 | A8 | AC-8 "phone รับทราบ → POS bell clears" | **Must fix** | handoff *Run proof* "POS bell" bullet (line 85–86) | Current: `AC8-pos-bell-on.jpg` → `AC8-pos-bell-cleared.jpg` shows T4's bell clearing after an acknowledge sent by `curl` as "Demo พนักงาน", not from the phone (the handoff says so). The phone-acknowledge runs (T3, T6) had no POS open. → Updated: one run with the POS tables page open: guest calls → phone tile + Toast → **phone** รับทราบ → POS bell and tile chip clear → `audit_log` row names the phone's staff. Capture it in the new recording (#1) or POS before/after screenshots with times |
| 3 | U2 · D2 | mobile.md *Testing* (dark + light per new screen) · handoff *AC check* accuracy | Suggest | `.field-kit/proof/AC1-tabs-tables-tab-light.png`, `AC2-tables-grid-light.png`; handoff *AC check* rows 1–2 | Current: both "-light" files are **dark-theme** captures (byte-identical to each other; differ from the dark file only by the status bar), and `AC1-…-dark`, `AC2-…-dark`, `AC3-tables-acknowledged-dark` are one identical file (md5 `684f00fb…`). Light coverage of the grid does exist in `AC3-tables-call-light.png` / `AC5-tables-transfer-light.png`. → Updated: point rows 1–2 at real light captures (or retake), and say when one capture serves several ACs |
| 4 | U1 | brief §6 "copy exactly as CD-08 §6" | Suggest | `app/mobile/src/lib/tables/copy.ts:19` | Current: acknowledge-failure Toast body "ยังไม่ได้รับเรียก ตรวจการเชื่อมต่อแล้วกดอีกครั้ง" is not in CD-08 §6 (CD-08 pairs "บันทึกไม่สำเร็จ" with "สถานะยังไม่เปลี่ยน ตรวจการเชื่อมต่อแล้วกดอีกครั้ง"; the ack failure state is not drawn) and is not listed in *Builder's choices*. → Updated: use the CD-08 body, or keep it and report it as a Builder's choice for Field |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O1 | decision | Brief §2 "Tapping a ticket opens the M4 detail" is not built: the `/ticket/[id]` route is BRIEF-060, not on `origin/main` (checked `origin/main` `8d60034`). Handoff *Questions* 1 asks Field who adds the `router.push` (060 or 062, whichever merges second). Needed before PASS can be final — Field decides: defer to BRIEF-060 (brief note) · wait for 060 and add it here | `components/table/SummarySections.tsx:29-48` (rows not pressable) | Field |
| O2 | `risk` | Shared dev DB left changed by the run: test PromptPay `0800000000` still set on the venue (handoff *Disclosures* / *Run proof* AC-5). Anyone testing payments on dev sees a fake PromptPay ID | handoff line 89, 115 | fix now (reset) · accept |
| O3 | `taste` | `RefreshControl refreshing={isRefetching}` shows the pull-to-refresh spinner on every socket-driven refetch, not only on pull (visible in `AC4-tables-answered-by-other-dark.png`) | `components/table/SeatGrid.tsx:27` | — |
| O4 | `taste` | Sheet error title "โหลดออเดอร์ไม่สำเร็จ" is inline, the rest of the copy is in `TABLES_COPY` | `components/table/TableSummarySheet.tsx:30` | — |

## FIX
- #1 [A8 · D2] A playable screen recording of the AC-8 run is in `.field-kit/proof/` (`ffprobe` prints a duration) and the handoff *Run proof* / *AC check* point to it; drop or replace the two unplayable `.mp4` files.
- #2 [A8] The handoff shows the **phone's** รับทราบ clearing the POS bell (POS open during the run), with the `audit_log` row naming the phone's staff.

## Next
Field: answer handoff *Questions* 1 (O1) and decide O2. The fix round itself is evidence-only — no code change expected.

▶️ **Next → Claude Code on Metee's Mac** · model Opus · effort medium — re-run the AC-8 device run with the POS open and a working recording; no code change.
```
fix BRIEF-062 — audit round 1
```

## Re-audit — 2026-12-12 · `16065be` · round 2
Auditor: Cowork (separate tool)
Scope: the fixed findings + the fix commits' diff only (`docs/rules/audit.md` §4) — `af443a9..16065be` = `5417866` (code + test) and `16065be` (handoff); proof files in `.field-kit/proof/`.

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | A8 · D2 | **fixed** | Reproduce-then-pass in handoff *Fix round 1* #1. Re-checked here with `ffprobe` on Metee's machine: `AC8-phone-ack-clears-pos.mp4` 1080×2400, 46.08 s · `AC4-answered-by-other-r2.mp4` 1080×2400, 24.97 s. Frames read every 4 s / 3 s: AC8 — 07:35 grid → C5 accent "เรียกเช็คบิล" → Toast "C5 เรียกพนักงาน / เรียกเช็คบิล" + รับทราบ → 07:36 Toast gone, C5 free; AC4-r2 — C6 call Toast → "Demo พนักงาน รับเรียก C6 แล้ว". Old unplayable files deleted; handoff lines 83 and 87 mark them replaced |
| 2 | A8 | **fixed** | Handoff *Fix round 1* #2: no curl acknowledge; phone รับทราบ at 07:36:12. `AC8-pos-bell-on-0735.jpg`: POS Toast "C5 เรียกพนักงาน · เช็คบิล" + C5 chip + รับทราบ; `AC8-pos-bell-cleared-0736.jpg`: bell and C5 chip gone, header clock 07:36. `AC8-phone-call-before-ack-dark.png` / `AC8-phone-after-ack-dark.png` match the video. `audit_log` row for C5: `bill → null · Metee · 2026-12-12 00:36:13Z` — one second after the tap |
| 3 | U2 · D2 (Suggest) | fixed | `AC2-tables-grid-light.png` is now a real light capture (07:38, cream background, white busy tiles); `AC1-…-light.png` is the same file, stated in *AC check* |
| 4 | U1 (Suggest) | fixed | `app/mobile/src/lib/tables/copy.ts:19` = "สถานะยังไม่เปลี่ยน ตรวจการเชื่อมต่อแล้วกดอีกครั้ง" (CD-08 §6). New test `tables.test.tsx` "AC-3: a failed acknowledge shows the CD-08 danger Toast and keeps the call open" asserts the full Toast payload and that the call tile stays (CORE-03); red on the old text, green on the new (handoff). Gates after the change: lint 0 · typecheck 0 · test 0 (23 suites / 130) · export:check 0 |

Fix-commit diff: `copy.ts` one string, one new test, handoff only — nothing outside the findings; no `.skip` / `.only`; no protected path.

### Outside the checklist — new in round 2 (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O5 | `risk` | In the round-2 run the call Toast appeared ~4–10 s after the tile changed (handoff *Fix round 1* #2, and visible in the AC8 frames: tile at one frame, Toast at the next). Both come from the same `GET /tables` data (`hooks/useStaffCallToasts.ts:24-38`), so the delay is in showing the Toast, probably emulator load while recording. AC-8's "within ~2 s" was met in round 1 (+2 s screenshot) | `hooks/useStaffCallToasts.ts:24-38` | accept · check on a real phone before the demo |

O1 (ticket tap → M4 detail, handoff *Questions* 1) and O2 (test PromptPay `0800000000` on the dev venue) from round 1 are still open for Field.

**Recommendation round 2: PASS** — zero open `Must fix`. Field still answers O1 and decides O2 before `approve merge BRIEF-062`.

▶️ **Next → Claude Code on Metee's Mac** · model Opus · effort low — commit this report unchanged with the final handoff (= H), push, open the PR.
```
ship BRIEF-062
```

## Re-audit — 2026-12-12 · `4b0937e` · round 2 (addendum)
Auditor: Cowork (separate tool)
Scope: `16065be..4b0937e` only — one commit, `docs/handoffs/BRIEF-062.md` only (`git diff --name-only`). No code, test or proof change, so round 2's PASS on the code and AC-8 stands; the handoff's *Work commit* now names `4b0937e`.

| Item | Result | Evidence |
|---|---|---|
| O1 — ticket tap → M4 detail | recorded | Handoff *Questions* 1: "Decision — Field, in session, 2026-12-12: owner = BRIEF-060 … BRIEF-062 keeps the rows not tappable". Brief §2 item deferred to BRIEF-060; the code matches (rows not pressable, `components/table/SummarySections.tsx:29-48`) |
| O2 — test PromptPay on the dev venue | recorded · reset | Handoff *Dev-DB restore*: value before the run read from its own `audit_log` row (null / null); reset by SQL on the dev DB `0800000000 / mobile → null / null`, `UPDATE 1`, guarded by `promptpay_id = '0800000000'`; *Disclosures* updated |
| O5 — Toast delay under emulator load | open (`risk`, no decision recorded) | unchanged from round 2 — accept or check on a real phone before the demo |

Note for `pr-review`: both decisions are written by the executor as "Field, in session". CLAUDE.md *Field Guard* — only Field writes a Decision; Field confirms them (or not) at `approve merge BRIEF-062`. The O1 deferral should also land in BRIEF-060 (its brief / handoff), otherwise nobody owns the `router.push`.

**Recommendation: PASS** (unchanged) · Audited S `4b0937e`.

▶️ **Next → Claude Code on Metee's Mac** · model Opus · effort low — commit this report unchanged with the final handoff (= H), push, open the PR.
```
ship BRIEF-062
```

## Re-audit — 2026-12-12 · `c43f25f` · round 2 (addendum 2)
Auditor: Cowork (separate tool)
Scope: `4b0937e..c43f25f` only — one commit by KJ, `docs/handoffs/BRIEF-062.md` only. No code, test or proof change; round 2's PASS stands.

| Item | Result | Evidence |
|---|---|---|
| O1 — ticket tap → M4 detail | **closed** | `c43f25f` (author KJ, trailer `Approved-by: Field (session)`) adds an *Owner approvals* row confirming owner = BRIEF-060. Checked on `origin/feat/BRIEF-060-mobile-detail-issue`: brief Rev 3 §9 H8 (`docs/briefs/BRIEF-060-mobile-detail-issue.md:46,91,116,152`) takes the `SummarySections.tsx` rows, close-then-push, new test file — 062's tests untouched |
| O2 — test PromptPay on the dev venue | **closed** | Same commit, second *Owner approvals* row confirms the reset recorded in `4b0937e` |
| Field Guard note from addendum 1 | resolved | Both decisions now carry Field's own commit + trailer |
| O5 — Toast delay under emulator load | open (`risk`, no decision) | unchanged — not blocking |

Housekeeping for ship: the uncommitted *Work commit* line in the handoff still names `4b0937e`; set it to `c43f25f` before H.

**Recommendation: PASS** (unchanged) · Audited S `c43f25f`.

▶️ **Next → Claude Code on Metee's Mac** · model Opus · effort low — update the *Work commit* line to `c43f25f`, commit this report unchanged with the final handoff (= H), push, open the PR.
```
ship BRIEF-062
```
