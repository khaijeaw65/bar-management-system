# Handoff — BRIEF-140 Ticket tables, door permission and sale settings on the event (ticketing T①)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 2 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-140-ticketing-schema-sale-settings` (worktree `.claude/worktrees/brief-140-c4cae0` — see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `766c4cc` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49119857435 — green (`checks`, `lock`, `ci`); e2e skipped by `SKIP_E2E` (see *Gates*)

## Gates
All through `scripts/field-kit/run.sh` from the worktree root at `a0f6dd1` (`origin/main` @ `a2844e1` merged). After the history rewrite (see *Disclosures*) the branch merges `origin/main` @ `1b5f72c` in `8e24429`; `git diff a0f6dd1 HEAD -- app` is empty (the extra `main` commit is docs only), so these results stand for this tree; logs in `.field-kit/logs/g-*.log`. Backend e2e ran on its own database `bar_test_brief140` (dropped `WITH (FORCE)` first; this branch adds a migration) and its own Redis (`redis140`, `:6440`), with no dev backend running.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint · typecheck · unit | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 25 files · 357 passed |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint && … typecheck && … test --maxWorkers=50%` | 0 | 152 files · 835 passed |
| Backend e2e (brief's 8 files) | `PGDATABASE_TEST=bar_test_brief140 REDIS_URL=redis://localhost:6440 pnpm --filter @bar/backend test:e2e test/tickets-schema.e2e-spec.ts test/events-sale-settings.e2e-spec.ts test/iam-seed.e2e-spec.ts test/updated-at-trigger.e2e-spec.ts test/events-cms.e2e-spec.ts test/iam-guard.e2e-spec.ts test/iam-staff.e2e-spec.ts test/events-schema.e2e-spec.ts` | 0 | 8 files · 63 passed |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` unchanged after export |
| Frontend typecheck · unit | `pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test` | 0 | 142 files · 749 passed |
| Frontend lint | `pnpm --filter @bar/frontend lint` | 0 | (run at Step 5, `876b574`; no frontend file changed after) |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |

**CI does not run e2e right now** (repo variable `SKIP_E2E=true`; the lock-commit run logs "e2e SKIPPED … this green is NOT e2e proof"). The workflow keeps the full suite off this machine (`workflow.md` §3 step 4, "Light machine, heavy CI"), so the full backend e2e suite has **not** run on the finished branch anywhere. What did run: the brief's 8 e2e files above, plus — by accident at Step 0 (a stray `--` made vitest ignore the file filter) — the whole suite on the lock commit, where the 88 files this brief does not touch passed (`../../../.field-kit/state/BRIEF-140-step0-red.log`). Specs that could break from this change and were checked by hand: every spec that runs `EventsCore.down` (only `events-schema`, `updated-at-trigger` — both in the lock) and every permission count (`iam-seed`, `iam-guard`, `iam-staff`, `iam-admin` derives from `PERMISSION_CODES`, frontend `PoliciesScreen.test.tsx` reads mocks). No `--no-verify`.

## Acceptance lock
Lock commit `139757f` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49116537180 — green, but e2e skipped (above). Local red run (log copied to `../../../.field-kit/state/BRIEF-140-step0-red.log`), every failure an assertion about the missing behaviour:
```text
tickets-schema  AC 1   AssertionError: expected [] to deeply equal [ 'ticket', 'ticket_hold' ]
tickets-schema  AC 1   AssertionError: TicketingCore1764500000000 is registered in migrations.ts
tickets-schema  AC 2   AssertionError: expected [] to deeply equal [ { …(2) }, { …(2) }, { …(2) } ]
events-sale     AC 3/4/5/7  Error: expected 201 "Created", got 400 "Bad Request"   (strictObject refuses the sale keys)
events-sale     AC 6   AssertionError: expected { …(15) } to match object { ticketPrice: null, …(3) }
events-schema   AC 1   AssertionError: TicketingCore1764500000000 is registered in migrations.ts
updated-at      AssertionError: expected [ …(34) ] to deeply equal [ …(35) ]  ·  TicketingCore1764500000000 is registered
iam-seed        AssertionError: expected [ 'inventory:open_container', …(13) ] to deeply equal [ …(14) ]  (- "ticket:check_in")
iam-guard       expected [ 'event:manage', …(25) ] to have a length of 27 but got 26
iam-staff ×4    expected [ … ] to have a length of 15 but got 14
```
Already true before the build: none.

