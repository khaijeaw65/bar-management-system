# Handoff — BRIEF-111 Events back office (W1a)

| | |
|---|---|
| **Implementer** | kj (Claude Code) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-111-events-cms-web` (worktree `.worktrees/BRIEF-111`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `ea25c4f` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48948345722 (green)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/frontend lint` | 0 | pass |
| Typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | pass |
| Unit | `pnpm --filter @bar/frontend test` | 0 | 522 passed |
| e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 226 passed |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | pass |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | pass |

All through `run.sh`, on `0fc3a7d` (`origin/main` merged in). No `--no-verify`.

## Acceptance lock
Lock commit `9cca3f7` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48942700159 (green: CI does not run the web e2e) — local red run, 34 of 34 failed on assertions, none already true:
```text
AC 12 — categories dialog › from the list toolbar
Error: expect(locator).toBeVisible() failed
Locator: getByRole('button', { name: 'จัดการหมวดอีเวนต์' })
Error: element(s) not found
```

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| e2e-change | `4e2ebdf` | `e2e/pos-permissions.spec.ts:70` `toHaveCount(7)` → `toHaveCount(8)` (brief §9) | 2026-12-12 |
| e2e-change | `f7bd624` | `e2e/events-categories.spec.ts`: the four category-switch steps click the visible track instead of `press("Space")` on the hidden input; assertions unchanged. OK given in session on the shown diff | 2026-12-12 |

## Pre-handoff review
subagent · haiku · 4 Must: 2 fixed (list clock per P-2 · AC 11 preview screenshot), 1 was already approved (e2e change, above), 1 not taken (§7 expects one event; see *Disclosures*) · 3 Suggest (FE-08 open, gate cells filled, `design.md` As-is open) · 2026-12-12

