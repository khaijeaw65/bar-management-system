# Audit — BRIEF-134 Owner manages expenses, recurring costs and categories on screen (expenses-pnl slice F④)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the implementer is Claude Code; assigned by the brief header *Auditor Cowork*) · **Date** 2026-12-13 |
| **Brief revision** | 3 · **Audited S** `bfa2d16` · **Lock commit** `41548d6` |
| **Flags** | none — no flag checklist applies |
| **Recommendation** | CHANGES REQUIRED — only finding #2: run the full web e2e locally (Field, in session, 2026-12-13 16:45). Every row below passes. · **re-audit round 1: PASS** (below) |

Read from the main checkout against `feat/BRIEF-134-finance-expenses-web` by ref (local = `origin/…` = `bfa2d16`, merge base `691c752` = local `origin/main`; `git fetch` refused by the VM proxy). CI on S: run 49092802186 green per the handoff — with `SKIP_E2E=true` (`.github/workflows/ci.yml:80-111`), so it holds no e2e.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `finance-expenses.spec.ts:85` "month select, chips with counts, table and total" (30 rows, ฿242,700.00, chips 30/9/3/12/4/2, API order) · `AC1-expenses-list.png`: พ.ย. 2569, chips, 30 rows, total, pencils on manual rows, locks + "แก้ที่ต้นทาง" on the rest |
| A2 | pass | `:132` J1 (reminder line, 6 categories, date default, POST body, Toast, 31 / ฿245,500.00) · `AC2-expense-add.png` (dialog: ค่าน้ำค่าไฟ, 2800 บาท, 30/11/2026 with "30 พ.ย. 2569", stock reminder) · `AC2-expense-saved.png` (row 30 พ.ย. ค่าน้ำ พ.ย. ฿2,800.00, chips 31 / 10, total ฿245,500.00, Toast) |
| A3 | pass | `:162` amount 0 + no category → two field errors + Alert, no POST |
| A4 | pass | `:176` prefilled dialog, whole-form PATCH; locked rows without pencil (visible in `AC1-expenses-list.png`) |
| A5 | pass | `:199` wrong PIN inline, right PIN → row gone, 29 / ฿227,100.00 · `AC5-expense-pin-invalid.png` ("PIN ไม่ถูกต้อง — ลองอีกครั้ง" in the delete dialog for ค่าไฟ ต.ค. ฿15,600.00) · `AC5-expense-deleted.png` (row gone, chips 29 / 8, ฿227,100.00, Toast) |
| A6 | pass | `:226` empty · `:234` error Alert "โหลดค่าใช้จ่ายไม่สำเร็จ" + ลองอีกครั้ง · `run2-expenses-empty.png` (live, empty month) |
| A7 | pass | `finance-recurring-categories.spec.ts:79,99,121,150` (badges from `status`, 3 first-month options, `end` then `POST` next month, end dialog) · `AC7-recurring-list.png` (filter ใช้อยู่ + เริ่มเร็วๆ นี้ 4 · สิ้นสุดแล้ว 1, upcoming row without pencil — P-5) · `AC7-recurring-changed.png` (ค่าเช่า ฿27,000 ม.ค. 2570 "เริ่มเดือนหน้า", สิ้นสุดแล้ว 2, Toast "อันเดิมสิ้นสุด ธ.ค. 2569") · `AC7-recurring-end.png` ("นับถึง ธ.ค. 2569 แล้วหยุด", text not a picker — P-5) |
| A8 | pass | `:169,203` · `AC8-categories.png` (พ.ย. (30) counts 1/2/1/4/1/12/9/0, system row lock + "ระบบ" without menu, ค่าโฆษณา "ปิดใช้") · `AC8-category-menu.png` (ค่าการตลาด added; the row menu caught mid-fade — Finding #1) |
| A9 | pass | `:237` J3 + `:278` empty · `AC9-category-delete.png` (12 rows ฿21,840.00 ก.พ.–พ.ย. 2569, latest 3 + ดูทั้งหมด, template "จะสิ้นสุดวันนี้") · `AC9-category-pin-invalid.png` (list expanded, PIN error) · `AC9-category-deleted.png` (header พ.ย. (29), ค่าซ่อม gone, Toast) |
| A10 | pass | `:293,313` (shared denied screen, 0 finance requests, no entry link; owner link opens ค่าใช้จ่าย) · `AC10-finance-denied.png` ("ไม่มีสิทธิ์ · บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้" — P-8) · `run9-manager-denied.png` (live manager) · `run2-reports-entry.png` (live owner: "กำไรขาดทุน · ค่าใช้จ่าย" beside รายงาน — P-7) |
| A11 | pass | `finance-expenses.spec.ts:247,254` · `AC11-expenses-1024.png` (columns kept) · `AC11-expenses-390.png` (Select sub-nav "หน้า", title left / amount right with date · category · source under, no horizontal scroll) · `AC11-expense-add-sheet-390.png` (bottom sheet) |
| T1 | pass | every §6 row has a test with outcome assertions (request bodies via `__posMock.finance.writes()`, counts, totals, copy), failure cases present (·3, ·7, ·9, ·10, AC 10) |
| T2 | pass | lock = first `test(BRIEF-134): acceptance (red)` in `origin/main..bfa2d16` = `41548d6`; red 19 / 19 on missing elements (handoff); `git diff 41548d6 bfa2d16` on both locked specs + `playwright.config.ts`: empty; no `.skip` / `.only` / `fixme` |
| P1 | pass | protected paths: `docs/features/expenses-pnl/ui.md` (§4 last step: *Frontend brief(s)* row, PG6, PG7; PG4 / PG5 from the planning Rev ride in the seed) · `docs/briefs/BRIEF-134…` (seed) |
| P2 | pass | screen files ↔ `ui` (screens, CD-22) · runtime change ↔ `runproof` (live stack run, no MSW) · no schema / dependency / contract change |
| P3 | pass | every path in §4 or under handoff *Files outside the code map*: `lib/api/client.ts` (`apiDelete` body for `{ pin }`, 3 callers unchanged), `mocks/finance-fixture.ts`, shared `pnl/_components`, `_hooks`, `_lib` (Builder's choice row 1) |
| U1 | pass | `ui.md` rows for the brief's screens: expenses ·1–10, recurring + categories ·1–11 each covered by a §6 case; rec·12 denied by the shared screen (P-8, PG7); phone · 390 expenses / add sheet; action-table failure rows `VALIDATION_ERROR` (·3) and `PIN_INVALID` (·7, ·9) covered; recurring month controls and badges per PG4 / PG5 |
| U2 | pass | 19 AC screenshots + 13 run-proof shots opened; each shows its AC result and matches the CD-22 boards within P-1 … P-9 (3-page sub-nav, text not pickers, status badges, shared denied screen); one weak shot → Finding #1 |
| R1 | pass | FE-08 (`PinPadInput` moved to `components/ui/`, rename only — `git diff -M` 0 lines; pnl pages share one level up, never each other's `_components`); no `as any`, `@ts-ignore`, `eslint-disable`, `?? ''` in `src/`; finance reads parsed with contracts schemas (`lib/api/finance.ts`); `window as unknown as { __posMock … }` appears only in the e2e specs, the pattern of 27 of 43 existing specs, and `check-bans.sh` passes (`tests` rows) |
| D1 | pass | `ui.md` *Frontend brief(s)* row + PG6 (entry link) + PG7 (denied copy drift) |
| D2 | pass with #1 outside | handoff has gates with exits, the lock red output, *Builder's choices* inside their bounds, run proof (live stack, 8 steps, torn down), disclosures, callers affected, Work commit + CI line; the full web e2e row says "CI on S is the evidence", but CI skipped e2e → *Outside the checklist* #1 |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | U2 | AC 8 · `ui.md` rec·6 | Suggest | `.field-kit/proof/AC8-category-menu.png` | the row menu is captured mid-fade (items barely visible) → retake once the menu is open (เปลี่ยนชื่อ · ปิดใช้ · ลบหมวด legible) |

| 2 | D2 | brief §5 Gates · hard rule 3 · Field's decision on *Outside the checklist* #1 (run in local, in session, 2026-12-13 16:45 — a one-time exception to workflow Rev 26 "never the full suite locally") | Must fix | handoff *Gates* row "e2e (full)" | "Not run locally … CI on S is the evidence" (CI skipped e2e) → `pnpm --filter @bar/frontend test:e2e` run once on the builder's machine through `run.sh --heavy`, exit and pass / fail counts recorded; any failure in a spec this branch touches is fixed (reproduce → fix → pass); a failure elsewhere is shown failing on `origin/main` too or re-run alone and recorded |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Brief §5 lists `pnpm --filter @bar/frontend test:e2e` (full web suite). Workflow Rev 26 keeps the full suite off the builder's machine and leaves it to CI, but CI skips every e2e until 2026-12-14 (`SKIP_E2E`, `ci.yml:80-111`). So the full web e2e has run nowhere; locally the brief's 2 specs + 5 affected specs ran (37 passed: `reports`, `pos-permissions`, `pos-void-comp`, `settings-groups-policies`, `settings-staff`). Shared files this branch changes: `lib/api/client.ts` (optional `apiDelete` body), `mocks/handlers.ts`, `mocks/permissions.ts` (manager loses `finance:manage`), `pos-routes.ts`, the `PinPadInput` move, `reports/page.tsx`. Hard rule 3: a required gate not run is never a pass. | handoff *Gates* | **run in local** — Field, in session, 2026-12-13 16:45 → finding #2 |
| 2 | `taste` | At 390 the page title truncates ("ค่าใช้จ่…") and row titles cut at ~8 characters: the app keeps the POS rail the board's phone frame does not draw (same as BRIEF-115's note). | `AC11-expenses-390.png` | — |

## FIX
- #2 [D2] The handoff's *Gates* shows the full web suite `pnpm --filter @bar/frontend test:e2e` run once locally (Field's exception, 2026-12-13 16:45) with exit and counts; failures in specs this branch touches are fixed with reproduce → pass proof; others are shown unrelated (fail on `origin/main` too, or pass alone). Optional with it: Finding #1 — retake `AC8-category-menu.png` with the menu fully open.

## Next
▶️ **Next → Claude Code** · model standard · effort high — fix round 1 (as the brief): the full web e2e locally; then a compact re-audit of the fix round, then `ship BRIEF-134`
```text
fix BRIEF-134 — audit round 1
```

## Re-audit — 2026-12-13 · `d9fc528` · round 1
Auditor: Cowork (separate tool)
Scope: finding #2 and the fix commit's diff only (`docs/rules/audit.md` §4).

| # | Row | Result | Evidence |
|---|---|---|---|
| 2 | D2 | fixed | `d9fc528` changes only `docs/handoffs/BRIEF-134.md` (no code). *Gates* row "e2e (full)": `pnpm --filter @bar/frontend test:e2e` through `run.sh --heavy` at `bfa2d16` — 401 tests, 396 passed, 5 failed, exit 1 (`.field-kit/logs/fe-e2e-full.log`: "5 failed · 396 passed (4.0m)"). The 5 (`order-entry-stock:68`, `order-entry:5`, `purchasing-orders:347`, `settings-staff:34`, `shift-close:151`) are specs this branch does not change; each failed on a URL / heading wait; re-run alone 5 / 5 passed (`fe-e2e-rerun5.log`), their 5 files in full 84 / 84 passed (`fe-e2e-rerun5-files.log`). Handoff *Fix round 1* has the before → after. |

Finding #1 (Suggest, the faded menu shot) was not retaken — optional, does not block.
`origin/main` has moved to `dd2dd9c` (BRIEF-136, #209); it shares no file with this branch and `git merge-tree` shows no conflict.
Note (no row): the fix commit carries the *Work commit* line the handoff template keeps uncommitted until H; harmless — H re-commits the handoff.

**Recommendation: PASS.**

▶️ **Next → Claude Code** · model standard · effort low — PASS; commit this report and the final handoff as H, open the PR
```text
ship BRIEF-134
```