Names used (never guessed):
- `ticket_hold` / `ticket` columns, types, nullability, `CHECK`s and `UNIQUE`s → `docs/schema.sql:966-996`
- `event.ticket_price`, `early_bird_price`, `early_bird_until`, `capacity`, `max_per_order`, `max_per_phone` → `1764100000000-EventsCore.ts:203-208`
- policy ids `…a0001` / `…a0002` / `…a0003` → `default-groups.ts:14-17` (`DEFAULT_POLICY_IDS.all / manager / staff`)
- `insertStaff`, `staffSession`, `clearStaffAndVenue` → `test/staff-session.ts:7, 27, 34`; category `DJ` → `staff-session.ts:66`
- `POST` / `PATCH /api/events` body → `EventWriteSchema` `contracts/src/schemas/events.ts:57`; response `EventSchema` `:82`
- `GET /api/me/permissions` → `data.permissions` (`MyPermissionsSchema` `permissions.ts:42`)
- error envelope `code` / `message` / `data` → `docs/rules/backend.md` *API Response*; the AC 5 message and `data` → brief P-4
- `registeredMigration` pattern → `test/finance-schema.e2e-spec.ts:184`; fixture SQL (`md5(i::text) || md5((i + 1000)::text)`, `'T' || lpad(…)`) → brief §6

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `139757f` | the lock: P-6 edits to `iam-seed`, `iam-guard`, `iam-staff`, `updated-at-trigger`, `events-schema` (brief §9 P-6, Field 2026-12-13) | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `baed8c2` | `events-sale-settings.e2e-spec.ts` AC 7 — drop the two `GET /api/events/:id` calls (no such route); Field chose option A in session | 2026-12-13 |
| `Approved-by: Field (session)` | `f9bb9dd` | brief Rev 2 — AC 7, §6 row AC 7, §7 run proof read the list; *AC changes, Rev 2* table; changelog row | 2026-12-13 |
| `Approved-by: Field (session)` | `eed9509` | brief: lesson ID `BRIEF-140-L1` → `BRIEF-140-L-1` in *AC changes, Rev 2* (Field's prefix `BRIEF-###-L-n`); approved with the rewrite below | 2026-12-13 |

## Pre-handoff review
`Reviewed: subagent · sonnet (builder: opus) · 0 Must fixed · 4 Suggest open · 2026-12-13` — open Suggests: (1) a unit case for an `open` PATCH that keeps stored caps; (2) `toEventView` spreads the mapped domain record (NEST-16 read strictly → map fields one by one); (3) fill this line (done); (4) `SKIP_E2E` already disclosed in *Gates*. CODE-1 rows A T P F U R, CODE-2, CODE-3, CODE-4 (DDL column-for-column vs `schema.sql:966-996`, down order, no CASCADE) found nothing to fix.

## Brief check
`pass · 2026-12-13` (execute §1b) — gaps found: 0 at the brief check (one process note: a new-migration branch runs e2e on `bar_test_brief140`, not the shared `bar_test`). **Missed:** AC 7 / §7 named `GET /api/events/:id`, which does not exist — found at Step 5, sent to Field, closed as brief Rev 2 (option A) and lesson `BRIEF-140-L-1`. Gate baseline on `main`: green (`ci-wait.sh origin/main --no-wait` → green on `4477826`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| How `GET /events` computes the counts | scalar subqueries in `EVENT_VIEW_SELECT` (`event.sql.ts`), one statement for the list; `findById` uses the same select | one SQL for the list; no per-event query |
| SQL text of the counts | one `soldCount` / `heldCount` fragment builder used by both the list select (`e.id`) and `TICKET_COUNTS` (`$1`), `::int` casts | the P-4 counts written once; ints come back as numbers |
| Counts under the lock | `ticketCounts(id)` is a separate statement after `lockById` (not part of the `FOR UPDATE` select) | a statement's snapshot is taken before it waits on the lock, so counts in the locking select could be stale; a later statement in the same transaction sees committed holds |
| File split | `application/event-sale-fields.ts` (merge + rules + capacity check, function-only file); new domain types `IEventSaleFields`, `ITicketCounts`, `IEventView` in `events.types.ts`; `IEventRecord extends IEventSaleFields` | inside the module; `event.service.ts` 209 lines, 4 injections (NEST-70 / 71) |
| Early bird with no regular price | refused with `ราคา early bird ต้องน้อยกว่าราคาปกติ` | P-4's "early bird < price" cannot hold without a price |
| Money compare | `toSatang` (`common/money.ts`) | exact for 2-decimal strings |
| Unit-test structure | `event-sale-fields.spec.ts` beside the file; 5 new cases in `event.service.spec.ts` | `*.spec.ts` beside the file |

## Questions the brief did not answer
- P-5 gives one message for `buyerName` (`กรุณากรอกชื่อ`, for blank). The over-100 message is `ชื่อยาวเกิน 100 ตัวอักษร`, following the other length messages in contracts — T②'s screen may want different copy.
- §7 runs `pnpm seed:staff` with no arguments; it exits 1 (it needs `--line-user-id` / `--name`). Demo login provisions its own users, so the run proof skipped it.
- §5's e2e command passes `--` before the file list; with this pnpm that makes vitest run the whole suite. The gates above drop the `--`.

## Read beyond the Read list
- `docs/rules/reviews.md` §1, §5 and `docs/handoffs/_TEMPLATE.md` — the review and handoff format.
- `app/backend/test/finance-schema.e2e-spec.ts`, `events-cms.e2e-spec.ts` — the setup the specs mirror (named in §6).
- `app/backend/src/modules/events/infrastructure/http/events.controller.ts` — to find the 404 (no `GET /events/:id`).
- `app/frontend/src/mocks/events.ts`, `PoliciesScreen.test.tsx`, contracts `iam-admin.test.ts`, backend `iam-admin` / `void-comp` e2e — permission-count and `Event`-shape users.
- `docs/handoffs/BRIEF-126.md`, `BRIEF-131.md` and `docs/rules/workflow.md` — how `SKIP_E2E` is reported.

## Run proof
Stack: the running `infra-postgres-1` with a throwaway database `bar_brief140` (created, then dropped `WITH (FORCE)`), own Redis `redis140` `:6440`, API = `node --env-file=.env dist/main.js` with `PGDATABASE=bar_brief140`, `PORT=3011`, `NODE_ENV=local` — not the shared dev `bar`, so no other branch's dev DB gets this migration. `migration:run` ran every migration incl. `TicketingCore1764500000000`; `seed:venue` ok; health 200. Requests (brief §7 Rev 2), results match every expected row:
- `POST /api/events` ticketed with the six sale values → id; `GET /api/events` row: `ticketPrice "300.00"`, `earlyBirdPrice "250.00"`, `capacity 80`, `maxPerOrder 6`, `maxPerPhone 10`, `ticketsSold 0`, `ticketsHeld 0`.
- `PATCH` whole form + `maxPerOrder 11` (no `maxPerPhone`) → 400 `VALIDATION_ERROR` `สูงสุดต่อครั้งต้องไม่เกินสูงสุดต่อเบอร์` (11 > stored 10).
- staff demo login → `GET /api/me/permissions` lists 15 codes incl. `ticket:check_in`.
API stopped right after (task stopped, `:3011` free), database dropped. Transcript: `.field-kit/proof/runproof-BRIEF-140.txt` (untracked). No screen (UI none).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `tickets-schema.e2e-spec.ts` AC 1 ×2 (columns, checks, unique keys, one trigger; `down` → gone incl. permission + grants, `up` again) · `updated-at-trigger` + `events-schema` down/up chains | n/a (no screen) |
| 2 | ✅ | `tickets-schema.e2e-spec.ts` AC 2 (grants on `…a0001/2/3`, each `/me/permissions` lists it) · `iam-seed`, `iam-guard`, `iam-staff` · run proof (staff) | n/a |
| 3 | ✅ | `events-sale-settings.e2e-spec.ts` AC 3 (201 body + `SELECT` of the six columns) · run proof | n/a |
| 4 | ✅ | `events-sale-settings.e2e-spec.ts` AC 4 · `event.service.spec.ts` "keeps the stored sale values" | n/a |
| 5 | ✅ | `events-sale-settings.e2e-spec.ts` AC 5 (exact message + `data`, nothing saved; 72 → 200) · `event-sale-fields.spec.ts` `verifyCapacityCoversSales` | n/a |
| 6 | ✅ | `events-sale-settings.e2e-spec.ts` AC 6 (9 bodies on `POST` and on `PATCH` of a fresh event; count / row unchanged) · `event-sale-fields.spec.ts` rule table · run proof (`maxPerOrder 11`) | n/a |
| 7 | ✅ (Rev 2) | `events-sale-settings.e2e-spec.ts` AC 7 (`GET /api/events`: ticketed 68 / 4, open nulls + caps 6 / 10 + 0 / 0) | n/a |
| 8 | ✅ | `tickets.test.ts` (every P-5 schema, P-3 codes in `ErrorCodeSchema`, error data in `ApiErrorDataSchema`) · `permissions.test.ts` (30) · `iam-admin.test.ts` (catalog = codes) | n/a |

## Disclosures
- **Spec vs reality gaps:** AC 7 / §7 named `GET /api/events/:id`, which does not exist → Field option A, brief Rev 2, `baed8c2`, lesson `BRIEF-140-L-1`. Brief §5 expects CI to run the full e2e; CI skips it (`SKIP_E2E`), see *Gates*.
- **Compromises:** Step 3's commit (`245e93a`) wires the service so the branch typechecks at every commit: sale keys are stored but not yet validated there (edit keeps stored, create takes the defaults); Step 4 (`d8f78fb`) replaces that with the P-4 merge + rules.
- **History rewrite (Field's OK, session, 2026-12-13):** the first S (`b5bae37`) went red on CI job `lock` — `a0f6dd1` changed the brief's lesson ID without `Approved-by: … (session)`, and `check-lock.sh` fails on such a commit for good. Field chose to rebuild only the commits after `f9bb9dd` with a force-with-lease push: merge `c208c5f` → `8e24429` (now with `main` @ `1b5f72c`), `a0f6dd1` split into `eed9509` (brief hunk, with the trailer) + `ac31ec9` (design.md, lessons.md), handoff recommitted. The lock `139757f` and every build commit keep their SHAs; nothing had been audited. Old tip kept locally as `backup/BRIEF-140-pre-rewrite`. First S's CI run: https://github.com/khaijeaw65/bar-management-system/actions/runs/49119051273.
- **Worktree path:** this session's worktree guard refuses file writes outside `.claude/worktrees/brief-140-c4cae0`, so the brief branch lives there instead of `.worktrees/BRIEF-140` (created first, then removed with its one commit kept on the branch). The audit reads the branch by ref; the report goes into this worktree.
- **Callers affected:** `IEventRepository.list` / `findById` now return `IEventView` (only `EventService` calls them); `lockById` / `lockByReservation` unchanged apart from the six extra columns (whole-bar spec fake updated). `insertPrivate` leaves the caps to the column defaults. `events-cms` e2e re-run green.
- **Files outside the code map** (brief §4 / §9): `docs/lessons.md` — the `BRIEF-140-L-1` row Field asked for (lesson skill: rides with the brief's next commit). `docs/briefs/BRIEF-140-…md` — Rev 2 on Field's OK.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/ticketing/design.md` (T① ✅ built, contracts code-map row, *Contract additions — BRIEF-140 answers*); `docs/api/openapi.json` regenerated. Migration `TicketingCore1764500000000` (new tables + permission only). No env keys. DR-066 stays in the main checkout (BRIEF-141 carries it).
