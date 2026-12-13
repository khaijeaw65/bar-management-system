# Audit — BRIEF-130 Manager opens and closes the shift on the POS (shift-cash-close S③)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-13 |
| **Brief revision** | 2 · **Audited S** `62f0678` · **Lock commit** `ba574a0` |
| **Flags** | none hard (owner-accepted oversize: backend + web) — no flag checklist applies |
| **Recommendation** | CHANGES REQUIRED — the work at S passes every row; `main` moved a shared file during the audit (workflow §3.4), so one merge fix commit and a compact re-audit are needed |

Read by ref from the main checkout (`main` @ `bd75520`): `git diff main...62f0678`, `git show 62f0678:<path>`. Screenshots opened from `.worktrees/BRIEF-130/.field-kit/proof/` (38 files: 28 AC shots + 10 run-proof shots).

## Rows

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `venue-shift-flag.e2e-spec.ts` (3 cases: true after seed, false after SQL, PATCH 400 + unchanged) · `menu.e2e-spec.ts` · run proof 1 |
| A2 | pass | `shift-close.spec.ts` AC 2 (6 cases; the "no GET /venue" case uses `menu_writer`, fixed before the lock — staff already read the venue for bookings) · `PosRail.test.tsx`, `pos-routes.test.ts` · `pos-permissions.spec.ts` unchanged and green · `run4-step2-ticked.png`: กะ after สต็อก, before แขก · `run7-flag-off-rail.png`: no กะ with the flag off |
| A3 | pass | AC 3 case · `AC3-shift-open-none-1280.png`: clock icon, "ยังไม่มีกะที่เปิดอยู่", one เปิดกะ, no "กะล่าสุด" line or history link |
| A4 | pass | AC 4 (4 cases) · `AC4-shift-open-dialog-1280.png`: "วันทำการ 9 ธ.ค. 2569 (ตัดรอบ 06:00)", "เวลาเปิด 02:04 · เปิดโดย Beam", placeholder · `AC4-shift-open-pending-1280.png`: dimmed button |
| A5 | pass | AC 5 · `AC5-shift-open-conflict-1280.png`: "มีกะเปิดอยู่แล้ว", "กะ 18:00 เปิดโดย ต้น · เปิดอยู่ 8 ชม. 4 นาที", "ไปที่กะที่เปิดอยู่", "มีกะเปิดได้ครั้งละหนึ่งกะ" |
| A6 | pass | AC 6 · `AC6-shift-close-loading-1280.png` (skeleton) · `AC6-shift-close-error-1280.png` (danger Alert + ลองอีกครั้ง) |
| A7 | pass | AC 7 (Rev 2: no ① side panel, per the board) · `AC7-shift-close-step1-1280.png`: "ปิดกะ · กะ 18:00", "กะ 18:00 · 9 ธ.ค. · เปิดโดย Beam", badge "เปิดอยู่ 8 ชม. 4 นาที", "18:00 → ตอนนี้ 02:04", four money tiles, "2 รายการ · ยังไม่ตรวจ 2", warning + T4 / T7 rows (label + time only), footer "ขั้น 1 / 4 · …" |
| A8 | pass | AC 8 (4 cases) · `AC8-shift-close-step2-ticked-1280.png`: T3 "ตรวจแล้ว · Beam 02:04", T9 "ยังไม่ตรวจ" · `AC8-shift-close-tick-failed-1280.png`: Toast "ติ๊กไม่สำเร็จ / T3 ยังไม่ถูกบันทึก — ลองอีกครั้ง", row unticked |
| A9 | pass | AC 9 (6 cases) · run proof 5 · `AC9-shift-close-step3-sent-1280.png`: Bulleit Bourbon "เหลือ 1 ขวด + 100 ml" ใกล้หมด, Jim Beam "เหลือ 0 ขวด" หมด, both "ส่งแล้ว", Toast "ส่ง 2 รายการไปหน้า ต้องสั่งแล้ว" |
| A10 | pass | AC 10 · `_lib/steps.test.ts` · `AC11-shift-close-step4-1280.png` rail: ✓ ① · ⚠ ② "ยังไม่ตรวจ 1 รายการ" · ⚠ ③ "ติ๊ก 2 · ยังไม่ส่ง" · ● ④; `AC7` rail: ● ① · ○ ② "2 รายการรอตรวจ" · ○ ③ |
| A11 | pass | AC 11 (3 cases) · `AC11-…-step4-1280.png`, `…-skipped-1280.png` ("ยังไม่ตรวจ 2 รายการ (T3 ฿600.00, T9 ฿600.00)…", "ของใกล้หมด 2 รายการยังไม่ได้ส่ง"), `…-clean-1280.png` ("ทุกขั้นตรวจครบ — ปิดกะได้") |
| A12 | pass | AC 12 (3 cases) · run proof 6 · `AC12-shift-close-confirm-1280.png` and `…-confirm-unsent-1280.png`: "ปิดกะ 18:00?", the board's lines, no staff line, "ยังไม่ปิด" / "ปิดกะ" · `AC12-…-just-closed-1280.png`: no-shift state + Toast "ปิดกะแล้ว · กะ 18:00 / รวม ฿20,200.00 · ยังไม่ตรวจ 1" |
| A13 | pass | AC 13 (2 cases) · `AC13-shift-close-failed-1280.png`: "ปิดกะไม่สำเร็จ — กะยังเปิดอยู่ …" + "ลองปิดอีกครั้ง" · `AC13-shift-close-no-shift-1280.png`: "กะนี้ถูกปิดแล้วจากอีกเครื่อง / ยอดด้านล่างเป็นยอดก่อนปิด" + "ไปหน้าเปิดกะ", ปิดกะ disabled, head without the badge |
| A14 | pass | AC 14 (4 cases) · 1024: `…-step1-1024`, `…-step2-long-1024` and `…-step3-long-1024` (long names truncate with "…"), `…-step4-1024`, `…-open-1024` · 390: `…-open-sheet-390` (bottom sheet), `…-step1-390`, `…-step2-390`, `…-step4-390`, `…-confirm-sheet-390` — compact step rail, no horizontal scroll; footer hint and row sub-lines truncate (disclosed) |
| T1 | pass | Each §6 row asserts outcomes: request bodies via the P-5 write log, one POST per double click, visible copy, `data-state` on step buttons, no horizontal scroll at 1024 / 390; failure cases present (open, tick, inventory, send, close, `NO_OPEN_SHIFT`, conflict) |
| T2 | pass | Red output is assertions (handoff *Acceptance lock*). First `test(BRIEF-130): acceptance (red)` in `git log main..62f0678` = `ba574a0` (the two spec files only). Net post-lock diff on locked files: `shift-close.spec.ts` `stepTitle()` escapes regex characters (`3c08360`, `Approved-by: Field (e2e-change)`) — fixes a locator that could never match "④ สรุป + ปิดกะ"; no assertion changed. `menu.e2e-spec.ts` +`shiftCloseEnabled: true` (`74eeefa`, §9 unlock + trailer). No `.skip` / `.only` / `xit` |
| P1 | pass | Protected paths: `docs/briefs/BRIEF-130…` (seed `f7e1c73`, Rev 2 `861c23f` with `Approved-by: Field (session)`) · `docs/features/shift-cash-close/design.md` *Slices* / *Code map* and `ui.md` header (`69a026e`, §9 executor-allowed) · locked `menu.e2e-spec.ts` and `shift-close.spec.ts` (trailers above). Each has an *Owner approvals* row |
| P2 | pass | Runtime + screens ↔ `runproof` + `ui` · contract change ↔ `guard` |
| P3 | pass | Outside the §4 Code map, all disclosed with reasons: `PoliciesScreen.test.tsx` (AC-1 timeout 30 s, `41b1720`, `Approved-by: Field (session)`), `mocks/shift-fixture.ts`, `mocks/shift.test.ts`. Everything else is in §4 or under `app/pos/shift/**` |
| F | n/a | no flag checklist on the brief |
| U1 | pass | `ui.md` matrix, Open column: ·1 default, ·3 pending, ·4 conflict, ·5 just closed, ·6 1024, ·7 390 sheet — all present; ·15 → the shared `Forbidden` (Field, P-2). Close column: ·1–·9, ·10–·14, ·16–·20 present; staff card and history links deferred by P-6 (Field) |
| U2 | pass | 28 AC shots + 10 run-proof shots opened (listed under each A row). They match the CD-19 boards' structure and copy within P-6. The mock shots show no กะ in the rail because the mock flag defaults off (P-5); the live shots show it. The run proof's ② shot shows the raw `direct_transfer` reason — taken before `a01f131` added the Thai labels (disclosed) |
| R1 | pass | Checked FE-01…FE-14, FE-20…FE-27, FE-30…FE-33, FE-50…FE-52 on the diff: one component per file, largest 84 lines (FE-30), JSX blocks ≤ 29 lines (FE-31), `OpenShiftDialog` 1 `useState` (FE-32), no inline `style`, no hex / `dark:` (FE-10, FE-11), HTTP only through `lib/api/shifts.ts` with Zod schemas (FE-20, FE-21), keys `["shift","current"]` / `["venue"]` (FE-22), no mock branches in app code (FE-23; tests import fixtures only). FE-27 (`react-hook-form` for the one-field note) is a Suggest and is not raised. Backend: NEST-16 / CORE rules unaffected by a one-field mapping |
| D1 | pass | `design.md` *Slices* S③ ✓ + *Code map* rows; `ui.md` *Frontend brief(s)* → BRIEF-130 (`69a026e`). No invariant touched |
| D2 | pass | Gates with exits (backend e2e 646 / 647, the one failure the known macOS port collision in a spec without `app.listen`, green alone; web e2e 363 / 363; frontend 618; backend 795; contracts 309; mobile clean), run proof 1–8 with screenshots, Builder's choices inside §10 bounds (extra mock kind `noTabs` disclosed), Questions, disclosures (steps 6–10 in one commit, 390 truncation, DEFECT-023) |

