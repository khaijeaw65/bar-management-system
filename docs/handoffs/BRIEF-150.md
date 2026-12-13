# Handoff — BRIEF-150 The public one-page venue site at /events, with the table and whole-bar request forms (events W2 + W3)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-14 |
| **Branch** | `feat/BRIEF-150-public-site` (worktree `.claude/worktrees/brief-150-467873`, see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `46def6e` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49144738402 (green: `lock` pass, `checks` pass — but backend and web e2e **skipped** by the repo variable `SKIP_E2E`; the e2e proof is the local run of this brief's two specs in *Gates*. The full backend and web e2e suites have not run on this branch; they should run in CI once `SKIP_E2E` is lifted, before merge. Shared code touched: `configure-app.ts` CORS (every request), `lib/api/client.ts` / `errors.ts` (every web call — web unit 820 green), `mocks/handlers.ts` `resetFloor`.)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Web lint + typecheck + unit | `pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test` | 0 | lint clean, typecheck clean, 151 files, 820 passed (on the re-cut tip, after `main`'s BRIEF-145) |
| Web acceptance e2e | `pnpm --filter @bar/frontend exec playwright test e2e/public-site.spec.ts --workers=2` | 0 | 22 passed (on the re-cut tip) |
| Backend lint + typecheck + unit | `pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test` | 0 | 165 files, 933 passed (before the re-cut; the re-cut changed no backend file — backend typecheck re-run green on the tip) |
| Backend acceptance e2e | `pnpm --filter @bar/backend exec vitest run --config ./vitest.config.e2e.ts test/cors-expose-headers.e2e-spec.ts` | 0 | 1 passed (own DB `PGDATABASE_TEST=bar_test_brief150`) |
| Bans | `bash scripts/field-kit/check-bans.sh origin/main` | 0 | pass |
| Lock | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-150 locked at efa2101 (7 files incl. runner config)` |

All through `scripts/field-kit/run.sh` (logs `.field-kit/logs/g-*.log`, `g2-*.log`). No `--no-verify`. The full suite is CI's (read with `ci-wait.sh` below). Brief §5 lists no OpenAPI change and none was needed (no endpoint or contract changed).

## Acceptance lock
Lock commit **`efa2101`** (after the DR-067 re-cut; the first lock was `7a8455c`, same two spec files byte for byte). The Turnstile test site key in `playwright.config.ts` (§9) sits in the commit just before it, `9feb499`, so the config is locked with the key and the lock holds test files only. The red run happened on the first lock with that key set (`.field-kit/state/BRIEF-150-step0-red.log` in the worktree, untracked):
```text
cors-expose-headers.e2e-spec.ts × … AssertionError: expected [ 'undefined' ] to include 'retry-after'   (allow-origin already matched)
public-site.spec.ts  22 failed — every case on the missing screen: heading "THE LOFT BAR" / "ขอจองโต๊ะ" / "ขอจองเหมาทั้งร้าน"
  not found, events region empty, fields not found (fill timeouts on the missing form)
```
Every case failed on the missing route / header, not on an import or the test itself. **Already true:** none. CI on the first lock: https://github.com/khaijeaw65/bar-management-system/actions/runs/49139233139 — `lock` failed (non-test file in the lock commit → DR-067); `checks` passed.

Names used (never guessed):
- Public routes `GET /public/venue`, `/public/events`, `/public/whole-bar-availability?month`, `POST /public/reservation-requests` → `app/backend/src/modules/events/infrastructure/http/public.controller.ts`, `public-requests.controller.ts`.
- Body keys `scope`, `startsAt`, `endsAt`, `guestName`, `guestPhone`, `headcount`, `note`, `consent`, `turnstileToken` → `app/packages/contracts/src/schemas/reservations.ts:191-201` (`ReservationRequestWriteSchema`); venue / event / sale fields → `events.ts:217-269`.
- Error codes and messages for the mock (`BOT_CHECK_FAILED` 403, `RESERVATION_CONFLICT` 409, `RESERVATION_NOT_OPEN` 409 `{reason}`, `VALIDATION_ERROR` 400, `RATE_LIMITED` 429 + `Retry-After`) → `application/reservation-errors.ts:17-45`, `public-events.service.ts:60`, `public-requests.controller.ts:47`.
- Locators: วัน DateField group → `events-categories.spec.ts:225-226` + `components/reservations/dialog/WhenInputs.tsx:16-29`; `TimeInput` labels → `TimeInput.tsx`; POS rail `navigation "เมนูหลัก"` → `pos/_components/PosRail.tsx:118`; HeroUI Alert class `alert--danger` / `alert--warning` → `@heroui/styles` CSS; `main` width rule → FE-52; backend bootstrap → `test/health.e2e-spec.ts`.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | `d9f2fc2` (was `b782d49`) | Brief Rev 3: mock images become resized copies of the owner's demo set; run proof uploads the real cover, gallery and poster (Field, in session, 00:34) | 2026-12-14 |
| `Approved-by: Field (e2e-change)` | `24969cc` (was `627d919`) | `app/frontend/e2e/public-site.spec.ts`: `getByLabel(CONSENT).check()` → `tickConsent()` clicking the label (2 call sites); every assertion kept. HeroUI v3 keeps the checkbox input under its drawn box, so `check()` can never land (probe; precedent `purchasing-reorder.spec.ts:70`) | 2026-12-14 |
| `Approved-by: Field (decision)` | `1c2f603` (was `2e1b9ea`) | DR-067 decision: Option A, re-cut the branch once for a test-only lock | 2026-12-14 |

## Pre-handoff review
subagent · general-purpose on Sonnet (builder is Opus) · reviews.md §5 CODE-1…4 on `git diff origin/main...HEAD` · 0 Must · 3 Suggest: #1 fixed in `a7aab97` (a date refusal stayed on วัน after the guest picked another date — now cleared; proven with a throwaway probe, log `.field-kit/logs/probe-date-refusal.log`); #2 (footer hides its privacy button on the form pages) and #3 (`apiPost` timeout via an abort signal) recorded under *Builder's choices* · 2026-12-14

## Brief check
pass · 2026-12-14 (execute §1b): `check-brief.sh` passed; every AC has a §6 row; every build step names its files; every Read list section exists; UI level set. Gaps 0 (sent back 0). The code anchors checked against the code: `configure-app.ts:58-82`, `client.ts` `recover()` / `apiPost`, `errors.ts`, `mocks/handlers.ts:342-361`, `mockServiceWorker.js:95-103`, contracts `events.ts:206-282` and `reservations.ts:186-226`, `booking-horizon.ts:14-17`, `WhenInputs.tsx`, `TimeInput.tsx`, `next.config.ts:7`, `providers.tsx:9-11`. Not caught by the brief check or the Dry Run: the lock-commit rule vs §9 (DR-067) and the HeroUI checkbox locator (e2e-change) — both found at build time, see *Disclosures*.

Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49137194790 (`52d8536`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| `apiPost` timeout (P-12, P-7) | opts `timeout` → `signal: AbortSignal.timeout(ms)` passed to axios | axios's own `timeout` is ignored by MSW's interceptor, so the 15 s rule could not be proven; an abort signal ends the request the same way in the browser and under MSW. The caller still passes `timeout`, the failure is still `NETWORK_ERROR` → "ส่งไม่สำเร็จ — ลองอีกครั้ง" (`client.test.ts` "apiPost with a timeout…"). Review #3 |
| Footer privacy button (P-9) | hidden on `/events/book/*` (`PublicFooter.tsx`) | The forms show the same button beside the consent (AC 7); two buttons of one name on a page break `getByRole(…, exact)` in the locked AC 7 and say the same thing twice. Home footer keeps it (AC 5). Review #2 |
| Form pages in Step 3 | `book/table` and `book/whole-bar` pages created with heading + lead in Step 3, forms filled in Steps 5–6 | Typed routes (`next.config.ts:7`) refuse the home's links to routes that do not exist |
| "เวลาเลิกต้องไม่เกิน 24 ชม." (P-5) | not written | End at or before start is the next day, so the span is ≤ 24 h by construction; a check that can never fire would be dead code (CORE-04) |
| Not-ready text (P-6) | "ระบบยืนยันบอทยังไม่พร้อม — ทักทาง LINE", "ทักทาง LINE" a link when the venue has LINE | P-6 gives both the full text and "carries ' หรือทักทาง LINE' with the venue link"; one sentence with the link inside covers both |
| Second bot refusal without LINE (P-7) | " หรือโทรหาร้าน" `tel:` link | P-7: "no LINE → `tel:` phone"; copy not given |
| Calendar (P-8) | custom 7-column grid of buttons (`CalendarGrid.tsx`) | Builder's choice within FE-30 / FE-31; buttons carry `aria-label "{d} {MMM} {BE}"` (§6 locator) and stay disabled until the month's closed dates arrive |
| Query freshness | `staleTime` 60 s on the four public queries | The API sends `Cache-Control: max-age=60`; without it a month seen again would refetch and break AC 12's "each month loads once" |
| Banner join (P-3) | "a b และ c" (dates) · summary "a b และc" (phrases) | The two samples differ (board `PH.privLine` "… และ ส. 26 ธ.ค." vs `ERRS.invalid` "… และติ๊กยินยอม"); each follows its own sample |
| Mock image resize (Rev 3) | macOS `sips -Z 1280 -s formatOptions 80`, software tag removed | ImageMagick is not installed here; same bound (long side ≤ 1280, quality 80). Outputs carry only an sRGB profile (two keep a "Picasa" XMP tag) — no camera, GPS or author |
| Mock fixture values | ids `e15…`, socials, `email`, `privacyNotice`, `endsAt`, event descriptions, performer "Fon & Pete" | §6: unasserted values are the builder's |

## Questions the brief did not answer
- P-2 "venue name upper-case as stored": rendered as stored with CSS `uppercase`, so the accessible name stays the stored text.
- P-5 phrase for an empty time ("ใส่เวลา" / "ใส่เวลาเลิก") and for a name over 100 characters ("ชื่อยาวเกิน 100 ตัวอักษร"): not given; chosen in the same short form.
- P-6 "send stays disabled" when the widget is not ready: the form also refuses a send without a token through the client check "ติ๊กยืนยันว่าไม่ใช่บอท".

## Read beyond the Read list
- `docs/rules/core.md`, `frontend.md`, `backend.md`, `bans.md`, `reviews.md`, `audit.md` (rule IDs).
- `app/frontend/src/mocks/reservations.ts`, `events.ts`, `browser.ts`, `test/setup.ts` (mock and control patterns); `e2e/bookings.spec.ts`, `checkout-deposit.spec.ts`, `purchasing-reorder.spec.ts` (e2e patterns, `postDataJSON` under MSW, the HeroUI checkbox note); `components/ui/LoadError.tsx`, `pos/settings/tables/_components/QrPrintModal.tsx` (Modal), `ReportButton.tsx` (`buttonVariants`); `lib/utils/business-date.ts`, `format.ts`.
- HeroUI `checkbox.js` and a DOM probe (why `check()` fails); `react-aria` `useToggle` (`aria-invalid` on the checkbox input).
- `app/backend/src/modules/events/infrastructure/http/venue-profile.controller.ts`, `events.controller.ts`, contracts `EventWriteSchema` / `VenueProfileWriteSchema` / `ImageUploadUrlSchema` (run proof uploads).
- BRIEF-139 §6 *Isolation*, BRIEF-143 handoff (shape), DR-052 (precedent for DR-067), `scripts/field-kit/check-lock.sh`.

## Run proof
Own stack (brief §7, as BRIEF-139 §6 *Isolation*): `bar-proof-150-pg` (55150, DB `bar_proof_150`), `bar-proof-150-redis` (56150), API `node dist/main.js` on 3151, web `next dev` on 3150 (`NEXT_PUBLIC_API_MOCKING=disabled`, real Turnstile test key). The shared 5432 / 6379 and the dev ports were not used. Raw output: `.field-kit/proof/runproof.txt` (untracked); browser script `/private/tmp/claude-501/s/892399714712/scratchpad/proof150-browser.mjs`. Run on `1daf625` (old SHAs; the re-cut changed no app file).

| Step | Expected | Got |
|---|---|---|
| `migration:run`, `seed:venue`, `seed:menu` on the proof DB | DB seeded | 4 event categories, venue "The Loft Bar" |
| `GET /api/health` | 200 | **200** `{status: ok, db: up}` |
| `curl -i -H 'Origin: http://localhost:3150' …/health \| grep -i expose` | `Retry-After` exposed | **`Access-Control-Expose-Headers: Retry-After`**, `Access-Control-Allow-Origin: http://localhost:3150` |
| Owner (demo login) `PUT /venue-profile` with the real cover `venue/cover.jpg`, then 6 × `POST /venue-profile/photos` (`gallery-1…6.jpg`) — S3 presigned uploads | 200, 201 × 6 | **200** (cover URL present), **201** × 6 |
| `POST /events` open "Acoustic Thursday" tomorrow 21:00 with the poster `events/acoustic-thursday.jpg`, then `POST /events/:id/publish` | 201, 200 published | **201**, **200** `published`; `GET /public/events` → 1 event with `posterUrl`; `GET /public/venue` → cover, 6 photos, horizon 6 |
| Browser 390, no login: `/events` → [จองโต๊ะ] → tomorrow 20:00, 4 people → real Turnstile widget ("สำเร็จ!") → send → whole-bar form → 26 ธ.ค. → send | two 201, sent states | `main` fits; **201** `seats` and **201** `whole_bar`, both `requested`; `sessionStorage` keys `[]` |
| Staff `GET /reservations` today … +31 d (§7 `jq`) | 2 rows `requested`, `source guest` | `{"scope":"seats","status":"requested","source":"guest","guestName":"คุณพิสูจน์","headcount":4}` · `{"scope":"whole_bar","status":"requested","source":"guest","guestName":"คุณพิสูจน์เหมา","headcount":25}` |
| API log | no name / phone | 0 matches for the proof names and phones |

Screenshots (real API, real images): `.field-kit/proof/RP-public-home-390.png` (cover, poster, gallery from S3; "เปิดวันนี้ 18:00" at ~01:00 Monday with Sunday closed), `.field-kit/proof/RP-table-form-390.png` (Turnstile passed), `.field-kit/proof/RP-table-sent-390.png`, `.field-kit/proof/RP-whole-bar-sent-390.png`.
Teardown: both servers stopped by PID (cwd checked: this worktree), `docker rm -f bar-proof-150-pg bar-proof-150-redis`; nothing left listening on 3150 / 3151. The uploaded proof images remain in the dev S3 bucket under the keys the API assigned (the proof DB that referenced them is gone).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `public-site.spec.ts` "AC 1"; run proof home | `.field-kit/proof/AC1-public-home.png` — hero, open line, buttons, sections |
| 2 | ✅ | "AC 2" | `.field-kit/proof/AC1-public-home.png` — three cards in order, posters, fallback, "฿300 · เหลือ 8 ใบ" + ซื้อตั๋ว |
| 3 | ✅ | "AC 3" | `.field-kit/proof/AC3-public-home-no-events.png` — no-events text with LINE link |
| 4 | ✅ | "AC 4" ×2 | `.field-kit/proof/AC1-public-home.png` — banner "ส. 19 ธ.ค. ปิดรับลูกค้าทั่วไป (งานเหมาร้าน)" above the hero |
| 5 | ✅ | "AC 5" | `.field-kit/proof/AC1-public-home.png` — about + gallery, booking cards, contact, hours (พฤ bold), footer |
| 6 | ✅ | "AC 6" ×2 | `.field-kit/proof/AC6-public-home-venue-down.png` — load error; `.field-kit/proof/AC6-public-home-events-down.png` — events section error, rest rendered |
| 7 | ✅ | "AC 7" | `.field-kit/proof/AC7-table-form.png` — fields, unticked consent, privacy button, note, send |
| 8 | ✅ | "AC 8" | `.field-kit/proof/AC8-table-form-invalid.png` — "ยังส่งไม่ได้ — แก้ 3 จุด", inline errors, consent in danger colour |
| 9 | ✅ | "AC 9"; run proof table send | `.field-kit/proof/AC9-table-form-sent.png` — sent state and summary without phone |
| 10 | ✅ | "AC 10" ×6 | `.field-kit/proof/AC10-table-form-bot-twice.png` — second bot refusal with LINE; `.field-kit/proof/AC10-table-form-reservation_conflict.png`, `.field-kit/proof/AC10-table-form-rate_limited.png`, `.field-kit/proof/AC10-table-form-reservation_not_open.png`, `.field-kit/proof/AC10-table-form-validation_error.png`, `.field-kit/proof/AC10-table-form-internal_error.png` — each Alert with the fields kept |
| 11 | ✅ | "AC 11" | `.field-kit/proof/AC11-whole-bar-form.png` — ธ.ค. 2569, ‹ disabled, past days faint, 19 struck "Private", hint, fields |
| 12 | ✅ | "AC 12" | `.field-kit/proof/AC12-whole-bar-january.png` — 16, 23 struck; `.field-kit/proof/AC12-whole-bar-june.png` — › disabled, last-month hint |
| 13 | ✅ | "AC 13"; run proof whole-bar send | `.field-kit/proof/AC13-whole-bar-sent.png` — "ส่งคำขอแล้ว — รอเจ้าของติดต่อกลับ", summary |
| 14 | ✅ | "AC 14" (no code change was needed in Step 7) | `.field-kit/proof/AC14-public-home-390.png`, `.field-kit/proof/AC14-table-form-390.png`, `.field-kit/proof/AC14-whole-bar-390.png` — swipe rows and hints, one column, calendar fits |
| 15 | ✅ | "AC 15" | `.field-kit/proof/AC15-public-home-1024.png`, `.field-kit/proof/AC15-whole-bar-1024.png` |
| 16 | ✅ | `cors-expose-headers.e2e-spec.ts`; `client.test.ts` (120 → 120, missing / date → null, timeout); run proof curl | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** (1) §9 put the runner key *in* the lock commit, which `check-lock.sh` refuses → DR-067 (Approved: A), branch re-cut once on `origin/main` (`9917b26`) and force-pushed with lease. Old → new: seed `5e83e52` → `337af7d`, lock `7a8455c` → `efa2101` (key now in `9feb499`), last build commit `1daf625` → `a7aab97`; `git diff` old tip → new tip equals exactly `main`'s BRIEF-145 change; old tip tagged `brief-150-pre-recut` locally. (2) The locked spec's `getByLabel(CONSENT).check()` cannot drive a HeroUI v3 checkbox → e2e-change `24969cc` (Field). Lesson candidate: the Dry Run should flag non-test files named for the lock commit (now twice: DR-052, DR-067) and HeroUI checkbox `check()` locators.
- **Compromises:** none beyond *Builder's choices*.
- **Callers affected:** `ApiError`'s 5th constructor argument changed from `authPhase` to an extras object `{ authPhase, retryAfterSeconds }`; its only callers are in `client.ts` (updated). `apiPost` gained an optional `timeout`. Web unit 820 green.
- **Worktree:** the desktop app created the worktree at `.claude/worktrees/brief-150-467873` (not `.worktrees/BRIEF-150`); the branch was renamed to `feat/BRIEF-150-public-site` (BRIEF-143 precedent). The local state file lives in this worktree's `.field-kit/state/` because the session blocks writes to the main checkout.
- **Files outside the code map** (brief §4 / §9) — each with why: `app/frontend/src/app/(public)/events/book/_components/{RequestPage,FormTextField,GuestFields,TableWhen,ConsentRow,CalendarGrid,WholeBarTimes}.tsx` sit under the mapped `book/_components/**` split for FE-30/31; `docs/decisions/DR-067-…md` (the DR this build raised).
