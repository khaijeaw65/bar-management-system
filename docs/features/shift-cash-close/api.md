# Shift Close + Reconciliation — API Reference

> Spec-Anchored API contract reference (`docs/features/shift-cash-close/api.md`).
> Source of truth: [`app/packages/contracts/src/schemas/shift.ts`](../../../app/packages/contracts/src/schemas/shift.ts) · Controller: [`shifts.controller.ts`](../../../app/backend/src/modules/shift/infrastructure/http/shifts.controller.ts) · Design: [design.md](design.md) · ER: [er.md](er.md).
> Built by `BRIEF-117` (S①, 8 shift routes), `BRIEF-128` (S②, restock checklist + inventory read), `BRIEF-130` (S③, `GET /venue` `shiftCloseEnabled`), and `BRIEF-133` (S④, `openTabCount` DR-065). `R8 / PS6` (`staffStillIn[]`) ships later with `staff-schedule`.

---

## 1. Conventions & Standard Envelope

- **Base prefix:** `/api`
- **Auth:** Staff session cookie (`access_token`, POS web) or `Authorization: Bearer <token>` (mobile).
- **Permission:** Every `/api/shifts*` route requires **`shift:manage`** (seeded for Owner and Manager policies).
- **No `Idempotency-Key` header (NEST-45 exception):** Every write route is state-guarded (`BRIEF-117` P-10, `BRIEF-128` P-2).
- **Shift API ignores `venue.shift_close_enabled`:** The flag controls POS rail visibility only (`GET /venue`).
- **Type formats:**
  - `uuid` — UUID v4 string (invalid path `:id` / `:paymentId` returns `404 NOT_FOUND`).
  - `date` — Business date `YYYY-MM-DD` (Asia/Bangkok venue cut-off).
  - `datetime` — ISO 8601 UTC timestamp (`2026-12-09T11:00:00.000Z`).
  - `money` (`MoneySchema`) — Unsigned 2-dp decimal string (`"18400.00"`).

