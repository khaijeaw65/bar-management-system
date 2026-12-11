# Audit — BRIEF-106 Owner sees what went missing (ของหาย list + detail), explains a loss and adjusts stock on the POS (stock slice ⑧a)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 4 · **Audited S** `3d8caee` · **Lock commit** `380743e` |
| **Flags** | none hard (owner-accepted oversize: 2 surfaces) — no flag checklist applies |
| **Recommendation** | PASS — on the condition in A11 (CI `checks` green on S) |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `stock-loss-flags.e2e-spec.ts:90` (Jameson true/false · Jim false/true · K1 false/false, other fields `toEqual`); P-10 rows in `stock-loss-adjust` AC 12, `stock-count` AC 16; run proof curl `overThreshold: true, soldBeyond: false` |
| A2 | pass | `stock-loss.spec.ts` AC 2 ×2 · AC3-loss-loaded (tabs, sub-tab ของหาย) · AC2-loss-denied (ไม่มีสิทธิ์) |
| A3 | pass | AC 3 ×2 + `loss-copy.test.ts`; tiles ฿425.00 · 1 รายการ Jameson · 2 (อาจลืมกด 1 · ยังมีของ ไม่ตรง 1) · ≈ ฿60.00; Jameson 1,830 / 2,100 ml · 230 ml · 11% (230 ÷ 2100 = 10.95 → 11) · ฿390.00 + "รวม ยังมีของ ไม่ตรง ฿45.00"; Gin 1,050 / 700 · — · "ขายเกิน 1 ขวด" (P-3) |
| A4 | pass | AC 4 (GET query per chip, 92-day error with no request) · AC4-loss-flagged (ต้องดู 2 pressed, Jameson + Gin) |
| A5 | pass | AC 5 (`?period=month` kept to detail and back) · AC5-detail-month (1–11 ธ.ค.) · AC5-loss-back-month (เดือนนี้ pressed) |
| A6 | pass | AC 6 + `loss-detail.test.ts`; sums 20 + 60 + 150 = 230 ml; ขวดที่ 3 150 ÷ 700 = 21%; oldest row "เปิดครั้งก่อน"; ขวดที่เปิดอยู่ · กำลังใช้; overrides line; card ตัดออกมีเหตุผล (P-5) |
| A7 | pass | AC 7 · AC7-detail-sold-beyond: warning Alert with the P-5 body, "—", no ใส่เหตุผล |
| A8 | pass | AC 8 (body `{qty:"60",reason:"spill"}`, same Idempotency-Key after the network fail) · invalid shot "แก้ 2 จุด", "กรุณาใส่หมายเหตุ" · done shot: Toast, ขวดที่ 3 90 ml · 13%, header 170 ml (8%) · ฿300.00 (390 − 60 × 1.5) · run proof 250 → 200 |
| A9 | pass | AC 9 (×3 with one clientKey, 409 form line) · AC9-adjust-form effect "1 ขวด + 420 ml → 0 ขวด + 420 ml · −≈฿1,050.00 · บันทึกเป็น ปรับยอด" · refused shot "รายการนี้ปิดใช้งานแล้ว" above the buttons · run proof on-hand 700.000 |
| A10 | pass | AC 10 ×2 · AC10-loss-1024 (names truncate) · AC10-loss-390 (cards, "รายการ" / "นับ / ของหาย") · AC10-detail-390 (container cards, ปรับยอด in header) · AC10-drawer-390 (full-width sheet) — see Outside #1 |
| A11 | pass · conditional | Local: contracts, backend unit, openapi, web unit (436), web e2e (108), mobile green; backend e2e red locally only in files this branch does not touch, each green alone, under shared Redis with BRIEF-104/105 (handoff *Gates*); the 3 touched files green in every run. The full backend e2e is CI's "Backend e2e when affected" on S — **not visible to the auditor** (GitHub API rate-limited from this host). `pr-review` must see `ci` green on H before merge; red there = this row fails |
| T1 · T2 | pass | Lock `380743e` = the only `test(BRIEF-106): acceptance (red)` in `main..S`, trailer `Approved-by: Field (e2e-change)`; red proof in handoff (CI run 48876975127, assertion failures, setup 2xx). P-10 = exactly the 6 lines at `:129`, `:142`, `:538`. `git diff 380743e S` on the 4 locked files: empty. No `.skip` / `.only` |
| P1 · P2 · P3 | pass | Protected paths in the diff: `docs/api/openapi.json` (§9 unlock), locked e2e (P-10 trailer), `docs/briefs/BRIEF-106` (seed only), `docs/features/stock/design.md` (code map: ⑧ status only — diff is that one cell). Outside the code map: `lib/utils/business-date.test.ts`, disclosed with reason |
| F | n/a | no hard flag |
| U1 · U2 | pass | U1: Loss / Detail / Adjust-explain state rows — loaded, loading, empty, error + retry, filter ต้องดู, 404, sold beyond, client + server errors, network fail — implemented and covered by AC 3–9. U2: all 24 shots opened (19 AC + 5 run proof); each shows its AC's result and follows CD-17 `loss`, `detail`, `adjust`, `phone · 390`. Notes in Outside #1, #2, #5 |
| R1 | pass | CORE-01: no `as any` / `@ts-ignore` in app code; `window as unknown as` only in the e2e helpers (Outside #3). CORE-02: unreadable API decimals throw (`lib/stock/loss.ts` `scaledQty`, `cost`); missing cost → 0 is P-3 ("cost 0"). FE-30…32 limits stated in *Builder's choices*. FE-27 (Suggest): drawers use a `useState` draft + tested `check*` rules — disclosed |
| D1 · D2 | pass | design.md ⑧ status; openapi regenerated; no migration / env. Handoff complete: gates with exits, owner approvals row, pre-handoff review, brief check (Rev 4 gaps closed with Field), Builder's choices in bounds, questions, run proof with curls + 5 live shots, disclosures (callers of the moved date helpers re-tested) |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | risk | At 390 the tile values cut off: "฿425…", "≈ ฿6…", "1 ราย…". The POS shell keeps its left rail at 390 (the board's phone has a top bar with a menu button and full width), so the 2-column tiles get ~170 px. Same cause as the known 390 shell overflow backlog | `loss/_components/LossTiles.tsx:9` (`truncate`) | fix now (tile value wraps / smaller type) · accept until the shell backlog |
| 2 | risk | AC3-loss-loading shows the route's Suspense fallback — skeleton only, no tabs / sub-tab / chips; the board's loss·2 keeps them. On a first load the tabs pop in after the skeleton | `loss/page.tsx:9` | fix now (fallback renders `StockTabs` + `LossSubTabs` above `LossSkeleton`) · accept |
| 3 | risk | `window as unknown as { __posMock … }` in the e2e helpers — the open CORE-01 test-double decision (same as BRIEF-099 / 102) | `e2e/stock-loss.spec.ts` helpers | decide the CORE-01 exception once for all specs |
| 4 | taste | `as Route` on the two href helpers (precedent `TableGrid.tsx:33`) | `loss/_lib/loss-period.ts:45,49` | — |
| 5 | taste | Shots: Next dev indicator bottom-left ("Rendering…" in AC5 / AC10-detail-390); AC8-explain-pending and AC9-adjust-refused keep the previous step's error Toast (disclosed) | `.field-kit/proof/` | — |
| 6 | taste | Drawer has focus on open / return on close but no Tab trap (disclosed) | `loss/_components/LossDrawer.tsx` | — |
| 7 | coordination | `docs/api/openapi.json` also changes in BRIEF-104 — whichever merges second re-exports (brief *Depends on*) | `docs/api/openapi.json` | — |

## Next
PASS → `ship BRIEF-106`. Before `approve merge BRIEF-106`, `pr-review` must show `ci` green on H (A11).
