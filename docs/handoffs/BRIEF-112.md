# Handoff — BRIEF-112 The owner edits the public venue page on the POS: profile, hours, cover, gallery with reorder, booking settings (events W1b + DR-055)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 2 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-112-venue-page-settings` (worktree `.worktrees/BRIEF-112`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `25479cc` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48947462057 (green)

## Gates
All through `scripts/field-kit/run.sh` from the worktree root; logs in `.field-kit/logs/`. Backend e2e ran alone on its own DB and a throwaway Redis container (`redis-brief-112`, port 6390). Backend code is unchanged since the gate runs (later commits touch only `app/frontend/**` and docs).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 22 files / 284 passed (`g-contracts.log`) |
| Backend lint + typecheck + unit | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 130 files / 709 passed (`g-backend.log`) |
| Backend e2e | `PGDATABASE_TEST=bar_test_112 REDIS_URL=redis://127.0.0.1:6390 pnpm --filter @bar/backend test:e2e` | 0 | 78 files / 584 passed (`g-backend-e2e.log`); `venue-gallery-order` also 3/3 repeat runs green (`e2e-race-1..3.log`) |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | no diff (`g-openapi.log`) |
| Frontend lint + typecheck + unit | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 102 files / 500 passed (`g-frontend.log`, at `cdf9e3f`) |
| Frontend e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 211 passed (`g-frontend-e2e.log`, at `cdf9e3f`) |

`--no-verify` not used. One pre-push hook run failed under load from another session's e2e and passed on the plain retry.