## Findings

| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | D2 / P1 | workflow §3.4 ("if `main` changes a shared file during the audit, merge it as a fix commit and ask for a compact re-audit") | Must fix | 10 shared files: `contracts/src/schemas/menu.ts` + `venue-settings.test.ts`, `venue-settings.service.ts` + `.spec.ts`, `test/menu.e2e-spec.ts` (locked), `frontend/src/mocks/handlers.ts`, `OrdersBoard.test.tsx`, `VenueSettingsScreen.test.tsx`, `session.fixture.ts`, `mobile/src/mocks/venue.ts` | BRIEF-129 merged into `main` at 11:38 (`bd75520`), 4 minutes after S (11:34). It added `depositPerHead` to `VenueSettingsSchema` (DR-063) in the same files; `git merge-tree` shows 12 conflict hunks. → merge `origin/main` as a fix commit: `VenueSettingsSchema` carries both fields; every venue literal carries both; `menu.e2e-spec.ts` `toEqual` holds `depositPerHead: null` **and** `shiftCloseEnabled: true` (a new version of a locked file → `Approved-by: Field (e2e-change)` on that commit); `docs/api/openapi.json` regenerated; gates re-run (contracts, backend unit + e2e incl. `menu`, `venue-shift-flag`, `venue-deposit-setting`, frontend unit + `shift-close` / `pos-permissions` / bookings e2e, mobile typecheck, `openapi:check`) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | At 390 the step labels, footer hint and ② row sub-lines truncate (88 px rail + padding leave ~254 px); full text in `aria-label` / tooltip. No board draws ③ at 390 | `AC14-shift-close-step2-390.png` | — |
| 2 | `taste` | Existing databases keep `shift_close_enabled = false` (the seed only creates a new venue), so the กะ rail stays hidden until someone runs SQL — there is no toggle until PG1 | `seed-venue.ts:46-51` | — (for the demo DB: `UPDATE venue SET shift_close_enabled = true`) |
| 3 | `risk` | CI still skips e2e (`SKIP_E2E`, until 2026-12-14); the e2e evidence is local only, as for BRIEF-128 | handoff *Gates* | — |

