# BRIEF-089 — Slip ledger: record every spent transfer slip in `used_slip` (events slice E⑤, DR-041)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [design](../features/events-reservations/design.md) *Slices* E⑤ · `payments` (built) → [design](../features/payments/design.md) · [DR-041](../decisions/DR-041-slip-ledger-reservation-payment.md) Option A |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | none (`main` @ 2fd5c4a — BRIEF-087 merged; no overlap with this code map) · **Unblocks** events E⑥ (deposit + fee), ticketing T③ (slip → issue) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high (owner-accepted oversize) |
| **Flags** | migration on existing rows (hard — back-fill from `payment`) · money (hard — slip spent once, INV-06) · concurrency/tx (hard — two scans race on the primary key) — **owner-accepted oversize** (Field, in session, 2026-12-11: E⑤ back-fill + money, `events-reservations/design.md:164`; concurrency/tx is the same primary-key guard, folded in — Field, in session, 2026-12-11) |

## 1. Goal
A transfer slip can pay only once across the whole system, enforced by the database. Today only bills are guarded (`payment.slip_trans_ref UNIQUE`). This brief adds the shared ledger table `used_slip` (a "ledger" = one row per spent slip), copies every slip already spent on a bill into it, and makes the existing bill slip check (`POST /payments/:id/verify-slip`) write to it in the same transaction. Deposits, fees and ticket holds plug into the same ledger later (E⑥, T③). Requirements: payments I-2, INV-06; DR-041 Locks (`payments` line).

## 2. Scope
**In:**
- Migration `1763800000000-SlipLedger.ts`: create `used_slip` exactly as `docs/schema.sql:680-687`, back-fill it from `payment` (P-3), `down` drops it.
- A port `ISlipLedger` and its TypeORM implementation in the payment module (P-1).
- `PaymentService.completeFromSlip()` writes the ledger row inside its existing transaction (P-2).
- Test helper `clearStaffAndVenue` empties `used_slip` (P-6).
- `docs/features/payments/design.md` *Invariant enforcement* I-2 row and *Code map* row (Step 4).

