# Audit — BRIEF-144 QA pass: shift close end to end on its own live stack

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header *Auditor Cowork*) · **Date** 2026-12-13 |
| **Brief revision** | 3 · **Audited S** `3d2aae4` · **Lock commit** n/a (Sections on `runproof` only — no acceptance lock) |
| **Flags** | none — no flag checklist applies |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `docs/quality/qa/QA-BRIEF-144-shift.md`: 33 rows (P1–P16, C-01–C-16, C-10 split 1024 / 390), each with steps · expected + source · actual · result · evidence; summary 32 PASS / 1 FAIL / 0 BLOCKED / 0 SPEC; QA-BRIEF-127 shape. Raw values traced in `.field-kit/proof/qa/calls.log` (362 lines): P12 snapshot `140.00\|360.00\|340.00\|2\|1\|2` (line 78), C-15 `slip_verify\|140.00` (line 94), C-02 `SHIFT_ALREADY_OPEN` with `details` (line 163), C-03 `NO_OPEN_SHIFT` (line 166) |
| A2 | pass | F-1 (S3) has repro steps (minimal, data-free, allowed by §8), expected vs actual (`doc 610 / iw 390 / header 522/302 / main 302/302`), evidence and suspected area |
| A3 | pass | 0 BLOCKED; no row marked PASS without an actual value and evidence |
| A4 | pass | `git diff --stat main...3d2aae4` → `docs/briefs/BRIEF-144-shift-qa-pass.md` (seed `58a99b5`), `docs/quality/qa/QA-BRIEF-144-shift.md`, `docs/handoffs/BRIEF-144.md`. The brief seed follows the BRIEF-118 / 127 precedent and is disclosed (handoff *Gates*, AC 4) |
| A5 | pass | `isolation.txt`: own containers on 55144 / 56144; flag `t`; Redis `dbsize` 0 → 12 (API boot) → 25 (after logins), session / IAM keys, `connected_clients:12`; health `"db":"up"`; `staff_user` Demo = 3 on `bar_qa_144`. `stack.txt`: pre-flight `lsof` exit 1. `teardown.txt`: `docker ps -a --filter name=bar-qa-144` empty, no listener on 3440 / 3441, `infra-*` and `bar-qa-139-*` still up |
| T1 · T2 | n/a | no `e2e` / `repro` section, so no test plan or lock |
| P1 | pass | protected path in the diff: `docs/briefs/BRIEF-144-shift-qa-pass.md` only — the Ready brief as written in the planning session, added unchanged as the seed commit (precedent BRIEF-118 / 127). No other protected path |
| P2 | pass | triage (Chore QA, `runproof`, no flags) matches a docs-only diff |
| P3 | pass | the one file outside the code map (the brief seed) is disclosed |
| F | n/a | no flags |
| U1 · U2 | n/a | UI none. Spot-checked 5 of 61 screenshots against their rows: `P8-step1-money-1280` (tiles ฿140.00 / ฿360.00 "2 รายการ · ยังไม่ตรวจ 2" / ฿340.00 / ฿840.00, warning title + body, T3 เปิด 20:36, T6 เปิด 20:37) · `P12-closed-toast-1280` (no-shift state, Toast "ปิดกะแล้ว · กะ 20:33 / รวม ฿840.00 · ยังไม่ตรวจ 1", ดูประวัติกะ link) · `P16-reviewed-1280` (ตรวจทานแล้ว badge, "ตรวจทานโดย Demo เจ้าของ · 13 ธ.ค. 20:42 / บันทึก: เช็คกับธนาคารแล้ว", T5 line without the note — O-2) · `C04-closed-elsewhere-1280` (warning + link รายงาน › ประวัติกะ, ไปหน้าเปิดกะ, ปิดกะ greyed) · `F1-repro-390-scrolled` (scrolled 220 px right: header and theme switch past the column) — all match the report |
| R1 | n/a | no code changed |
| D1 · D2 | pass | no spec to sync; handoff has gates, run proof with commands and PIDs, isolation outputs, Builder's choices (each inside the brief's bounds), questions, read-beyond list |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | **F-1 is already logged as DEFECT-023**, a draft that is uncommitted in the main checkout from another session. The executor could not see it from its worktree, so the report says "no defect owns it". No new defect file: add QA-BRIEF-144 F-1 to DEFECT-023 *Evidence* when that file is committed | `docs/defects/DEFECT-023-pos-header-overflows-390.md` (untracked, main checkout) | fix via DEFECT-023 · accept |
| 2 | `risk` | **O-2:** the owner's closed summary drops the cashier's "อื่นๆ" note, though the API returns it and the POS row shows it. The owner reviews unchecked transfers, and for "อื่นๆ" the note is the only explanation | `app/frontend/src/app/pos/reports/shifts/_components/LockedManualRow.tsx:7-10` vs `shift/_components/ManualRow.tsx:13-17` | log a defect (+ `ui.md` row) · accept |
| 3 | `risk` | **O-1:** ③ reads the stock list once per page load, refetching only on focus. A manager who keeps `/pos/shift` open all night sees the low list as it was when the page loaded | `app/frontend/src/app/pos/shift/_hooks/useRestock.ts:39` | log a defect · accept |
| 4 | `taste` | **O-4:** the owner's review note overwrites the manager's opening note (one `note` field, by design BRIEF-133 P-3 / S① P-8) | — | — |
| 5 | `taste` | Isolation checks 2 and 4b failed on the first attempt ("command not found" — shell expansion) and were rerun; the reruns carry no timestamp. The file was last written at 20:44 (before C-09), and P1's rail shows กะ, which needs the flag on. The handoff says "recorded before P1" without mentioning the first failure | `.field-kit/proof/qa/isolation.txt` | — |
| 6 | `taste` | Brief errors the run worked around, for the next QA brief: the category-C stock form hides unit and warning fields (P10, O-3), and `kill $(lsof -ti :3441)` also matches the Playwright network process (O-5a; use `-sTCP:LISTEN`). Demo cookie jars expire after about 13 min (O-5b) | brief §6 | `/lesson` |

## FIX
—

## Next
▶️ **Next → Claude Code** · model standard · effort low — PASS, ship it.
```
ship BRIEF-144
```
