# DR-063 — Staff POS needs the venue deposit per head: add `depositPerHead` to `GET /venue`

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (planning BRIEF-129) · 2026-12-12 |
| **Brief / Feature** | BRIEF-129 / `docs/features/events-reservations/requirements.md` R13 · `venue` booking columns (E① P-9) |
| **Category** | Data (shared contract `VenueSettingsSchema`) |

## Context
R13 and requirements step 5: when staff confirm a guest table request, the deposit is pre-filled from the venue default per head ("มัดจำ ฿600 (฿100 × 6)", editable, ฿0 allowed). The default lives in `venue.deposit_per_head` (nullable, set by the owner in ตั้งค่า › หน้าเว็บร้าน, BRIEF-112). Its only read today is `GET /venue-profile` (`venue-settings.service.ts` `bookingSettings()` :81, BRIEF-093 P-9), which needs `event:manage`. Staff confirm requests with `reservation:write` (design P4) and hold `venue:read`, not `event:manage`, so the POS cannot read the default for them. `GET /venue` (`venue:read`) returns `VenueSettingsSchema` (`contracts/schemas/menu.ts`), which the POS already loads (`lib/api/venue.ts`) and which DR-058 extended the same way for `bookingShowBeforeMin`. `VenueRecord.depositPerHead` already exists (`venue.types.ts:11`).

## Options

### Option A — Add one read-only field to `GET /venue` *(familiar baseline — DR-058, BRIEF-094 P-10)*
- **Pros / Cons:** one field on a response staff already fetch; no new route or permission; `PUT /venue-profile` stays the only writer / `VenueSettingsSchema` grows by one field; `PATCH /venue/settings` must not accept it (it stays out of `UpdateVenueSettingsSchema`); staff can now read the per-head default (it is printed in their confirm dialog anyway).
- **Under the hood:**
  1. `VenueSettingsSchema` + `depositPerHead: MoneySchema.nullable()` (2-decimal string, `null` = not set).
  2. `VenueSettingsService.get()` maps `venue.depositPerHead`; the `PATCH /venue/settings` reply follows (same `get()`).
  3. Web: the confirm dialog and the request rows read it from the venue settings query.
  - **Transaction boundary:** none new — a read.
  - **Failure & cleanup:** nothing written; an older client ignores the extra field.
  - When `venue.settings_changed` is emitted does not change; its payload embeds `VenueSettingsSchema` (`contracts/src/events/venue.ts:8`), so the field rides along; the profile save emits nothing, so an open POS picks up a new value on its next venue read (60 s cache), as with DR-058.

### Option B — Pre-fill only for `event:manage` holders
- **Pros / Cons:** no backend change / staff see ฿0 and type the amount — breaks R13 for the people who confirm most requests.
- **Under the hood:** the dialog reads `GET /venue-profile` when `can("event:manage")`, else starts at `0.00`. No transaction; nothing written.

## Recommendation
Option A — the same one-field read DR-058 added for the floor. It keeps R13 true for staff with no new route or permission. The trade-off (a new default shows on an open POS after its next venue read) is fine for a setting the owner changes rarely.

## If Approved — Locks
- `design.md` → Contract additions (E① triage) line after DR-058's: "`GET /venue` (`venue:read`) also returns `depositPerHead` for the staff confirm dialog (DR-063); it is written only through `PUT /venue-profile`."
- `design.md` Code map row `venue-settings.service.ts` gains "· `depositPerHead` on `get()` (DR-063)".
- Protected-doc grep for a statement that the default is read only through `GET /venue-profile`: no hit in `CLAUDE.md`, `AGENTS.md`, `docs/rules/**`.

---

## Decision — Field only
**Decision:** Approved: A
**Why:** Field chose "Add to GET /venue" for the confirm-dialog deposit pre-fill (Field, in session, 2026-12-12, Cowork planning question for BRIEF-129).
**Date:** 2026-12-12