**Out:**
- Deposit / fee / ticket slip endpoints → E⑥, T③. They also add `ISlipLedger` to the payment module `exports` (P-1).
- `mark-paid` (cash / manual confirm): it sets no slip reference, so it never touches the ledger.
- Any change to `payment.slip_trans_ref UNIQUE` (DR-041: it stays).
- Contracts, OpenAPI, routes, error codes: none change. `SLIP_ALREADY_USED` already exists (`app/packages/contracts/src/schemas/errors.ts:29`).
- `docs/schema.sql`: `used_slip` is already there.
- `docs/features/INVARIANTS.md`: INV-06 already lists `used_slip`; no change.
- `docs/erd.html` (`used_slip` card tag Approved → Built) and the built / approved table counts in `CLAUDE.md` / `AGENTS.md` (protected) → Cowork at audit, with Field's OK.
- The *Rules* bullet "Planned (DR-041)", the *Changed by* header and *Not applicable · backfill* in `payments/design.md` → Cowork at audit.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Migrations run on a database at `main` | Table `used_slip` exists with exactly the columns, types, defaults, primary key and `owner_type` CHECK of `schema.sql:682-687`. It has no `updated_at` trigger and no audit columns. |
| 2 | A completed bill paid by slip, a slip bill later marked `refunded` with no `paid_at`, and a bill paid in cash exist, then `SlipLedger` runs `down` and `up` | After `down`: no `used_slip` table. After `up`: exactly one `used_slip` row per `payment` row with a non-null `slip_trans_ref` — `owner_type 'payment'`, `owner_id` = the payment id, `used_at` = the payment's `paid_at`, or its `created_at` when `paid_at` is empty. The cash bill has no row. |
| 3 | A pending PromptPay bill is confirmed by a matched slip (`verify-slip` → 200) | The bill is `completed` and `used_slip` holds exactly one row for that reference: `owner_type 'payment'`, `owner_id` = the bill id. Scanning the same bill again → 409 `INVALID_STATE_TRANSITION` and still one row. |
| 4 | The slip's reference is already in `used_slip` under another owner (`ticket_hold`, a random id) and is scanned for a pending bill | 409 `SLIP_ALREADY_USED` with `data: null` (the error envelope, `http-exception.filter.ts:58`). The bill stays `pending`, one `REJECT` audit row is written for it with the `transRef`, and the existing `used_slip` row is unchanged (same owner). |
| 5 | Two pending bills are scanned with the same slip at the same time | One 200 and one 409 `SLIP_ALREADY_USED`. Exactly one bill is `completed`, and the only `used_slip` row for that reference belongs to it. |
| 6 | A slip passes EasySlip but fails a bill check (amount short, 422), then the same reference is scanned for a second bill with the right amount | No `used_slip` row after the 422. The second scan → 200, and the single `used_slip` row belongs to the second bill. |
| 7 | The whole existing suite runs | All existing unit and e2e tests stay green, including the locked `payment-slip.e2e-spec.ts`, also on a second run against the same database. |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/providers/database/migrations/1763800000000-SlipLedger.ts` (new) | P-3 DDL + back-fill, `up` / `down` |
| `app/backend/src/providers/database/migrations.ts` | import (after `:15`) and register `SlipLedger1763800000000` (after `:44`) |
| `app/backend/src/modules/payment/domain/ports/slip-ledger.port.ts` (new) | `export abstract class ISlipLedger` + its input type (P-1) |
| `app/backend/src/modules/payment/infrastructure/persistence/slip-ledger.typeorm-repository.ts` (new) | `SlipLedgerTypeormRepository`: raw `INSERT`, maps the primary-key violation (P-4) |
| `app/backend/src/modules/payment/infrastructure/persistence/slip-ledger.typeorm-repository.spec.ts` (new) | P-4 error mapping (pattern: `venue/infrastructure/persistence/table-seat.typeorm-repository.spec.ts`) |
| `app/backend/src/modules/payment/payment.module.ts` | provide `SlipLedgerTypeormRepository` + `{ provide: ISlipLedger, useExisting: SlipLedgerTypeormRepository }` (as `:39-40`, `:48-49`) — not exported |
| `app/backend/src/modules/payment/application/payment.service.ts` | inject `ISlipLedger` (last constructor parameter, after `:68`); call it in `completeFromSlip()` (P-2) |
| `app/backend/src/modules/payment/application/payment.service.spec.ts` | the 5 `new PaymentService(` calls (`:46`, `:233`, `:275`, `:311`, `:384`) get a ledger fake; new unit cases (Step 3) |
| `app/backend/test/staff-session.ts` | `clearStaffAndVenue` (`:34`) deletes `used_slip` first (P-6) |
| `app/backend/test/slip-ledger.e2e-spec.ts` (new) | AC 1–6 |
| `docs/features/payments/design.md` | Step 4: *Invariant enforcement* I-2 row (`:104`) and a *Code map* row for the ledger (`:81-89`) only |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-041-slip-ledger-reservation-payment.md` | Option A *Under the hood* + *Migration* · *If Approved — Locks* (`payments` bullet) · Decision | the rule this brief builds |
| `docs/features/payments/design.md` | *Flow* (`:38-65`, transaction boundary) · *Rules* (`:93-97`) · *Invariant enforcement* (`:99-105`) | where the insert goes; rows Step 4 updates |
| `docs/features/payments/requirements.md` | *Invariants* I-2 (`:56`) | the invariant |
| `docs/features/INVARIANTS.md` | INV-06 row | what touches it |
| `docs/schema.sql` | `:680-687` | exact DDL to copy |
| `docs/rules/backend.md` | NEST-02 (`:284`) · NEST-54 (`:658`) · NEST-55 (`:669`) · NEST-56 exceptions (`:246`, `:689`) | port naming, migration, transaction and entity rules |
| `docs/rules/audit.md` | §3 TX-1…TX-6 · SEC-5 · MIG-1…MIG-4 | flag checklists the audit answers |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
[ -f app/backend/.env ] || cp app/backend/.env.example app/backend/.env
pnpm install
pnpm --filter @bar/contracts build
```
**Gates:**
```bash
pnpm --filter @bar/backend lint
pnpm --filter @bar/backend typecheck
pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
```
Run `test:e2e` with no dev backend running (the suite flushes Redis DB 0). Contracts, frontend and mobile are untouched, so their gates are not required. `openapi:check` must stay green with no diff (no route or schema change). **Baseline:** not scanned for this draft — the seed records the baseline on `main` @ 2fd5c4a; any red there is a stop unless it is already logged in a handoff.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, and commits them as `test(BRIEF-089): acceptance (red)`. The lock commit holds only `test/slip-ledger.e2e-spec.ts`. Setup mirrors `test/payment-slip.e2e-spec.ts:23-73`: `AppModule` with `.overrideProvider(SlipVerifier).useClass(ScriptedSlipVerifier)`, `configureApp`, `listen(0, '127.0.0.1')`, `runMigrations`, Redis `flushdb`, a cashier session (`insertStaff(…, 'แคชเชียร์')`), `seedVenue` + `seedMenu`, `promptpay_id` set. Copy the helpers `verified`, `pendingBill`, `verify`, `statusOf`, `rejects`, `openSeat`, `placeBeer`, `priceAt`, `pay` from that file (`:34-36`, `:219-298`) into the new spec, and `registeredMigration` from `stock-schema.e2e-spec.ts:191-196` with its imports (`migrations` from `src/providers/database/migrations.js`, `assert` from `vitest`, `type MigrationInterface` from `typeorm`) — never import from or edit either file (both locked). Every reference value is unique to this file (`LEDGER-…`). Each pending bill needs its own seat: use the seeded labels `T1`–`T6` and `C1` (`seedVenue`), a different label per bill within one test. `beforeEach` / `afterAll` call `clearStaffAndVenue`.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | migrated test DB | (a) `SELECT column_name, data_type, character_maximum_length, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'used_slip' ORDER BY ordinal_position` · (b) `SELECT conname FROM pg_constraint WHERE conrelid = 'used_slip'::regclass AND contype = 'p'` · (c) insert one row each with `owner_type` `payment`, `reservation_payment`, `ticket_hold` (refs `LEDGER-CHK-1…3`), then one with `owner_type 'bill'` · (d) `SELECT tgname FROM pg_trigger WHERE tgrelid = 'used_slip'::regclass AND NOT tgisinternal` | (a) 4 rows: `slip_trans_ref` `character varying` 100 `NO` null · `owner_type` `character varying` 30 `NO` null · `owner_id` `uuid` `NO` null · `used_at` `timestamp with time zone` `NO` `now()` · (b) `[{ conname: 'used_slip_pkey' }]` · (c) the 3 inserts succeed; the 4th fails with driver code `23514` (the rows are removed by `clearStaffAndVenue`) · (d) `[]` | `slip-ledger.e2e-spec.ts` |
| 2 | one bill completed by `verify-slip` with `LEDGER-OLD` · a second bill completed by `verify-slip` with `LEDGER-OLD2`, then `UPDATE payment SET status = 'refunded', paid_at = NULL WHERE id = <it>` · one bill completed by `mark-paid` `{ via: 'cash' }` (pattern `payment-slip.e2e-spec.ts:195-200`) | `const m = registeredMigration('SlipLedger1763800000000'); const runner = dataSource.createQueryRunner(); try { await m.down(runner); <assert no used_slip table> } finally { await m.up(runner); await runner.release(); }` (pattern `stock-schema.e2e-spec.ts:75-101`, `:192`) | after `down`: `to_regclass('used_slip')` is null · after `up`: `SELECT slip_trans_ref, owner_type, owner_id, used_at FROM used_slip` = one row `LEDGER-OLD`, `payment`, the slip bill id, `used_at` equal to that bill's `paid_at` · one row `LEDGER-OLD2`, `payment`, the refunded bill id, `used_at` equal to its `created_at` · no row has the cash bill id | same |
| 3 | pending bill 1305.00 · verifier `verified('1305.00', 'matched', 'LEDGER-ONE')` | `verify-slip` | 200 · `statusOf` = `completed` · `used_slip` rows for `LEDGER-ONE` = `[{ owner_type: 'payment', owner_id: <bill id> }]` · a second `verify-slip` on the same bill → 409 `INVALID_STATE_TRANSITION`, still 1 row for `LEDGER-ONE` | same |
| 4 | `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ('LEDGER-TAKEN', 'ticket_hold', uuid_generate_v4())` · pending bill 90.00 · verifier `verified('90.00', 'matched', 'LEDGER-TAKEN')` | `verify-slip` | 409, `body.code` `SLIP_ALREADY_USED`, `body.data` `null` · `statusOf` = `pending` · `rejects(id)` has 1 row whose `fields` contains `LEDGER-TAKEN` · `used_slip` for `LEDGER-TAKEN` = 1 row, `owner_type 'ticket_hold'` | same |
| 5 | two pending bills 90.00 · verifier `verified('90.00', 'matched', 'LEDGER-RACE')` | both `verify-slip` via `Promise.all` | statuses sorted `[200, 409]`; the 409 has `SLIP_ALREADY_USED`; one bill `completed`; `used_slip` for `LEDGER-RACE` = 1 row, `owner_id` = the completed bill | same |
| 6 | bill A 100.00 · verifier `verified('50.00', 'matched', 'LEDGER-SHORT')` · then bill B 50.00, same verifier result | `verify-slip` A, then B | A → 422 `SLIP_AMOUNT_SHORT` and 0 `used_slip` rows for `LEDGER-SHORT` · B → 200 and 1 row, `owner_id` = B | same |

Cases already true before the build: none. `used_slip` does not exist, so every case fails red (AC 1–2 on the missing table, AC 3–6 on the ledger queries). AC 7 is the gate run, not a new test.

## 7. Run proof  *(runproof)*
**Narrowed (Field, in session, 2026-12-11):** the live EasySlip call is not exercised — it needs a real key and a real slip, and this brief does not change the verifier. The slip path is proven by AC 3–6 with the scripted verifier. The run proof covers the migration on the dev database. From the repo root (`app/backend/.env` created in §5 Setup):
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run)
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "select (select count(*) from payment where slip_trans_ref is not null) as slip_payments, (select count(*) from used_slip) as ledger_rows"
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "begin; insert into used_slip (slip_trans_ref, owner_type, owner_id) values ('RP-1', 'ticket_hold', uuid_generate_v4()); insert into used_slip (slip_trans_ref, owner_type, owner_id) values ('RP-1', 'payment', uuid_generate_v4()); rollback;"
(cd app/backend && pnpm migration:revert)
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "select to_regclass('used_slip')"
(cd app/backend && pnpm migration:run)
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "select (select count(*) from payment where slip_trans_ref is not null) as slip_payments, (select count(*) from used_slip) as ledger_rows"
```
Expected, in order: the two counts are equal · the second `insert` fails with `duplicate key value violates unique constraint "used_slip_pkey"` · after the revert `to_regclass` is empty · after the second run the counts are equal again. Record each output in the handoff. A dev database with zero slip payments is a valid result (`0 = 0`); say so.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** none. (`docs/schema.sql` already has `used_slip`; no root config, wiring entrypoint or locked e2e changes. `payment-slip.e2e-spec.ts` stays untouched.)
- **Pre-decided:**
  - **P-1 Layout.** Port `export abstract class ISlipLedger { public abstract spend(slip: SpentSlip): Promise<void> }` in `domain/ports/slip-ledger.port.ts`, with `export type SlipOwnerType = 'payment' | 'reservation_payment' | 'ticket_hold'` and `export interface SpentSlip { transRef: string; ownerType: SlipOwnerType; ownerId: string }` in the same file. One implementation, `SlipLedgerTypeormRepository`. No application-level wrapper service. Provided in `PaymentModule`, **not exported** — E⑥ / T③ add `ISlipLedger` to `exports` when they need it. Spec fix: `ticketing/design.md:103` path updated to this layout (Cowork, with this brief). Source: Field, in session, 2026-12-11 (OK on triage point 1).
  - **P-2 Order in the transaction.** In `completeFromSlip()` (`payment.service.ts:176-194`): the existing method / receiver / amount checks first, then `await this.slipLedger.spend({ transRef: result.transRef, ownerType: 'payment', ownerId: locked.id })`, then `this.payments.save(verifiedRecord(…))`. Same `@Transactional()` method — no new transaction, no change to `verifySlip()`, which already records the `REJECT` audit row in its own transaction for `SLIP_ALREADY_USED` (`:46-51`, `:136-140`). **Lock order:** owner row `FOR UPDATE` (`requirePending`, `:180`) → `used_slip` insert → owner save; one `spend()` per transaction. E⑥ / T③ keep this order. Source: Field, in session, 2026-12-11 (triage point 2); DR-041 Option A steps 2–3.
  - **P-3 Migration.** Class `SlipLedger1763800000000`. `up`: the `CREATE TABLE used_slip` of `schema.sql:682-687` verbatim, then `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id, used_at) SELECT slip_trans_ref, 'payment', id, COALESCE(paid_at, created_at) FROM payment WHERE slip_trans_ref IS NOT NULL` — every status. `down`: `DROP TABLE used_slip`. No trigger, no index beyond the primary key, no permission seed. `down` loses no data only while `payment` is the only slip owner; after E⑥ / T③ a revert drops their rows and `up` back-fills only from `payment`. Source: Field, in session, 2026-12-11 (triage point 3); DR-041 *Migration*. Timing: DR-041 says the table lands with the first brief that adds a second slip owner; landing it first, alone, is the approved slice E⑤ (`events-reservations/design.md:164`, Field, in session, 2026-12-11).
  - **P-4 Conflict mapping.** `spend()` runs `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ($1, $2, $3)` through the `TransactionHost` manager (as the `manager` getter, `payment.typeorm-repository.ts:203-205`) — no `ON CONFLICT`, `used_at` from the DB default. A `QueryFailedError` with driver code `23505` and constraint `used_slip_pkey` → `throw new DomainException('SLIP_ALREADY_USED', 'สลิปนี้ใช้แล้ว', 409)` with the default `errorData` `null`, so the body's `data` is `null` (does not reveal the other owner); anything else is rethrown. The transaction is not used again after the error (NEST-55): the exception leaves the `@Transactional()` method, which rolls back. The existing `payment_slip_trans_ref_key` mapping (`payment.typeorm-repository.ts:186-191`) stays. Source: Field, in session, 2026-12-11 (triage point 2).
  - **P-5 No entity.** `used_slip` is append-only and has no audit columns, so it gets no TypeORM entity and does not extend `BaseEntity` (NEST-56 exception list, `backend.md:246` — same class as `audit_log` / `notification`). Code never runs `UPDATE` or `DELETE` on it. Source: DR-041 *Locks* ("append-only").
  - **P-6 Test cleanup.** `clearStaffAndVenue` (`test/staff-session.ts:34`) runs `DELETE FROM used_slip` as its first statement. This is test-only reset of an append-only table; without it the locked `payment-slip.e2e-spec.ts` (`REF-ONCE`, `REF-RACE`) fails on a second run against the same database. Edited in Step 1 (the table must exist first), not in the lock commit. Source: Field, in session, 2026-12-11.
  - **P-7 Deploy window (MIG-3).** Migrations run via `pnpm migration:run` before the new code starts (`database-options.ts:18`, `migrationsRun: false`). A slip confirmed by the old code after the back-fill but before the new code serves is not in the ledger. Accepted: `payment.slip_trans_ref UNIQUE` still blocks a second bill, and no other slip owner exists until E⑥. Source: Field, in session, 2026-12-11 (triage point 5).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`main` @ 3e141dd, then 2fd5c4a: docs-only merge). Every row below is closed in Rev 1.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | `test/slip-ledger.e2e-spec.ts` (new) | setup `payment-slip.e2e-spec.ts:23-73` ✓ · helpers `:34-36`, `:219-298` ✓ · `registeredMigration` only in `stock-schema.e2e-spec.ts:192-196` (not exported) · seeded seats `T1`–`T6`, `C1` (`seed-venue.ts:34-42`) | `registeredMigration` + imports not named → §6 copy list · AC 1 CHECK / trigger / column queries unspecified → §6 row 1 exact queries, CHECK proved by inserts (23514) · `body.details` does not exist in the error envelope (`http-exception.filter.ts:58` → `data`) → AC 4 asserts `data: null` · seat labels per bill → §6 note |
