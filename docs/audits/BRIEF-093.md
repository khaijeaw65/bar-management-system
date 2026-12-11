# Audit — BRIEF-093 Events foundation: events schema, event setup, venue profile and the public read endpoints (events slice E①)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-11 |
| **Brief revision** | 2 · **Audited S** `bbb0157` · **Lock commit** `4533394` |
| **Flags** | migration on existing rows · auth · new pattern (owner-accepted oversize) → MIG-1…4 · SEC-1…6 · TX-1…6 · INT-1, INT-3, INT-5 (S3) |
| **Recommendation** | PASS |

Read from the main checkout by ref (`git diff main...feat/BRIEF-093-events-cms-public`); handoff at `bbb0157`. Implementer tool: Claude Code — not the auditing tool.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `events-schema.e2e-spec.ts` AC 1 (tables, columns, FK, indexes, triggers, seeds) + down/up keeping a payment row · run proof revert → run |
| A2 | pass | `events-schema.e2e-spec.ts` AC 2 (grants, `/me/permissions`) · locked `iam-guard` / `iam-staff` / `iam-seed` at 25 / 27 / 14 + `reservation:write` |
| A3 | pass | `events-cms.e2e-spec.ts` AC 3 — sort 5 / 6, trim, inactive name reuse, seeded `Live` clash, reactivation clash `:83-84` |
| A4 | pass | `events-cms.e2e-spec.ts` AC 4 — replay same body, one row, `IDEMPOTENCY_KEY_REUSED` |
| A5 | pass | `events-cms.e2e-spec.ts` AC 5 — 7 bodies incl. another event's poster key (`:144`), count unchanged |
| A6 | pass | `events-cms.e2e-spec.ts` AC 6 `:159-166` · `event.service.ts` `verifyKindChange` |
| A7 | pass | `events-cms.e2e-spec.ts` AC 7 `:173-190` · `event.sql.ts` `WHOLE_BAR_OVERLAP` (`booked`, `arrived`) |
| A8 | pass | `events-cms.e2e-spec.ts` AC 8 — 200, `tmp/` key (`venue-profile.controller.ts` `@HttpCode(200)`) |
| A9 | pass | `events-cms.e2e-spec.ts` AC 9 — cover copied, venue 4 / 90 / 100.00, two 400s |
| A10 | pass | `events-cms.e2e-spec.ts` AC 10 — replay, 8 + 409 `VENUE_PHOTO_LIMIT`, soft delete with `deleted_by`, sort 9 |
| A11 | pass | `events-public.e2e-spec.ts` AC 11 — cache header `:87`, no staff-only / audit keys `:18`, `:108` |
| A12 | pass | `events-public.e2e-spec.ts` AC 12 — only future published ticketed / open, no `performerFee` `:140`, header `:125` |
| A13 | pass | `events-public.e2e-spec.ts` AC 13 — `closedDates` `:156`, exact keys `:157`, 400 without `public` cache `:162`, 409 `beyond_horizon` `:167` |
| A14 | pass | `events-cms.e2e-spec.ts` AC 14 — 12 staff routes 403, 4 unknown ids 404 |
| T1 | pass | every §6 row asserts bodies / rows / headers, not status only; failure cases in AC 3, 5, 7, 9, 10, 13, 14 |
| T2 | pass | lock `4533394` = first `test(BRIEF-093): acceptance (red)` in `git log main..bbb0157`, trailer `Approved-by: Field (e2e-change)`; red output is assertions (handoff); `git diff 4533394 bbb0157` on the 7 locked files is empty; no `.skip` / `.only` / `xit` |
| P1 | pass | protected paths: `app.module.ts` (import + entry only — §9 unlock) · 4 locked e2e edits = P-12 exactly, with the e2e-change trailer and an *Owner approvals* row · `docs/briefs/BRIEF-093…` (seed `1e1aba5`) · `docs/features/events-reservations/design.md` (*Slices* E① status + *Code map* rows only) · `docs/handoffs/…` |
| P2 | pass | runtime code ↔ `runproof` · migration + contracts ↔ `guard` · no screen files, `ui` off |
| P3 | pass | outside §4, disclosed with reasons: `venue-settings.service.spec.ts`, `domain/ports/venue-booking-settings.port.ts`, `infrastructure/venue/venue-booking-settings.adapter.ts` (CORE-01 review fix) |
| F: MIG-1 | pass | additive; `down` exact reverse, no `CASCADE` (`1764100000000-EventsCore.ts:50-89`); AC 1 down/up keeps a payment row |
| F: MIG-2 | pass | 3 `venue` columns with defaults / nullable (`:18-22`); seeds `:41-48`; AC 1 checks an existing venue row |
| F: MIG-3 | pass | P-15; nullable / defaulted columns; `payment.entity.ts` maps columns; handoff Q5 adds the rollout recompute note |
| F: MIG-4 | n/a | no type change |
| F: SEC-1 | pass | staff routes `@RequirePermissions('event:manage')`; public routes `@Public()` (`public.controller.ts:27-61`); AC 14 |
| F: SEC-2 | pass | unknown ids → 404 under lock; foreign image keys → 400 (`event-photo.service.ts` `nextKey`, `event.service.ts` `verifyNewPosterKey`); AC 5, 9 |
| F: SEC-3 | n/a | no token / session change |
| F: SEC-4 | pass | money strings validated by schema; nothing computed or charged |
| F: SEC-5 | pass | public reads use explicit column lists (`public-events.query.ts:9-30`), no fee / keys / audit / guest columns; AC 11–13 pin the bodies |
| F: SEC-6 | pass | P-16 — no CORS change in the diff |
| F: cache header (new pattern) | pass | set after the service returns via `@Res({ passthrough: true })` (`public.controller.ts:31-66`); 400 reply has no `public` cache (AC 13, run proof extra) |
| F: TX-1 | pass | Idempotency-Key on `POST /events` and photos; gallery count under the profile lock (`venue-profile.service.ts` `insertPhoto`); category 23505 → 409 (`event-category.typeorm-repository.ts:57-61`) |
| F: TX-2 | pass | `lockById` `FOR UPDATE OF e` (`event.typeorm-repository.ts:31`); profile `lock()` before reading the cover / counting photos |
| F: TX-3 | pass | the 23505 leaves the transaction as a typed error (`event-category.typeorm-repository.ts:57`) |
| F: TX-4 · INT-5 | pass | S3 `attach` / `discard` / `release` outside the private `@Transactional()` methods (`event.service.ts:31-50`, `venue-profile.service.ts` `put`, `addPhoto`); no emit (Rev 2 P-9) |
| F: TX-5 | pass | AC 4 and AC 10 replays; P-18 stored-body note |
| F: TX-6 | pass | handoff *Callers affected* (venue settings e2e 23/23, full run 433/433) |
| F: INT-1 · INT-3 | pass | `urlFor` never fails a read; `removeQuietly`; S3 errors on attach surface as 400 / filter envelope (existing pattern) |
| R1 | pass | NEST-02 ports (5); NEST-45; NEST-50 `save()` / soft delete; NEST-54; NEST-55; NEST-56 entities extend `BaseEntity`; CORE-01: no `as unknown as` in `modules/events/**` after the review fix |
| D1 | pass | `events-reservations/design.md` *Slices* E① + *Code map* rows; no INVARIANTS row touched (I-1 / I-3 enforcement lands with E② / E③). Cowork leftover: *As-is* — *Outside the checklist* 6 |
| D2 | pass | gates with exits (one load flake re-run, disclosed), lock proof, run proof with two isolation deviations explained, Builder's choices inside bounds, 6 questions, callers affected |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | PS4 reads `reservation` without a lock, so a whole-bar booking confirmed by E② / E④ between the check and the commit is not seen (handoff review #12). No write path exists yet. | `event.sql.ts` `WHOLE_BAR_OVERLAP` | put the shared lock (the night's whole-bar row, I-1) into the E② / E④ briefs as a Pre-decided item · or accept |
| 2 | `risk` | Reverting `EventsCore` drops `payment.reservation_payment_id`; once E⑦ writes it, a revert loses the deposit links. | `1764100000000-EventsCore.ts:63-64` | note in the E⑦ brief (revert only before E⑦ data exists) · or accept |
| 3 | `taste` | Staff `VenuePhoto.url` is `string | null` (signing can fail); public photos that cannot be signed are left out (handoff Q2). Mirrors the menu photo URL. | contracts `events.ts` | accept · or make staff `url` non-null |
| 4 | `taste` | A fifth port `IVenueBookingSettings` + adapter folder `infrastructure/venue/` (handoff Q6), added to remove a CORE-01 cast. Clean, but not in the §4 map. | `domain/ports/venue-booking-settings.port.ts` | accept (map it in design *Code map* at the next docs pass) |
| 5 | `risk` | Load-induced e2e flakes again (`push-delivery` 400, `menu-photos` 501) at host load 37; both passed on re-run. Same class as BRIEF-089 Outside 3. | handoff *Gates* | per-worktree test DB is now used (`bar_test_brief093`); consider making that the default in `/execute` · or accept |
| 6 | `risk` | Cowork-owned: `events-reservations/design.md` *As-is* still says "None — new feature"; update after merge. | `design.md:15` | apply on a docs branch after merge |

