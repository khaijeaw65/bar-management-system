# Audit — BRIEF-133 Owner looks back at closed shifts and marks them reviewed (shift-cash-close S④)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-13 |
| **Brief revision** | 1 · **Audited S** `980c4a0` · **Lock commit** `340454d` |
| **Flags** | migration on existing rows (hard) → MIG-1…MIG-4 · concurrency/tx (hard) → TX-1…TX-6 — owner-accepted oversize |
| **Recommendation** | CHANGES REQUIRED — one evidence fix (U2); the code passes every other row |

Read by ref from the main checkout (`main` @ `0657a6e`): `git diff main...980c4a0`, `git show 980c4a0:<path>`. `git merge-tree` against `main`: no conflict; no file changed on both sides since the branch base `47cf661` (BRIEF-134 merged before it; BRIEF-135 merged after S without shared files). Screenshots opened from `.worktrees/BRIEF-133/.field-kit/proof/` (21 AC shots + 5 run-proof shots).

## Rows

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `shift-open-tab-count.e2e-spec.ts` AC 1 (`migrations.find` + `try / finally`, columns and rows compared) · §5 migration check run → revert → run clean on `bar_mig133` |
| A2 | pass | AC 2 (4 cases: 2 live, 0, open → null, pre-migration NULL → null) · `shift.e2e-spec.ts` AC 8 `closedA.openTabCount 2` (e2e-change) · run proof 3 (`open_tab_count 2`) |
| A3 | pass | AC 3, 3 rounds, racing `POST /visits/<C3>/close`; answer = stored, 1 or 2 |
| A4 | pass | `shift-history.spec.ts` AC 4 (owner / manager link → history; `reports_reader` no link; staff Forbidden) · `pos-routes.test.ts` · screenshot: see U2 / #1 |
| A5 | pass | AC 5 (row copy; one GET per range with `from` / `to`; chip reset) · `history.test.ts` · `AC5-shift-history-1280.png`: 30 วัน selected, 5 rows newest first, "9 ธ.ค. / กะ 18:00", "18:00 → 02:10 · ปิดโดย Beam", ฿20,200.00, รอตรวจทาน + "ยังไม่ตรวจ 1", 8 ธ.ค. "ตรวจทานแล้ว" + "โดย เจ้าของ 9 ธ.ค." (truncated at 1280, `title` tooltip) |
| A6 | pass | AC 6 · `AC6-shift-history-pending-1280.png`: ทั้งหมด 5 · รอตรวจทาน 2 (selected, 2 rows) · มีรายการยังไม่ตรวจ 1 |
| A7 | pass | AC 7 · `AC7-…-empty` ("ยังไม่มีกะที่ปิดแล้ว", chips 0) · `AC7-…-error` (Alert + ลองอีกครั้ง, no chips / range) · `AC7-…-loading` (skeleton rows) |
| A8 | pass | AC 8 · run proof 4 (row → summary, `run4-summary.png`) |
| A9 | pass | AC 9 (3 cases) · `summary.test.ts` · `AC9-shift-summary-1280.png`: crumb, "สรุปกะ · 9 ธ.ค.", รอตรวจทาน, money tiles 18:00 → 02:10, T3 ตรวจแล้ว Beam 02:01 / T9 ยังไม่ตรวจ + locked hint, "ผลตอนปิดกะ · ปิดโดย Beam 02:10" with "บิลค้าง 2 โต๊ะ ยกไปกะถัดไป" + "สรุปถูกล็อกแล้ว", review card with the warning and "ตรวจทานกะนี้" |
| A10 | pass | AC 10 (5 cases) · `AC10-shift-review-dialog-1280.png` (board dialog copy) · `AC10-shift-reviewed-1280.png` (badge ตรวจทานแล้ว, "ตรวจทานโดย เจ้าของร้าน · 10 ธ.ค. 09:20", "บันทึก: …", "ล็อกแล้ว — ไม่มีปุ่มแก้ไข", Toast) · `AC10-shift-review-failed-1280.png` (Toast "ตรวจทานไม่สำเร็จ ลองอีกครั้ง", dialog stays) |
| A11 | pass | AC 11 (4 cases) · `AC11-…-reviewed` (8 ธ.ค., no button) · `AC11-…-notfound` ("ไม่พบกะ" + "กลับไปประวัติกะ", no retry) · `AC11-…-error` (retry) · `AC11-…-open` ("กะนี้ยังเปิดอยู่" + "ไปที่หน้ากะ", no money) |
| A12 | pass | AC 12 (2 cases) · locked `shift-close.spec.ts` 39 / 39 unchanged · `AC12-shift-none-history-link-1280.png` (ดูประวัติกะ under เปิดกะ) · `AC12-shift-closed-elsewhere-link-1280.png` ("… · สรุปอยู่ที่ รายงาน › ประวัติกะ" underlined) · run proof 5 |
| A13 | pass | AC 13 (5 cases) · `AC13-shift-history-1024/390`, `AC13-shift-summary-1024/390`, `AC13-shift-review-sheet-390` (bottom sheet, buttons span the sheet) |
| T1 | pass | Every §6 row asserts outcomes (DB columns and rows, response bodies, request log with query params, visible copy, `aria-pressed` state, no horizontal scroll); failure cases present |
| T2 | pass | Red output is assertions (handoff *Acceptance lock*). First `test(BRIEF-133): acceptance (red)` in `git log main..980c4a0` = `340454d` (the two spec files only). Net post-lock diff on the lock's files: `shift-history.spec.ts` `row()` → exact date match (`1e7f775`) and `not.toContainText(/(?<!ปิด)โดย /)` (`b2bea1b`), both `Approved-by: Field (e2e-change)` — stricter or equal, nothing weakened. Other locked files: `shift.e2e-spec.ts` +`openTabCount: 2` (`cc67f6b`), `updated-at-trigger.e2e-spec.ts` AC-5 +5 lines (`50ad9e1`), both §9 unlocks with trailers. No `.skip` / `.only` / `xit` |
| P1 | pass | `docs/schema.sql` — the `open_tab_count INT` line after `manual_unchecked` + the header `Updated:` date only (§9) · `docs/erd.html` regenerated · `docs/decisions/DR-065` — seed `5d8af71` lacked the decision trailer; `ceb8854` touches the DR with `Approved-by: Field (decision)` (CI green, run 49108577496) · `docs/features/shift-cash-close/design.md` P1 line / *Slices* / *Code map* and `ui.md` header / PG3 (`8a272f1`, §9) · locked e2e as T2. Each has an *Owner approvals* row |
| P2 | pass | runtime + screens ↔ `runproof` + `ui` · schema / contract ↔ `guard` |
| P3 | pass | Outside §4, disclosed with reasons: `mocks/permissions.ts` (`reports_reader` for AC 4), `components/ui/LoadError.tsx` (`onRetry` optional + `action` slot; other callers unchanged), `app/pos/shift/_components/ClosedElsewhereBody.tsx` (AC 12) |
| F: MIG-1 | pass | `1764400000000-ShiftOpenTabCount.ts`: up `ADD COLUMN open_tab_count INT`, down `DROP COLUMN`; up → down → up clean; AC 1 |
| F: MIG-2 | pass | nullable, no default, no backfill; contract `.nullable()`; mapper `readOptionalInt` (NULL → null, `row-values.ts`); UI omits the row when null (AC 9) |
| F: MIG-3 | pass | P-8 deploy order (migration task before `redeploy.sh api`) recorded in the handoff; old code selects explicit columns |
| F: MIG-4 | n/a | no existing column changes |
| F: TX-1 | pass | close still serializes on `LOCK_OPEN_SHIFT`; the count is saved in the same `save()` (`shift.typeorm-repository.ts` `close()`) |
| F: TX-2 | pass | `closeLocked` reads `listLive()` after the lock inside the one transaction (`shift.service.ts`); meaning and lock order as P-1; AC 3 |
| F: TX-3 | pass | no catch added in the close |
| F: TX-4 | pass | `listLive()` is one SQL read; no external call |
| F: TX-5 | pass | repeat close unchanged (409) |
| F: TX-6 | pass | handoff *Callers affected*: `ShiftService` constructor + spec, `shift-restock.service.spec.ts`, mapper / repository, presenter / read service, `lib/api/shifts.ts` close parse, `mocks/shift.ts` `close()`, `mocks/shift.test.ts`; `shift` + `shift-restock` e2e 30 / 30 |
| U1 | pass | `ui.md` matrix, Closed summary + History columns: ·1–·6, loading, empty, error + retry, success, failure, 390 — all present; board rows not built per P-9 (Field); shared `Forbidden` instead of the board's denied copy (§8) |
| U2 | fail | 20 of 21 AC shots show their AC result and match the boards (listed under each A row). `AC4-reports-history-link-1280.png` does not: it is taken after the click (`shift-history.spec.ts:135`), so it shows the history page, not the ประวัติกะ link on รายงาน that AC 4 is about; the handoff caption ("ประวัติกะ beside กำไรขาดทุน") does not match the image → #1 |
| R1 | pass | Backend: NEST-50 (`save()`), NEST-53 (no new query), NEST-54, NEST-55, NEST-71 (5 injections), CORE-02 (`readOptionalInt` throws on a non-integer, NULL stays null). Frontend: one component per file, all ≤ 62 lines (FE-30), FE-10 / FE-11 (lint clean; one arbitrary `grid-cols-[…]` with repo precedent, disclosed), FE-20 / FE-21 (`lib/api/shifts.ts` with contract schemas), FE-22 keys `["shift","list",from,to]` / `["shift","detail",id]`, FE-23 (fixtures only in mocks / tests) |
| D1 | pass | design P1 DR-065 line, S④ ✓ built, *Code map*; `ui.md` header + PG3 → DR-065 (`8a272f1`); `visit.service.ts:100` comment updated |
| D2 | pass | Gates with exits (backend e2e full 666 / 668, the two failures the known no-`listen` collision in `iam-staff` / `customer-session`; web e2e full 453 / 456, the three failures navigation timeouts under load, green alone), migration check, run proof 1–6 with screenshots, Builder's choices inside §10 bounds, Questions, disclosures (incl. the stray `pnpm install` in the main checkout — no tracked file changed) |