| 1 | `migrations/1763800000000-SlipLedger.ts` (new) · `migrations.ts:15`, `:44` · `test/staff-session.ts:34` | last migration `1763700000000` ✓ · `uuid_generate_v4` via `InitExtensions` ✓ · `global-setup.ts` runs all registered migrations ✓ · `fileParallelism: false` (`vitest.config.e2e.ts:12`) ✓ · `.env` for `migration:run` | `.env` only in §7 → moved to §5 Setup · nothing else: P-3 gives DDL, back-fill, `down` |
| 2 | `domain/ports/slip-ledger.port.ts` (new) · `persistence/slip-ledger.typeorm-repository.ts` (+ `.spec.ts`) (new) · `payment.module.ts:39-40`, `:48-49` | NEST-02 `backend.md:284` ✓ · `TransactionHost` pattern `payment.typeorm-repository.ts:60`, `:203-205` ✓ · mapping pattern `:186-191` ✓ · `check-class-files.mjs` exempts `.port.ts` ✓ | "anything else is rethrown" untested → repository unit spec in Step 2 (BR-10 G2) |
| 3 | `payment.service.ts:58-68`, `:175-194` · `payment.service.spec.ts:46`, `:233`, `:275`, `:311`, `:384` | `verifySlip` catch `:136-140` + `REJECTION_CODES` `:46-51` already route `SLIP_ALREADY_USED` to `recordRejection` ✓ · no other `new PaymentService(` ✓ | lock order implicit → P-2 *Lock order* (BR-10 G4) |
| 4 | gates · §7 · `payments/design.md:81-89`, `:104` | scripts `lint`, `typecheck`, `test`, `test:e2e`, `openapi:check` (`package.json:17-34`) ✓ · compose `postgres`, user / db `bar` ✓ | trailing `#` comments in §7 not zsh-safe → expectations moved below the block · `erd.html` / counts protected → §2 Out (Cowork at audit) · *Callers affected* → Step 4 Done when (BR-10 G3) |

