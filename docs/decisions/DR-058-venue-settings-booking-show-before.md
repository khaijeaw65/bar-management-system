# DR-058 — Staff POS needs the "show bookings before" minutes: add `bookingShowBeforeMin` to `GET /venue`

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (planning BRIEF-116) · 2026-12-12 |
| **Brief / Feature** | BRIEF-116 / `docs/features/events-reservations/design.md` R9 · `venue` booking columns (E① P-9) |
| **Category** | Data (shared contract `VenueSettingsSchema`) |

## Context
R9: the POS shows a coming booking on the floor tiles from `venue.booking_show_before_min` minutes before its time (default 60; owner sets it in ตั้งค่า › หน้าเว็บร้าน, BRIEF-112). The only read of that column today is `GET /venue-profile` (`venue-settings.service.ts` `bookingSettings()`, BRIEF-093 P-9), which needs `event:manage`. Staff (`reservation:write`, P4) run the floor and the bookings list, but they hold `venue:read`, not `event:manage`, so the web cannot read the setting for them. `GET /venue` (`venue:read`, `venue.controller.ts`) returns `VenueSettingsSchema` (`contracts/schemas/menu.ts`), which the POS already loads (`lib/api/venue.ts`).

## Options

### Option A — Add one read-only field to `GET /venue` *(familiar baseline — BRIEF-094 P-10 added `lossThresholdPct` the same way)*
- **Pros / Cons:** one field on a response staff already fetch; no new route or permission; the owner's PUT on `/venue-profile` stays the only writer / `VenueSettingsSchema` grows by one field, and `PATCH /venue/settings` must not accept it (it stays out of `UpdateVenueSettingsSchema`).
- **Under the hood:**
  1. `VenueSettingsSchema` + `bookingShowBeforeMin: z.number().int()`.
  2. `VenueSettingsService.get()` (and the `PATCH /venue/settings` response, which returns the same schema) maps `venue.bookingShowBeforeMin`.
  3. Web: the bookings screens and the floor read it from the venue settings query.
  - **Transaction boundary:** none new — a read.
  - **Failure & cleanup:** nothing written; an older client ignores the extra field.
  - When `venue.settings_changed` is emitted does not change. Its payload embeds `VenueSettingsSchema` (`contracts/src/events/venue.ts:7-9`), so the field rides along when a `PATCH /venue/settings` emits; the profile save (`PUT /venue-profile`) emits nothing, so an open POS picks up a new value on its next venue read. *(Corrected 2026-12-12 after the BRIEF-116 Dry Run; meaning of the option unchanged.)*

### Option B — A new `GET /reservations/settings` (`reservation:write`)
- **Pros / Cons:** keeps booking settings with bookings / a new route, controller method, OpenAPI entry and test for one integer.
- **Under the hood:** controller → `VenueSettingsService.bookingSettings()` → `{ bookingShowBeforeMin }`. No transaction; nothing written.

## Recommendation
Option A. The POS already holds the venue settings, and the repo has done exactly this for `lossThresholdPct`. One field avoids a new route and permission for a single number. The trade-off — a change in an open POS shows after its next venue read — is fine for a setting the owner changes rarely.

## If Approved — Locks
- `design.md` → Contract additions (E① triage) line: "`GET /venue` (`venue:read`) also returns `bookingShowBeforeMin` for the staff POS (DR-058); it is written only through `PUT /venue-profile`."
- Protected-doc grep for the replaced statement ("only read through `GET /venue-profile`"): no hit in `CLAUDE.md`, `AGENTS.md`, `docs/rules/**`; `design.md` Code map row `venue-settings.service.ts` gains "· `bookingShowBeforeMin` on `get()` (DR-058)".

---

## Decision — Field only
**Decision:** Approved: A
**Why:** Field chose "DR-056: add it to GET /venue" (the number was renamed DR-058 because 056 / 057 are taken on other branches) — one read-only field for the staff floor and bookings list (Field, in session, 2026-12-12, Cowork planning question).
**Date:** 2026-12-12
