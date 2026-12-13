# DR-068 — Give door staff the check-in counter and name the other event on a wrong-event ticket

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (planning session) · 2026-12-14 |
| **Brief / Feature** | `docs/features/ticketing/design.md` · built by BRIEF-151 · read by BRIEF-147 (POS door) and BRIEF-148 (staff app) |
| **Category** | Flow/Architecture (new endpoint) · Brief deviation (shared contract change: `TICKET_WRONG_EVENT` gains data) |

## Context
The approved CD-23 boards for the door — POS `door (POS · สำรอง)` and staff app `door · app (390)` — show two things the built API (BRIEF-143) does not give door staff:
1. A counter **"เข้างาน / ขาย 72 / 80"** (tickets checked in / tickets sold), shown before any scan and rising with each check-in. The numbers exist only in `GET /events/:id/tickets/report`, which needs `event:manage`; door staff hold `ticket:check_in`.
2. On a wrong-event ticket, the card names that event: **"Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้"**. `409 TICKET_WRONG_EVENT` carries no data (BRIEF-143 P-2).
Adding an endpoint and error data are Guard triggers, so they are decided here.

## Options

### Option A — A staff door summary endpoint + data on the wrong-event error
- **Pros / Cons:** the screens match the approved boards; one small read and one small error change / a backend brief before the door screens.
- **Under the hood:**
  1. Door page / app → `GET /tickets/door-summary?eventId=<uuid>` (`ticket:check_in`) → `{ sold, checkedIn }` — `count(ticket)` and `count(ticket) FILTER (WHERE checked_in_at IS NOT NULL)` for the event; the same 12-hour door window as search (BRIEF-140 Q9), else 404.
  2. After each check-in the screen adds 1 locally or refetches the summary.
  3. `POST /tickets/check-in` with a code that lives only in other events → `409 TICKET_WRONG_EVENT` with `data { eventTitle, startsAt }` of the other event with the latest `starts_at` holding that code.
  - **Transaction boundary:** two reads; no transaction. The check-in write is unchanged.
  - **Failure & cleanup:** read-only; nothing left behind.

### Option B — Drop both from the screens *(familiar baseline: no backend change)*
- **Pros / Cons:** no backend work / the door shows no counter and a generic "ตั๋วของงานอื่น — ใช้คืนนี้ไม่ได้"; both screens deviate from the approved boards.
- **Under the hood:** screens only; no API call added.
  - **Transaction boundary:** none.
  - **Failure & cleanup:** none.

## Recommendation
Cowork recommended Option B (no backend change before the demo). Field chose Option A in session.

## If Approved — Locks
- `docs/features/ticketing/design.md` → *Contract additions*: "`GET /tickets/door-summary?eventId` (`ticket:check_in`) → `{ sold, checkedIn }`, same door window as search; `TICKET_WRONG_EVENT` 409 carries `data { eventTitle, startsAt }` of the latest other event with that code (DR-068)."
- `docs/features/ticketing/ui.md` *Action table* row "Check in by code …": `TICKET_WRONG_EVENT` → card names the event (already drawn).
- Grep of the terms being changed in protected docs: `TICKET_WRONG_EVENT` — `ticketing/design.md:84` (P2 *Errors*), `ticketing/ui.md:48` (*Action table*); `door-summary` — no hit. No hit in `CLAUDE.md`, `AGENTS.md` or `docs/rules/**`.

---

## Decision — Field only
**Decision:** Approved: A — both parts (`GET /tickets/door-summary` → `{ sold, checkedIn }`; `TICKET_WRONG_EVENT` data `{ eventTitle, startsAt }`). Recorded by Cowork from Field's explicit answers in session ("New staff endpoint", "Add event name to the error").
**Why:** the door screens keep the approved boards' counter and wrong-event detail.
**Date:** 2026-12-14
