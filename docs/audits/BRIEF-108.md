# Audit — BRIEF-108 Owner counts stock blind, reviews "ยังมีของ" claims and reads stock history on the POS (stock slice ⑧b + ⑧c)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 4 · **Audited S** `1c1fbf4` · **Lock commit** `37305c0` |
| **Flags** | none hard (owner-accepted oversize: 2 surfaces, 3 flows) — no flag checklist applies |
| **Recommendation** | CHANGES REQUIRED |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `stock-override-review.e2e-spec.ts` AC 1 (K1–K3 newest first, `unmetValue "225.00"` = 150 × 1.5, `resolvedAt` = count `confirmedAt`, `?status=unmet`, Staff 403); SQL `stock-override-review.sql.ts` (LIMIT 200, `COALESCE(average_cost, 0)`, `container_open` / `stock_count` joins, no menu join); run proof curl `unmetQty "200.000"`, `unmetValue "200.00"` |
| A2 | pass | AC 2 (stamp, replay unchanged, unknown 404, non-uuid 404 per Rev 4, 501-char 400, Staff 403); service locks `pessimistic_write` → 404 → already checked returns stored row → `save()` (`stock-override-review.service.ts`, `…typeorm-repository.ts`) |
| A3 | pass | `stock-overrides.spec.ts` AC 3 ×2; AC3-subtabs (ของหาย · ยังมีของ (2) · นับสต็อก · ประวัติ); AC3-loss-loading — tabs, sub-tabs and chips stay above the skeleton (Q4) |
| A4 | pass | AC 4 ×2; AC4-overrides-loaded (R3-3 intro, Gin รอตรวจ "รอเปิดของใหม่ หรือนับครั้งถัดไป", Jameson ไม่ตรง "เปิดของใหม่ 11 ธ.ค. · ขาด 30 ml · ฿45.00 (รวมในของหาย)", ปีกไก่ ตรงแล้ว "ตรวจแล้ว · Beam 10 ธ.ค."), loading, empty, error |
| A5 | fail → #2 | AC 5 tests pass; AC5-check-dialog and AC5-checked ("ยังมีของ (1)", Toast "ตรวจแล้ว · Gin") correct; AC5-check-error shows the dialog kept but not the error Toast |
| A6 | pass | AC 6 ×3; empty (4 rows Gin / Jameson / Syrup / ปีกไก่, banner, "กรอกแล้ว 0 / 4", "เริ่มรอบใหม่", actions off), draft ("1" / "200", "ร่างของ Beam · ทำต่อภายหลังได้"), loading, error |
| A7 | pass | AC 7; AC7-count-invalid: "กรอกเป็นตัวเลข", "น้อยกว่า 700 ml", Alert "แก้ 2 จุดก่อนส่ง · ยังไม่ได้นับ 2 รายการ" + first-error body |
| A8 | pass | AC 8 ×2; AC8-count-variance: Gin +100 ml (no %, system 0) +฿100.00 · Jameson 1 ขวด + 400 / 1 ขวด + 420, −20 ml · −2% (20 ÷ 1120), −฿30.00 · Syrup ตรง — · total +฿70.00 · "ยืนยันปรับยอด 2 รายการ", no secondary (Q1); refused shot keeps the sheet with the server message |
| A9 | pass | AC 9 ×2; confirming (locked "กำลังปรับยอด…"), confirmed (Toast "ปรับยอดตามนับแล้ว · 2 รายการ · +฿70.00 · นับขาดรวมใน ของหาย", on ประวัติ); run proof on-hand 100.000 |
| A10 | pass | AC 10 ×3; loaded (5 columns incl. "โดย · อ้างอิง", U+2212 values — `signed.ts` / `count.ts` checked byte-wise), filtered, loading, empty, error |
| A11 | pass | AC 11 ×3; overrides, count draft, variance, history as cards; sub-tab row scrolls — see Outside #1 |
| A12 | pass | CI run 48930963197 on S `1c1fbf4`: `lock`, `checks`, `ci` success (verified via the GitHub API) |
| T1 · T2 | pass | Lock `37305c0` = first `acceptance (red)` after the seed, trailer present; red proof in handoff. P-11 = exactly `stock-loss.spec.ts:97`. Net diff lock → S on locked files: only `stock-overrides.spec.ts:47` (+ `exact: true`) in `029b0fd` with `Approved-by: Field (e2e-change)` and an *Owner approvals* row — weakens nothing. No `.only` / `.skip` |
| P1 · P2 · P3 | pass | Protected: `openapi.json` (§9), locked e2e (P-11 + `029b0fd` trailer), brief (seed `5aadd29`, Rev 4 with Source row), `design.md` ⑧ status only (code map). Outside the code map, disclosed: `lib/utils/business-date.ts`, shared `stock/_components` files, loss re-pointing |
| F | n/a | no hard flag |
| U1 · U2 | fail → #2 | U1: Override / Count / History state rows (default, loading, empty, error, validation, pending, success, failure, denied, 390) implemented; Q1–Q3 deferrals respected. U2: 30 shots opened (26 AC + 3 run proof + AC3-loss-loading); all match except AC5-check-error |
| R1 | fail → #1 | CORE-02: three `?? ""` fallbacks in new code. Otherwise clean: no `as any` / `as unknown as` / `@ts-ignore` in app code; unreadable decimals throw (`signed.ts` `scaled`); FE-27 and `as Route` disclosed |
| D1 · D2 | pass | design.md ⑧ built; openapi regenerated; handoff complete (gates, approvals, review, brief check, choices, questions, run proof, disclosures) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | CORE-02 (no invented fallbacks) | Must fix | `app/frontend/src/app/pos/stock/count/_lib/count-sheet.ts:25-26` · `app/frontend/src/lib/stock/count.ts:37` | `trimQuantity(item.containerSize ?? "")` / `(item.containerName ?? "")` behind a separate null check the compiler cannot see → narrow once (e.g. a helper that returns `{ name, size } \| null` and branch on it), so no `?? ""` remains |
| 2 | A5 · U2 | AC 5 ("Toast error, dialog kept") | Must fix | `.field-kit/proof/AC5-check-error.png` | Only the Toast's bottom edge shows above the header; the error Toast is not readable → retake (throwaway script on the same mocks, `reducedMotion: "reduce"`, after the Toast is visible) so the frame shows "บันทึกไม่สำเร็จ · ยังไม่ได้บันทึก — กดอีกครั้ง" with the dialog open |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | risk | AC 11 shots are 609 px wide: at 390 the POS header (theme buttons) overflows and the page scrolls sideways. Same cause as the known 390 shell backlog; the stock content itself fits | shell header | accept until the shell backlog |
| 2 | taste | Claim reads "0 ขวด → อีก 0 ขวด + 300 ml"; the board says "0 → อีก 1 ขวด". `formatSignedContainers` already drops the empty "0 ขวด" — the same rule would give "อีก 300 ml" | `overrides/_lib/override-copy.ts` (`claimed`) | — (can ride with the fix round) |
| 3 | taste | Variance header "นับสต็อก · ผลต่าง"; the board keeps "นับสต็อก · รอบ {date}" | `count/_components/VarianceView.tsx` | — |
| 4 | taste | Next dev indicator ("Rendering / Compiling") in several shots | `.field-kit/proof/` | — |
| 5 | risk | `e2e/pos-alerts.spec.ts:36` flaky locally (bell click while the call Toast is up), green in CI — disclosed by the builder | `e2e/pos-alerts.spec.ts:36` | `/new-defect` if CI shows it |
| 6 | risk | Same `?? ""` pattern pre-exists from BRIEF-099 | `stock/_lib/draft.ts:61` | fix with #1 or log |
| 7 | coordination | `design.md:102` and `ui.md:163` still state the old count claim formula (BRIEF-096 P-5 is the rule) | living docs | Cowork docs-branch follow-up |

