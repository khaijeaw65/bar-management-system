# Expenses + P&L — API Reference

> Spec-Anchored API contract reference (`docs/features/expenses-pnl/api.md`).
> Source of truth: [`app/packages/contracts/src/schemas/finance.ts`](../../../app/packages/contracts/src/schemas/finance.ts) · Controllers: `app/backend/src/modules/finance/infrastructure/http/*.controller.ts` · Design: [design.md](design.md) · ER: [er.md](er.md).
> Built by `BRIEF-122` (F①, 11 expense/category/recurring routes) and `BRIEF-131` (F②, 2 P&L routes). `F③` (other sources: receipt lines, event fees, other income, payroll labels) is not yet built.

---

## 1. Conventions & Standard Envelope

- **Base prefix:** `/api`
- **Auth:** Staff session cookie (`access_token`, POS web) or `Authorization: Bearer <token>` (mobile).
- **Permission:** Every route requires **`finance:manage`** (seeded for Owner policy only).
- **Input parsing:** Strict Zod objects (`z.strictObject`) — unknown keys return `400 VALIDATION_ERROR`.
- **Type formats:**
  - `uuid` — UUID v4 string (invalid path `:id` returns `404 NOT_FOUND`).
  - `date` — Business date `YYYY-MM-DD` (calendar-validated; e.g. `2026-02-30` → `400`).
  - `month` — `YYYY-MM` (`01`–`12`).
  - `money` (`MoneySchema`) — Unsigned 2-dp decimal string (`"2800.00"`, regex `^\d+\.\d{2}$`).
  - `signedMoney` (`SignedMoneySchema`) — Signed 2-dp decimal string (`"-28230.00"` or `"460.00"`).

### Standard Response Envelope

Every response (success and error) uses the same 4-key envelope:

```json
// Success (200 / 201)
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": { "...": "endpoint payload" }
}
```

```json
// Error (4xx / 5xx)
{
  "status": 409,
  "code": "SYSTEM_CATEGORY",
  "message": "หมวดระบบแก้ไขหรือลบไม่ได้",
  "data": null
}
```

### Common Error Cases (apply to all 13 routes)

| HTTP | `code` | Example Response Body | When |
|---|---|---|---|
| `401` | `UNAUTHORIZED` | `{"status":401,"code":"UNAUTHORIZED","message":"กรุณาเข้าสู่ระบบ","data":null}` | Missing, expired, or deactivated staff token |
| `403` | `FORBIDDEN` | `{"status":403,"code":"FORBIDDEN","message":"ไม่มีสิทธิ์ใช้งานส่วนนี้","data":{"missing":["finance:manage"]}}` | Authenticated staff lacks `finance:manage` (e.g. Manager, Staff) |
| `400` | `VALIDATION_ERROR` | `{"status":400,"code":"VALIDATION_ERROR","message":["จำนวนเงินต้องมากกว่า 0"],"data":null}` | Query or body fails Zod validation (`message` is `string[]` for Zod errors, `string` for domain validation errors) |

---

## 2. Endpoint Summary (13 built routes)

