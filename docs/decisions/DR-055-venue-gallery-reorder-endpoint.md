# DR-055 — Reordering the venue gallery: add one "save the photo order" endpoint (`PUT /venue-profile/photos/order`)

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (planning BRIEF-112) · 2026-12-12 |
| **Brief / Feature** | BRIEF-112 / `docs/features/events-reservations/design.md` Contracts P2 *Events* |
| **Category** | Flow/Architecture (endpoint not in `design.md` P2) |

## Context
The approved CD-20 board for ตั้งค่า › หน้าเว็บร้าน (`cms` ·10, ·18) shows the gallery as "สูงสุด 8 รูป · ลากเพื่อเรียง" (up to 8 photos, drag to reorder). The table `venue_photo` already has `sort_order SMALLINT NOT NULL` (`docs/schema.sql` §13), and the public page reads photos `ORDER BY sort_order, id` (`public-events.query.ts:15`). The approved P2 contract has only `POST /venue-profile/photos` (adds a photo last: `venue-profile.service.ts:99`, `maxSortOrder + 1`) and `DELETE /venue-profile/photos/:id`. So nothing can change the order today. A new endpoint is outside P2, which makes it a Guard trigger.

## Options

### Option A — One call saves the whole order: `PUT /venue-profile/photos/order` *(familiar baseline — same as the menu's `PUT /menu/categories/order`)*
- **Pros / Cons:** one request per drag, and the order is never half-saved. It copies a pattern already in the repo (`menu.controller.ts` `@Put('categories/order')`, `menu-write.service.ts` `reorderCategories`) / the client must send every active photo id, so a stale list (another tab added a photo) is refused and needs a refetch.
- **Under the hood:**
  1. Web drops a photo → `PUT /venue-profile/photos/order { ids: uuid[] }` (`event:manage`), with all active photo ids in the new order.
  2. Service: lock the `venue_profile` row (the lock `insertPhoto` uses; `removePhoto` is changed to take it too, so a reorder cannot race an add or a remove — BRIEF-112 P-9), then read the active photo ids.
  3. `ids` must be exactly that set (same size, no duplicates, no unknown or removed id) → else 400 `VALIDATION_ERROR` "รายการรูปไม่ตรงกับแกลเลอรีปัจจุบัน — โหลดใหม่".
  4. For each id: `sort_order = index` through `save()` (audited entity; `updated_by` set by the `AuditSubscriber`, `updated_at` set by the trigger).
  5. Return the gallery `VenuePhoto[]` in the new order (signed URLs, as `GET`).
  - **Transaction boundary:** steps 2–4 are one DB transaction. Step 5 (URL signing) runs after commit, as on `GET`.
  - **Failure & cleanup:** step 3 fails → nothing written. Step 4 fails → the transaction rolls back and the old order stays. No S3 objects are touched, so there is nothing to clean up.

### Option B — One call per moved photo: `PATCH /venue-profile/photos/:id { sortOrder }`
- **Pros / Cons:** matches the event-category reorder (`PATCH /event-categories/:id`) / a drag that moves 3 photos sends 3 calls, and a failure halfway leaves a mixed order on the public page. Equal `sort_order` values are possible and only the `id` tie-break orders them.
- **Under the hood:**
  1. Web drops a photo → one `PATCH` per photo whose index changed, one after another.
  2. Each call: find the active photo (404 if removed) → `sort_order = value` → `save()`.
  - **Transaction boundary:** one transaction per call; there is none across the drag.
  - **Failure & cleanup:** call k fails → photos 1…k−1 already moved. The web shows an error and refetches, and the owner drags again.

## Recommendation
Option A. A drag is one change to the owner, so it should be one write that either fully lands or does not land at all. It reuses the menu category pattern already in the repo, and the profile-row lock keeps it safe against a parallel add or remove. The cost (a stale list is refused) is rare for a single-owner screen and ends in a refetch.

## If Approved — Locks
- `docs/features/events-reservations/design.md` → Contracts P2 *Events* row: add `PUT /venue-profile/photos/order` (`event:manage`; body `{ ids }` = every active photo exactly once; 400 on mismatch; returns the gallery in order).
- `docs/features/events-reservations/design.md` → Code map `venue-profile.service.ts` row: "+ gallery reorder (DR-055)".
- Protected-doc grep for the replaced term (`POST/DELETE /venue-profile/photos` as the full photo API): `design.md` P2 *Events* line (the only hit). `CLAUDE.md`, `AGENTS.md` and `docs/rules/**` have no hit.

---

## Decision — Field only
**Decision:** Approved: A
**Why:** Field chose "Add a reorder API first" for the gallery drag, then the `PUT /venue-profile/photos/order` shape with `{ ids: uuid[] }`, built in the same brief as the web screen (Field, in session, 2026-12-12, Cowork planning questions).
**Date:** 2026-12-12