## FIX
#1 [R1] No `?? ""` fallback remains in `count-sheet.ts` and `lib/stock/count.ts`; container name and size are narrowed once and used typed; unit tests still green.
#2 [A5 · U2] `.field-kit/proof/AC5-check-error.png` shows the error Toast ("บันทึกไม่สำเร็จ") readable with the check dialog still open; handoff fix round records how it was taken.

## Next
CHANGES REQUIRED → `fix BRIEF-108 — audit round 1`.

## Re-audit — 2026-12-12 · `4594511` · round 2
Auditor: Cowork (separate tool). Scope (`audit.md` §4): the two fixed findings and the fix commit `4fe4137` only. CI run 48933839265 on `4594511`: success (verified via the GitHub API).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | R1 · CORE-02 | fixed | `4fe4137`: `containerOf(item)` in `lib/stock/count.ts` returns `{ name, size } \| null`; `count-sheet.ts` and `restError` branch on it. `git grep '?? ""'` in `app/pos/stock/count` and `lib/stock/count.ts` on S: no hit. New unit test covers both, none and each half missing. Handoff fix round shows reproduce (grep hits) → pass (no hits, 458 unit) |
| 2 | A5 · U2 | fixed | `.field-kit/proof/AC5-check-error.png` (retaken by a throwaway script on the same mocks, `reducedMotion`, after the Toast settled) shows "บันทึกไม่สำเร็จ · ยังไม่ได้บันทึก — กดอีกครั้ง" in full with the "ตรวจแล้ว · Gin" dialog still open |

Fix diff touches only `count-sheet.ts`, `lib/stock/count.ts` (+ test) and the handoff — no locked or protected file.

Outside (note): the committed fix-round line still reads `CI run: CI_FIX1`; the ship commit should carry the real run (48933839265). The builder also flagged `ItemSearch.tsx:16` `?.name ?? ""` — an empty search box when the URL names no item, a real empty state (not an invented value); no action.

**Recommendation: PASS**