## FIX
- #1 [D2 / workflow §3.4] `origin/main` (with BRIEF-129) is merged into the branch as a fix commit; `VenueSettingsSchema`, every venue literal and the locked `menu.e2e-spec.ts` `toEqual` carry both `depositPerHead` and `shiftCloseEnabled` (that file's change with `Approved-by: Field (e2e-change)`); `openapi.json` regenerated; the gates listed in finding #1 re-run and recorded in a *Fix round 1* section of the handoff.

## Next
▶️ **Next → kj (Claude Code)** · model strongest · effort high — fix round 1 (workflow §4: round 1 as the brief); a merge of `main` plus re-run gates, then a compact re-audit of the merge commit only.
```text
fix BRIEF-130 — audit round 1
```

## Re-audit — 2026-12-13 · 22cdec6 · round 1
Auditor: Cowork (separate tool)
Scope: finding #1 + the fix commits `fe58e1a` (merge of `origin/main` @ `bd75520`), `f4437a8`, `22cdec6` only (`docs/rules/audit.md` §4).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | D2 / workflow §3.4 | fixed | `fe58e1a` is a merge commit (parents `62f0678` + `bd75520`) with `Approved-by: Field (e2e-change)`. Resolution checked by ref: `git diff bd75520 fe58e1a` on the 10 shared files adds only BRIEF-130's own lines (`shiftCloseEnabled` in the schema, mapping, spec, literals and mocks — same counts as round 0); `menu.e2e-spec.ts` `toEqual` = main's object + `shiftCloseEnabled: true` after `depositPerHead: null`; `openapi.json` holds both properties in both `VenueSettings` schemas. Every non-venue file's diff against `main` is byte-identical to round 0 (no stray changes from the merge). Semantic gap git could not see: BRIEF-129's contract literal `venue-settings.test.ts:65` → `f4437a8` (unit test, not locked). Reproduce-then-pass: contracts red 1 → green 311. Gates re-run (handoff *Fix round 1*): contracts 311, backend 796, frontend 647, mobile clean, `openapi:check` clean; backend e2e `menu`, `venue-shift-flag`, `venue-deposit-setting`, `venue-booking-setting`, `shift`, `shift-restock`, `openapi`, `events-cms` 58/58 (full run 648/649, the one failure the known no-`listen` collision, green alone); web e2e `shift-close`, `pos-permissions`, `bookings` 67/67 (full 381/382, the one failure green alone); live `GET /venue` shows both fields |

Fix diff against the other rows: locked files — only `menu.e2e-spec.ts`, by the trailer-carrying merge (T2 holds; `shift-close.spec.ts` unchanged since round 0); no new protected path; no screen change, so the round-0 screenshots stand.

Outside the checklist:
| # | Type | What | Owner decision |
|---|---|---|---|
| 4 | `risk` | `main` moved again at 12:07 (`4f5c872`, BRIEF-131 P&L) before this fix-round S (12:18). `git merge-tree` shows no conflict; the only shared file is the generated `docs/api/openapi.json` (finance routes vs `VenueSettings`, separate hunks). Recommended: merge `origin/main` once more at `ship` and run `openapi:check` before H | fix at ship · accept |
| 5 | `taste` | The fix round was pushed with `--no-verify` (Field's OK in session) after the pre-push hook timed out twice on unrelated tests under load; each package passes alone and CI runs the same unit tests | — |

**Recommendation: PASS.**

▶️ **Next → kj (Claude Code)** · model standard · effort low — audit PASS; at ship merge `origin/main` (BRIEF-131) and re-run `openapi:check`, then commit this report + the handoff as H.
```text
ship BRIEF-130
```
