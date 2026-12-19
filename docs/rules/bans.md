# Bans and known violations — AI-Powered Bar Management System

> Created by field-kit 0.2.0 on 2026-12-13 · synced to 0.3.0 on 2026-12-18. Project-owned after creation (not overwritten by `/sync-rules`); protected like every file in `docs/rules/` — Field approves each change.

## Bans
`scripts/field-kit/check-bans.sh` (CI job `lock`) fails when a line **added** on a brief branch matches a pattern below (code only — `docs/**`, `*.md` and the gate scripts in `ops/gates/`, `scripts/field-kit/`, `.githooks/` are not checked). Existing code never fails. Allowed only with an Approved DR and a commit trailer `Approved-by: Field (ban: <ID> · DR-###)`.
One row per pattern: extended regex (`grep -E`) in backticks — write `|` as `\|` (table escape; the script reads it as `|`). *Files*: `code` (not tests) · `tests` (`*.spec.*`, `*.test.*`, `*.e2e-spec.*`, or under `test/` `tests/` `e2e/` `__tests__/` `mocks/` `__mocks__/`) · `all`. There is no comment that lets a line pass: an exception is an Approved DR, a lint-config change, or a *Known violations* row.

| Rule | Pattern | Files | Why |
|---|---|---|---|
| CORE-01 | `as any([^A-Za-z0-9_]\|$)` | code | type cheat |
| CORE-01 | `as unknown as` | code | type cheat (test doubles may cast) |
| CORE-01 | `@ts-(ignore\|expect-error)` | all | type cheat |
| CORE-07 | `(it\|test\|describe)\.(only\|skip)\(` | tests | skipped / focused test |
| CORE-01 | `(eslint\|oxlint)-disable\|@ts-nocheck\|biome-ignore` | all | inline suppression — an exception goes into the lint config (owner-approved), never a comment |
| CORE-02 | `\?\? *(''\|"")` | code | invented empty string — keep `string \| null`, default in the schema, or throw |
| CORE-02 | `[\|][\|] *(''\|"")` | code | invented empty string (same as above) |
| NEST-05 | `forwardRef\(` | code | circular module dependency (needs an Approved DR) |

## Generated
Files a tool writes (and rewrites on upgrade) — not checked by `check-bans.sh`. One row each, path or glob in backticks; adding a row is the owner's call like any change here.

| Path | Written by |
|---|---|
| `app/frontend/public/mockServiceWorker.js` | MSW (`msw init`) |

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
| CORE-01 | `app/frontend/src/app/(public)/events/_components/AboutSection.tsx:29` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/(public)/events/_components/EventCard.tsx:28` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/(public)/events/_components/Hero.tsx:12` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/customer/menu/_components/MenuPhoto.tsx:8` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/login/_components/DemoLoginSection.tsx:23` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/login/_components/LoginCard.tsx:38` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/pos/menu/_components/MenuItemRow.tsx:70` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/pos/menu/_components/editor/PhotoField.tsx:57` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/pos/reservations/events/_components/editor/EventPosterField.tsx:49` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/pos/settings/website/_components/GalleryTile.tsx:20` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/pos/settings/website/_components/VenueCoverField.tsx:36` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/app/pos/stock/purchasing/_components/receipt/ReceiptPhoto.tsx:32` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-01 | `app/frontend/src/components/reservations/payment/SlipTab.tsx:52` | `eslint-disable` comment (Next lint rule) — inline suppression | BACKLOG: move the exception into the lint config (date: Field) |
| CORE-02 | `app/backend/src/cli/seed-iam.ts:57` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/backend/src/cli/seed-iam.ts:64` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/backend/src/common/business-date.ts:53` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/backend/src/modules/auth/application/auth.service.ts:142` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/backend/src/modules/auth/application/auth.service.ts:144` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/backend/src/modules/customer/application/customer-payment-view.ts:10` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/backend/src/modules/menu/application/menu-availability.ts:92` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/backend/src/modules/payment/infrastructure/http/payments.controller.ts:159` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/backend/src/providers/config/easyslip/config.service.ts:9` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/customer/cart/_components/NicknameRow.tsx:9` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/customer/cart/_components/NicknameRow.tsx:17` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/customer/menu/_components/ItemSheet.tsx:23` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/customer/menu/_components/OptionGroup.tsx:23` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/customer/pay/_components/PayScreen.tsx:20` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/menu/_components/editor/MenuEditorScreen.tsx:15` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/menu/_components/editor/MenuEditorScreen.tsx:29` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/menu/_components/editor/TypeSection.tsx:54` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/menu/_lib/draft.ts:71` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/payment/_hooks/usePaymentCenter.ts:52` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/reports/pnl/expenses/_hooks/useExpenseForm.ts:23` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/groups/_components/GroupFormDialog.tsx:24` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/groups/_components/GroupFormDialog.tsx:25` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/groups/_components/GroupFormDialog.tsx:54` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/groups/_components/GroupsScreen.tsx:29` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/policies/_components/PolicyEditor.tsx:42` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/policies/_components/PolicyEditor.tsx:43` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/policies/_components/PolicyEditor.tsx:45` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/policies/_components/PolicyEditor.tsx:101` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/policies/_components/PolicyEditor.tsx:161` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/staff/_components/ApproveDialog.tsx:26` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/staff/_components/EffectivePermissionsPanel.tsx:12` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/tables/_components/QrPrintModal.tsx:29` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/tables/_components/SeatFormDialog.tsx:28` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:52` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:53` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:54` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:55` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:56` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:57` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:58` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:59` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:60` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:61` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:62` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/settings/website/_hooks/venue-draft.ts:64` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/_lib/draft.ts:61` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/_lib/draft.ts:68` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/history/_components/ItemSearch.tsx:16` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/po-form.ts:28` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/po-form.ts:38` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/receipt-form.ts:66` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/reorder.ts:129` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/supplier-form.ts:19` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/supplier-form.ts:20` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/supplier-form.ts:21` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/supplier-form.ts:22` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/stock/purchasing/_lib/supplier-form.ts:24` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/tables/[visitId]/order/_components/ModifierGroup.tsx:38` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/tables/[visitId]/order/_components/OrderScreen.tsx:101` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/pos/tables/_components/checkout/usePaymentStatus.ts:15` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/app/scan/[qrToken]/_components/WelcomeCard.tsx:12` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/hooks/useSelfGuard.tsx:16` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/lib/api/client.ts:75` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/lib/order/cart.ts:81` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/lib/order/catalog.ts:24` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/lib/order/item-draft.ts:28` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/lib/reservations/confirm.ts:101` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/lib/reservations/confirm.ts:106` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/lib/reservations/form.ts:49` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/lib/reservations/form.ts:54` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/customer.ts:134` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/customer.ts:135` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/customer.ts:282` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/handlers.ts:310` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/handlers.ts:841` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/handlers.ts:887` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/iam.ts:56` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/iam.ts:153` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/iam.ts:230` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/menu.ts:177` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/purchasing.ts:113` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/purchasing.ts:392` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/purchasing.ts:403` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/purchasing.ts:517` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/reports.ts:129` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/reservations.ts:664` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/frontend/src/mocks/reservations.ts:665` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/mobile/src/components/table/SummaryPaymentActions.tsx:33` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/mobile/src/hooks/useVisit.ts:10` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/mobile/src/lib/order/cart.ts:84` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `app/mobile/src/mocks/orders.ts:39` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
| CORE-02 | `scripts/sonar-report.mjs:93` | `?? ''` invented empty-string fallback | BACKLOG: CORE-02 cleanup — schema default or `string \| null` (date: Field) |
