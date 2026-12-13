# Audit — BRIEF-145 Owner sets ticket sale settings in the event editor (ticketing T⑧)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the builder was Claude Code; assigned by the brief header) · **Date** 2026-12-14 |
| **Brief revision** | 3 · **Audited S** `5bf995a` · **Lock commit** `4f90823` |
| **Flags** | none hard (web only) · UI `screens` (CD-20 rev 6) |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main`): `git diff e33bcbc...5bf995a` (the merge `6f97c85` brought BRIEF-077 docs only — excluded). Screenshots opened from `.claude/worktrees/brief-145-26794d/.field-kit/proof/`.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `events-ticket-settings.spec.ts` "AC 1" · `AC1-editor-ticketed-section.png` |
| A2 | pass | "AC 2–3" ticketed body incl. `earlyBirdUntil '2026-12-15T00:00:00+07:00'` · `sale.test.ts` · run proof step 1 |
| A3 | pass | "AC 2–3" open body has no sale key (true before the build — disclosed; it guards P-7) |
| A4 | pass | "AC 4–5" filled values + started hint · `AC4-editor-on-sale-section.png` |
| A5 | pass | "AC 4–5" refusal inline, dialog open, no Alert / Toast · `AC5-editor-seats-refused-section.png` (mock) and `runproof-2-seats-refused-section.png` (real API 400 + `data`) |
| A6 | pass | "AC 6" each P-2 message ×2, 0 POSTs · `form.test.ts` |
| A7 | pass | "AC 7" · `row.test.ts`, `filter.test.ts` · `AC7-events-list-ticketed.png` |
| A8 | pass (Rev 3) | "AC 8" 1024 and 390, measured on the editor dialog · `AC8-editor-ticketed-1024.png`, `AC8-editor-ticketed-390.png` |
| T1 | pass | every §6 row asserts outcomes (request bodies via the mock spy, field values, inline text counts, sub-lines) |
| T2 | pass | lock `4f90823` = first `test(BRIEF-145): acceptance (red)`; red = missing section / fields / sub-line. Post-lock change to a locked file: `3d7c8a4` AC 8 measures the dialog instead of the document (the shared POS header is 609 px at 390 on every page), trailers `Approved-by: Field (e2e-change)` + `(session)`, *Owner approvals* row 2, brief Rev 3. The P-8 edit to `events-cms.spec.ts` is exactly the six `null` / `6` / `10` keys (lock commit, row 1). No `.only` / `.skip` |
| P1 | pass | protected paths: brief Rev 2 (brief check, Field OK) and Rev 3 (`3d7c8a4`, session trailer — history reworded once on Field's OK to add it, lock SHA kept) · `events-cms.spec.ts` (P-8, lock trailer) · `events-ticket-settings.spec.ts` post-lock (row 2) · `ticketing/design.md`, `events-reservations/design.md` (§9) |
| P2 | pass | screen files ↔ `ui`; no backend or contract change |
| P3 | pass | outside §4: `EditorTextField.tsx` (optional `variant` — inputs vanished on `surface-raised`), `EarlyBirdField.tsx` (split of the P-3 field inside the folder) — both disclosed; `useSaveEvent.ts` listed but unchanged (routing done in `useEventEditor`) |
| F | n/a | no hard flag |
| U1 | pass | CD-20 states for this brief: editor ticketed (cms·4), seats below sold + holds (cms·5), 1024 (cms·17), the ticketed list row (cms·1) — all built; open event hides the section (AC 1) |
| U2 | pass | **AC1 section:** ขายตั๋ว panel, six labelled fields, caps 6 / 10, not-started hint — matches the board's field order and copy. **AC4 section:** 300.00 / 250.00 / `05 / 12 / 2026` with "จบแล้ว" / 80 / 6 / 10, started hint "ขายแล้ว 68 · ถือที่อยู่ 4" — board `editSeats` values. **AC5 section:** จำนวนที่นั่ง 60 in red with "ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)" — board `seatsErr`. **Run proof section:** real API, seats 2 → "ต้องไม่น้อยกว่า 3 (ขายแล้ว 3 + ถือที่อยู่ 0)". **AC7 list:** Vinyl Night vol.3 sub-line "ตั๋ว ฿300.00 · ขายแล้ว 68 / 80" (P-5 two decimals, approved). **AC8 1024:** section in 2 columns inside the 640 px dialog, nothing clipped. **AC8 390:** one column, full-screen editor, nothing clipped (the poster thumbnail shows its alt text — mock image, unrelated to this brief) |
| R1 | pass | FE rules: tokens via Tailwind utilities (`primary` field variant = DS input colour), no raw hex in the diff; contract messages reused, none copied; `capacityError` state as P-4 |
| D1 | pass | `ticketing/design.md` T⑧ built; `events-reservations/design.md` W1 note |
| D2 | pass | gates, run proof with screenshots, Builder's choices in bound, brief-check gaps, history reword disclosed |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| — | | | | | none |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The shared POS header is 609 px wide at 390, so every `/pos` page scrolls sideways on a phone width (found by the builder, not fixed). Staff phones use the Expo app (DR-009), so impact is low. | POS shell header | log a defect (`/new-defect`) · accept |
| 2 | `risk` | Full frontend e2e suite on CI is skipped (`SKIP_E2E`, "TEMP until 2026-12-14"); `events-ticket-settings` + `events-cms` ran locally. | handoff *Gates* | merge after CI runs e2e again · accept |
| 3 | `risk` | Worktree in `.claude/worktrees/brief-145-26794d`, not `.worktrees/BRIEF-145` (AGENTS hard rule 7) — fifth brief in a row. | handoff *Disclosures* | accept · amend the rule for this tool |
| 4 | `taste` | At 1024 the board (cms·17) draws the sale fields in 3 columns; the brief's AC 8 said 2, and the build follows the AC. | `TicketSaleFields.tsx` grid | — |

## Next
▶️ **Next → Claude Code** · model standard · effort low — audit PASS; ship commits this report + the final handoff as H and opens the PR.
```text
ship BRIEF-145
```
