# Audit — BRIEF-138 QA pass: expenses + P&L end to end on a live stack

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the implementer is Claude Code; assigned by the brief header *Auditor Cowork*) · **Date** 2026-12-13 |
| **Brief revision** | 1 · **Audited S** `6f163b2` · **Lock commit** n/a (Sections on: `runproof` only — no e2e) |
| **Flags** | none — no flag checklist applies |
| **Recommendation** | PASS |

Read from the main checkout against `feat/BRIEF-138-expenses-pnl-qa-pass` by ref (local = `origin/…` = `6f163b2`; `git fetch` refused by the VM proxy). The work is the QA report; no app code changed.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `docs/quality/qa/QA-BRIEF-138-expenses-pnl.md`: every §6 row (P0–P12, C-01–C-14) plus X-01 with ID · steps · expected + source · actual · result · evidence; summary 26 PASS · 1 FAIL · 1 SPEC · 0 BLOCKED (28 rows), in the QA-127 shape |
| A2 | pass | *Findings* F-1 (S3) and F-2 (S3, SPEC): severity, clean-DB repro on `bar_qa_138_repro`, expected vs actual, raw API lines and shots, suspected file (`ItemsTable.tsx:10-18`, `ItemsReport.tsx:25`) · `REPRO-items-390.png` opened: the เมนู column is a sliver, rows show only "ไม่มีสูตร" and numbers · `REPRO-items-1280.png` opened: items ฿120.00 with the footer still claiming equality with P&L |
| A3 | pass | no BLOCKED row; nothing unrun is marked PASS |
| A4 | pass | `git diff --stat origin/main...6f163b2`: the report, the handoff, and the brief from the seed commit (as BRIEF-118 / 127) — no `app/**`, `infra/**`, `.github/**` or `docs/features/**` |
| A5 | pass | handoff *Run proof* / report *Isolation proof*: both own containers on 55138 / 56138, `expense_category` 7, Redis `dbsize` 49 after P3, health db up, browser hosts only `:3380` / `:3381` (none to `:3011`), the one `flushdb` on 56138, shared `infra-postgres-1` / `infra-redis-1` up throughout, teardown `docker ps --filter name=bar-qa-138` empty |
| T1 · T2 | n/a | no `e2e` section, no lock (QA run is the run proof) |
| P1 | pass | protected paths in the diff: `docs/briefs/BRIEF-138-…` only (the seed); no other protected file |
| P2 | pass | runtime untouched ↔ `runproof` only (the QA run) |
| P3 | pass | the brief file is the only path outside §4, disclosed (*Files outside the code map*) |
| F | n/a | no flag |
| U1 · U2 | n/a | `UI: none` (tests screens, builds none); the AC 2 shots are opened above |
| R1 | n/a | no code change |
| D1 | n/a | no living doc to update |
| D2 | pass | gates (diff scope), run proof with every stack command and raw output, *Builder's choices* inside the brief's bounds (lines by `order_item.line_no`, Owner for P1–P6, repro DB), questions the brief left open, teardown |

Spot checks against `C02-pnl-month-1280.png` (opened): hero −฿28,230 "-1081.2 % vs พ.ย. 1–13 -฿2,390", cards ฿760 / ฿100 / ฿460 / ฿0, statement ฿300.00 cost group and ฿28,690.00 expenses, buckets 5 / 1 / 1 / 1, loss ฿100.00 — the P11 figures.

## Findings
None on the QA work.

## Outside the checklist (never blocks by itself)
| # | Type | What | Owner decision |
|---|---|---|---|
| 1 | `risk` | **F-1** → `docs/defects/DEFECT-024-pnl-items-390-names-hidden.md` (S3, logged): at 390 the กำไรต่อเมนู table leaves 12 px for the menu name. | fix in a brief · accept |
| 2 | `risk` | **F-2** (SPEC) → `docs/defects/DEFECT-025-pnl-items-footer-vs-charges.md` (S3, logged): the items footer says items sum to P&L revenue, but charges are in revenue and never in items (BRIEF-131 O-2). | reword the footer (recommended) · list charges on the items page |
| 3 | `taste` | O-2 (day hero caption omits สูญหาย), O-3 (one label "ต้นทุนขาย" for card and group), O-4 (two minus glyphs; Δ % on a negative base) — board copy / unspecified; candidates for the same follow-up brief as DEFECT-024 / 025. | — |
| 4 | `taste` | The order response has no `lineNo` (O-6) — the brief's §6 *Ids* line was wrong; future QA briefs name `order_item.line_no`. | — |

## Next
▶️ **Next → Claude Code** · model standard · effort low — PASS; commit this report and the final handoff as H, open the PR
```text
ship BRIEF-138
```
