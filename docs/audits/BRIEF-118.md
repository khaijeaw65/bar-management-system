# Audit — BRIEF-118 QA pass: stock module end to end on a live stack

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 4 · **Audited S** `927583a` · **Lock commit** n/a (`runproof` only) |
| **Flags** | none — no flag checklist applies |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `docs/quality/qa/QA-BRIEF-118-stock.md`: D0–D16, C-01–C-17, X-01, X-02, C-10b, C-12b (38 rows), each with steps · expected + source · actual · result · evidence; summary 33 / 3 / 2 |
| A2 | pass | F-1 (S2), F-2 (S2), F-3 (S3): severity, clean-DB repro (`bar_qa_118_repro`), expected vs actual with sources, evidence, suspected file. Spot-checked against code: F-1 `StockRow.tsx:46` name link `md:truncate` inside a table with no min width — `C02-list-1024` shows rows with no names; F-2 `open-copy.ts:84-85` (status `out` → not openable, BRIEF-102 P-4) vs design L2 / G2 R5; F-3 same line prints "(ปิดขายอัตโนมัติอยู่)" while a claim keeps the menus on sale (`REPRO-F2-staff-1280`) |
| A3 | pass | C-10b (average-cost recompute not observable with the brief's price) and C-12b (200 cap needs 201 claims) BLOCKED with data reasons; nothing un-run marked PASS |
| A4 | pass (note) | diff = report + handoff + `docs/briefs/BRIEF-118-stock-qa-pass.md` (the execute seed step — process, not a tester edit); no `app/**`, `infra/**`, `.github/**`, `docs/features/**` |
| A5 | pass | isolation block in the report and handoff: both QA containers on 55118 / 56118, venue count 1, redis dbsize 25, health db up; the one `flushdb` hit the QA Redis (56118); teardown `docker ps --filter name=bar-qa-118` → empty |
| T1 · T2 | n/a | no `e2e` / `repro` section — no lock |
| P1 · P2 · P3 | pass | protected: the brief (seed commit only); no other protected path |
| F | n/a | no flag |
| U1 · U2 | n/a | no screens built. Spot-checked 8 of the 105 evidence shots: D14-loss-list (฿570.00, "รวม ยังมีของ ไม่ตรง ฿450.00", ต้องตรวจ 1), D12-variance (+270 ml, +฿270.00, Syrup ตรง), D8-pos-1024 (both tiles หมด + ยังมีของ, ยำหมูยอ plain), C16-B-after-claim-live-1280 (tiles back without reload), D16-overrides-after (ตรวจแล้ว · Demo เจ้าของ), C02-list-1024 and REPRO-F1-owner-390 (F-1), REPRO-F2-staff-1280 (F-2 / F-3) — each shows what the report says |
| R1 | n/a | no code |
| D1 · D2 | pass | handoff complete: stack and isolation proof, commands, choices inside §8 bounds (policy edit restored, repro DB in the QA container), questions, disclosures; CI run 48970456764 green per handoff |

## Findings
None on the QA work.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | coordination | F-1 … F-3 → `DEFECT-###` files (Cowork, this audit) | `docs/defects/` | F-2 needs Field's rule choice (BRIEF-102 P-4 vs design L2 / G2 R5) |
| 2 | taste | Observations in the report (C unit picker hidden, adjust Toast "−0 ขวด + 50 ml", loss detail lists only settled claims while BRIEF-106 P-5 maps `open → รอตรวจ`) — no rule broken; worth a look when those screens are next touched | report *Observations* | — |
| 3 | coordination | AC 4 wording did not foresee the brief file arriving with the seed commit — future QA briefs list it in AC 4 | brief §3 | — |

## Next
PASS → `ship BRIEF-118`.
