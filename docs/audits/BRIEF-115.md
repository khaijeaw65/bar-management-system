# Audit — BRIEF-115 The owner sees whether an event night paid off: event report screen (events W8)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-12 — builder was Claude Code (handoff *Implementer*); Cowork wrote the brief (planning) and did not build, fix or pair |
| **Brief revision** | 3 · **Audited S** `d3247d9` · **Lock commit** `02deb52` |
| **Flags** | none hard (web only, on the built E⑧ API) — no flag checklist applies |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `events-report.spec.ts` AC 1 ×4: at 18:00 one รายงาน on rows (Live jazz), `getByLabel(/^รายงาน /)` counts 0 / 2 across chips; at 22:00 Acoustic Thursday has รายงาน + แก้ไข; 390 card button; click → `/report` URL · `row.ts` `canReport` (published + started, any kind) · `row.test.ts` (started private → true, draft / cancelled / before start → false) · `ReportButton.tsx` (`aria-label="รายงาน {title}"`, `ChartColumn`, `as Route`) · `EventsTable.tsx` `w-28` · shots `AC1-events-report-button-1280/-390`, `AC1-events-running-row` |
| A2 | pass | AC 2–3 "header, tiles, weeks and summary": crumb text, `รายงาน · Live jazz — Somchai Trio ศ. 4 ธ.ค.`, tiles ฿38,400.00 / ฿29,100.00 / +32.0 % (+฿9,300.00 up) / ฿6,300.00 (up, no "+" per Rev 3), back → list · `report-view.ts` `reportTitle`, `reportTiles` · `AC2-event-report-ended-1280`; live run on seeded history: ฿33,940.00 · ฿29,712.50 · +14.2 % (+฿4,227.50) · ฿1,227.50 matching the API body (handoff *Run proof*, `live-AC2-event-report`) |
| A3 | pass | same test: header "ฐานเทียบ: ศุกร์ปกติ 4 สัปดาห์ล่าสุด (ไม่มีอีเวนต์)", window, rows oldest first incl. "ศ. 20 พ.ย. — ข้าม (มีอีเวนต์)" "—", summary 4 lines, total without "+" · `weekRows` reverses the API order (`report-view.ts` `weekRows`), `summaryRows` · `AC3-event-report-weeks-1280` |
| A4 | pass | "AC 4: 2 usable weeks": "ฐาน (เฉลี่ย 2 สัปดาห์)", "อาทิตย์ปกติ", accent Alert "ใช้ 2 สัปดาห์ที่มี" + body, six "— ข้าม (ก่อนเริ่มขาย)" rows · `shortBaseline` · `AC4-event-report-two-weeks` |
| A5 | pass | "AC 5: no usable week": ฿38,400.00 filled, "—" and no "฿" in the other three tiles, no "ศุกร์ปกติ" delta, Alert "ยังไม่มีศุกร์ปกติให้เทียบ …", 8 week rows, summary without ฐาน / ส่วนเพิ่มสุทธิ · `AC5-event-report-no-baseline` |
| A6 | pass | "AC 6": clock 22:00, heading `… Acoustic Thursday — Fon & Pete พฤ. 10 ธ.ค.`, warning Alert "ตัวเลขยังไม่สุดท้าย" + "… 2 บิล …", net "−฿1,300.00" down · 0-bill copy in `report-view.test.ts` · `AC6-event-report-not-final` |
| A7 | pass | "AC 7": "−12.4 %", `data-tone="down"` "−฿2,550.00" on both comparison tiles, "ค่านักดนตรี ฿0.00" · U+2212 built by hand (`report-view.ts` `MINUS`) · `AC7-event-report-negative` |
| A8 | pass | AC 8 ×6: draft / cancelled / not_started → "ยังดูรายงานอีเวนต์นี้ไม่ได้" + reason + back, heading "รายงาน", no tiles; 404 → "ไม่พบอีเวนต์" + back; `reportMode "error"` → `LoadError`, retry after null → report; `"delay"` → `aria-busy` skeleton then 4 tiles · `reportRefusal` parses `EventReportUnavailableDataSchema`, `retry: false` (`useEventReport.ts`) · `AC8-*` ×6 |
| A9 | pass | "staff: denied screen, no tiles, no report request" (request spy empty) · `pos-routes.ts` `/pos/reservations` rule · `AC9-event-report-denied` |
| A10 | pass | "390: tiles 2 × 2, weeks above the summary, header back works" · "1024: one row of 4 tiles" (equal `y`) · `AC10-event-report-390`, `-1024` |
| T1 | pass | every §6 row has outcome assertions (exact texts, `data-tone`, counts, URLs, request spy); failure cases present (AC 8 ×6, AC 9) |
| T2 | pass | lock `02deb52` = first `test(BRIEF-115): acceptance (red)` in `git log main..S`; red = 18 / 18 assertion failures (handoff); `git diff 02deb52 S -- app/frontend/e2e` empty; no `.skip` / `.only` / `xit`; *Owner approvals* none needed |
| P1 | pass | protected paths in diff: `docs/features/events-reservations/design.md` — only the three §9 lines (As-is → "screens: W1 (BRIEF-111, 112) and W8 (BRIEF-115) built; W2–W7 not yet", Code map `reservations/**` + "event report `events/[id]/report`", W8 row " · **built — BRIEF-115**") · `docs/briefs/BRIEF-115…` (seed `4e503c9`; Rev 3 brief-check edits sourced to Field's session in the changelog) |
| P2 | pass | web runtime ↔ `runproof` · screens ↔ `ui`; no schema / contract / dependency change |
| P3 | pass | outside the Code map: `EditButton.tsx` (`size-11`, so both icon buttons are 44 px as §4 describes) and `mocks/events.test.ts` (contract check of the new fixtures) — both under handoff *Files outside the code map* with reasons |
| F | n/a | no hard flag |
| U1 | pass | `ui.md` *Event report* row: default cms·11 (A2–3), empty-ish cms·12 few weeks (A4), in progress cms·13 not final (A6), denied cms·14 (A9), 390 cms·15 (A10); action-table *Event report* has no error column — the 409 / 404 / 500 states are P-6 (A8) |
| U2 | pass | opened all 19 shots: rows with the chart icon only on ended / running published events, two buttons on the running row (`AC1`); report header crumb + back, four tiles in board order with green up deltas, weeks oldest first with the skipped row faint, summary card (`AC2/3`, 1280 + 1024); Halloween: accent alert, six ก่อนเริ่มขาย rows, red −12.4 % delta and −฿2,550.00 (`AC4/7`); no-baseline: three "—" tiles, accent alert, two summary lines (`AC5`); warning alert with 2 บิล, red −฿1,300.00 (`AC6`); refusal card with chart icon, reason and back for draft / cancelled / not started, ไม่พบอีเวนต์ (`AC8`); inline load error with ลองอีกครั้ง; skeleton 4 tiles + card; denied lock screen (`AC9`); 390: 2 × 2 tiles, wrapping title (`AC10`); live: real seeded numbers. Matches CD-20 `cms` ·11–15 (`Screen.dc.html` `RP`) with the §8 deviations only |
| R1 | pass | CORE-01: `WEEKDAYS[…]!` indexes 0–6 from `getUTCDay` (not untrusted data) · CORE-02: the mock's unknown-night 500 replaces an invented 0.00 (`2877cba`, CORE-02 fix from the pre-handoff review) · CORE-03 / 04 / 07 · FE-10 token classes (`text-success-fg`, `text-text-danger`, `text-text-muted`) · FE-30 / 31 / 32 (largest component file 34 lines) · FE-08: header and tile are local, nothing imported from other routes' `_components` · FE-03 Suggest (Finding 1) |
| D1 | pass | `design.md` As-is, Code map, W8 row synced per §9; no `INVARIANTS.md` row touched |
| D2 | pass | handoff: gates with exits (and the three earlier load-caused e2e failures in untouched specs disclosed), lock + red proof, pre-handoff review, brief check (Rev 3), Builder's choices inside bounds, run proof with raw API output and screenshot, questions, disclosures. *Work commit* / *CI run* still placeholders — filled at ship |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | FE-03 (one component per file) | Suggest | `[id]/report/_components/ReportTile.tsx` (`Amount`) · `ReportScreen.tsx` (`ReportContent`) | Two components share a file → move `Amount` and `ReportContent` to their own files (already listed as open in the handoff's pre-handoff review) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | An event with no performer fee shows "ค่านักดนตรี ฿0.00" and a "− ค่านักดนตรี −฿0.00" summary line (the API sends "0.00" for a null fee); hiding the line when the fee is 0 would read cleaner | `report-view.ts` `reportTiles` / `summaryRows` | — |
| 2 | `taste` | Brief §7 did not list `seed:staff`, which `seed:demo-history` needs — the brief's gap, reported by the builder | brief §7 | — |
| 3 | `risk` | Run proof on the shared Redis db lost the session twice while other worktrees' backend e2e ran `flushdb` — the known dev-env isolation item (`docs/BACKLOG.md` line 19); the walk passed on a throwaway Redis | — | covered by the existing BACKLOG line |
| 4 | `risk` | Same as BRIEF-111 / 112: the shared `PosTopBar` overflows at 390 (the 390 shot is 609 px wide) | `pos/_components/PosTopBar.tsx` | covered by the BRIEF-112 decision |

## Next
▶️ **Next → Claude Code (host)** · model standard · effort low — audit PASS; ship fills *Work commit* / *CI run* and pushes H for `pr-review`.

```text
ship BRIEF-115
```