| # | Method | Path | Permission | Success | Domain / Route Errors |
|---|---|---|---|---|---|
| 1 | `GET` | [`/api/expense-categories`](#1-get-apiexpense-categories) | `finance:manage` | `200` | `401`, `403` |
| 2 | `POST` | [`/api/expense-categories`](#2-post-apiexpense-categories) | `finance:manage` | `201` | `400`, `401`, `403` |
| 3 | `PATCH` | [`/api/expense-categories/:id`](#3-patch-apiexpense-categoriesid) | `finance:manage` | `200` | `400`, `401`, `403`, `404`, `409 SYSTEM_CATEGORY` |
| 4 | `DELETE` | [`/api/expense-categories/:id`](#4-delete-apiexpense-categoriesid) | `finance:manage` | `200` | `400`, `401`, `403`, `404`, `409 SYSTEM_CATEGORY`, `422 PIN_INVALID`, `429 PIN_LOCKED` |
| 5 | `GET` | [`/api/expenses`](#5-get-apiexpenses) | `finance:manage` | `200` | `400`, `401`, `403` |
| 6 | `POST` | [`/api/expenses`](#6-post-apiexpenses) | `finance:manage` | `201` | `400`, `401`, `403` |
| 7 | `PATCH` | [`/api/expenses/:id`](#7-patch-apiexpensesid) | `finance:manage` | `200` | `400`, `401`, `403`, `404`, `409 EXPENSE_NOT_MANUAL` |
| 8 | `DELETE` | [`/api/expenses/:id`](#8-delete-apiexpensesid) | `finance:manage` | `200` | `400`, `401`, `403`, `404`, `409 EXPENSE_NOT_MANUAL`, `422 PIN_INVALID`, `429 PIN_LOCKED` |
| 9 | `GET` | [`/api/recurring-expenses`](#9-get-apirecurring-expenses) | `finance:manage` | `200` | `400`, `401`, `403` |
| 10 | `POST` | [`/api/recurring-expenses`](#10-post-apirecurring-expenses) | `finance:manage` | `201` | `400`, `401`, `403` |
| 11 | `POST` | [`/api/recurring-expenses/:id/end`](#11-post-apirecurring-expensesidend) | `finance:manage` | `200` | `400`, `401`, `403`, `404` |
| 12 | `GET` | [`/api/pnl`](#12-get-apipnl) | `finance:manage` | `200` | `400`, `401`, `403` |
| 13 | `GET` | [`/api/pnl/items`](#13-get-apipnlitems) | `finance:manage` | `200` | `400`, `401`, `403` |

---

## 3. Expense Categories (`/api/expense-categories`)

### 1. `GET /api/expense-categories`

Lists all non-deleted expense categories (both active and inactive), ordered by `sortOrder ASC, name ASC`. Soft-deleted categories never appear here.

- **Permission:** `finance:manage`
- **Request:** No query or body.

#### Response Cases

**`200 OK`** — `ExpenseCategory[]`
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": [
    {
      "id": "541e5d86-1111-4000-8000-000000000001",
      "name": "ค่าเช่า",
      "sortOrder": 1,
      "isActive": true,
      "isSystem": false
    },
    {
      "id": "541e5d86-1111-4000-8000-000000000006",
      "name": "วัตถุดิบไม่นับสต็อก",
      "sortOrder": 6,
      "isActive": true,
      "isSystem": true
    }
  ]
}
```
- **`401 UNAUTHORIZED`** / **`403 FORBIDDEN`** — see Common Error Cases.

#### Response Field Dictionary (`ExpenseCategory`)

| Field | Type | Nullable | Description |
|---|---|---|---|
| `id` | `uuid` | No | Unique category identifier (`expense_category.id`). |
| `name` | `string` | No | Category display name (1–100 chars). |
| `sortOrder` | `integer` | No | Display order (`1`–`7` for seeded defaults; new categories append at `max + 1`). |
| `isActive` | `boolean` | No | `true` if selectable for new expenses/templates; `false` if deactivated (hidden from pickers, still shown in category management). |
| `isSystem` | `boolean` | No | `true` only for the seeded system category `วัตถุดิบไม่นับสต็อก` (cannot be renamed, deactivated, deleted, or picked for manual/recurring writes). |

---

### 2. `POST /api/expense-categories`

Creates a new expense category at `sortOrder = max(sort_order) + 1` (including soft-deleted rows). No uniqueness constraint on `name`.

- **Permission:** `finance:manage`

#### Request Body (`CreateExpenseCategorySchema`)

```json
{
  "name": "ค่าโฆษณา"
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `name` | `string` | Yes | Trimmed, 1–100 chars | Category name. Leading/trailing whitespace is trimmed before saving. |

#### Response Cases

**`201 Created`** — `ExpenseCategory`
```json
{
  "status": 201,
  "code": "",
  "message": "success",
  "data": {
    "id": "a1b2c3d4-1111-4000-8000-000000000008",
    "name": "ค่าโฆษณา",
    "sortOrder": 8,
    "isActive": true,
    "isSystem": false
  }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — empty name, > 100 chars, or unknown body key:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": ["กรุณากรอกชื่อหมวด"],
  "data": null
}
```

- Response field dictionary: same as [`ExpenseCategory`](#response-field-dictionary-expensecategory).

---

### 3. `PATCH /api/expense-categories/:id`

Renames, deactivates, or reactivates a category. Partial update requiring at least one field.

- **Permission:** `finance:manage`
- **Path Params:** `id` (`uuid`, required) — category ID.

#### Request Body (`UpdateExpenseCategorySchema`)

```json
{
  "name": "ค่าการตลาด",
  "isActive": false
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `name` | `string` | Optional* | Trimmed, 1–100 chars | New category name. |
| `isActive` | `boolean` | Optional* | Boolean | `false` deactivates (hides from expense/template pickers); `true` reactivates. |

*\*At least one of `name` or `isActive` must be provided, otherwise `400 VALIDATION_ERROR` (`"ต้องแก้ไขอย่างน้อย 1 ช่อง"`).*

#### Response Cases

**`200 OK`** — updated `ExpenseCategory`:
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "id": "a1b2c3d4-1111-4000-8000-000000000008",
    "name": "ค่าการตลาด",
    "sortOrder": 8,
    "isActive": false,
    "isSystem": false
  }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — empty object `{}`, invalid `name` length, or unknown key:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": ["ต้องแก้ไขอย่างน้อย 1 ช่อง"],
  "data": null
}
```

**`404 Not Found` (`NOT_FOUND`)** — non-UUID, unknown ID, or already soft-deleted category:
```json
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "ไม่พบหมวดค่าใช้จ่าย",
  "data": null
}
```

**`409 Conflict` (`SYSTEM_CATEGORY`)** — target has `is_system = true`:
```json
{
  "status": 409,
  "code": "SYSTEM_CATEGORY",
  "message": "หมวดระบบแก้ไขหรือลบไม่ได้",
  "data": null
}
```

---

### 4. `DELETE /api/expense-categories/:id`

Soft-deletes a category (`deleted_at`, `deleted_by`) after verifying a 4-digit PIN of any active staff member holding `finance:manage`. Inside one transaction, all open recurring templates in the category (`active_until IS NULL`) receive `active_until = today` (venue business date), and one `audit_log` `UPDATE` row is written (`entity = 'expense_category'`, `changed_fields` carries `deleted_at` and `approved_by`). Past expenses retain the category name with `categoryDeleted: true`.

- **Permission:** `finance:manage`
- **Path Params:** `id` (`uuid`, required) — category ID.
- **Check order:** body parse (`400`) → id/live check (`404`) → system check (`409`) → PIN throttle (`429`) & verify (`422`) → write (`200`).

#### Request Body (`FinancePinSchema`)

```json
{
  "pin": "1234"
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `pin` | `string` | Yes | Regex `/^\d{4}$/` | 4-digit PIN of any active staff holding `finance:manage` (caller's own PIN is accepted). |

#### Response Cases

**`200 OK`** — `Ok`
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": { "ok": true }
}
```

| Field | Type | Nullable | Description |
|---|---|---|---|
| `ok` | `boolean` | No | Always `true` on successful soft delete. |

**`400 Bad Request` (`VALIDATION_ERROR`)** — PIN not 4 digits:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": ["PIN ต้องเป็นตัวเลข 4 หลัก"],
  "data": null
}
```

**`404 Not Found` (`NOT_FOUND`)** — non-UUID, unknown, or already deleted category:
```json
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "ไม่พบหมวดค่าใช้จ่าย",
  "data": null
}
```

**`409 Conflict` (`SYSTEM_CATEGORY`)** — cannot delete `วัตถุดิบไม่นับสต็อก`:
```json
{
  "status": 409,
  "code": "SYSTEM_CATEGORY",
  "message": "หมวดระบบแก้ไขหรือลบไม่ได้",
  "data": null
}
```

**`422 Unprocessable Entity` (`PIN_INVALID`)** — PIN matches nobody, or matched staff lacks `finance:manage` (increments caller's throttle counter):
```json
{
  "status": 422,
  "code": "PIN_INVALID",
  "message": "PIN ไม่ถูกต้อง",
  "data": null
}
```

**`429 Too Many Requests` (`PIN_LOCKED`)** — caller exceeded PIN failure limit (5 min lockout):
```json
{
  "status": 429,
  "code": "PIN_LOCKED",
  "message": "PIN ถูกล็อค กรุณารอ 5 นาที",
  "data": null
}
```

---

## 4. Expenses (`/api/expenses`)

### 5. `GET /api/expenses`

Returns expenses either for a calendar business month (`?month=YYYY-MM`) or all manual rows of one category across all months (`?categoryId=<uuid>` — used by the category delete confirmation dialog). Capped at `500` rows per query (no pagination).

- **Permission:** `finance:manage`
- **Ordering:** `incurredOn DESC`, then `manual` before `recurring`, then `created_at DESC`.

#### Query Parameters (`ExpenseListQuerySchema`)

| Param | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `month` | `month` | XOR* | Regex `/^\d{4}-(0[1-9]\|1[0-2])$/` | Returns non-deleted `manual` rows with `incurred_on` in that month + one `recurring` row per template active in that month (dated the 1st of the month; includes templates of deleted categories for months they were active). `F③` will add `receipt`, `event`, and `payroll` rows. |
| `categoryId` | `uuid` | XOR* | Valid UUID v4 | Returns all non-deleted `manual` rows in that category across every month (no recurring rows). |

*\*Exactly one of `month` or `categoryId` must be supplied; providing both or neither returns `400 VALIDATION_ERROR` (`"ระบุเดือนหรือหมวดอย่างใดอย่างหนึ่ง"`).*

#### Response Cases

**`200 OK`** — `ExpenseRow[]`
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": [
    {
      "source": "manual",
      "sourceRef": "ecbc290d-2222-4000-8000-000000000010",
      "categoryId": "541e5d86-1111-4000-8000-000000000003",
      "categoryName": "ค่าน้ำค่าไฟ",
      "categoryDeleted": false,
      "amount": "2800.00",
      "incurredOn": "2026-11-30",
      "label": "ค่าน้ำ พ.ย."
    },
    {
      "source": "recurring",
      "sourceRef": "6c30df87-3333-4000-8000-000000000001",
      "categoryId": "541e5d86-1111-4000-8000-000000000001",
      "categoryName": "ค่าเช่า",
      "categoryDeleted": false,
      "amount": "25000.00",
      "incurredOn": "2026-11-01",
      "label": "ค่าเช่า"
    }
  ]
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — missing both params, passing both, invalid month (e.g. `2026-13`), or non-UUID `categoryId`:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": ["ระบุเดือนหรือหมวดอย่างใดอย่างหนึ่ง"],
  "data": null
}
```

#### Response Field Dictionary (`ExpenseRow`)

| Field | Type | Nullable | Description |
|---|---|---|---|
| `source` | `enum` | No | Origin of the expense: `'manual'` \| `'recurring'` \| `'receipt'` \| `'event'` \| `'payroll'`. Only `'manual'` is editable/deletable here. (`receipt`, `event`, `payroll` populate in F③.) |
| `sourceRef` | `uuid` | No | Primary key of the originating record (`expense.id` for `manual`, `recurring_expense.id` for `recurring`). |
| `categoryId` | `uuid` | No | Category ID (`expense_category.id`). |
| `categoryName` | `string` | No | Category name (still returned even if the category was soft-deleted). |
| `categoryDeleted` | `boolean` | No | `true` if `expense_category.deleted_at IS NOT NULL` (UI appends `(ลบแล้ว)`). |
| `amount` | `money` | No | Expense amount in THB (`"2800.00"`, > 0). |
| `incurredOn` | `date` | No | Business date the expense counts on (`YYYY-MM-DD`). For `recurring` rows, always the 1st of the queried month (`YYYY-MM-01`). |
| `label` | `string` | Yes | Description: `expense.note` for `manual` (may be `null`), `recurring_expense.name` for `recurring`. |

---

### 6. `POST /api/expenses`

Records a new manual expense (`source = 'manual'`). Rejects categories that are unknown, soft-deleted, inactive, or the system category (`400 VALIDATION_ERROR`).

- **Permission:** `finance:manage`

#### Request Body (`ExpenseWriteSchema` — whole form)

```json
{
  "categoryId": "541e5d86-1111-4000-8000-000000000003",
  "amount": "2800.00",
  "incurredOn": "2026-11-30",
  "note": "ค่าน้ำ พ.ย."
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `categoryId` | `uuid` | Yes | Active, non-deleted, non-system category UUID | Target expense category. |
| `amount` | `string` | Yes | Regex `/^\d{1,10}\.\d{2}$/` and `> 0` | Positive THB amount with exactly 2 decimal places (`"0.00"`, `"-1.00"`, `"100"` rejected). |
| `incurredOn` | `date` | Yes | Valid calendar date `YYYY-MM-DD` | Business date the expense counts on (determines which day/month/year P&L includes it). |
| `note` | `string \| null` | Yes | Trimmed, ≤ 500 chars, or `null` | Optional description; key must be present (pass `null` for blank). |

#### Response Cases

**`201 Created`** — `ExpenseRow`:
```json
{
  "status": 201,
  "code": "",
  "message": "success",
  "data": {
    "source": "manual",
    "sourceRef": "ecbc290d-2222-4000-8000-000000000010",
    "categoryId": "541e5d86-1111-4000-8000-000000000003",
    "categoryName": "ค่าน้ำค่าไฟ",
    "categoryDeleted": false,
    "amount": "2800.00",
    "incurredOn": "2026-11-30",
    "label": "ค่าน้ำ พ.ย."
  }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — Zod schema failure OR unusable category:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "หมวดนี้ใช้บันทึกไม่ได้ (ไม่พบ ปิดใช้ หรือเป็นหมวดระบบ)",
  "data": null
}
```

---

### 7. `PATCH /api/expenses/:id`

Updates an existing manual expense (whole-form replacement). Non-manual rows (`event`, `payroll`) cannot be edited here (`409 EXPENSE_NOT_MANUAL`).

- **Permission:** `finance:manage`
- **Path Params:** `id` (`uuid`, required) — `expense.id`.
- **Request Body:** Same whole-form [`ExpenseWriteSchema`](#request-body-expensewriteschema--whole-form) as `POST /api/expenses`.

#### Response Cases

**`200 OK`** — updated `ExpenseRow` (same shape as `POST /api/expenses`).

**`400 Bad Request` (`VALIDATION_ERROR`)** — body schema failure or unusable category (`"หมวดนี้ใช้บันทึกไม่ได้ (ไม่พบ ปิดใช้ หรือเป็นหมวดระบบ)"`).

**`404 Not Found` (`NOT_FOUND`)** — non-UUID, unknown, or already soft-deleted expense:
```json
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "ไม่พบรายการค่าใช้จ่าย",
  "data": null
}
```

**`409 Conflict` (`EXPENSE_NOT_MANUAL`)** — target row has `source` `'event'` or `'payroll'`:
```json
{
  "status": 409,
  "code": "EXPENSE_NOT_MANUAL",
  "message": "รายการนี้มาจากต้นทางอื่น แก้ไขหรือลบที่นี่ไม่ได้",
  "data": null
}
```

---

### 8. `DELETE /api/expenses/:id`

Soft-deletes a manual expense (`deleted_at`, `deleted_by`) after verifying a 4-digit PIN of any active staff holding `finance:manage`, and writes one `audit_log` `UPDATE` row (`entity = 'expense'`, `changed_fields`: `deleted_at`, `approved_by`).

- **Permission:** `finance:manage`
- **Path Params:** `id` (`uuid`, required) — `expense.id`.
- **Request Body:** [`FinancePinSchema`](#request-body-financepinschema) (`{ "pin": "1234" }`).

#### Response Cases

**`200 OK`** — `Ok`:
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": { "ok": true }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — PIN format invalid (`["PIN ต้องเป็นตัวเลข 4 หลัก"]`).

**`404 Not Found` (`NOT_FOUND`)** — non-UUID, unknown, or already soft-deleted expense (`"ไม่พบรายการค่าใช้จ่าย"`).

**`409 Conflict` (`EXPENSE_NOT_MANUAL`)** — target row is not `'manual'` (`"รายการนี้มาจากต้นทางอื่น แก้ไขหรือลบที่นี่ไม่ได้"`).

**`422 Unprocessable Entity` (`PIN_INVALID`)** — wrong or unentitled PIN (`"PIN ไม่ถูกต้อง"`).

**`429 Too Many Requests` (`PIN_LOCKED`)** — caller locked out for 5 min (`"PIN ถูกล็อค กรุณารอ 5 นาที"`).

---

## 5. Recurring Expenses (`/api/recurring-expenses`)

### 9. `GET /api/recurring-expenses`

Lists recurring monthly expense templates belonging to non-deleted categories, ordered by `activeFrom DESC, name ASC` (`LIMIT 500`).

- **Permission:** `finance:manage`

#### Query Parameters (`RecurringExpenseListQuerySchema`)

| Param | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `categoryId` | `uuid` | Optional | Valid UUID v4 | Filter to templates in a single category. |
| `active` | `'true'` | Optional | Literal `'true'` only | When `'true'`, returns only open templates (`active_until IS NULL`). Any other value → `400`. |

#### Response Cases

**`200 OK`** — `RecurringExpense[]`
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": [
    {
      "id": "6c30df87-3333-4000-8000-000000000002",
      "categoryId": "541e5d86-1111-4000-8000-000000000001",
      "categoryName": "ค่าเช่า",
      "name": "ค่าเช่า",
      "amount": "27000.00",
      "activeFrom": "2027-01-01",
      "activeUntil": null,
      "status": "upcoming"
    },
    {
      "id": "6c30df87-3333-4000-8000-000000000001",
      "categoryId": "541e5d86-1111-4000-8000-000000000001",
      "categoryName": "ค่าเช่า",
      "name": "ค่าเช่า",
      "amount": "25000.00",
      "activeFrom": "2026-12-01",
      "activeUntil": "2026-12-31",
      "status": "ended"
    }
  ]
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — invalid `categoryId` UUID, `active` other than `'true'`, or unknown query key.

#### Response Field Dictionary (`RecurringExpense`)

| Field | Type | Nullable | Description |
|---|---|---|---|
| `id` | `uuid` | No | Template identifier (`recurring_expense.id`). |
| `categoryId` | `uuid` | No | Category identifier (`expense_category.id`). |
| `categoryName` | `string` | No | Category display name. |
| `name` | `string` | No | Template label (1–200 chars), e.g. `"ค่าเช่า"`. |
| `amount` | `money` | No | Monthly fixed amount in THB (`"25000.00"`). |
| `activeFrom` | `date` | No | First day the template applies (`YYYY-MM-01`). |
| `activeUntil` | `date` | Yes | Last day the template applies (`null` while open; last day of current business month when ended via API; today's business date when ended via category delete). |
| `status` | `enum` | No | Computed status: `'ended'` if `activeUntil !== null`; `'upcoming'` if `activeFrom > today`; else `'active'`. |

---

### 10. `POST /api/recurring-expenses`

Creates a new recurring monthly expense template starting on the 1st of `firstMonth` (`activeUntil: null`). Past business months are refused so past P&L never changes (R1).

- **Permission:** `finance:manage`

#### Request Body (`CreateRecurringExpenseSchema`)

```json
{
  "categoryId": "541e5d86-1111-4000-8000-000000000001",
  "name": "ค่าเช่า",
  "amount": "25000.00",
  "firstMonth": "2027-01"
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `categoryId` | `uuid` | Yes | Active, non-deleted, non-system category UUID | Target expense category. |
| `name` | `string` | Yes | Trimmed, 1–200 chars | Recurring item label. |
| `amount` | `string` | Yes | Regex `/^\d{1,10}\.\d{2}$/` and `> 0` | Monthly THB amount. |
| `firstMonth` | `month` | Yes | `YYYY-MM`, must be `>=` today's business month | First calendar month in which the template counts (`active_from` is stored as `YYYY-MM-01`). |

#### Response Cases

**`201 Created`** — `RecurringExpense` (same dictionary as [`GET /api/recurring-expenses`](#response-field-dictionary-recurringexpense)).

**`400 Bad Request` (`VALIDATION_ERROR`)** — past `firstMonth`, unusable category, or schema failure:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "เริ่มย้อนหลังไม่ได้ — เลือกเดือนนี้หรือเดือนถัดไป",
  "data": null
}
```

---

### 11. `POST /api/recurring-expenses/:id/end`

Ends an open recurring template by setting `active_until` to the last calendar day of today's business month (so it counts through this month and stops next month). Ending an `upcoming` template sets `active_until < active_from`, so it counts in zero months. To change an amount, the UI calls this endpoint then `POST /api/recurring-expenses` for next month.

- **Permission:** `finance:manage`
- **Path Params:** `id` (`uuid`, required) — `recurring_expense.id`.
- **Request Body:** None.

#### Response Cases

**`200 OK`** — updated `RecurringExpense` with `activeUntil` set and `status: "ended"`:
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "id": "6c30df87-3333-4000-8000-000000000001",
    "categoryId": "541e5d86-1111-4000-8000-000000000001",
    "categoryName": "ค่าเช่า",
    "name": "ค่าเช่า",
    "amount": "25000.00",
    "activeFrom": "2026-12-01",
    "activeUntil": "2026-12-31",
    "status": "ended"
  }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — template is already ended (`active_until IS NOT NULL`):
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "รายการนี้สิ้นสุดแล้ว",
  "data": null
}
```

**`404 Not Found` (`NOT_FOUND`)** — non-UUID or unknown template ID:
```json
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "ไม่พบค่าใช้จ่ายประจำ",
  "data": null
}
```

---

## 6. Profit & Loss (`/api/pnl`)

### 12. `GET /api/pnl`

Returns the P&L statement for a business day, month, or year alongside the matching previous period span. Read-only.

- **Permission:** `finance:manage`

#### Query Parameters (`PnlQuerySchema`)

| Param | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `period` | `enum` | Yes | `'day'` \| `'month'` \| `'year'` | Granularity of the P&L statement. |
| `date` | `date` | Yes | Valid calendar date `YYYY-MM-DD` | Any business date inside the desired day, month, or year (UI sends picked day, 1st of month, or Jan 1). |

#### Response Cases

**`200 OK` (Month / Year)** — `Pnl`
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "period": "month",
    "from": "2026-12-01",
    "to": "2026-12-31",
    "partial": true,
    "current": {
      "revenue": "760.00",
      "costSold": "100.00",
      "comps": "50.00",
      "waste": "50.00",
      "loss": "100.00",
      "grossProfit": "460.00",
      "otherIncome": { "total": "0.00", "lines": [] },
      "expenses": {
        "total": "28690.00",
        "byCategory": [
          { "categoryId": "541e5d86-1111-4000-8000-000000000001", "name": "ค่าเช่า", "deleted": false, "amount": "25000.00" },
          { "categoryId": "541e5d86-1111-4000-8000-000000000003", "name": "ค่าน้ำค่าไฟ", "deleted": false, "amount": "2800.00" },
          { "categoryId": "541e5d86-1111-4000-8000-000000000007", "name": "อื่นๆ", "deleted": false, "amount": "890.00" }
        ]
      },
      "netProfit": "-28230.00",
      "buckets": { "soldLines": 5, "compLines": 1, "wasteLines": 1, "returnedLines": 1 },
      "linesWithoutCost": 1
    },
    "previous": {
      "from": "2026-11-01",
      "to": "2026-11-13",
      "revenue": "0.00",
      "costSold": "0.00",
      "comps": "0.00",
      "waste": "0.00",
      "loss": "0.00",
      "grossProfit": "0.00",
      "otherIncome": { "total": "0.00", "lines": [] },
      "expenses": {
        "total": "2390.00",
        "byCategory": [
          { "categoryId": "541e5d86-1111-4000-8000-000000000007", "name": "อื่นๆ", "deleted": false, "amount": "2390.00" }
        ]
      },
      "netProfit": "-2390.00",
      "buckets": { "soldLines": 0, "compLines": 0, "wasteLines": 0, "returnedLines": 0 },
      "linesWithoutCost": 0
    }
  }
}
```

**`200 OK` (Day view difference):** `current.netProfit` and `previous.netProfit` keys are **omitted** (monthly costs are not prorated), and `expenses` includes only manual expenses dated that day (no recurring templates).

**`200 OK` (Year view addition):** Adds `months` (12 entries `YYYY-01` … `YYYY-12`):
```json
"months": [
  { "month": "2026-01", "revenue": "0.00", "grossProfit": "0.00", "netProfit": "0.00" },
  { "month": "2026-12", "revenue": "760.00", "grossProfit": "460.00", "netProfit": "-28230.00" }
]
```

**`200 OK` (Empty period):** Returns all money strings as `"0.00"`, all bucket counts `0`, `byCategory: []`, and `months` (if year) with 12 zero rows.

**`400 Bad Request` (`VALIDATION_ERROR`)** — missing/invalid `period` or `date`, or unknown query key:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": ["วันที่ต้องเป็นรูปแบบ YYYY-MM-DD"],
  "data": null
}
```

#### Response Field Dictionary (`Pnl`, `PnlFigures`, `PnlExpenseCategory`, `PnlMonth`)

| Path | Type | Nullable | Description |
|---|---|---|---|
| `period` | `'day' \| 'month' \| 'year'` | No | Requested period granularity. |
| `from` | `date` | No | Inclusive start business date of the current period. |
| `to` | `date` | No | Inclusive end business date of the current period. |
| `partial` | `boolean` | No | `true` when today's business date falls inside `[from, to]` (period still running). |
| `current` | `PnlFigures` | No | P&L figures for the requested period. |
| `previous` | `PnlFigures & { from, to }` | No | Same-span comparison figures: day → same weekday 7 days prior (partial day cuts order lines at `now − 7d`); month → previous month (days `1..d` if partial); year → previous year (`Jan 1..same day` if partial; 29 Feb → 28 Feb). |
| `previous.from` / `previous.to` | `date` | No | Inclusive business-date bounds of the comparison span. |
| `*.revenue` | `money` | No | Accrual revenue of active (`cancel_kind IS NULL`) order lines placed in the span (incl. modifiers, charge items, and open bills). |
| `*.costSold` | `money` | No | Frozen cost (`usage` × `unit_cost_snapshot`) of sold (`cancel_kind IS NULL`) lines. |
| `*.comps` | `money` | No | Frozen cost of comped (`cancel_kind = 'comp'`) lines. |
| `*.waste` | `money` | No | Frozen cost of void-after-served (`cancel_kind = 'void'` with `waste` tx) lines. |
| `*.loss` | `signedMoney` | No | Stock-check loss cost: net `loss` rows (undo cancels open) + negative `count` shortfalls + negative manual `adjustment` rows. |
| `*.grossProfit` | `signedMoney` | No | `revenue − costSold − comps − waste − loss`. |
| `*.otherIncome.total` | `money` | No | Non-order income total (whole-bar fees, forfeited deposits, ticket sales); `"0.00"` until F③. |
| `*.otherIncome.lines` | `unknown[]` | No | Breakdown lines for other income; `[]` until F③ defines its typed element schema. |
| `*.expenses.total` | `money` | No | Sum of `expenses.byCategory` (manual + recurring in months ≤ today's month; day view = manual only; F③ adds receipt/event/payroll). |
| `*.expenses.byCategory[]` | `PnlExpenseCategory[]` | No | Non-zero expense categories sorted by `amount DESC, name ASC`. |
| `*.expenses.byCategory[].categoryId` | `uuid` | No | Category ID. |
| `*.expenses.byCategory[].name` | `string` | No | Category name. |
| `*.expenses.byCategory[].deleted` | `boolean` | No | `true` if the category is soft-deleted. |
| `*.expenses.byCategory[].amount` | `money` | No | Category total in the period. |
| `*.netProfit` | `signedMoney` | Optional | `grossProfit + otherIncome.total − expenses.total`. **Omitted on `period=day`.** |
| `*.buckets.soldLines` | `integer` | No | Count of order lines in the sold bucket. |
| `*.buckets.compLines` | `integer` | No | Count of order lines in the comp bucket. |
| `*.buckets.wasteLines` | `integer` | No | Count of order lines in the waste bucket. |
| `*.buckets.returnedLines` | `integer` | No | Count of voided lines with no `waste` tx (voided while pending, auto-void, or recipe-less; ฿0 cost). |
| `*.linesWithoutCost` | `integer` | No | Count of order lines whose `inventory_transaction` had `unit_cost_snapshot IS NULL` (treated as ฿0). |
| `months` | `PnlMonth[]` | Optional | **Present only on `period=year`** (12 rows `YYYY-01`–`YYYY-12`). Year totals equal the sum of these 12 rows. |
| `months[].month` | `month` | No | Calendar month `YYYY-MM`. |
| `months[].revenue` | `money` | No | Month revenue. |
| `months[].grossProfit` | `signedMoney` | No | Month gross profit. |
| `months[].netProfit` | `signedMoney` | No | Month net profit (future months carry no recurring cost). |

---

### 13. `GET /api/pnl/items`

Returns margin per menu item sold in the period (ordered by `profit DESC NULLS LAST, name ASC`, capped at 500 items). Charge items (`item_type = 'charge'`) and items with only comps/voids are excluded.

- **Permission:** `finance:manage`
- **Query Params:** Same [`PnlQuerySchema`](#query-parameters-pnlqueryschema) (`period`, `date`) as `GET /api/pnl`.

#### Response Cases

**`200 OK`** — `PnlItem[]`
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": [
    {
      "menuItemId": "11111111-1111-4000-8000-000000000001",
      "name": "ช้างดราฟต์",
      "quantity": 2,
      "revenue": "240.00",
      "cost": "100.00",
      "profit": "140.00",
      "marginPct": "58.3",
      "costPerUnit": "50.00",
      "hasRecipe": true
    },
    {
      "menuItemId": "11111111-1111-4000-8000-000000000003",
      "name": "ถั่วทอดสมุนไพร",
      "quantity": 1,
      "revenue": "80.00",
      "cost": null,
      "profit": null,
      "marginPct": null,
      "costPerUnit": null,
      "hasRecipe": false
    }
  ]
}
```

**`200 OK` (Empty period):** `data: []`.

**`400 Bad Request` (`VALIDATION_ERROR`)** — missing/invalid `period` or `date`.

#### Response Field Dictionary (`PnlItem`)

| Field | Type | Nullable | Description |
|---|---|---|---|
| `menuItemId` | `uuid` | No | Menu item ID (`menu_item.id`). |
| `name` | `string` | No | Menu item display name. |
| `quantity` | `integer` | No | Total sold units (`SUM(order_item.quantity)` on active lines in the period). |
| `revenue` | `money` | No | Total sold revenue (base price + modifier deltas × quantity). |
| `cost` | `money` | Yes | Total frozen ingredient cost of sold lines (`soldByMenuItem`). `null` when `hasRecipe` is `false`. |
| `profit` | `signedMoney` | Yes | `revenue − cost` (may be negative). `null` when `hasRecipe` is `false`. |
| `marginPct` | `string` | Yes | `(revenue − cost) ÷ revenue × 100`, 1 decimal place (regex `/^-?\d+\.\d$/`, `-0.0` normalized to `"0.0"`). `null` when `hasRecipe` is `false` or `revenue` is `"0.00"`. |
| `costPerUnit` | `money` | Yes | Average frozen cost per unit sold (`cost ÷ quantity`, 2 dp). `null` when `hasRecipe` is `false`. |
| `hasRecipe` | `boolean` | No | `true` if any variant of this menu item has a row in `menu_variant_ingredient`; `false` otherwise. |
