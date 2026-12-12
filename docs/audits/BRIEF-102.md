# Audit — BRIEF-102 Bar staff open a new container on the POS (1 tap + 5 s undo); stock readable without cost for bar staff (stock slice ⑦ + DR-048 A1)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`) · **Date** 2026-12-12 — Cowork planned the brief (Rev 1–3); it did not build or fix code; implementer is Claude Code |
| **Brief revision** | 3 · **Audited S** `f9bafcb` · **Lock commit** `3935b3b` |
| **Flags** | auth (hard) → SEC-1 … SEC-6 · owner-accepted oversize (backend A1 + web ⑦) |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `stock-bar-read.e2e-spec.ts` AC 1 · `stock-items.controller.ts` `toListItem` drops the **key** when `showCost` is false · run proof curl staff `hasCost false`, owner `averageCost "1.0000"` |
| A2 | pass | AC 2 (`missing` = both codes) · `permissions.guard.ts` any-of branch |
| A3 | pass | AC 3 · writes keep `@RequirePermissions('inventory:manage')`; `toResponse` for POST / PATCH / archive unchanged (cost kept) |
| A4 | pass | AC 4 (never · 100 · void 50 · K2 0 · undo 50 · C null · no container null) · `SINCE_OPEN_SQL` (`DISTINCT ON … opened_at DESC, id DESC`, `GREATEST(0, …)`, `created_at > opened_at`, C / no-container excluded, `LIMIT`) · run proof `60.000` |
| A5 | pass | `route-permissions.e2e-spec.ts` probe · `route-coverage.ts` counts any-of only with ≥ 1 code |
| A6 | pass | `permissions.guard.spec.ts` 5 cases (one held · none enforcing · none not enforcing + "needs any of" warn · both on a handler · class + handler) |
| A7 | pass | `stock-open.spec.ts` AC-7 + P-10 specs · shots: staff rail โต๊ะ · ออเดอร์ · ชำระเงิน · เมนู · สต็อก; bar layout (search, eye hint, ชื่อ · คงเหลือ · ภาชนะที่เปิดอยู่), Jameson "ขายไป 510 / 700 ml" + bar + เปิดของใหม่; no chips / add / links · `/pos/stock/new` "ไม่มีสิทธิ์" |
| A8 | pass | AC-8 · `open-copy.test.ts` · shot: Gin "หมด — รอรับของ (ปิดขายอัตโนมัติอยู่)", Syrup / ปีกไก่ "—" + "ไม่มีภาชนะ", มะนาว "ไม่นับสต็อก" + "ไม่มีภาชนะ", Jameson "ยังไม่เคยเปิด" + button |
| A9 | pass | AC-9 (one POST, uuid key) · shot: "เปิด Jameson ขวดใหม่แล้ว" + เลิกทำ, highlighted row "ขวดใหม่ · ขายไป 0 / 700 ml" |
| A10 | pass | AC-10 ×3 · shots: normal "…หาย 70 ml (10%) อยู่ในเกณฑ์" · over warning "หาย 27%" · beyond "Jameson ขายเกิน 1 ขวด", "ขายไป 1,050 ml …" (thousands separator) |
| A11 | pass | AC-11 ×3 · `useContainerOpen.ts:53-62` (any undo error → one toast, refetch) · shots: info "เลิกเปิด Jameson ขวดใหม่แล้ว · กลับไปนับขวดเดิม", row back to 510 / 700 · "เลิกทำไม่ได้แล้ว · ถ้าเปิดผิด แจ้งผู้จัดการ" |
| A12 | pass | AC-12 ×3 · `useContainerOpen.ts:79-109` (retry reuses the tap's key; refusal = 4xx `ApiError` → server message, no action; in-flight set per item) · shots: "ลองอีกครั้ง" · "รายการนี้ปิดใช้งานแล้ว" with no action |
| A13 | pass | AC-13 · shots: manager list with chips, เพิ่มรายการ, column ภาชนะที่เปิดอยู่ (bar + button), status / auto-86 columns kept; manager opened-toast |
| A14 | pass | handoff *Gates*: contracts 262 · backend 632 · backend e2e 511 · web 409 · web e2e 96 · openapi · mobile — all exit 0 |
| T1 | pass | every §6 row has outcome assertions (keys absent / present, numbers, log bodies, visible texts) |
| T2 | pass | lock `3935b3b` = first `test(BRIEF-102): acceptance (red)`; red on assertions (staff 403, `missing` shape, absent `sinceOpen`, missing elements); `git diff 3935b3b f9bafcb` on the locked files is empty; old-spec edits in the lock = P-10 exactly; no `.skip` / `.only` |
| P1 | pass | protected in `main...S`: `docs/api/openapi.json` (§9) · P-10 locked specs (lock commit `Approved-by: Field (e2e-change)`, *Owner approvals* row) · brief (seed only) · `design.md` ⑦ status only |
| P2 | pass | runtime ↔ runproof · contract ↔ guard · screens ↔ ui |
| P3 | pass | outside §4, disclosed: menu editor type-only renames (`EditorColumns`, `MenuEditor`, `RecipePicker`, `useRecipeDraft`, `_lib/recipe.ts`), `PoliciesScreen.test.tsx` (counts follow `ROLE_CODES.staff`), `container-open.service.spec.ts` (fake gets the port method), `StockToolbar.tsx` (search split) |
| F: SEC-1 | pass | every touched route checked server-side: any-of on the list only, writes / loss unchanged (AC 3); empty any-of impossible (`first` parameter) and not counted as guarded; both decorators fail closed (AC 6) |
| F: SEC-2 | pass | no client id trusted: the list takes none; undo stays opener-scoped server-side (BRIEF-094), web treats its 403 as refused (AC 11) |
| F: SEC-3 | pass | no token change; the cost decision uses the guard's resolver + cache (`StockItemService.canSeeCost`), bumped on IAM writes; web list key carries the cost bit (`useStockItems.ts:14`) |
| F: SEC-4 | pass | cost dropped only on the list path, by key; every other cost read stays `inventory:manage` / `purchasing:manage`; recipe read, `blockedBy`, open result and `stock.low` carry no cost |
| F: SEC-5 | pass | 403 body and warn log carry codes and the staff id only (as before) |
| F: SEC-6 | pass | no socket or CORS change |
| U1 | pass | `open · POS` ·1–6 and G3 built; §8 deviations kept (no tabs, row updates after the response, undone body without numbers) |
| U2 | pass | 13 AC shots + 4 run-proof shots opened; each shows its result (see A rows) and matches the board layout; taken with `reducedMotion` (no mid-fade shots) |
| R1 | pass | CORE-02 fixed in review (`a3d289e`); FE-20/21 (wrappers + Zod), FE-23, FE-30…32 (files ≤ 125 lines, JSX ≤ 40, ≤ 2 `useState`); NEST-44 (`LIMIT`), NEST-71 (`StockItemService` 5 incl. `Clock`), guard-only checks (no inline permission logic) |
| D1 | pass | `design.md` ⑦ status → built (text still says "adjust" — Outside #2) |
| D2 | pass | gates with exits, lock red output, owner approvals, pre-handoff review with open Suggests explained, brief-check notes, Builder's choices, run proof verbatim, *Questions*, disclosures, merge note |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | CI run 48865705499 on S failed at **"Initialize containers"** (job `checks` never reached checkout — a runner / Docker service start problem, not this code); `ci` is therefore red on S. `pr-review` needs `ci` green on H. | CI | re-run the workflow (or push H) and confirm green before `approve merge` |
| 2 | `risk` | `design.md` *Slices* ⑦ reads "open on POS + undo, adjust · built — BRIEF-102", but adjust moved to ⑧ (brief §2). Cowork's docs-branch follow-up (brief §10) fixes ⑦ / ⑧ text and folds DR-048 A1 + `sinceOpen` into design P2. | `docs/features/stock/design.md:183` | Cowork follow-up (planned) |
| 3 | `taste` | `MenuEditorScreen.tsx:35` keeps key `["inventory","items"]` (enabled only with `inventory:manage`, so always with cost) — a second cache entry, no leak (builder's note). | `MenuEditorScreen.tsx:35` | — |
| 4 | `taste` | `window as unknown as { __posMock … }` in the new Playwright helpers (same pattern as BRIEF-099) — part of the open test-double decision. | `stock-open.spec.ts` helpers | — |
| 5 | `taste` | AC 7 asserts the rail on `/pos/tables` (there is no `/pos` page) — disclosed; same rail on every POS page. | handoff *Questions* | — |

CI on S: see Outside #1.

## Next
▶️ **Next → kj (Claude Code)** · standard · low — PASS: commit this report unchanged with the handoff (H), push, open the PR (CI must re-run green — Outside #1).
```
ship BRIEF-102
```