## Acceptance lock
Lock commit `a553c87` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48942479713 (green; CI skips e2e). Red output, assertions not import errors:
```text
backend (e2e-red-backend.log): 6 failed — Error: expected 200 "OK", got 404 "Not Found" (AC 1, 3) ·
  AssertionError: expected [ 404, 'NOT_FOUND' ] to deeply equal [ 403, 'FORBIDDEN' ] (AC 4) ·
  AssertionError: expected [ 200, 400 ] to include 404 (AC 5, 5b)
web (e2e-red-web.log): 19 failed — __posMock.venueProfile: Expected "object", Received "undefined" ·
  locator.click timeout on the หน้าเว็บร้าน tab · toHaveValue: getByLabel('ชื่อร้าน') not found
```

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (decision)` | `ad800d8` | DR-055 (Approved, A) committed in the seed (lesson L-005) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `1ff5d93` | `app/frontend/e2e/venue-page.spec.ts`: AC 7 waits for the หน้าเว็บร้าน link before reading nav labels · AC 8 500 filters `role=alert` by text (Next route announcer) · AC 9 clicks the switch through its label (`flip`) · AC 15 at 390 checks `main` fits (shared POS top bar, BRIEF-107 precedent). `app/frontend/e2e/settings-staff.spec.ts:51`: `{ name: "ร้าน", exact: true }` (new tab name contains ร้าน). Field: "Approve all five" | 2026-12-12 |

## Pre-handoff review
subagent · sonnet (fresh context, reviews.md §5 CODE-1…4) · 0 Must · 2 Should fixed (`4f29f2f`: blank booking numbers no longer save 0; a stale reorder answer can no longer snap tiles back) · 6 Notes (disclosed below or no action) · 2026-12-12

## Brief check
pass · 2026-12-12 (execute §1b) — gaps found: 0 · nothing sent back. Gate baseline on `main`: green (`ci-wait.sh origin/main --no-wait`: run 48939489332 on `b150e38`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component / hook split, query key | `website/_components/` (FormText, ProfileFields, BookingFields, HoursField, DayHoursRow, VenueCoverField, GalleryGrid, GalleryTile, AddPhotoTile, VenueProfileForm, VenueWebsiteScreen) · `_hooks/` (venue-draft, useVenueProfile, useVenueProfileForm, useGallery) · key `["venue","profile"]` | FE-30/31/32: largest component 67 lines, ≤ 2 `useState`; pure draft logic unit-tested |
| Private method names | service `saveOrder` / `verifySameGallery`; repo `saveOrder` / `withSortOrder` | NEST-11 pipeline, NEST-51 one find + one save |
| Time inputs | HeroUI `TimeField` (as `CutoffField`) | no new dependency |
| Mock ids / keys | `c0000000-0000-4000-8000-00000000000n`, `venue/gallery/<id>.jpg` | id in the URL lets e2e read tile order |

## Questions the brief did not answer
- A blank number field (horizon / show-before): the brief and schema say nothing. Chosen: refused with "กรุณากรอกตัวเลข" instead of saving 0 (review Should #1).
- The locked web spec had 4 test-side problems that only showed when the screen existed (nav loads async, Next route announcer is `role=alert`, HeroUI switch input sits under its label, shared top bar overflows at 390), and the new tab name broke `settings-staff.spec.ts:51`. All five went to Field and were approved (above).

## Read beyond the Read list
- `docs/briefs/BRIEF-099*.md` §7 — the run-proof recipe §7 points to.
- `e2e/purchasing-*.spec.ts`, `mocks/purchasing.ts`, `mocks/inventory.ts` — the `__posMock` control + shared write-log pattern for the web spec.
- `components/ui/ConfirmDialog.tsx`, `menu/_components/MenuSwitch.tsx`, `menu/_hooks/useCategories.ts` (`movedIds`), `pos/_components/PosTopBar.tsx` — reuse and the 390 overflow source.

## Run proof
Stack: throwaway DB `bar_proof_112` (migrations + `seed:venue` + `seed:menu`), API `:3011` with demo login, web `:3010`; `/api/health` 200. DB dropped afterwards, servers stopped by PID. Raw output: `.field-kit/proof/runproof-api.txt`.
- §7 curl: 3 photos inserted · `PUT /venue-profile/photos/order` with [C, A, B] → 200, sortOrder 0, 1, 2 · `GET /venue-profile` photos in that order · `GET /public/venue` 200 with the same order (photos were signed locally, so not `[]`) · `{ ids: [] }` on a 3-photo gallery → 400 `VALIDATION_ERROR` "รายการรูปไม่ตรงกับแกลเลอรีปัจจุบัน — โหลดใหม่".
- Browser (owner): ตั้งค่า › หน้าเว็บร้าน → tagline "Proof tagline", ศ on 18:00–02:00, จ off, deposit 100.00 → บันทึก → API shows the values → reload → kept (`.field-kit/proof/live-AC9-saved-after-reload.jpg`). Drag the last tile to the front (two drags) → API order `ddd8…`(0), `471f…`(1), `8c4c…`(2) → reload → kept (`.field-kit/proof/live-AC13-gallery-after-drag-reload.jpg`). No local S3, so gallery images render blank there; uploads are proven by e2e only.
- Found and fixed during the run: the day switch track did not toggle (HeroUI, BRIEF-041) → `c7cad6a`, `987d8dd`, `cdf9e3f`.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `venue-gallery-order.e2e-spec.ts` AC 1, 6 · run proof curl | n/a (no screen) |
| 2 | ✅ | e2e AC 2 (5 set mismatches + 4 shapes, order unchanged) · unit `venue-profile.service.spec.ts` refuses before any write | n/a (no screen) |
| 3 | ✅ | e2e AC 3 | n/a (no screen) |
| 4 | ✅ | e2e AC 4 (403 · 401) | n/a (no screen) |
| 5 | ✅ | e2e AC 5 (3/3 repeat runs) · lock-first order asserted in unit spec | n/a (no screen) |
| 5b | ✅ | e2e AC 5b · `removePhoto` takes the lock (unit `['lock','removePhoto']`) · `events-cms.e2e-spec.ts` still green | n/a (no screen) |
| 6 | ✅ | e2e AC 1, 6 (D last after a reorder) | n/a (no screen) |
| 7 | ✅ | `venue-page.spec.ts` AC 7 · `SettingsNav.test.tsx`, `pos-routes.test.ts` rows | `.field-kit/proof/AC7-website-tab.png` — tab after ร้าน, title · `.field-kit/proof/AC7-website-denied.png` — staff denied screen |
| 8 | ✅ | AC 8 ×3 | `.field-kit/proof/AC8-website-loaded.png` · `.field-kit/proof/AC8-website-skeleton.png` · `.field-kit/proof/AC8-website-error.png` |
| 9 | ✅ | AC 9 (one PUT, whole P-3 body) · live run | `.field-kit/proof/AC9-website-saved.png` — Toast บันทึกแล้ว + values · `.field-kit/proof/live-AC9-saved-after-reload.jpg` |
| 10 | ✅ | AC 10 (7 messages, Alert แก้ 7 จุด, no request) · `venue-draft.test.ts` | `.field-kit/proof/AC10-website-invalid.png` |
| 11 | ✅ | AC 11 ×3 | `.field-kit/proof/AC11-website-cover.png` · `.field-kit/proof/AC11-website-cover-failed.png` |
| 12 | ✅ | AC 12 ×4 | `.field-kit/proof/AC12-website-gallery-full.png` — 8 / 8, add tile gone · `.field-kit/proof/AC12-website-remove-confirm.png` |
| 13 | ✅ | AC 13 ×2 (arrows, 400) · drag in the live run | `.field-kit/proof/AC13-website-reordered.png` · `.field-kit/proof/live-AC13-gallery-after-drag-reload.jpg` |
| 14 | ✅ | AC 14 (tagline kept, no profile PUT after add + reorder) | n/a (state only — covered by the AC 14 assertions) |
| 15 | ✅ | AC 15 ×2 | `.field-kit/proof/AC15-website-1024.png` · `.field-kit/proof/AC15-website-390.png` — one column, gallery 2 per row |

## Disclosures
- **Spec vs reality gaps:** P-8 named the remove button only as an icon button; labelled `ลบรูป {n}`. The gallery file input is labelled `เลือกไฟล์รูปแกลเลอรี` (the brief named only the cover's). The public venue read returned signed photos locally, so §7's "may return `[]`" did not happen.
- **Compromises:** steps 5 and 6 landed in one commit (`c8ded0e`) because the form composes the cover and gallery; follow-up fixes `c7cad6a`, `4f29f2f`, `987d8dd`, `cdf9e3f`. At 390 the shared POS top bar still overflows the phone by 219px (also on `/pos/settings`; outside this brief, same as BRIEF-107).
- **Callers affected:** `removePhoto` now takes the profile lock first (P-9) → `events-cms.e2e-spec.ts` re-run, green (inside the full backend e2e).
- **Files outside the code map** (brief §4 / §9):
  - `app/frontend/e2e/settings-staff.spec.ts` — `exact: true` on ร้าน, Field-approved e2e change (`1ff5d93`).
  - Cross-feature imports, no menu file changed: `movedIds` from `app/pos/menu/_hooks/useCategories` (GalleryGrid). `MenuSwitch` was used in `c7cad6a` and replaced by a local `DaySwitch` in `987d8dd`. P-6 names only `usePhotoUpload`.
  - `presignVenueImage` lives in `lib/api/venue-profile.ts` because BRIEF-111 has not merged (P-6). Whichever brief merges second drops one copy.
- **Out-of-scope defects found:** none logged. Two notes: the shared `PosTopBar` overflows at 390. HeroUI `Switch` needs a track-click wrapper wherever it is used, a pattern now repeated in `MenuSwitch`, `SettingSwitch` and `DaySwitch`.
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` (DR-055 locks in P2 *Events* + code map, *Slices* W1 "W1b built — BRIEF-112") · `docs/api/openapi.json` · no env keys · no migrations.