## Brief check
pass · 2026-12-12 — gaps found: 5 · closed in session (brief Rev 3). Gate baseline on `main`: green (CI on `b150e38`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component / hook split | `events/_components/{editor,categories}`, `_hooks`, `_lib/{filter,when,row,form,failure,reorder}.ts`, `useNow` (a clock that ticks each minute); keys `["events","list"]`, `["events","categories"]` | inside the route and `lib/api/events.ts`; FE-30 / FE-32 |
| Date and time inputs | HeroUI `DateField` + `TimeField`, `en-GB`, 24 h | no new dependency |
| Chips, rows, cards | HeroUI `Button` with `aria-pressed`; plain table; `ul` cards; native radios styled as a segmented control | names include the visible label |
| Tie order on equal `startsAt` | `id` ascending | as bounded |
| Mock fixture ids | `e0000000-…` categories, `e1000000-…` events | valid UUIDs |

## Questions the brief did not answer
- The place of "ไม่มีหมวด" in the หมวด list: put first.
- `NOT_FOUND` on save: the brief names the message but not where it shows; it shows in the dialog Alert (P-10).
- The Alert body for validation lists the field messages, as the board's `ED.errB` does.

## Read beyond the Read list
- `lib/api/client.ts` (network error code), `mocks/{handlers,inventory,menu,permissions}.ts` (mock patterns), `globals.css` (tokens), react-aria grid list source (the switch defect below).

## Run proof
Run on `0fc3a7d`. API (`:3011`) and web (`:3010`) on a throwaway database `bar_proof_111` (migrations + `seed:venue`), health 200, owner demo login, Redis db 5. Database dropped afterwards.
- Empty state; 4 seeded categories; added "Karaoke night", moved it with the arrows and by keyboard drag → `sortOrder` 0.
- "Proof night" (open, Karaoke night, tomorrow 21:00–00:30, 1,500.00) → `POST /events` 201, publish 200; `endsAt` 17:30Z, `performerFee "1500.00"`.
- `POST /reservations/whole-bar` 201 `booked`; a ticketed event that night → `POST /events` 409 → conflict Alert; no ticketed event stored.
- Edited the published event → `PATCH` 200, kept after reload.
- `GET /events` returns two rows, not the one §7 expects: "Proof night" and the private "งานส่วนตัว" the whole-bar booking creates (R1); its `performer`, `performerFee`, `categoryName` are `null`.
- Poster upload: not run live (no local S3); proven by e2e only, as §7 says.
Screenshots in `.field-kit/proof/`: `live-1-empty.png`, `live-2-categories.png`, `live-3-published.png`, `live-4-conflict.png`, `live-5-after-reload.png`.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `events-cms` AC 1 · `pos-permissions` | `.field-kit/proof/AC1-events-owner-nav.png` · `.field-kit/proof/AC1-events-denied.png` |
| 2 | ✅ | `events-cms` AC 2 | `.field-kit/proof/AC2-events-list-1280.png` · `.field-kit/proof/AC2-events-empty.png` |
| 3 | ✅ | `events-cms` AC 3 · `filter.test.ts` | `.field-kit/proof/AC3-events-ended.png` · `.field-kit/proof/AC3-events-chip-empty.png` |
| 4 | ✅ | `events-cms` AC 4 · `filter.test.ts` | `.field-kit/proof/AC4-events-draft-row.png` |
| 5 | ✅ | `events-cms` AC 5–6 | `.field-kit/proof/AC5-editor-filled.png` |
| 6 | ✅ | `events-cms` AC 5–6 · live | `.field-kit/proof/AC6-published.png` |
| 7 | ✅ | `events-cms` AC 7 · `form.test.ts` | `.field-kit/proof/AC7-editor-invalid.png` |
| 8 | ✅ | `events-cms` AC 8 · live | `.field-kit/proof/AC8-editor-conflict.png` |
| 9 | ✅ | `events-cms` AC 9 | `.field-kit/proof/AC9-editor-draft.png` |
| 10 | ✅ | `events-cms` AC 10 | `.field-kit/proof/AC10-editor-published.png` · `.field-kit/proof/AC10-events-saved.png` |
| 11 | ✅ | `events-cms` AC 11 | `.field-kit/proof/AC11-poster-preview-real.png` · `.field-kit/proof/AC11-poster-failed.png` |
| 12 | ✅ | `events-categories` AC 12 | `.field-kit/proof/AC12-categories-1280.png` |
| 13 | ✅ | `events-categories` AC 13 | `.field-kit/proof/AC13-categories-name-taken.png` |
| 14 | ✅ | `events-categories` AC 14 | `.field-kit/proof/AC14-editor-inactive-category.png` |
| 15 | ✅ | `events-categories` AC 15 | `.field-kit/proof/AC15-events-list-1024.png` · `.field-kit/proof/AC15-categories-1024.png` · `.field-kit/proof/AC15-editor-1024.png` · `.field-kit/proof/AC15-events-list-390.png` · `.field-kit/proof/AC15-categories-390.png` · `.field-kit/proof/AC15-editor-390.png` |

## Disclosures
- **Spec vs reality gaps:** §7 expects one event after the walk-through; the API also returns the private event (above). `design.md` *As-is* still says "screens W1–W8 not built yet" (line 15) — outside this brief's §9 unlock.
- **Compromises:** focusing a category's switch from a script (or a screen reader) makes react-aria's grid list take focus back to the first row, which can swallow the key. Mouse clicks and keyboard-only use passed 96 of 96 under load. The menu categories dialog uses the same component.
- **Earlier e2e run at host load 48:** 7 failed — 2 were the switch steps (fixed by `f7bd624`), 5 were navigation timeouts in specs this brief does not touch (`order-entry`, `purchasing-receive`, `stock-items`, `stock-loss`, `stock-overrides`) that passed on rerun.
- **Callers affected:** none (no shared service changed). `PosRail` and `pos-routes` tests updated.
- **Files outside the code map** (brief §4 / §9):
  - `events/_lib/{row,form,failure,reorder}.ts` and their tests — pure rules split out of components (FE-30).
  - `CategoryRow.tsx` imports `MenuSwitch` from the menu route's `_components` (FE-08, Suggest) rather than copying it.
- **Out-of-scope defects found:** none logged.
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` W1 row and code map row. No env keys, no migrations.
- **Parallel brief:** BRIEF-112 also edits `pos-routes.ts` and `mocks/handlers.ts`; whichever merges second rebases.

### Fix round 1 — after audit PASS, merge of `main` (BRIEF-112), fix `6fc1a93`
Not an audit finding: `main` moved during the audit and changed files this branch also edits, so ship merged it and needs a compact re-audit of `ea25c4f..HEAD`.
1. Merge `73f1b09`: conflicts in `mocks/handlers.ts` and `design.md` (W1 row), both sides kept ✓ typecheck, lint, unit 529.
2. Merge clash `[P3]`: `mocks/events.ts` and `mocks/venue-profile.ts` both mock `POST /venue-profile/image-upload-url`; the events one won, so `venue-page.spec.ts` AC 11 / AC 12 upload-failure cases were red on `73f1b09` (web e2e 242 pass, 3 fail). The events mock now answers only for its failure switch ✓ web e2e 245 / 245 on `6fc1a93`.
3. The third red on `73f1b09` (`venue-page` AC 7, heading not seen in 5 s, host load about 27) passed on the rerun with no change aimed at it ✓.

Gates on `6fc1a93`: frontend lint, typecheck, unit (529), e2e (245) exit 0; contracts and backend typecheck exit 0 on `73f1b09`. Run proof not repeated: this branch changed only a mock after the audited commit, and no screen. No e2e file changed in this round.

Fix round 1 S: `77e6f5a` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48950027744 (green)
