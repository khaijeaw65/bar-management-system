# Audit — BRIEF-139 QA pass: events + bookings end to end on a live stack

| | |
|---|---|
| **Auditor** | Cowork (Claude app — separate tool from the builder's Claude Code; assigned by the brief header) · **Date** 2026-12-13 |
| **Brief revision** | 2a · **Audited S** `42cfa01` · **Lock commit** n/a (`runproof` only, no `e2e` section) |
| **Flags** | none |
| **Recommendation** | **PASS** |

Read from the main checkout (on `main`) by ref: `git diff origin/main...42cfa01`, `git show 42cfa01:<path>`; screenshots by path in `.worktrees/BRIEF-139/.field-kit/proof/qa/shots/` (the run's worktree; the branch moved to `.claude/worktrees/brief-139-ce0458` for the report commits — disclosed). This report sits in the worktree that has the branch checked out.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `docs/quality/qa/QA-BRIEF-139-events.md`: every §6 row P0–P14, C-01–C-16 (C-15 split a / b) plus X-01, each with ID · steps · expected + source · actual · result · evidence; summary 31 PASS · 1 FAIL · 1 SPEC · 0 BLOCKED; QA-127 shape |
| A2 | pass | *Findings* F-1: severity S3, clean-DB repro (`bar_qa_139_repro`), expected vs actual, evidence (two shots), suspected area — confirmed against the code: `catalog.ts:29-31` returns every category while `visibleItems` (`:20-27`) drops `charge` items; `MenuPanel.tsx:40` builds the tabs from it |
| A3 | pass | 0 BLOCKED; nothing not run is marked PASS (C-05's badge seen at 20:56:19, shot `C05-soon-badge-2.png`) |
| A4 | pass (note) | `git diff --stat origin/main...42cfa01` = the report, the handoff, and the brief from the execute seed commit (same as BRIEF-118 / 127 / 138); no `app/**`, `infra/**`, `.github/**`, `docs/features/**` |
| A5 | pass | handoff *Run proof* + report *Isolation proof*: own containers on 55139 / 56139, API `lsof` connections only to those, `public:post:ip:198.51.100.10` key in the QA Redis, browser log 104 × `:3390` / 1,048 × `:3391` and none to `:3010 / :3011 / :3380 / :3381`, shared `infra-postgres-1` / `infra-redis-1` still up, `docker ps --filter name=bar-qa-139` empty after teardown |
| T1 · T2 | n/a | no `e2e` / `repro` section, no lock (execute §3) |
| P1 · P2 · P3 | pass | protected paths in the diff: the brief (execute seed) only; triage (docs-only QA chore) matches; the brief file outside the code map is disclosed |
| F | n/a | no flag |
| U1 | n/a | UI none (tests existing screens) |
| U2 | pass | screenshots opened: `REPRO-F1-charge-tab.png` (tab ค่าบริการ selected, "ไม่พบเมนูที่ค้นหา · ลองค้นหาด้วยคำอื่น หรือล้างตัวกรอง", empty search box), `C16-report-1280.png` (฿880.00, both alerts with "3 บิล" and "ยังไม่มีอาทิตย์ปกติให้เทียบ", three "—" tiles, 8 rows "ข้าม (ก่อนเริ่มขาย)", สรุป ฿880.00 / −฿1,500.00, no net row), `C11-forfeited.png` (Toast "ริบค่าเหมาร้านแล้ว · คุณบี ฿5,000.00", no รอคืน / ริบ chip), `C05-soon-badge-2.png` (คุณซี "อีก 5 นาที", top bar "การจอง 1"), `P12-checkout-T1-filled.png`, `P11-guest-pay-qr.png` — each shows what its row says |
| R1 | n/a | no code changed |
| D1 | n/a | no living doc changes in scope (brief §4) |
| D2 | pass | handoff complete: stack commands and anchors (S 20:00, Q 21:00, P 21:00), isolation outputs, commands and scripts, teardown, Builder's choices inside §4 / §6 / §8 bounds (extra deposit tables T5 / T6 in phase 2 after phase-1 numbers were recorded; `NEXT_PUBLIC_SCAN_BASE_URL` to keep guest links on this run), questions, disclosures |

## Findings
none against the work. (F-1 is a finding of the QA run about the app — logged as `DEFECT-026`, below.)

## Defects logged from *Findings*
| QA finding | Defect | Severity | File |
|---|---|---|---|
| F-1 (X-01) | DEFECT-026 — the staff order screen shows a "ค่าบริการ" tab that can never list anything | Low (S3) | `docs/defects/DEFECT-026-order-screen-empty-charge-tab.md` (main checkout, uncommitted) |
| O-5 | DEFECT-027 — the guest bill says "สั่งโดย ลูกค้า" on lines the staff entered (Field, in session: "log as defect") | Low (S3) | `docs/defects/DEFECT-027-guest-bill-staff-order-says-guest.md` (main checkout, uncommitted) |
| S-1 (C-15b) | none — the brief's JSON path was wrong (`data.revenue` → `data.current.revenue`); the value matched | — | — |

## Outside the checklist
| # | Kind | Note |
|---|---|---|
| 1 | risk | **O-5:** the guest bill labels the staff-placed ค่าเปิดขวด "สั่งโดย ลูกค้า". **Decided (Field, in session): log as a defect → DEFECT-027.** |
| 2 | risk | **O-1:** the first save of หน้าเว็บร้าน stores every day `closed: true` (BRIEF-112 P-7, by design), so the public venue data says the bar is closed all week until the owner switches days on. Matters for the demo and once W2 ships. **Decided (Field, in session): leave as is** — the advisor is expected to comment on it. |
| 3 | risk | **O-7:** the editor promises the performer fee counts as an expense, but expenses-pnl F③ (performer fee, forfeited fee as other income) is not built, so the P&L shows neither. Known gap; the editor copy runs ahead of the P&L. |
| 4 | taste | O-6 units vs lines (floor tile "3 รายการ" vs checkout "รายการ 2"); O-10 a Toast covers the top-bar controls at 1280; O-2 two venue names (`venue` vs `venue_profile`). |
| 5 | risk | **Process (planner):** S-1 and the handoff's *Questions* came from the brief: the P&L path, a checkout-copy check (BRIEF-137 AC 4 / 6 / 10) scheduled after both deposit tables were already paid, and curl cookies expiring after ~15 min. Lesson candidates for the next QA brief: schedule screen checks that need an open table before the dataset settles it; re-login per phase; read nested response paths from the contract. |

## Recommendation
**PASS.** 33 rows with evidence, every phase-1 number matched (bills 320 / 440 / 120, refund 80, change 60, report 880 with 8 skipped weeks and 3 open bills, payments today and P&L 880, each deposit applied once — I-2 holds on a real stack), isolation proven both ways, one S3 defect found and reproduced on a clean database.