## Findings

| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | U2 | `docs/rules/audit.md` §2 U2 · brief AC 4 | Must fix | `docs/handoffs/BRIEF-133.md` *AC check* row 4 · `.field-kit/proof/AC4-reports-history-link-1280.png` | The AC 4 shot shows the history page after the click, not the link on รายงาน; the caption says otherwise → add a screenshot of `/pos/reports` as the owner with the ประวัติกะ link visible beside กำไรขาดทุน (a throwaway script or the live stack — the locked spec stays as it is) and point AC 4's row at it with an accurate caption |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | At 1280 the reviewed sub-line "โดย เจ้าของ 9 ธ.ค." truncates in the history row (full text in the `title` tooltip); the board shows it whole | `AC5-shift-history-1280.png` | — |
| 2 | `taste` | S was committed without merging `origin/main` first (workflow §3.4); `main` had BRIEF-075 and the `check-lock` fix, neither touching this brief's files, and `git merge-tree` is clean against today's `main` | — | — |
| 3 | `risk` | CI still skips e2e (`SKIP_E2E`); the e2e evidence is local only | handoff *Gates* | — |

## FIX
- #1 [U2] The handoff's AC 4 row points at a screenshot of `/pos/reports` (owner) showing the ประวัติกะ link beside กำไรขาดทุน, with a caption that matches the image; the locked spec is not changed.

