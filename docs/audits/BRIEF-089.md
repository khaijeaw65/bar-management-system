# Audit — BRIEF-089 Slip ledger: record every spent transfer slip in `used_slip` (events slice E⑤, DR-041)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-11 |
| **Brief revision** | 1 · **Audited S** `89966f9` · **Lock commit** `09284c8` |
| **Flags** | migration on existing rows · money · concurrency/tx (owner-accepted oversize) → MIG-1…4 · SEC-1…6 · TX-1…6 |
| **Recommendation** | PASS |

Read from the main checkout by ref (`git diff main...feat/BRIEF-089-slip-ledger`); handoff at `89966f9`. Implementer tool: Claude Code — not the auditing tool.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `slip-ledger.e2e-spec.ts` "AC 1: creates used_slip exactly as schema.sql…" — 4 columns with types / lengths / nullability / `now()` default, `used_slip_pkey`, 3 owner types accepted and `'bill'` → `23514`, no trigger · run proof: second insert of `RP-1` → `used_slip_pkey` |
| A2 | pass | "AC 2: down drops used_slip; up back-fills…" — `to_regclass` null after `down`; after `up` exactly `LEDGER-OLD` at `paid_at` and refunded `LEDGER-OLD2` at `created_at`; cash bill absent · run proof revert → run, counts 3 = 3 |
| A3 | pass | "AC 3: a matched slip completes the bill…" — 200, `completed`, ledger `[{ payment, id }]`; rescan 409 `INVALID_STATE_TRANSITION`, still 1 row |
| A4 | pass | "AC 4: a reference already spent by another owner…" — 409 `SLIP_ALREADY_USED`, `data` null, `pending`, 1 REJECT containing `LEDGER-TAKEN`, `ticket_hold` row kept · unit `payment.service.spec.ts` "leaves the bill unsaved and audits one REJECT…" |
| A5 | pass | "AC 5: two bills scanned with one slip at once…" — `[200, 409]`, one `completed`, ledger row = winner |
| A6 | pass | "AC 6: a slip refused by a bill check is not spent…" — 422, 0 rows; second bill 200, row = bill B |
| A7 | pass | handoff *Gates*: e2e 50 / 352 twice in a row on one DB (exit 0, 0) · unit 372 · CI `e59e10d` run 48739722592 green · locked `payment-slip.e2e-spec.ts` unchanged |
| T1 | pass | every §6 row has a test asserting rows / status / body, not only the status code; failure cases AC 1 (23514), 4, 5, 6 present |
| T2 | pass | lock `09284c8` = first `test(BRIEF-089): acceptance (red)` in `git log main..89966f9`; holds only the spec; red output is assertions (handoff *Acceptance lock*); `git diff 09284c8 89966f9 -- app/backend/test/slip-ledger.e2e-spec.ts` empty; no `.skip` / `.only` / `xit` added |
| P1 | pass | protected paths in the diff: `docs/briefs/BRIEF-089-slip-ledger.md` (seed `ae7dae0`, unchanged from Ready), `docs/features/payments/design.md` (only the two rows Step 4 names), `docs/handoffs/BRIEF-089.md` (executor-owned); no `Approved-by` trailer needed; locked e2e untouched |
| P2 | pass | runtime code ↔ `runproof` on · migration ↔ `guard` on (P-3) · no screen files, `ui` off |
| P3 | pass | every file is in §4, a test path, or the brief / handoff (disclosed under *Files outside the code map*) |
| F: TX-1 | pass | PK insert with no `ON CONFLICT` (`slip-ledger.typeorm-repository.ts:9`, `:18`); AC 5 |
| F: TX-2 | pass | the insert is the check — no read first (`payment.service.ts:192-193`) |
| F: TX-3 | pass | `isSpent` → `DomainException` leaves `@Transactional() completeFromSlip` (rollback); `recordRejection` runs in its own transaction from `verifySlip` (unchanged `:136-140`); AC 4 proves the REJECT row persists |
| F: TX-4 | pass | EasySlip call unchanged, outside the transaction (`payment.service.ts:125`) |
| F: TX-5 | pass | AC 3 rescan → 409, ledger unchanged; AC 6 retry after 422 → 200, one row |
| F: TX-6 | pass | handoff *Callers affected*: `verifySlip` ← `PaymentsController.verifySlip` only; DI consumers covered by AC 7 |
| F: SEC-1 · SEC-2 · SEC-3 · SEC-6 | n/a | no route, ownership, token or origin change (`payments.controller.ts` untouched) |
| F: SEC-4 | pass | receiver / amount checks run before the spend (`payment.service.ts:182-191`); AC 6; unit "does not spend a slip that fails the receiver or amount check" |
| F: SEC-5 | pass | no new log line; 409 carries `errorData` null (`slip-ledger.typeorm-repository.ts:20`, unit "maps the used_slip primary-key violation…"); fixtures use fake refs |
| F: MIG-1 | pass | additive table; `down` = `DROP TABLE used_slip` (`1763800000000-SlipLedger.ts:26-28`); AC 2 down/up; run proof run → revert → run |
| F: MIG-2 | pass | back-fill every non-null `slip_trans_ref`, `COALESCE(paid_at, created_at)` (`:18-23`); AC 2 refunded / null `paid_at` case |
| F: MIG-3 | pass | P-7 accepted window; old code never touches `used_slip`; `payment.slip_trans_ref UNIQUE` kept |
| F: MIG-4 | pass | `VARCHAR(100)` on both sides (`1762200000000-Payments.ts:39`, `SlipLedger.ts:12`); no type change |
| R1 | pass | NEST-02 port `ISlipLedger` (`slip-ledger.port.ts:10`); NEST-54 working `down`, tested; NEST-55 no reuse after the constraint error; NEST-56 no entity for an append-only table (P-5); CORE-02 non-matching errors rethrown (unit). CORE-01 cast in the repository spec and NEST-71 count: see *Outside the checklist* 1–2 |
| D1 | pass | `payments/design.md` I-2 row and Code map row updated (`e59e10d`); INV-06 enforced by `used_slip_pkey` + kept `payment.slip_trans_ref UNIQUE`. Cowork-owned leftovers listed under §2 Out — see *Outside the checklist* 6 |
| D2 | pass | gates with exits, lock proof, run proof, Builder's choices inside their bounds, disclosures, callers affected, questions |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A4 | brief §3 AC 4 ("existing row unchanged — same owner") | Suggest | `app/backend/test/slip-ledger.e2e-spec.ts` AC 4 (`kept[0]?.owner_type`) | Current: asserts the kept row's `owner_type` only → Updated (next time the file is unlocked for a reason of its own): also assert `owner_id` equals the inserted id. Not worth an e2e-change on its own. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | CORE-01 bans `as unknown as` with no exception for test doubles, yet 26 spec files on `main` use it to fake classes with private members (`TransactionHost`, `ClsService`). This brief followed the named pattern. The rule and the practice disagree. | `slip-ledger.typeorm-repository.spec.ts:21` · `table-seat.typeorm-repository.spec.ts:35` | add a narrow test-double exception to `core.md` CORE-01 · or accept as is |
| 2 | `risk` | `PaymentService` now has 12 constructor injections (NEST-71 limit 5; 11 before this brief, the 12th pre-decided by P-1) and sits at the NEST-70 300-line edge (import collapsed to fit). E⑥ / T③ will add more slip paths. | `payment.service.ts:56-68` | split slip verification into its own service in E⑥'s brief · or accept |
| 3 | `risk` | All worktrees share one `bar_test` database and Redis DB; two sessions running e2e at once clear each other's rows (handoff *Gates*). | `vitest.config.e2e.ts` · `test/global-setup.ts` | `/lesson` + small chore brief (per-worktree test DB / Redis prefix) · or accept |
| 4 | `risk` | Handoff asks Field to confirm the baseline reading: local e2e red from load-induced timeouts, CI green on identical code — builder went on. | handoff *Brief check* | confirm "CI result wins when local red is timeouts only" and write it into workflow §3.3 · or keep "any red is a stop" |
| 5 | `taste` | Comment on the spend call repeats P-2's lock order — fine as a pointer for E⑥ / T③. | `payment.service.ts:192` | — |
| 6 | `risk` | Cowork-owned leftovers from brief §2 Out, not yet done: `docs/erd.html` `used_slip` tag Approved → Built and the built / approved counts in `CLAUDE.md` / `AGENTS.md` (protected — Field's OK on the diff); `payments/design.md` *Rules* "Planned (DR-041)" bullet → built wording, *Changed by* + BRIEF-089, *Not applicable* drop "backfill". | `docs/features/payments/design.md:11`, `:97`, `:115` | apply on a docs branch after merge |

## Next
▶️ **Next → Claude Code (host)** · model standard · effort low — audit PASS, package the report
```text
ship BRIEF-089
```