## Next
▶️ **Next → Claude Code (host)** · model standard · effort low — audit PASS, package the report
```text
ship BRIEF-093
```

## Re-audit — 2026-12-11 · `838fe71` · round 1
Auditor: Cowork (separate tool)
Scope: the merge of `main` @ `3c39e84` (BRIEF-096) into the branch, commit `838fe71` only (audit.md §4). No `## FIX` items existed; this round only re-bases the PASS on the new `main`.

| Row | Result | Evidence |
|---|---|---|
| Merge shape | pass | `838fe71` parents `bbb0157` + `3c39e84` (merge, no rebase); lock `4533394` keeps its SHA |
| Shared files | pass | `create-openapi-document.ts`: both modules' controllers and service stubs present (diff vs `3c39e84` adds exactly the 4 events controllers + 4 stubs); `migrations.ts`: `EventsCore1764100000000` after BRIEF-096's list; `openapi.json` regenerated byte-identical, `openapi:check` 0 |
| Net diff vs `main` | pass | `git diff 3c39e84 838fe71` touches the same file set as the audited `git diff eddb00a bbb0157` — the merge adds no BRIEF-093 change |
| T2 lock | pass | `git diff 4533394 838fe71` on the 7 locked files is empty; `check-lock.sh` pass |
| Gates | pass | handoff *Fix round 1*: contracts, backend lint / typecheck / unit, frontend, mobile, `openapi:check` all 0; e2e 62 / 457 green on isolated DB + Redis (two earlier runs red from a shared-Redis flush and one timing test outside both diffs, disclosed); CI run 48802599900 |

Result: **PASS** stands. *Outside the checklist* 5 (load / shared-Redis flakes) recurs — the isolated Redis used here is worth making the default.

▶️ **Next → Claude Code (host)** · model standard · effort low
```text
ship BRIEF-093
```