## Next
▶️ **Next → kj (Claude Code)** · model strongest · effort high (workflow §4: round 1 as the brief; the fix itself is one screenshot and one handoff line) — then a compact re-audit of the fix round.
```text
fix BRIEF-133 — audit round 1
```

## Re-audit — 2026-12-13 · 2a08fe5 · round 1
Auditor: Cowork (separate tool)
Scope: finding #1 + the fix commit `2a08fe5` only (`docs/rules/audit.md` §4).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | U2 | fixed | `2a08fe5` changes `docs/handoffs/BRIEF-133.md` only (+7 / −1): *AC check* row 4 now points at `.field-kit/proof/AC4-reports-history-link-owner-1280.png` and keeps the old shot described accurately as "the history page the link opens". Opened the new shot: รายงาน as the owner (Beam, 09:20), head with the "ประวัติกะ" link (history icon) beside "กำไรขาดทุน · ค่าใช้จ่าย", the reports tabs below. Reproduce-then-pass recorded in *Fix round 1* (throwaway script on the mocked build, not committed). Locked spec unchanged |

Fix diff against the other rows: no code, test or protected path touched. `main` has not moved since round 0 (`0657a6e`); `git merge-tree` stays clean.

**Recommendation: PASS.**

▶️ **Next → kj (Claude Code)** · model standard · effort low — audit PASS; commit this report + the handoff as H.
```text
ship BRIEF-133
```
