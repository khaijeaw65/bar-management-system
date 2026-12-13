# Handoff — BRIEF-145 Owner sets ticket sale settings in the event editor (ticketing T⑧)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-14 |
| **Branch** | `feat/BRIEF-145-ticketing-editor-sale-section` (worktree `.claude/worktrees/brief-145-26794d`, see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `5bf995a` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49142611703 (green; e2e skipped by `SKIP_E2E`, see *Gates*)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Frontend lint | `pnpm --filter @bar/frontend lint` | 0 | clean |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Frontend unit | `pnpm --filter @bar/frontend test` | 0 | 143 files, 768 passed |
| e2e (brief §5) | `pnpm --filter @bar/frontend test:e2e e2e/events-ticket-settings.spec.ts e2e/events-cms.spec.ts` | 0 | 33 passed |
| e2e, widened (CI skips e2e) | `… test:e2e` + `events-ticket-settings`, `events-cms`, `events-categories`, `events-report`, `bookings`, `checkout-deposit` (every web spec that loads the events mock) | 1, then 0 | 94 passed, 1 failed: `events-report.spec.ts:95` "18:00: click opens the report" (URL stayed on the list). Re-run of that file alone: 18 passed. The failure was the first navigation to the report route on a cold dev server at load average 11–12; this diff does not touch the report button, its row (Live jazz) or the route. |

All through `scripts/field-kit/run.sh` (logs `.field-kit/logs/`, e.g. `unit.log`, `e2e-gate.log`, `e2e-wide.log`, `e2e-report.log`). No `--no-verify`.

**CI does not run e2e right now.** The repo variable `SKIP_E2E` (`ci.yml:80-84`, "TEMP until 2026-12-14") skips both backend and frontend e2e, so brief §5's "CI: the full suite" is not met for e2e. That is why the widened row above ran locally. The lock commit's CI run proves the skip: it went green while its specs were red.

## Acceptance lock
Lock commit `4f90823` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49139673232 (green, e2e skipped). Red evidence is the local run before the lock (`.field-kit/logs/e2e-red.log`, untracked):
```text
9 failed · 24 passed
events-cms AC 9 … toEqual: Expected - 6 (the six sale keys P-8 adds), Received + 0
AC 1 … getByRole('region', { name: 'ขายตั๋ว' }) — element(s) not found
AC 2, AC 5, AC 6 … waiting for getByRole('textbox', { name: 'ราคา' / 'จำนวนที่นั่ง' }) — timeout
AC 4 … toHaveValue("300.00") — element(s) not found
AC 7 … Expected substring "ตั๋ว ฿300.00 · ขายแล้ว 68 / 80", Received "ส. 12 ธ.ค. 20:00Vinyl Night vol.3DJขายตั๋วเผยแพร่แล้ว"
AC 8 ×2 … region 'ขายตั๋ว' — element(s) not found
```
Every case failed on the missing section, fields or sub-line, not on an import or the test itself. **Already true:** AC 3 (an open event sends none of the six sale keys). Today's form sends no sale key at all, so the case passed before the build. It stays as the guard that P-7 never sends them for `open`.

One locked-file change after the lock, with the owner's OK: `3d7c8a4` (see *Owner approvals*).

Names used (never guessed):
- Mock read-back `window.__posMock.events.writes()`, dialog / radio / segment locators, `visit` with `page.clock.setFixedTime` → `app/frontend/e2e/events-cms.spec.ts:36-65, 83, 112-120`; seed ids `e1000000-…-00000000000<n>` → `app/frontend/src/mocks/events.ts:17`.
- Field labels ราคา · ราคา early bird · early bird ถึง · จำนวนที่นั่ง · สูงสุดต่อครั้ง · สูงสุดต่อเบอร์ and section title ขายตั๋ว → brief AC 1 / P-1, `docs/features/events-reservations/design-source/CD-20/project/Screen.dc.html` ขายตั๋ว markup. The region role comes from `<section aria-label="ขายตั๋ว">` in the new `TicketSaleFields.tsx`, the screen this brief builds.
- Hint texts → `Screen.dc.html:142` (`tkHint`); seats message → `Screen.dc.html:141` (`seatsErr`) and BRIEF-140 P-4.
- Client messages → `app/packages/contracts/src/schemas/events.ts:7` (money), `:10` (caps), `:12` (capacity); the early-bird pair → `app/backend/src/modules/events/application/event-sale-fields.ts:66`.
- Body keys `ticketPrice`, `earlyBirdPrice`, `earlyBirdUntil`, `capacity`, `maxPerOrder`, `maxPerPhone` → `events.ts:69-74`; read fields `ticketsSold`, `ticketsHeld` → `events.ts:104-105`; refusal `data` → `CapacityBelowSoldDataSchema` `events.ts:111-116`.

## Owner approvals
| Commit | Trailer | What Field approved, in session, 2026-12-14 |
|---|---|---|
| `4f90823` | `Approved-by: Field (e2e-change)` | P-8: the locked `events-cms.spec.ts:468-478` PATCH body gains the six sale keys (pre-decided in the brief at Ready). |
| `3d7c8a4` | `Approved-by: Field (e2e-change)` + `Approved-by: Field (session)` | AC 8 measures the editor dialog (`scrollWidth <= clientWidth`), not the document. The shared POS header is 609 px wide at 390 on every /pos page, with or without this brief, so the document check could not pass (FE-52). Brief Rev 3 records it. |

## Pre-handoff review
subagent · Sonnet (standard tier; builder is Opus) · reviews.md §5 CODE-1…4 on `git diff origin/main...HEAD` · 1 Must · 12 Suggest. **Must #8 fixed:** the locked spec's AC 1 page shot is cut off below the price row. Section shots for AC 1, AC 4 (Suggest #9) and AC 5 with the mock's 72 text (Suggest #10) were taken from the mocked app by a throwaway spec, not committed, so the lock is untouched; they are cited in *AC check*. Suggest #5 (FE-32: `useEventEditor` now has 4 `useState`) is left as is: it is a hook, not a component, and P-4 prescribes `capacityError` as its own state beside `attempt`. Suggest #12: this section filled. The other Suggests confirm the lock, the code map, P-2…P-7, the FE rules and bans, outcome-asserting tests, and that CODE-4 is N/A (no migrations); no action. · 2026-12-14

## Brief check
pass · 2026-12-14 (execute §1b): `check-brief.sh` passed; every AC has a §6 row; every build step names its files; every Read list section exists. **Gaps 3, closed in session (Rev 2, Field's OK 2026-12-14):** (1) §6 row 4 said "5 ธ.ค. 2569" against AC 4 / P-3's en-GB segments; (2) P-2 did not place the early-bird pair message, and under both fields it would show 3× and break AC 6's count of 2, so it now sits under the empty one of the pair; (3) `filter.test.ts:61` expected Vinyl Night vol.3's sub-line to be "", which P-6's fixture changes, and the file was not in §4. Not a gap: AC 8 says 2 columns at 1024 while the board draws 3; the AC's numbers were followed. Rev 3 (after the lock) is the e2e change above.

Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49137803933 (`e33bcbc`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component split | `TicketSaleFields.tsx` (the section) + `EarlyBirdField.tsx` (the P-3 date field, same markup as `WhenFields`), both in `_components/editor/` | Inside `events/**`, no shared component outside it; keeps each file under FE-30 / FE-31 |
| Field colour inside the section | `EditorTextField` gains an optional `variant` (default `secondary`); the section's fields and date group use `primary` | The section is `surface-raised` (board); HeroUI `secondary` inputs are also `surface-raised` and vanished. `primary` = `--field-background` = `surface-input`, the DS Input colour (`ds/_ds_bundle.js` Input background) |
| Columns | `grid sm:grid-cols-2` | AC 8: 2 columns at 1024 (dialog 640 px), 1 at 390 |
| Section markup | `<section aria-label="ขายตั๋ว">` + `<h3 class="text-subhead">` | The board's `<b>` title with `--text-subhead`; the label gives tests and screen readers one region |
| Non-whole counts | text that is not digits becomes `0` before the schema check | Every count schema refuses 0 with its own message (P-2), so no message is copied into the web code |
| "จบแล้ว" source | the draft's own date (`earlyBirdUntilOf(draft.earlyUntil) <= now`) | P-3 reads `earlyBirdUntil`; the draft's value is what will be saved and follows a new pick at once |
| Unit tests | `sale.test.ts` new; `form.test.ts`, `row.test.ts`, `mocks/events.test.ts` extended beside their files | Bound: `*.test.ts` beside the file |

## Questions the brief did not answer
- Which early-bird date "จบแล้ว" follows when the owner changes the date: answered by using the draft (above).
- None that changed behaviour beyond the brief check gaps.

## Read beyond the Read list
- Editor code the brief extends: `KindField.tsx`, `WhenFields.tsx`, `EditorTextField.tsx`, `EditorAlert.tsx`, `EventEditor.tsx`, `EventsBoard.tsx` (phone list is cards, not the table), `useNow.ts`, `_lib/when.ts`, `_lib/failure.ts`, `lib/api/errors.ts` + `client.ts:143-163` (`ApiError.data` = the envelope `data`).
- `globals.css:183-210` (HeroUI variable mapping) and the HeroUI `input--secondary` / `date-input-group--secondary` CSS: why the inputs vanished on `surface-raised`.
- `app/backend/src/modules/events/application/event-sale-fields.ts:55-66`: the pair message and the `open` nulling the mock copies (P-6).
- BRIEF-143 handoff + §7 and BRIEF-111 §7: the run proof pattern.
- `docs/rules/bans.md`, `docs/rules/reviews.md` §2 / §5.

## Run proof
Script `/private/tmp/claude-501/s/256628220747/scratchpad/proof/runproof.sh` + `proof.mjs` (Playwright Chromium against the real build), output `.field-kit/proof/runproof.txt` (untracked), run on `b7fef5d` (then `2d6956a`; same tree, see *Disclosures*). Throwaway database `bar_proof_145` on the shared `infra-postgres-1` and a throwaway `redis145` (port 6445), both removed at the end. The shared dev database and Redis were not touched. API `node dist/main.js` on 3011 after `migration:run` (30 executed) + `seed:venue` → health **200**; web `next dev -p 3010` without mocks; owner demo login (200). After the run nothing listens on 3010 / 3011, `redis145` is gone and `bar_proof_145` no longer exists.

| Step | Expected | Got |
|---|---|---|
| 1. สร้างอีเวนต์ → ขายตั๋ว "Proof night 145", 300.00 / 250.00 / early bird tomorrow (15/12/2026) / 80 / 6 / 10, date in 10 days 20:00–01:00 → เผยแพร่ | row "ตั๋ว ฿300.00 · ขายแล้ว 0 / 80" | row "พฤ. 24 ธ.ค. 20:00 Proof night 145 ตั๋ว ฿300.00 · ขายแล้ว 0 / 80 · ไม่มีโปสเตอร์ — ใช้สีหมวด … ขายตั๋ว เผยแพร่แล้ว" · `.field-kit/proof/runproof-1-row-published.png`, filled section `.field-kit/proof/runproof-1-section-filled.png` |
| 2. `EV` = `91a5403a-…` from `GET /api/events`; §7 SQL, `qty 3`, codes `A2B3C4` `K7Q2MD` `M9N8P7`, salted `code_hash` | `INSERT 0 3`; row "ขายแล้ว 3 / 80" | `INSERT 0 3`; row "… ตั๋ว ฿300.00 · ขายแล้ว 3 / 80 …"; hint "เริ่มขายแล้ว: ขายแล้ว 3 · ถือที่อยู่ 0 · …" |
| 2. seats 2 → บันทึก | inline "ต้องไม่น้อยกว่า 3 (ขายแล้ว 3 + ถือที่อยู่ 0)" | PATCH **400** `VALIDATION_ERROR` `ต้องไม่น้อยกว่า 3 (ขายแล้ว 3 + ถือที่อยู่ 0)` `data { field "capacity", minimum 3, sold 3, held 0 }`; the message under จำนวนที่นั่ง, dialog open, 0 alerts in the dialog · `.field-kit/proof/runproof-2-seats-refused-section.png`, `.field-kit/proof/runproof-2-seats-refused.png` |

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `events-ticket-settings.spec.ts` "AC 1"; `form.test.ts` default caps | `.field-kit/proof/AC1-editor-ticketed-section.png` (six fields, caps 6 / 10, not-started hint) · whole dialog `.field-kit/proof/AC1-editor-ticketed.png` |
| 2 | ✅ | "AC 2–3" ticketed body (`earlyBirdUntil` `2026-12-15T00:00:00+07:00`); `sale.test.ts`, `form.test.ts`; run proof step 1 | n/a (request body) |
| 3 | ✅ | "AC 2–3" open body (already true before the build, see *Acceptance lock*); `form.test.ts` "sends no sale key for an open event" | n/a (request body) |
| 4 | ✅ | "AC 4–5" filled; `form.test.ts` read-back; `sale.test.ts` hint | `.field-kit/proof/AC4-editor-on-sale-section.png` (05 / 12 / 2026 + จบแล้ว, 80, 6, 10, started hint) · whole dialog `.field-kit/proof/AC4-editor-on-sale.png` |
| 5 | ✅ | "AC 4–5" refusal (PATCH `capacity 60`, inline, no alert, no Toast); `sale.test.ts` refusal; `mocks/events.test.ts`; run proof step 2 against the real API | `.field-kit/proof/AC5-editor-seats-refused-section.png` (mock: "ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)") · real API `.field-kit/proof/runproof-2-seats-refused-section.png` · whole page `.field-kit/proof/AC5-editor-seats-refused.png` (message below the fold) |
| 6 | ✅ | "AC 6" (each message ×2, 0 POSTs); `form.test.ts` P-2 errors | n/a (the e2e asserts the text; screen shown by AC 1's section) |
| 7 | ✅ | "AC 7"; `row.test.ts`, `filter.test.ts`; run proof steps 1–2 | `.field-kit/proof/AC7-events-list-ticketed.png` |
| 8 | ✅ | "AC 8" 1024 (same row for ราคา / ราคา early bird, dialog fits) and 390 (stacked, dialog fits) | `.field-kit/proof/AC8-editor-ticketed-1024.png`, `.field-kit/proof/AC8-editor-ticketed-390.png` |

## Disclosures
- **Spec vs reality gaps:** the three brief-check gaps (Rev 2) and the AC 8 measure (Rev 3), all approved by Field in session.
- **Compromises:** CI e2e is skipped (*Gates*); the widened local e2e covers it.
- **Callers affected:** `useEventEditor`'s `refused` now routes a capacity refusal to `capacityError` before the Alert path. Its callers are `useSaveEvent`'s `onRefused` and `onPublishRefused`; publish never returns that refusal. `events-cms.spec.ts` (24) is green.
- **Files outside the code map** (brief §4 / §9) — each with why:
  - `app/frontend/src/app/pos/reservations/events/_components/editor/EditorTextField.tsx`: the optional `variant` prop (*Builder's choices*). Without it the section's inputs are invisible on the board's `surface-raised` panel.
  - `app/frontend/src/app/pos/reservations/events/_components/editor/EarlyBirdField.tsx` (new): the P-3 date field, split out of `TicketSaleFields.tsx` (Builder's choice: component split inside the folder).
  - `_hooks/useSaveEvent.ts` is in §4 but was **not** changed: the capacity refusal is routed in `useEventEditor`'s `refused`, which already receives every non-transition error.
- **Worktree path:** `.claude/worktrees/brief-145-26794d` (the Claude Code session's worktree), not `.worktrees/BRIEF-145` (hard rule 7). The branch was renamed to `feat/BRIEF-145-ticketing-editor-sale-section`, does not track `main`, and the main checkout stayed on `main`. Same setup as BRIEF-139 / 142 / 143 / 149.
- **Out-of-scope defects found (not fixed):** the POS shell header (clock + theme toggle) is 609 px wide at a 390 px viewport, so every /pos page scrolls sideways on a phone width. It was seen while debugging AC 8 and is the same on an open event's editor and the list. Staff phones use the Expo app (DR-009), so impact is low.
- **Merged `origin/main`:** `6f97c85` brought in BRIEF-077 docs only (`docs/briefs/BRIEF-077…`, `docs/features/staff-order-entry/ui.md`); no file of this brief.
- **Branch history reworded once, with Field's OK in session (2026-12-14):** CI's `lock` job failed on the first S (`619bcdb`, run https://github.com/khaijeaw65/bar-management-system/actions/runs/49141997298). The AC 8 commit (`e6cb35d`) also edits the brief (the Rev 3 row) and carried only `(e2e-change)`, while `check-lock.sh` wants `Approved-by: <owner> (session)` on every commit that edits a brief. Field approved adding that trailer and a `--force-with-lease` push. Only commits after the lock were rewritten (`git filter-branch --msg-filter … 4f90823..HEAD ^origin/main`, messages only). The lock `4f90823` and everything before it keep their SHAs, the merge keeps `main`'s own `2115d82` as its second parent, and the final tree is identical to `619bcdb`'s. New SHAs: `3d7c8a4` (was `e6cb35d`), `cba9bd0` (`251bcec`), `b7fef5d` (`2d6956a`), `6f97c85` (`641cdaf`).
- **Living docs updated / env keys / migrations to run:** `docs/features/ticketing/design.md` *Slices* T⑧ ✅ built (BRIEF-145) · `docs/features/events-reservations/design.md` *Slices* W1 note "ticket fields built in T⑧ — BRIEF-145" (§9 unlocks). No env keys, no migrations.
