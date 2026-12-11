# Audit — BRIEF-099 Web: stock items list + editor, and the ตัดสต็อก recipe section in the menu editor (stock slice ⑥)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`) · **Date** 2026-12-11 — Cowork planned the brief (Rev 1–6) and logged DEFECT-017; it did not build or fix code; implementer is Claude Code |
| **Brief revision** | 6 · **Audited S** `263f99a` · **Lock commit** `f3481f6` |
| **Flags** | none hard · owner-accepted oversize (2 flows, 2 surfaces) · Defect link DEFECT-017 |
| **Recommendation** | CHANGES REQUIRED (1 Must fix — U2, screenshots only; no code change) |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `menu-recipe-read.e2e-spec.ts` AC-1 · `menu-recipe.query.ts:19-38` (`isAvailable` filter, id sort) · `recipe.sql.ts` `FIND_RECIPE_DETAILS_SQL` (name, id order; no cost column) · run proof `…/ingredients` output |
| A2 | pass | AC-2 (archived line `isActive false`, 404, 403) · `@RequirePermissions('menu:write')` |
| A3 | pass | `stock-items.spec.ts` AC-3 · `pos-routes.ts` rule · `PosRail.tsx` · shot `AC3-stock-1024-denied-staff.png`: staff rail without สต็อก, "ไม่มีสิทธิ์" |
| A4 | pass | AC-4 ×2 · `lib/stock/quantity.ts` · shots loaded (Jameson "1 ขวด + 420 ml" ใกล้หมด, Gin "0 ขวด" หมด, มะนาว "—"), loading skeleton, empty, error + ลองอีกครั้ง, 390 |
| A5 | pass | AC-5 · `_lib/filter.ts` client filter, counts from the whole list (P-4) · shot `AC5-stock-list-1280-filter-low.png`: Gin + Jameson, chip "ใกล้หมด / หมด 2" (the no-result shot is finding #1) |
| A6 | pass | AC-6 (one keyed POST, base-unit body) · `_lib/draft.ts` BigInt conversions, `divRoundHalfUp` (`lib/stock/decimal.ts:31`) · shots editor 1280 / 390 filled, list 390 with the new row + Toast |
| A7 | pass | AC-7 · shots validation (name + size errors), 409 "ชื่อนี้มีอยู่แล้ว", saving locked |
| A8 | pass | AC-8 ×3 · shots edit Jameson (warning "2", cost ฿1,050.00 / ขวด), unit locked with the P-14 hint, Syrup 1024 |
| A9 | pass | AC-9 · shot category C: only basics + "ไม่นับสต็อก" note |
| A10 | pass | AC-10 · `useStockArchive.ts` · shot list after archive (no Jameson, Toast) — the confirm-dialog shot is finding #1 |
| A11 | pass | AC-11 · `useLeaveGuard` reuse — the dialog shot is finding #1 |
| A12 | pass | AC-12 · `lib/stock/cost.ts` (BigInt, half up, `Math.round` %) · shot: lines, มะนาว "C · ไม่นับ", ใหญ่ "ไม่ตัดสต็อก — ตัวเลือกนี้ไม่นับสต็อก", "≈ ฿69.50 · 39%" |
| A13 | pass | AC-13 · `_lib/recipe.ts:52-57` · shots picker (search "gin") and validation alert (inline error: Suggest #2) |
| A14 | pass | AC-14 (PATCH then exactly one PUT) · `_lib/recipe.ts:90-96` `changedVariants` · shot menu list + Toast |
| A15 | pass | AC-15 ×2 · `savedVariantId` (`recipe.ts:107-114`, `isAvailable` + not-in-form, P-10) · `duplicateNameErrors` · shot duplicate-name errors under both names |
| A16 | pass | AC-16 · `useRecipeSave.ts` (stop → remaining jobs; retry resumes, menu never re-sent) · shot: alert "บันทึกสูตร ดับเบิล ไม่สำเร็จ — เชื่อมต่อไม่ได้", footer "ลองอีกครั้ง" |
| A17 | pass | AC-17 ×2 · shots 390 Bulleit "ปิดใช้งานแล้ว — บรรทัดนี้ไม่ตัดสต็อก", Save enabled · ปีกไก่ "6 ชิ้น" |
| A18 | pass | AC-18 ×2 (no `/inventory/items` request asserted with `page.on("request")`) · shots read-only "ตัดสต็อก 3 รายการ", charge item without the section |
| A19 | pass | full frontend unit 396 · e2e 83 green on `66e3d4a`; DEFECT-017 cases pass |
| A20 | pass | CI run on `bd8d6c6` (tree = `274e3fb`): step "Frontend e2e when affected" printed `test:e2e @bar/frontend`, 83 passed |
| T1 | pass | every §6 row has a test asserting the outcome (write log bodies / URLs, mock state, visible text), not only status; failure cases present |
| T2 | pass | lock `f3481f6` = first `test(BRIEF-099): acceptance (red)` (re-hashed by the Field-approved trailer rewrite, tree unchanged; CI `lock` success on S); red output on assertions; `git diff f3481f6 263f99a -- app/frontend/e2e app/backend/test/menu-recipe-read.e2e-spec.ts` = exactly `8829576` (P-18, `Approved-by: Field (e2e-change)`), byte-equal to the reviewed diff; lock-commit edits to old specs = P-15 / P-16 exactly; no `.skip` / `.only` |
| P1 | pass | protected in `main...S`: `docs/api/openapi.json` (§9) · `.github/workflows/ci.yml` (§9, P-17 text verbatim, `89bea32` `Approved-by: Field (session)`) · old locked specs `pos-permissions` / `settings` / `order-entry` (P-15 / P-16, lock commit trailer) · brief Rev 4–6 commits with trailers · `docs/features/stock/design.md` *Slices* ⑥ status only · `docs/defects/DEFECT-017-…` (code map). *Owner approvals* table covers each. |
| P2 | pass | runtime code ↔ runproof (done) · contract ↔ guard · screens ↔ `ui screens` |
| P3 | pass | outside §4, disclosed with reasons: `test/setup.ts`, `EditorActions.tsx`, `EditorHeading.tsx`, `EditorColumns.tsx` (in the `editor/` folder; FE-30/31), unit tests of code-map files |
| F | n/a | no flag on the brief |
| U1 | pass | CD-16 states built per §8; keg ·4 deferred to ⑨ (§2 Out); not-drawn states from patterns (G1 archive confirm, S1 alert, S3 count, P-14 hint). Copy deviations disclosed in the handoff (*Questions*). |
| U2 | fail | finding #1 (3 shots do not show their result) · Suggest #2. The other 28 shots opened and match their AC (see A rows) and the board layout (3-card editor desk, chip row, recipe card per variant). |
| R1 | pass | FE-31 fixed (`66e3d4a`); FE-20/21 (API wrappers + Zod), FE-23 (mocks behind the flag), FE-32 (new hooks), FE-10/11 (no hex / inline style found in the diff); NEST-05 (export only), NEST-94 (inventory SQL reads `menu_variant_ingredient` only), NEST-44 (`LIMIT 1000`), NEST-71 (controller 3, query 2) |
| D1 | pass | `design.md` *Slices* ⑥ → built; DEFECT-017 `Fixed by BRIEF-099` |
| D2 | pass | gates with exits (re-run after the UI and review fixes), lock red output, owner approvals incl. the history rewrite, pre-handoff review, brief-check history, Builder's choices, run proof verbatim (1370.000 · 1.0000 · 700.000 ✓), disclosures |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | U2 | U2 · handoff *AC check* AC 5, 10, 11 | Must fix | `.field-kit/proof/AC10-editor-1280-archive-confirm.png` · `AC11-editor-1280-leave-dialog.png` · `AC5-stock-list-1024-no-result.png` | Current: the archive-confirm and leave dialogs were captured mid fade-in — overlay dark, dialog title / buttons barely readable; the no-result shot caught the chips mid-transition (ทั้งหมด dimmed, the ใกล้หมด / หมด chip an empty orange pill). → Updated: retake the three after the UI settles (wait for the dialog heading `toBeVisible()` and its buttons, or take shots with `reducedMotion: "reduce"`), confirm each shows the dialog text / the selected ทั้งหมด chip, update *AC check*. No code change. |
| 2 | U2 | U2 · AC 13 | Suggest | `.field-kit/proof/AC13-menu-recipe-1280-validation.png` | Current: the inline "ใส่มากกว่า 0" under ใหญ่ · Gin sits behind the sticky footer; only the top alert shows. → Updated: scroll that line into view before the shot. |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The POS shell (top bar + rail) overflows at 390 px — every 390 shot is 609 px wide, existing menu editor included. Pre-existing, disclosed (review #3). | shared shell | backlog a shell fix · accept |
| 2 | `risk` | P-12 retry when a new option's saved id is not found by name (`variantId null`): the job is fixed at Save, so "ลองอีกครั้ง" repeats "ไม่พบตัวเลือก" until the user leaves. Only reachable if the API changes the name beyond trim. | `useRecipeSave.ts:50, :68-79` | accept · recompute the id on retry later |
| 3 | `taste` | Denied screen uses the shared "ไม่มีสิทธิ์" copy, not the board's "ไม่มีสิทธิ์จัดการสต็อก" (disclosed). | `RequirePermission.tsx` | — |
| 4 | `taste` | `window as unknown as { __posMock … }` in the new e2e helpers (same pattern as `mocks/browser.ts:9-11`) and `?? ""` for form text fields / a disabled query key — CORE-01 / CORE-02 patterns in test or guarded code, part of the open test-double decision. | `stock-items.spec.ts`, `menu-recipe.spec.ts` helpers · `MenuEditorScreen.tsx:29` | — |
| 5 | `risk` | Flakes under load: `PoliciesScreen.test.tsx` 15 s timeout (CI on `bd6ce98`), two backend e2e cases at load avg 18 — outside the diff, green on re-run. | handoff *Gates* | per-worktree test infra chore · accept |

CI on S (run 48826410380): `lock` success · `checks` running at audit time.

## FIX
1. U2 — retake `AC10-editor-1280-archive-confirm.png`, `AC11-editor-1280-leave-dialog.png`, `AC5-stock-list-1024-no-result.png` after the dialog / chips settle; update the handoff *AC check* lines. (Optional, Suggest #2: retake `AC13-menu-recipe-1280-validation.png` with the inline error in view.)

No gate re-run is needed for screenshots only; record how the shots were taken in the fix round.

## Next
▶️ **Next → kj (Claude Code)** · strongest · high (fix round 1 as the brief)
```
fix BRIEF-099 — audit round 1
```

## Re-audit — 2026-12-11 · `263f99a` (unchanged) · round 2
Auditor: Cowork (separate tool; assigned by brief header)

Scope: finding #1 and Suggest #2. The fix touched only untracked proof screenshots, so S stays `263f99a` and there is no fix diff. Code that passed round 1 is not re-opened.

| Row | Result | Evidence |
|---|---|---|
| U2 (finding #1) | pass | Opened all three retakes (taken with `reducedMotion: "reduce"`, after waiting for the dialog heading / buttons or the no-result text — handoff *Fix round 1*): `AC10-editor-1280-archive-confirm.png` — dialog "ปิดใช้งาน Syrup?", body, ยกเลิก / ปิดใช้งาน readable · `AC11-editor-1280-leave-dialog.png` — "ยังไม่ได้บันทึก", อยู่ต่อ / ออกโดยไม่บันทึก readable · `AC5-stock-list-1024-no-result.png` — search "zz", ทั้งหมด 5 selected, every chip settled, "ไม่พบรายการที่ค้นหา" |
| U2 (Suggest #2) | pass | `AC13-menu-recipe-1280-validation.png` — ใหญ่ · Gin qty `0` with "ใส่มากกว่า 0" in view above the footer |
| D2 | pass | fix round appended: what changed, how the shots were taken, why gates were not re-run (no tracked file changed), *Found, not fixed* none |

Outside the checklist #1–#5 unchanged (owner decisions open).

CI on S (run 48826410380): see `pr-review` — `ci` must be green on H.

**Recommendation: PASS**

### Next
▶️ **Next → kj (Claude Code)** · standard · low — PASS: commit this report unchanged with the handoff (H), push, open the PR.
```
ship BRIEF-099
```
