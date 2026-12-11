# DR-050 — Name of the Purchasing Receipt Payment Method Schema in Shared Contracts

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | kj (Antigravity) · 2026-12-11 |
| **Brief / Feature** | `BRIEF-098` / `docs/features/purchasing/design.md` |
| **Category** | Brief deviation |

## Context

`BRIEF-098` P-6 specifies adding `PaymentMethodSchema` (`'transfer' | 'cash'`) and its inferred type `PaymentMethod` to `app/packages/contracts/src/schemas/purchasing.ts`.

`app/packages/contracts/src/schemas/enums.ts:41-42` already exports `PaymentMethodSchema` (`'promptpay' | 'cash'`) and `PaymentMethod` for customer bill payments. Because `app/packages/contracts/src/index.ts` re-exports both `./schemas/enums.js` and `./schemas/purchasing.js` via `export *`, exporting a second `PaymentMethodSchema` / `PaymentMethod` from `purchasing.ts` fails the `@bar/contracts` TypeScript build with a duplicate-export error (`TS2308`). The JSON wire field name (`paymentMethod`) and allowed values (`'transfer' | 'cash'`) are unaffected; only the TypeScript / Zod export symbol collides.

## Options

### Option A — Export `ReceiptPaymentMethodSchema` and `ReceiptPaymentMethod` from `purchasing.ts` *(familiar baseline)*
- **Pros / Cons:** Matches the `Receipt*` prefix of every other schema in P-6 (`ReceiptSourceSchema`, `ReceiptLineInputSchema`, `CreateReceiptSchema`, `ReceiptLineSchema`, `ReceiptSchema`), leaves customer-payment `PaymentMethodSchema` untouched across backend/frontend/mobile, and gives backend entities/services and slice ⑥ web forms a named schema and type to import / Slight deviation from the literal export name in `BRIEF-098` P-6.
- **Under the hood:**
  1. `purchasing.ts` exports `ReceiptPaymentMethodSchema = z.enum(['transfer', 'cash'])` and `type ReceiptPaymentMethod`.
  2. `CreateReceiptSchema` and `ReceiptSchema` keep the JSON property name `paymentMethod: ReceiptPaymentMethodSchema`.
  3. `app/packages/contracts/src/index.ts` re-exports `purchasing.js` with no collision against `enums.js`.
  - **Transaction boundary:** Build-time contract definition only; no database transaction.
  - **Failure & cleanup:** If a caller imports the wrong symbol, TypeScript compilation fails immediately before runtime; no state or files are mutated.

### Option B — Keep the purchasing payment method enum internal to `purchasing.ts` (unexported)
- **Pros / Cons:** Adds no new exported symbol name to `@bar/contracts` / Backend persistence/domain types (`stock_receipt.entity.ts`, `receipt.types.ts`) and future web forms (slice ⑥) cannot import the schema or type directly and would have to index `CreateReceipt['paymentMethod']` or redefine the union.
- **Under the hood:**
  1. `purchasing.ts` defines a file-local `const ReceiptPaymentMethodSchema = z.enum(['transfer', 'cash'])` used inside `CreateReceiptSchema` and `ReceiptSchema`.
  2. Consumers extract the type indirectly via `Receipt['paymentMethod']`.
  - **Transaction boundary:** Build-time contract definition only; no database transaction.
  - **Failure & cleanup:** Build-time only; no runtime state.

## Recommendation

Choose **Option A (`ReceiptPaymentMethodSchema` / `ReceiptPaymentMethod`)**. It keeps the two distinct domains unambiguous (customer bill payments `'promptpay' | 'cash'` vs. supplier receipts `'transfer' | 'cash'`), matches `ReceiptSourceSchema`, and avoids indirect type indexing in backend entities and slice ⑥ web forms with zero breaking change to existing consumers.

## If Approved — Locks

- `app/packages/contracts/src/schemas/purchasing.ts` exports `ReceiptPaymentMethodSchema` (`'transfer' | 'cash'`) and `ReceiptPaymentMethod` (keeping customer bill `PaymentMethodSchema` in `enums.ts` unchanged; wire field remains `paymentMethod`).
- Protected docs checked for `PaymentMethodSchema` (`CLAUDE.md`, `AGENTS.md`, `docs/rules/**`, `docs/features/purchasing/**`): **0 hits**. Only `docs/briefs/BRIEF-098-purchasing-receive.md:176` (`P-6`) names `PaymentMethodSchema`.

---

## Decision — Field only
**Decision:** Approved: A — `ReceiptPaymentMethodSchema` / `ReceiptPaymentMethod` (`'transfer' | 'cash'`) exported from `purchasing.ts`; wire field stays `paymentMethod`; customer `PaymentMethodSchema` unchanged.
**Why:** Field, in session ("yep approve A"), recorded by Cowork — no collision with the customer enum, and slices ③ / ⑥ / ⑦ import it by name.
**Date:** 2026-12-11
