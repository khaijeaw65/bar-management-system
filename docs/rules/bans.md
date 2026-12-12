# Bans and known violations — AI-Powered Bar Management System

> Created by field-kit 0.2.0 on 2026-12-13. Project-owned after creation (not overwritten by `/sync-rules`); protected like every file in `docs/rules/` — Field approves each change.

## Bans
`scripts/field-kit/check-bans.sh` (CI job `lock`) fails when a line **added** on a brief branch matches a pattern below (code only — `docs/**`, `*.md` and the gate scripts in `ops/gates/`, `scripts/field-kit/`, `.githooks/` are not checked). Existing code never fails. Allowed only with an Approved DR and a commit trailer `Approved-by: Field (ban: <ID> · DR-###)`.
One row per pattern: extended regex (`grep -E`) in backticks — write `|` as `\|` (table escape; the script reads it as `|`). *Files*: `code` (not tests) · `tests` (`*.spec.*`, `*.test.*`, `*.e2e-spec.*`, or under `test/` `tests/` `e2e/` `__tests__/`) · `all`.

| Rule | Pattern | Files | Why |
|---|---|---|---|
| CORE-01 | `as any([^A-Za-z0-9_]\|$)` | code | type cheat |
| CORE-01 | `as unknown as` | code | type cheat (test doubles may cast) |
| CORE-01 | `@ts-(ignore\|expect-error)` | all | type cheat |
| CORE-07 | `(it\|test\|describe)\.(only\|skip)\(` | tests | skipped / focused test |
| NEST-05 | `forwardRef\(` | code | circular module dependency (needs an Approved DR) |

## Known violations
Code that broke a rule before the rule existed (or before this file). Each row names where it is and when it is cleaned up. The audit (row R1): a diff may touch a known violation, but never **extends** it (a new instance, a new edge) — that is a `Must fix`.
Filled by `/adopt` and `/sync-rules` (they search the code for every pattern above and for new rule IDs); remove a row when its cleanup merges.

| Rule | Where (`path:line`) | What | Cleanup (brief / BACKLOG / date) |
|---|---|---|---|
| NEST-05 | `app/backend/src/modules/order/order.module.ts:35` | `forwardRef(() => VenueModule)` — order ↔ venue ↔ payment module cycle | BACKLOG: break the cycle (date: Field) |
| NEST-05 | `app/backend/src/modules/payment/payment.module.ts:38` | `forwardRef(() => VenueModule)` | same BACKLOG item |
| NEST-05 | `app/backend/src/modules/payment/payment.module.ts:39` | `forwardRef(() => OrderModule)` | same BACKLOG item |
| NEST-05 | `app/backend/src/modules/venue/venue.module.ts:32` | `forwardRef(() => OrderModule)` | same BACKLOG item |
| NEST-05 | `app/backend/src/modules/venue/venue.module.ts:33` | `forwardRef(() => PaymentModule)` | same BACKLOG item |
| CORE-01 | `app/frontend/src/lib/socket/customer-socket.ts:25` | `window as unknown as {…}` — e2e test hook on `window` | BACKLOG: typed `declare global` for the test hooks (date: Field) |
| CORE-01 | `app/frontend/src/lib/socket/socket.ts:52` | `window as unknown as {…}` — e2e test hook | same BACKLOG item |
| CORE-01 | `app/frontend/src/mocks/browser.ts:9` | `window as unknown as {…}` — mock controls on `window` | same BACKLOG item |
| CORE-01 | `app/frontend/src/mocks/browser.ts:10` | same | same BACKLOG item |
| CORE-01 | `app/frontend/src/mocks/browser.ts:11` | same | same BACKLOG item |