### Standard Response Envelope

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
  "code": "NO_OPEN_SHIFT",
  "message": "ไม่มีกะที่เปิดอยู่",
  "data": null
}
```

### Common Error Cases (apply to all 9 shift routes)

| HTTP | `code` | Example Response Body | When |
|---|---|---|---|
| `401` | `UNAUTHORIZED` | `{"status":401,"code":"UNAUTHORIZED","message":"กรุณาเข้าสู่ระบบ","data":null}` | Missing, expired, or deactivated staff token |
| `403` | `FORBIDDEN` | `{"status":403,"code":"FORBIDDEN","message":"ไม่มีสิทธิ์ใช้งานส่วนนี้","data":{"missing":["shift:manage"]}}` | Authenticated staff lacks `shift:manage` (e.g. Staff role) |
| `400` | `VALIDATION_ERROR` | `{"status":400,"code":"VALIDATION_ERROR","message":["หมายเหตุยาวเกิน 500 ตัวอักษร"],"data":null}` | Query or body fails Zod validation |

---

## 2. Endpoint Summary (9 shift routes + 2 cross-feature reads)

| # | Method | Path | Permission | Success | Domain / Route Errors |
|---|---|---|---|---|---|
| 1 | `POST` | [`/api/shifts`](#1-post-apishifts) | `shift:manage` | `201` | `400`, `401`, `403`, `409 SHIFT_ALREADY_OPEN`, `409 CONFLICT` |
| 2 | `GET` | [`/api/shifts/current`](#2-get-apishiftscurrent) | `shift:manage` | `200` | `401`, `403`, `409 NO_OPEN_SHIFT` |
| 3 | `POST` | [`/api/shifts/current/payments/:paymentId/check`](#3-post-apishiftscurrentpaymentspaymentidcheck) | `shift:manage` | `200` | `400`, `401`, `403`, `404`, `409 NO_OPEN_SHIFT` |
| 4 | `DELETE` | [`/api/shifts/current/payments/:paymentId/check`](#4-delete-apishiftscurrentpaymentspaymentidcheck) | `shift:manage` | `200` | `401`, `403`, `404`, `409 NO_OPEN_SHIFT` |
| 5 | `POST` | [`/api/shifts/current/restock-checklist`](#5-post-apishiftscurrentrestock-checklist) | `shift:manage` | `200` | `400`, `401`, `403`, `404`, `409 NO_OPEN_SHIFT` |
| 6 | `POST` | [`/api/shifts/current/close`](#6-post-apishiftscurrentclose) | `shift:manage` | `200` | `401`, `403`, `409 NO_OPEN_SHIFT` |
| 7 | `GET` | [`/api/shifts`](#7-get-apishifts) | `shift:manage` | `200` | `400`, `401`, `403` |
| 8 | `GET` | [`/api/shifts/:id`](#8-get-apishiftsid) | `shift:manage` | `200` | `401`, `403`, `404` |
| 9 | `POST` | [`/api/shifts/:id/review`](#9-post-apishiftsidreview) | `shift:manage` | `200` | `400`, `401`, `403`, `404`, `409 SHIFT_NOT_CLOSED` |
| — | `GET` | [`/api/venue`](#cross-feature-1-get-apivenue-shiftcloseenabled) | `venue:read` | `200` | Exposes read-only `shiftCloseEnabled` (`BRIEF-130`) |
| — | `GET` | [`/api/inventory/items`](#cross-feature-2-get-apiinventoryitems-low-stock-checklist) | any of `inventory:manage`, `inventory:open_container`, `shift:manage` | `200` | Feeds close step ③ checklist (`BRIEF-128`) |

---

## 3. Shift Lifecycle Endpoints

### 1. `POST /api/shifts`

Opens a new shift for the venue. Enforces **INV-14 (I-1)**: at most one open shift at any time (`uq_shift_one_open`). Sets `business_date` using the venue's business-day cut-off and computes `windowStart` = previous shift's `closed_at` (or this shift's `opened_at` for the very first shift).

- **Permission:** `shift:manage`

#### Request Body (`OpenShiftBodySchema`, optional — `{}` accepted)

```json
{
  "note": "เปิดกะศุกร์ คาดว่าแขกเยอะ"
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `note` | `string` | Optional | Trimmed, 1–500 chars (empty/whitespace-only string rejected) | Optional opening note stored on `shift.note`. Omit if blank. |

#### Response Cases

**`201 Created`** — `Shift`
```json
{
  "status": 201,
  "code": "",
  "message": "success",
  "data": {
    "id": "a7f20100-1111-4000-8000-000000000001",
    "businessDate": "2026-12-09",
    "windowStart": "2026-12-09T11:00:00.000Z",
    "openedAt": "2026-12-09T11:00:00.000Z",
    "openedByName": "Beam",
    "closedAt": null,
    "closedByName": null,
    "reviewedAt": null,
    "reviewedByName": null,
    "note": "เปิดกะศุกร์ คาดว่าแขกเยอะ",
    "status": "open"
  }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — empty string `note: ""` or `note` > 500 chars:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": ["กรุณากรอกหมายเหตุ"],
  "data": null
}
```

**`409 Conflict` (`SHIFT_ALREADY_OPEN`)** — another shift is already open (sequential or concurrent race):
```json
{
  "status": 409,
  "code": "SHIFT_ALREADY_OPEN",
  "message": "มีกะที่เปิดอยู่แล้ว",
  "data": {
    "details": {
      "shiftId": "a7f20100-1111-4000-8000-000000000001",
      "openedByName": "Beam",
      "openedAt": "2026-12-09T11:00:00.000Z"
    }
  }
}
```

**`409 Conflict` (`CONFLICT`)** — rare double-race fallback where `uq_shift_one_open` conflicted and the open shift was closed before re-reading it:
```json
{
  "status": 409,
  "code": "CONFLICT",
  "message": "เปิดกะไม่สำเร็จ ลองอีกครั้ง",
  "data": null
}
```

#### Response Field Dictionary (`Shift` & `ShiftAlreadyOpenData`)

| Field | Type | Nullable | Description |
|---|---|---|---|
| `id` | `uuid` | No | Unique shift identifier (`shift.id`). |
| `businessDate` | `date` | No | Venue business date when the shift was opened (`YYYY-MM-DD`). |
| `windowStart` | `datetime` | No | Inclusive start of the shift's payment window (previous shift's `closedAt`, or this shift's `openedAt` if first shift). |
| `openedAt` | `datetime` | No | UTC timestamp when the shift was opened. |
| `openedByName` | `string` | No | Display name of the staff member who opened the shift. |
| `closedAt` | `datetime` | Yes | UTC timestamp when closed; `null` while open. |
| `closedByName` | `string` | Yes | Display name of the staff member who closed the shift; `null` while open. |
| `reviewedAt` | `datetime` | Yes | UTC timestamp of the first owner/manager review; `null` until reviewed. |
| `reviewedByName` | `string` | Yes | Display name of the reviewer; `null` until reviewed. |
| `note` | `string` | Yes | Shift note (set on open; replaced if a `note` is passed on the first review). |
| `status` | `'open' \| 'closed'` | No | Derived from `closedAt === null ? 'open' : 'closed'`. |
| `data.details.shiftId` *(409)* | `uuid` | No | ID of the currently open shift blocking creation. |
| `data.details.openedByName` *(409)* | `string` | No | Name of who opened that shift. |
| `data.details.openedAt` *(409)* | `datetime` | No | When that shift was opened. |

---

### 2. `GET /api/shifts/current`

Returns the currently open shift with live payment totals (by `confirmed_via`), hand-confirmed transfers with their tick state, and live open tabs. Returns `409 NO_OPEN_SHIFT` (not `200 null`) when no shift is open.

- **Permission:** `shift:manage`
- **Request:** No query or body.

#### Response Cases

**`200 OK`** — `CurrentShift`
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "shift": {
      "id": "a7f20100-1111-4000-8000-000000000001",
      "businessDate": "2026-12-09",
      "windowStart": "2026-12-09T11:00:00.000Z",
      "openedAt": "2026-12-09T11:00:00.000Z",
      "openedByName": "Beam",
      "closedAt": null,
      "closedByName": null,
      "reviewedAt": null,
      "reviewedByName": null,
      "note": null,
      "status": "open"
    },
    "summary": {
      "transferVerified": "18400.00",
      "transferManual": "1200.00",
      "cash": "600.00",
      "total": "20200.00",
      "manualCount": 2,
      "manualUnchecked": 1
    },
    "handConfirmed": [
      {
        "paymentId": "b1111111-1111-4000-8000-000000000001",
        "tableLabel": "T3",
        "amount": "600.00",
        "confirmedByName": "ต้น",
        "confirmedAt": "2026-12-09T16:40:00.000Z",
        "reason": "direct_transfer",
        "note": "สลิปอ่านไม่ได้",
        "checked": {
          "byName": "Beam",
          "at": "2026-12-09T18:05:00.000Z",
          "note": null
        }
      },
      {
        "paymentId": "b1111111-1111-4000-8000-000000000002",
        "tableLabel": "T7",
        "amount": "600.00",
        "confirmedByName": "แนน",
        "confirmedAt": "2026-12-09T17:12:00.000Z",
        "reason": "other",
        "note": "ลูกค้าส่งสลิปทางไลน์",
        "checked": null
      }
    ],
    "openTabs": [
      {
        "visitId": "c2222222-1111-4000-8000-000000000001",
        "tableLabel": "T4",
        "openedAt": "2026-12-09T15:30:00.000Z"
      }
    ]
  }
}
```

**`409 Conflict` (`NO_OPEN_SHIFT`)** — no open shift exists:
```json
{
  "status": 409,
  "code": "NO_OPEN_SHIFT",
  "message": "ไม่มีกะที่เปิดอยู่",
  "data": null
}
```

#### Response Field Dictionary (`CurrentShift`, `ShiftSummary`, `HandConfirmedItem`, `PaymentCheck`, `OpenTab`)

| Path | Type | Nullable | Description |
|---|---|---|---|
| `shift` | `Shift` | No | Open shift metadata (see [`Shift`](#response-field-dictionary-shift--shiftalreadyopendata)). |
| `summary.transferVerified` | `money` | No | Sum of completed payments in `[windowStart, now)` with `confirmed_via IN ('slip_verify', 'webhook')`. |
| `summary.transferManual` | `money` | No | Sum of completed payments in `[windowStart, now)` with `confirmed_via = 'manual'`. |
| `summary.cash` | `money` | No | Sum of completed payments in `[windowStart, now)` with `confirmed_via = 'cash'` (includes PromptPay bills marked paid via cash). |
| `summary.total` | `money` | No | `transferVerified + transferManual + cash`. |
| `summary.manualCount` | `integer` | No | Count of hand-confirmed (`confirmed_via = 'manual'`) payments in the shift (`>= 0`). |
| `summary.manualUnchecked` | `integer` | No | Count of those hand-confirmed payments that do not currently have a live tick (`>= 0`). |
| `handConfirmed[]` | `HandConfirmedItem[]` | No | Every `confirmed_via = 'manual'` payment in the shift window (incl. deposit parts applied at checkout). |
| `handConfirmed[].paymentId` | `uuid` | No | `payment.id`. |
| `handConfirmed[].tableLabel` | `string` | No | Table / seat label (e.g. `"T3"`). |
| `handConfirmed[].amount` | `money` | No | Payment amount in THB. |
| `handConfirmed[].confirmedByName` | `string` | Yes | Display name of staff who confirmed manually (`null` if unavailable, e.g. system/deposit edge). |
| `handConfirmed[].confirmedAt` | `datetime` | No | `payment.paid_at` UTC timestamp. |
| `handConfirmed[].reason` | `string` | Yes | Manual-confirmation reason code (`'direct_transfer'`, `'webhook_missing'`, `'other'`, or `null` for deposit parts). |
| `handConfirmed[].note` | `string` | Yes | Free-text `payment.status_note` recorded at mark-paid time, or `null`. |
| `handConfirmed[].checked` | `PaymentCheck` | Yes | Live tick object if checked, or `null` if unchecked. |
| `handConfirmed[].checked.byName` | `string` | No | Display name of manager who ticked the transfer. |
| `handConfirmed[].checked.at` | `datetime` | No | UTC timestamp when ticked (`shift_payment_check.checked_at`). |
| `handConfirmed[].checked.note` | `string` | Yes | Optional check note (`shift_payment_check.note`), or `null`. |
| `openTabs[]` | `OpenTab[]` | No | Currently open live visits across the venue (`VisitService.listLive()`). |
| `openTabs[].visitId` | `uuid` | No | `visit.id`. |
| `openTabs[].tableLabel` | `string` | No | Seat label of the open tab. |
| `openTabs[].openedAt` | `datetime` | No | UTC timestamp when the visit was opened. |

---

### 3. `POST /api/shifts/current/payments/:paymentId/check`

Marks a hand-confirmed transfer in the open shift as checked (inserts a live `shift_payment_check` row under the open-shift row lock). Repeat-safe: if a live tick already exists, the first tick is kept unchanged and returned (`200`).

- **Permission:** `shift:manage`
- **Path Params:** `paymentId` (`uuid`, required) — `payment.id` of a manual transfer in the current shift.

#### Request Body (`CheckPaymentBodySchema`, optional — `{}` accepted)

```json
{
  "note": "ตรวจยอดเข้าบัญชีแล้ว"
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `note` | `string` | Optional | Trimmed, 1–500 chars | Optional verification note saved on `shift_payment_check.note`. |

#### Response Cases

**`200 OK`** — `HandConfirmedItem` with `checked` populated:
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "paymentId": "b1111111-1111-4000-8000-000000000002",
    "tableLabel": "T7",
    "amount": "600.00",
    "confirmedByName": "แนน",
    "confirmedAt": "2026-12-09T17:12:00.000Z",
    "reason": "other",
    "note": "ลูกค้าส่งสลิปทางไลน์",
    "checked": {
      "byName": "Beam",
      "at": "2026-12-09T18:10:00.000Z",
      "note": "ตรวจยอดเข้าบัญชีแล้ว"
    }
  }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — `note` is empty string `""` or > 500 chars.

