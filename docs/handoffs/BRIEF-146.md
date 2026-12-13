# Handoff — BRIEF-146 Guest buys tickets on the public page, pays and opens the e-ticket (ticketing slice T⑤)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Sonnet 5.5) · **Brief revision** 4 · **Date** 2026-12-14 |
| **Branch** | `feat/BRIEF-146-ticketing-public-buy` (worktree `.claude/worktrees/brief-146-3ec590`, see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `63a22a8` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49157657043 (green; e2e skipped by `SKIP_E2E`, see *Gates*)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/frontend lint` | 0 | 0 errors (1 warning in an untouched file) |
| Typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Unit | `pnpm --filter @bar/frontend test` | 0 | 155 files, 876 passed |
| e2e (brief §5) | `pnpm --filter @bar/frontend test:e2e e2e/ticket-buy.spec.ts e2e/public-site.spec.ts` | 0 | 49 passed |
| Bans | `bash scripts/field-kit/check-bans.sh` | 0 | pass |

All through `scripts/field-kit/run.sh` (logs `.field-kit/logs/`, untracked). No `--no-verify`. Every row above was run on the final code (`3fff7c8`); the commits after it change no file under `app/`.

**CI does not run e2e right now.** The repo variable `SKIP_E2E=TRUE` is still set (`gh variable list`, set 2026-12-12; `ci.yml:80-84` says "TEMP until 2026-12-14"), so CI skips frontend e2e and a green run is not e2e proof. Brief §5 "CI: the full suite" is therefore not met for e2e. Only `ticket-buy.spec.ts` and `public-site.spec.ts` exercise the public pages or their mocks (grep of `e2e/`), and both ran locally. **Field, in this session, 2026-12-14: the local run stands in** (answer "Local run stands in"), so the status is Implemented, not BLOCKED.

## Acceptance lock
Lock commit `d809bb9` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49153790863 (green, but e2e skipped). The red evidence is the local run before the lock (`.field-kit/logs/step0-red.log`, untracked): **27 failed of 27**, each on a missing element of the new screens, for example:
```text
Error: locator.fill: Test timeout of 15000ms exceeded.  - waiting for getByLabel('ชื่อ (ใช้ตรวจที่ประตู)', { exact: true })   (16 cases)
Error: expect(locator).toBeVisible() failed — element(s) not found: getByRole('heading', { name: 'ไม่พบหน้านี้', exact: true })   (AC 10, 3 cases)
```
**Already true:** none. No locked file changed after the lock.

Where the spec does a §6 step another way (same Given / When / Then):
- AC 6 moves the clock with `pauseAt(expiresAt - 65 s)` instead of `fastForward(13 min 55 s)`, so `01:05` is exact rather than depending on how long the hold took.
- The slip file is an 8×8 JPEG drawn on a canvas, not a literal buffer: the page decodes the picked file, so it must be a real image.
- AC 7 delays the slip mock 1000 ms (§6 says 500 ms), leaving more room to read the in-flight state.

Names used (never guessed):
- Routes `/events/:id/tickets`, `/events/:id/tickets/:token` → brief §4.
- `POST /api/public/events/:id/holds`, `POST /api/public/holds/:id/slip`, `GET /api/public/tickets/:token` → `app/backend/src/modules/events/infrastructure/http/public-tickets.controller.ts`.
- Body `{ buyerName, buyerPhone, qty, consent, turnstileToken }`, slip `{ image }`, hold / purchase / e-ticket fields → `app/packages/contracts/src/schemas/tickets.ts`, `payments.ts:100-128`.
- `HOLD_LIMIT { reason, remaining }`, `SOLD_OUT { available }`, codes and messages → `app/backend/src/modules/events/application/ticket-errors.ts`, `reservation-slip-errors.ts`, `payment/application/present-payment.ts:97-126`.
- `sessionStorage` `ticket-hold:<eventId>` → brief P-3; control key `mock-public-site` → `mocks/public-site.ts`; `holdRefusal`, `slipRefusal`, `eventsFail`, `eventsDelayMs`, `slipDelayMs` → brief P-10.
- Fixture event ids → `publicEventId()` in `mocks/public-site.ts`.

## Owner approvals
One row per commit carrying `Approved-by:`.

| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | the empty commit "owner OK for the Rev 4 brief-check edit" | `docs/briefs/BRIEF-146-ticketing-public-buy.md`: the five brief-check changes (Rev 4) that seed commit `c0a21fe` carries. Diff shown in chat and OK'd ("Yes, apply and build") before it was written; the trailer was added afterwards, on a separate commit so history is not rewritten ("Add a trailer commit") | 2026-12-14 |

Also OK'd in this session, with no commit of its own: the local e2e run stands in for CI's skipped e2e (*Gates*).

## Pre-handoff review
subagent · Opus (strongest tier; builder is Sonnet) · reviews.md §5 CODE-1…4 on `git diff origin/main...HEAD` · 4 Must closed · 5 Suggest open · 2026-12-14
- Must 1 (brief edit without a trailer) → *Owner approvals* row and trailer commit. Must 2 (CI e2e not run) → Field's OK, *Gates*. Must 3 (full unit suite older than the last code) → all local gates re-run. Must 4 (`?? null` fallback in `useTicketSlip`, CORE-02) → fixed in `3fff7c8`.
- Suggest fixed: the same pattern on the asked quantity in `useBuyTicket` (`3fff7c8`); the AC 7 mock delay added under *Acceptance lock*.
- Suggest open, for the auditor and Field: (a) a slip 429 shows the general "ส่งไม่สำเร็จ" without the wait, as AC 8's "other" says; (b) after a reload, if the first events read fails, the guest sees the retry block instead of the kept QR (AC 13 as written); (c) the price is read when the buy step opens, so an early bird that ends while the form is open shows the old total until the pay step; (d) if the venue has not loaded, a slip refusal that should carry the contact has none; (e) the mock hold always charges `price`, never the early bird (no fixture has one).

## Brief check
pass · 2026-12-14 · gaps 5 (execute §1b), closed in session (brief Rev 4): stored hold against the sold-out / started rules · e-ticket pending and failure states · AC 3 summary body · two export-only files missing from the code map · compose command in §7. `check-brief.sh` passes; T③ (`8db8192`) and BRIEF-150 (`301241b`) are on `main`.

Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49149168167 (`7781653`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component split | `_components` (screen, buy step and its parts, pay step and its parts), `_hooks` (`useBuyTicket`, `useTicketSlip`, `useCountdown`), `_lib` (refusal copy, buy checks, price and view rules, countdown, hold storage); e-ticket in `[token]/_components` | Nothing shared outside the route except `PublicNotFound` |
| Unit-test structure | `*.test.ts(x)` beside the file | As the bound says |

## Questions the brief did not answer
Small points settled while building, none a Guard trigger:
- Footer privacy link: the footer already hides it where a form offers it beside the consent ("one button of that name per page", `PublicFooter.tsx`). Applied to the ticket buy path as well; without it AC 1 has two buttons of that name.
- A file that cannot be decoded as an image shows the `SLIP_INVALID` text (`lib/payment/slip-copy.ts`), as the POS slip tab does.
- A failed re-read of events or of the e-ticket keeps what is already on screen; the error block is only for a first load that failed.
- `per_order` refusal: the title and the stepper cap use `data.remaining` (the server sends `maxPerOrder` there), so a stale cached cap cannot leave the guest refused again and again.

## Read beyond the Read list
- `events/_components/PublicShell.tsx`, `PublicFooter.tsx`, `PrivacyDialog.tsx`, `events/book/_components/**`, `_hooks/useRequestForm.ts`, `_hooks/usePublicSite.ts`, `_lib/request-form.ts`, `_lib/bangkok.ts`: the public-page patterns the new screens sit beside.
- `lib/api/public.ts`, `lib/api/client.ts`, `lib/api/errors.ts`, `mocks/public-site.ts` and its test, `lib/payment/slip-copy.ts`, `hooks/usePaymentSheet.ts`, `components/payment/PromptPayQr.tsx`, `lib/utils/{money,format,uuid}.ts`.
- `public-tickets.controller.ts`, `ticket-hold.service.ts`, `ticket-slip.service.ts`, `public-events.service.ts`, `public-events.query.ts`: order of checks and what `sale.available` / the public list contain.
- `docs/briefs/BRIEF-140` §7 and `BRIEF-141` §7 (the brief's §7 points at them); `playwright.config.ts`; `infra/docker-compose.yml`.

## Run proof
Own throwaway stack, not the shared dev stack: `postgres:16-alpine` on 5446 (`pg146`) and `redis:7-alpine` on 6446 (`redis146`), because 3010 / 3011 were held by processes of other sessions. `migration:run` + `seed:venue`; API (`start:dev`, `TURNSTILE_SECRET_KEY` = Cloudflare's test secret, `EASYSLIP_API_KEY` empty) on 3411 → `/api/health` **200**; web on 3410 with mocking disabled. Both servers stopped and both containers removed afterwards.

BRIEF-140 §7 steps (owner demo login, ticketed event ฿300.00, capacity 80, early bird ฿250.00), publish, BRIEF-141 §7 PromptPay SQL. Then a Playwright script, 390 px, real Turnstile test widget:

| Step | Got |
|---|---|
| `/events` → ซื้อตั๋ว → buy 2 | `POST /api/public/events/:id/holds` **201**; pay step `฿500.00` (2 × early bird ฿250.00), QR, `ถือที่ เหลือ 15:00` |
| SQL `ticket_hold` | qty 2 · unit 250.00 · amount 500.00 · `held` · hold `00:15:00` |
| drop a JPEG | `POST /api/public/holds/:id/slip` **503** → "ตรวจสลิปไม่ได้ชั่วคราว" (no EasySlip key — the live slip check is narrowed out, BRIEF-142 §7) |
| reload | pay step again from the kept hold |
| `/events/x/tickets/unknown-token` | `GET /api/public/tickets/unknown-token` **404** → not-found block |

E-ticket with tickets is proven on mocks (AC 9), as brief §7 says.
- `.field-kit/proof/RP-buy-real-api.png` — buy form on the real API with the Turnstile widget
- `.field-kit/proof/RP-pay-real-api.png` — pay step, ฿500.00
- `.field-kit/proof/RP-slip-unavailable-real-api.png` — slip refusal, hold still open

## AC check
Screenshots are written by `ticket-buy.spec.ts` from the running build (MSW mocks).

| AC | Met? | Evidence | Screenshot |
|---|---|---|---|
| 1 | ✅ | e2e "AC 1" | `.field-kit/proof/AC1-buy-default.png` — event card, ฿300.00, 8 left, empty form, consent and privacy link, button, hint (the Turnstile stub draws nothing; the real widget is in `RP-buy-real-api.png`) |
| 2 | ✅ | e2e "AC 2" | `.field-kit/proof/AC2-buy-capped.png` — qty 6, ฿1,800.00, + disabled |
| 3 | ✅ | e2e "AC 3"; unit `checkBuy`, `useBuyTicket` | `.field-kit/proof/AC3-buy-invalid.png` — summary, two inline errors, consent in danger |
| 4 | ✅ | e2e "AC 4" (body, key header, one request); unit key reuse | `.field-kit/proof/AC4-pay-default.png` — heading, QR, ฿600.00, timer |
| 5 | ✅ | e2e "AC 5" (10 cases); unit `buyRefusal`, `seatCap` | `.field-kit/proof/AC5-buy-bot.png`, `.field-kit/proof/AC5-buy-per-phone.png`, `.field-kit/proof/AC5-buy-per-phone-full.png`, `.field-kit/proof/AC5-buy-per-order.png`, `.field-kit/proof/AC5-buy-rate.png`, `.field-kit/proof/AC5-buy-few.png`, `.field-kit/proof/AC5-buy-sold-out.png` — each state |
| 6 | ✅ | e2e "AC 6"; unit `countdown` | `.field-kit/proof/AC6-pay-near.png`, `.field-kit/proof/AC6-pay-expired.png` |
| 7 | ✅ | e2e "AC 7" (one request, JPEG body, navigation, storage cleared) | `.field-kit/proof/AC7-pay-checking.png` — checking line, drop disabled |
| 8 | ✅ | e2e "AC 8" (every code, a drop, `NOT_FOUND`, sold out); unit `slipRefusal` | `.field-kit/proof/AC8-pay-slip-used.png`, `.field-kit/proof/AC8-pay-mismatch.png`, `.field-kit/proof/AC8-pay-expired-sold-out.png` |
| 9 | ✅ | e2e "AC 9" | `.field-kit/proof/AC9-ticket-used.png` — two cards, the used one faded with "ใช้แล้ว 20:14" |
| 10 | ✅ | e2e "AC 10" (3 cases) | `.field-kit/proof/AC10-not-found-token.png`, `.field-kit/proof/AC10-not-found-event.png`, `.field-kit/proof/AC10-not-found-not-on-sale.png` |
| 11 | ✅ | e2e "AC 11"; unit hold storage, `buyView` | `.field-kit/proof/AC11-pay-reloaded.png` — pay step after reload |
| 12 | ✅ | e2e "AC 12" (no horizontal scroll, two columns at 1280) | `.field-kit/proof/AC12-buy-390.png`, `.field-kit/proof/AC12-buy-1280.png`, `.field-kit/proof/AC12-pay-390.png`, `.field-kit/proof/AC12-pay-1280.png`, `.field-kit/proof/AC12-ticket-390.png`, `.field-kit/proof/AC12-ticket-1280.png` |
| 13 | ✅ | e2e "AC 13" | `.field-kit/proof/AC13-buy-loading.png`, `.field-kit/proof/AC13-buy-load-error.png` |

## Disclosures
- **Spec vs reality gaps:** brief §4 cites `design.md` rows `:115`, `:118`, `:157`; BRIEF-151 moved them to `:118`, `:121`, `:160`. The same rows were edited.
- **Compromises:** P-10's `eventsFail` does what the older `eventsDown` control already does; both are kept (the locked `public-site.spec.ts` uses `eventsDown`, this brief names `eventsFail`). The footer's privacy link is also hidden on the pay step and the not-found block of the buy path, which have no consent row. CI skips e2e (*Gates*).
- **Callers affected:** `waitText` and `joinPhrases` are now exported, unchanged. `publicSiteHandlers` gained three routes and `GET /public/events` became async; `public-site.spec.ts` and `public-site.test.ts` re-run green.
- **Files outside the code map** (brief §4 / §9): `app/frontend/src/app/(public)/events/_components/PublicFooter.tsx` — the one-privacy-button rule extended to the ticket buy path (*Questions the brief did not answer*).
- **Worktree:** the session's edit guard only allows writes inside `.claude/worktrees/brief-146-3ec590`, so the brief branch is checked out there, not in `.worktrees/BRIEF-146` (that folder was created, then removed while it held only the seed commit's files).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/ticketing/design.md` (T⑤ row, two Code map rows). No new env key, no migration.