**BR-10 risk** (second subagent, TX · SEC · MIG): all items covered or n/a. TX-1 no deadlock: each request locks its own bill, then waits only on the `used_slip` key (`payment.service.ts:180` → spend → `:193`). TX-3: `completeFromSlip` is the outermost transaction (`payments.controller.ts:114`; no transaction interceptor in `database.module.ts:33-44`), so the exception rolls it back and `recordRejection` runs in a new one. TX-4: EasySlip at `:125`, outside. SEC-1/2/3/6 n/a (no route change). SEC-5: errors ≥ 500 only are logged (`http-exception.filter.ts:93-103`); fixtures are fake refs. MIG-2: duplicates impossible (`Payments.ts:39` UNIQUE); NULL `paid_at` branch → AC 2 refunded bill (G1). MIG-3 → P-7. MIG-4 n/a (`VARCHAR(100)` both sides). Retry on the winning bill → AC 3 (G5).

**Spec fix done with this brief:** `docs/features/ticketing/design.md:103`, `:138` now name `ISlipLedger` (P-1).

**Builder's choice**
| Item | Bound |
|---|---|
| Private helper names and the SQL constant names inside `slip-ledger.typeorm-repository.ts` | that file only; one class per file (`scripts/check-class-files.mjs`) |
| Name of the ledger fake in `payment.service.spec.ts` and how the 5 constructor calls get it | that spec file only |
| Helper names inside `slip-ledger.e2e-spec.ts` | that file only; behaviour exactly §6 |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/backend/package.json:17-19`, `:23`, `:34` | pass |
| B | Depends-on merged · no code-map overlap with briefs in flight | none depended on; in flight `feat/BRIEF-081-demo-login-flag` (merged into main), `feat/BRIEF-065-mobile-push` (mobile only) touch no file in §4; BRIEF-087 merged (`3e141dd`), no payment / migration / `staff-session.ts` change · parallel BRIEF-088 (`app/ml/**` only) no overlap · parallel BRIEF-090 (purchasing ①, not yet drafted) also adds a migration and edits `migrations.ts` + `clearStaffAndVenue` → timestamp `1763800000000` is reserved for this brief (locked in AC 2), 090 takes `1763900000000`; the second to merge rebases the two list edits (append-only, no logic clash) | pass |
| D | Run proof feasible | dev compose + `migration:run` / `revert` as BRIEF-085 §7; live EasySlip narrowed (§7) | pass (narrowed) |
| E | Every Read list section exists and names exact rows | DR-041 sections ✓ · `payments/design.md:38-65`, `:93-97`, `:99-105` ✓ · `requirements.md:56` ✓ · `schema.sql:680-687` ✓ · `backend.md:246`, `:284`, `:658`, `:669`, `:689` ✓ | pass |

`Reviewed: subagent · standard · BR gaps 9 closed · 2026-12-11` · `BR-10 risk: subagent · strongest · 5 closed`

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Verify *Assumed* rows (none) · write `test/slip-ledger.e2e-spec.ts` from §6 → run → red → lock commit `test(BRIEF-089): acceptance (red)` | red assertion output for AC 1–6 in the handoff |
| 1 | Migration `1763800000000-SlipLedger.ts` (P-3) + register in `migrations.ts` + `DELETE FROM used_slip` in `clearStaffAndVenue` (P-6). `pnpm migration:run` → `migration:revert` → `migration:run` on the dev DB (NEST-54). | AC 1–2 green; `payment-slip.e2e-spec.ts` green |
| 2 | Port `slip-ledger.port.ts` (P-1) + `SlipLedgerTypeormRepository` (P-4, P-5) + providers in `payment.module.ts` | `typecheck` + `lint` green · unit `slip-ledger.typeorm-repository.spec.ts`: 23505 + `used_slip_pkey` → `DomainException` `SLIP_ALREADY_USED` 409 with `errorData` `null`; 23505 with another constraint → rethrown unchanged; an error that is not a `QueryFailedError` → rethrown unchanged |
| 3 | Inject `ISlipLedger` into `PaymentService` (last parameter) and call it in `completeFromSlip()` (P-2). Update the 5 `new PaymentService(` calls in `payment.service.spec.ts` and add unit cases: matched slip → `spend` called once with `{ transRef, ownerType: 'payment', ownerId }` before the save; receiver / amount failure → `spend` not called; `spend` throwing `SLIP_ALREADY_USED` → no save and one `REJECT` audit call. | AC 3–6 green; unit tests green |
| 4 | All §5 gates (e2e twice in a row on the same DB — AC 7) + §7 run proof + `payments/design.md`: *Invariant enforcement* I-2 row → `` `payment.slip_trans_ref UNIQUE` (`1762200000000-Payments.ts:39`) + `used_slip` primary key (`1763800000000-SlipLedger.ts`), inserted by `SlipLedgerTypeormRepository.spend()` from `PaymentService.completeFromSlip()` — e2e `test/slip-ledger.e2e-spec.ts` ``; *Code map* new row `` `modules/payment/infrastructure/persistence/slip-ledger.typeorm-repository.ts` · spends a slip in `used_slip` (DR-041) `` | all green, outputs recorded, handoff written with *Callers affected*: `completeFromSlip` ← `verifySlip` ← `PaymentsController.verifySlip` (`payments.controller.ts:114`) only; `PaymentService` consumers through DI (`CustomerPaymentService`, `VisitsController`) are covered by AC 7; `PaymentRepository` unchanged |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork; triage OK'd by Field in session) · Dry Run: BR walk (9 gaps) + BR-10 risk (5 gaps) closed in this revision |
| 1 | 2026-12-11 | Ready — Field, in session ("ready", 13:51) |
| 1 | 2026-12-11 | Check B: parallel BRIEF-088 / BRIEF-090 overlap noted, migration timestamp `1763800000000` reserved (no build change) |