**`404 Not Found` (`NOT_FOUND`)** — non-UUID `paymentId`, or payment is not in the open shift's hand-confirmed list:
```json
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "ไม่พบรายการโอนที่ยืนยันเองในกะนี้",
  "data": null
}
```

**`409 Conflict` (`NO_OPEN_SHIFT`)** — no open shift (`"ไม่มีกะที่เปิดอยู่"`).

---

### 4. `DELETE /api/shifts/current/payments/:paymentId/check`

Removes the tick from a hand-confirmed transfer while the shift is open (**DR-059**). Soft-deletes the live `shift_payment_check` row (`deleted_at`, `deleted_by`) and appends one `audit_log` `UPDATE` row via `AuditLogService.record`. Repeat-safe: calling on an already unticked transfer returns `200` with `checked: null` and writes nothing.

- **Permission:** `shift:manage`
- **Path Params:** `paymentId` (`uuid`, required) — `payment.id`.
- **Request Body:** None.

#### Response Cases

**`200 OK`** — `HandConfirmedItem` with `"checked": null`:
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "paymentId": "b1111111-1111-4000-8000-000000000002",
    "tableLabel": "T7",
    "amount": "600.00",
    "confirmedByName": "แนน",
    "confirmedAt": "2026-12-09T17:12:00.000Z",
    "reason": "other",
    "note": "ลูกค้าส่งสลิปทางไลน์",
    "checked": null
  }
}
```

**`404 Not Found` (`NOT_FOUND`)** — non-UUID or payment not in the open shift's hand-confirmed list (`"ไม่พบรายการโอนที่ยืนยันเองในกะนี้"`).

**`409 Conflict` (`NO_OPEN_SHIFT`)** — no open shift (`"ไม่มีกะที่เปิดอยู่"`).

---

### 5. `POST /api/shifts/current/restock-checklist`

Sends ticked stock items to the purchasing reorder list (`restock_request`) through `RestockRequestService.requestRestock({ itemIds, note })` under the open-shift lock (`BRIEF-128`). Accepts any active inventory item (any category, including category C). Auto-builds `notes` as `"ปิดกะ HH:mm · d <เดือนย่อ>"` (PS1). Items that already have an open (`pending` or `acknowledged`) request are skipped and returned under `alreadyRequested`.

- **Permission:** `shift:manage`

#### Request Body (`RestockChecklistBodySchema`)

```json
{
  "itemIds": [
    "d1111111-1111-4000-8000-000000000001",
    "d1111111-1111-4000-8000-000000000002"
  ]
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `itemIds` | `uuid[]` | Yes | 1–200 unique valid UUID v4s | Active inventory item IDs to request for restock (`< 1` → `"เลือกอย่างน้อย 1 รายการ"`, `> 200` → `"เลือกได้ไม่เกิน 200 รายการ"`, duplicate → `"มีรายการซ้ำ"`). |

#### Response Cases

**`200 OK`** — `RestockChecklistResult` (both arrays preserve input `itemIds` order):
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "requested": ["d1111111-1111-4000-8000-000000000001"],
    "alreadyRequested": ["d1111111-1111-4000-8000-000000000002"]
  }
}
```

| Field | Type | Nullable | Description |
|---|---|---|---|
| `requested` | `uuid[]` | No | IDs for which a new `pending` `restock_request` row was inserted. |
| `alreadyRequested` | `uuid[]` | No | IDs skipped because an open (`pending` / `acknowledged`) `restock_request` already exists (PS4). |

**`400 Bad Request` (`VALIDATION_ERROR`)** — empty array, > 200 items, duplicate UUIDs, or invalid UUID format.

**`404 Not Found` (`NOT_FOUND`)** — any ID in `itemIds` is unknown or archived (`is_active = FALSE`); transaction rolls back and **nothing is written**:
```json
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "ไม่พบรายการสต็อก",
  "data": null
}
```

**`409 Conflict` (`NO_OPEN_SHIFT`)** — no open shift (`"ไม่มีกะที่เปิดอยู่"`).

---

### 6. `POST /api/shifts/current/close`

Closes the open shift inside a single transaction: freezes payment totals (`total_transfer_verified`, `total_transfer_manual`, `total_cash`, `manual_count`, `manual_unchecked` — **INV-15 / I-2**), snapshots live open-tab count (`open_tab_count` — **DR-065**), and sets `closed_by` / `closed_at`. Never blocked by open tabs or unchecked transfers.

- **Permission:** `shift:manage`
- **Request Body:** None.

#### Response Cases

**`200 OK`** — `ShiftDetail`
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "shift": {
      "id": "a7f20100-1111-4000-8000-000000000001",
      "businessDate": "2026-12-09",
      "windowStart": "2026-12-09T11:00:00.000Z",
      "openedAt": "2026-12-09T11:00:00.000Z",
      "openedByName": "Beam",
      "closedAt": "2026-12-09T19:10:00.000Z",
      "closedByName": "Beam",
      "reviewedAt": null,
      "reviewedByName": null,
      "note": null,
      "status": "closed"
    },
    "summary": {
      "transferVerified": "18400.00",
      "transferManual": "1200.00",
      "cash": "600.00",
      "total": "20200.00",
      "manualCount": 2,
      "manualUnchecked": 1
    },
    "handConfirmed": [
      {
        "paymentId": "b1111111-1111-4000-8000-000000000001",
        "tableLabel": "T3",
        "amount": "600.00",
        "confirmedByName": "ต้น",
        "confirmedAt": "2026-12-09T16:40:00.000Z",
        "reason": "direct_transfer",
        "note": "สลิปอ่านไม่ได้",
        "checked": { "byName": "Beam", "at": "2026-12-09T18:05:00.000Z", "note": null }
      }
    ],
    "openTabCount": 2
  }
}
```

