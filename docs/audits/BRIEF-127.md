# Audit — BRIEF-127 QA pass: purchasing module end to end on a live stack

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 3 · **Audited S** `e09ce90` · **Lock commit** n/a (no `e2e` / `repro` section) |
| **Flags** | none |
| **Recommendation** | PASS |

Read by ref from the main checkout on `main`; handoff, report, `p7-message.txt`, `isolation.txt` and the F-2 screenshots from the worktree.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `docs/quality/qa/QA-BRIEF-127-purchasing.md`: 36 rows (P0–P15, C-01–C-17 with C-04 / C-07 split, X-01), each with steps · expected + source · actual (raw API lines) · result · evidence; summary 32 PASS / 2 FAIL / 2 BLOCKED; same shape as QA-118 |
| A2 | pass | F-1 and F-2 each carry severity, clean-DB repro (`bar_qa_127_repro`), expected vs actual, evidence, suspected file. Checked F-1 raw message (`p7-message.txt`: "สวัสดีครับ คุณคุณเอ็ม") and F-2 shot (`C13-reorder-390.png`, 610 × 844 image, header spills past the phone) |
| A3 | pass | C-04b (no `navigator.share` in headless Chromium) and C-07a (bucket CORS preflight 403, `s3-cors-preflight.txt`) are BLOCKED with reasons, not PASS |
| A4 | pass | `git diff --stat origin/main...S`: the brief (seed commit, as BRIEF-118), `docs/quality/qa/QA-BRIEF-127-purchasing.md`, `docs/handoffs/BRIEF-127.md` only |
| A5 | pass | `isolation.txt`: both own containers on 55127 / 56127, venue 1, redis dbsize 27, health db up; one `flushdb` on 56127 only; teardown `docker ps --filter name=bar-qa-127` empty; S3: one presigned `tmp/` key, no object written (recorded) |
| T1 · T2 | n/a | no test files; no lock (runproof only) |
| P1 · P2 · P3 | pass | no protected or app path; docs-only diff matches `runproof` |
| F | n/a | no flag |
| U1 · U2 | n/a | UI none (tests screens, builds none) |
| R1 | n/a | no code |
| D1 | pass | no living doc to update |
| D2 | pass | stack commands, isolation outputs, run commands and scripts, Builder's choices inside §8 (API-created phase-2 data, second `psql` restock insert, a manual 86 on สิงห์ดราฟต์, a plain 390 viewport for P9, P14 midpoint replayed on the repro DB), questions answered |

Every phase-1 expected number matched (P0–P15, C-17: Gin 9,100, Jim Beam 4,200, Soda 24; averages 1.0264 / 1.1429 / 10.3333 / 10.5238 / 10.0000). The BRIEF-110 audit's open risk is closed: after บันทึกรับของ the page lands on รับของ / ใบเสร็จ with the row highlighted (P8).

## Findings
None (the QA report meets its ACs; its own findings are below).

## Outside the checklist — the QA findings, logged
| # | Type | What | Where | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | F-1 → **DEFECT-022**: PO message "สวัสดีครับ คุณคุณเอ็ม" when the contact already has "คุณ" (spec conflict BRIEF-091 vs board) | `po-message.ts` | fix (option A recommended) · accept |
| 2 | `risk` | F-2 → **DEFECT-023**: POS top bar 522 px makes every page 610 px at 390; the phone screens zoom out or scroll | `PosTopBar.tsx`, `ThemeToggle.tsx` | fix (option A recommended) · accept (desktop-first POS) |
| 3 | `taste` | O-1 supplier list in code-point order vs reorder / PO numbering in Thai `localeCompare` order — two screens disagree | `supplier.sql.ts` order, `reorder.service.ts` | — (each follows its brief) |
| 4 | `taste` | O-2 history shows a receipt cancel as "รับของ −12 ชิ้น" (only the sign differs) | BRIEF-108 P-9 labels | — |
| 5 | `taste` | O-3 empty supplier name → API `message` is an array; UI fine | global Zod mapping | — |
| 6 | `risk` | env: the dev bucket `bar-app-dev` CORS refuses `http://localhost:3010` / `3270`, so photo upload cannot work on local dev at all | S3 bucket CORS (infra) | allow the local dev origins in the bucket CORS, then re-run C-07a |

## Next
PASS. DEFECT-022 and DEFECT-023 are written in the main checkout (uncommitted; they reach `main` through the docs-branch line or a fix brief's seed).

▶️ **Next → Claude Code** · standard · low
```text
ship BRIEF-127
```