**`409 Conflict` (`NO_OPEN_SHIFT`)** — no open shift (including a retry after another device already closed it):
```json
{
  "status": 409,
  "code": "NO_OPEN_SHIFT",
  "message": "ไม่มีกะที่เปิดอยู่",
  "data": null
}
```

#### Response Field Dictionary (`ShiftDetail`)

| Field | Type | Nullable | Description |
|---|---|---|---|
| `shift` | `Shift` | No | Closed shift metadata (`status: "closed"`). |
| `summary` | `ShiftSummary` | No | Immutable snapshot totals written at close (see [`ShiftSummary`](#response-field-dictionary-currentshift-shiftsummary-handconfirmeditem-paymentcheck-opentab)). |
| `handConfirmed` | `HandConfirmedItem[]` | No | All hand-confirmed transfers in `[windowStart, closedAt)` (regardless of later payment status changes, I-2) with their live tick at close. |
| `openTabCount` | `integer` | Yes | Live visit count captured inside the close transaction (`>= 0`, DR-065). `null` only while open or for historical shifts closed before the `open_tab_count` migration. |

---

### 7. `GET /api/shifts`

Lists shifts whose `business_date` falls in `[from, to]`, ordered newest first (`opened_at DESC, id DESC`), capped at `LIMIT 500`. Includes both closed shifts (snapshot summary) and any open shift (live summary, `openTabCount: null`). Back-office history UI filters to closed shifts only.

- **Permission:** `shift:manage`

#### Query Parameters (`ShiftListQuerySchema`)

| Param | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `from` | `date` | Yes | Valid `YYYY-MM-DD` | Inclusive start business date. |
| `to` | `date` | Yes | Valid `YYYY-MM-DD`, `to >= from`, inclusive span `<= 92` days | Inclusive end business date (`to < from` → `"วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น"`, `> 92` days → `"ช่วงเวลาต้องไม่เกิน 92 วัน"`). |

#### Response Cases

**`200 OK`** — `ShiftList` (`{ items: ShiftListItem[] }`)
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "items": [
      {
        "id": "a7f20100-1111-4000-8000-000000000001",
        "businessDate": "2026-12-09",
        "windowStart": "2026-12-09T11:00:00.000Z",
        "openedAt": "2026-12-09T11:00:00.000Z",
        "openedByName": "Beam",
        "closedAt": "2026-12-09T19:10:00.000Z",
        "closedByName": "Beam",
        "reviewedAt": "2026-12-10T03:00:00.000Z",
        "reviewedByName": "เจ้าของ",
        "note": "รับทราบ 1 รายการยังไม่ตรวจ",
        "status": "closed",
        "summary": {
          "transferVerified": "18400.00",
          "transferManual": "1200.00",
          "cash": "600.00",
          "total": "20200.00",
          "manualCount": 2,
          "manualUnchecked": 1
        },
        "openTabCount": 2
      }
    ]
  }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — missing `from`/`to`, bad date format, `to < from`, or span > 92 days:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": ["ช่วงเวลาต้องไม่เกิน 92 วัน"],
  "data": null
}
```

#### Response Field Dictionary (`ShiftList` / `ShiftListItem`)

| Field | Type | Nullable | Description |
|---|---|---|---|
| `items` | `ShiftListItem[]` | No | Flat shift records with nested `summary` and `openTabCount` (empty array `[]` if none in range). |
| `items[].*` | `Shift` fields | See `Shift` | All 11 fields of [`Shift`](#response-field-dictionary-shift--shiftalreadyopendata) at top level. |
| `items[].summary` | `ShiftSummary` | No | Snapshot totals for closed shifts; live totals for an open shift. |
| `items[].openTabCount` | `integer` | Yes | Carried-over open-tab count at close (`null` while open or pre-DR-065). |

---

### 8. `GET /api/shifts/:id`

Returns full detail of a single shift (closed snapshot or live open shift) including its hand-confirmed transfers and carried-over `openTabCount`.

- **Permission:** `shift:manage`
- **Path Params:** `id` (`uuid`, required) — `shift.id`.

#### Response Cases

**`200 OK`** — `ShiftDetail` (same shape and field dictionary as [`POST /api/shifts/current/close`](#response-field-dictionary-shiftdetail); for an open shift `openTabCount` is `null` and totals are live).

**`404 Not Found` (`NOT_FOUND`)** — non-UUID or unknown shift ID:
```json
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "ไม่พบกะ",
  "data": null
}
```

---

### 9. `POST /api/shifts/:id/review`

Marks a closed shift as reviewed by the owner/manager (**PS5**). **First review wins:** if `reviewed_at` is already set, returns `200` with the existing stored `Shift` and writes nothing. On the first review, passing `note` replaces `shift.note`; omitting `note` leaves `shift.note` unchanged.

- **Permission:** `shift:manage`
- **Path Params:** `id` (`uuid`, required) — `shift.id`.

#### Request Body (`ReviewShiftBodySchema`, optional — `{}` accepted)

```json
{
  "note": "ตรวจสลิป T7 ในไลน์แล้ว ตรงยอด"
}
```

| Field | Type | Required | Constraints | Description |
|---|---|---|---|---|
| `note` | `string` | Optional | Trimmed, 1–500 chars | Optional review note (replaces `shift.note` on the first review only). |

#### Response Cases

**`200 OK`** — `Shift` (with `reviewedAt`, `reviewedByName`, and `note` updated on first review):
```json
{
  "status": 200,
  "code": "",
  "message": "success",
  "data": {
    "id": "a7f20100-1111-4000-8000-000000000001",
    "businessDate": "2026-12-09",
    "windowStart": "2026-12-09T11:00:00.000Z",
    "openedAt": "2026-12-09T11:00:00.000Z",
    "openedByName": "Beam",
    "closedAt": "2026-12-09T19:10:00.000Z",
    "closedByName": "Beam",
    "reviewedAt": "2026-12-10T03:00:00.000Z",
    "reviewedByName": "เจ้าของ",
    "note": "ตรวจสลิป T7 ในไลน์แล้ว ตรงยอด",
    "status": "closed"
  }
}
```

**`400 Bad Request` (`VALIDATION_ERROR`)** — empty string `note: ""` or `note` > 500 chars.

**`404 Not Found` (`NOT_FOUND`)** — non-UUID or unknown shift ID (`"ไม่พบกะ"`).

**`409 Conflict` (`SHIFT_NOT_CLOSED`)** — target shift is still open (`closed_at IS NULL`):
```json
{
  "status": 409,
  "code": "SHIFT_NOT_CLOSED",
  "message": "ยังไม่ปิดกะนี้ ตรวจทานไม่ได้",
  "data": null
}
```

---

## 4. Cross-Feature Endpoints Used by Shift UI

### Cross-Feature 1: `GET /api/venue` (`shiftCloseEnabled`)
- **Permission:** `venue:read` (queried by `PosRail.tsx` only when caller also holds `shift:manage`).
- **Field added by `BRIEF-130`:** `data.shiftCloseEnabled: boolean` (read-only from `venue.shift_close_enabled`; not accepted by `PATCH /api/venue/settings`). When `false`, the POS hides the `กะ` rail entry.

### Cross-Feature 2: `GET /api/inventory/items` (Low-Stock Checklist)
- **Permission:** `@RequireAnyPermission('inventory:manage', 'inventory:open_container', 'shift:manage')` (`BRIEF-128` P-5).
- **Behaviour:** `shift:manage` holders without `inventory:manage` receive active inventory items with cost fields omitted (`DR-048 A1`). The POS close stepper ③ fetches `GET /api/inventory/items` once and filters `low`/`out` non-C items + search client-side (`BRIEF-130` P-3).
