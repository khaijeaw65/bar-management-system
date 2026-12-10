# DR-040 — Cloudflare Turnstile bot check on the public request and ticket forms

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Field via Cowork · 2026-12-09 |
| **Brief / Feature** | `docs/features/events-reservations/` (R16 — guest table / whole-bar requests) · `docs/features/ticketing/` (R3 — ticket holds) |
| **Category** | Dependency (external service) |

## Context
Two features add forms on a public page with no login: guest booking requests (`events-reservations` R13–R14) and ticket holds (`ticketing` R1). Without a bot check a script can flood requests or hold every ticket for 15 minutes at a time. Rate limits alone are weak against rotating IPs. The interview (Topic 5 T1a) chose Cloudflare Turnstile. Turnstile is a CAPTCHA-like check that usually runs without asking the user anything. It is a standalone widget: it needs a free Cloudflare account and site / secret keys, **not** Cloudflare DNS (DNS is on Route 53 since DR-037).
It adds a third-party script on the public page and an HTTPS call from the backend. The Guard counts that as a new dependency, which needs this DR.

## Options

### Option A — Cloudflare Turnstile *(recommended)*
- **Pros / Cons:** free; usually invisible to the guest; independent of where DNS lives; no npm package (a script tag on the page plus one HTTPS verify call from the backend) / one more external call on the request path; needs site + secret keys per environment.
- **Under the hood:**
  1. The public page loads the Turnstile script → the guest passes the check → the page gets a one-time token.
  2. `POST /public/reservation-requests` or `POST /public/events/:id/holds` carries the token.
  3. `TurnstileVerifyService` POSTs the token + secret to Cloudflare's siteverify endpoint (timeout 3 s).
  4. Pass → continue into the feature's transaction. Fail → `403 BOT_CHECK_FAILED` (tickets) / `400 TURNSTILE_FAILED` (requests). Nothing is written.
  - **Transaction boundary:** the verify call (3) runs **before and outside** any DB transaction.
  - **Failure & cleanup:** Cloudflare times out or is down → reject with a "ลองใหม่อีกครั้ง" message (fail closed). No rows are written, so there is nothing to clean up. Local dev and e2e use Cloudflare's documented always-pass test keys.

### Option B — Rate limit + caps only *(familiar baseline)*
- **Pros / Cons:** no new dependency / rotating IPs get through; ticket holds can be drained by a script.
- **Under the hood:** the existing throttle pattern (`customer-throttle.ts`) per IP / phone; same transaction boundaries as A minus step 3.

### Option C — Google reCAPTCHA
- **Pros / Cons:** well known / a separate vendor and console, a privacy notice for Google cookies, visible challenges more often.

## Recommendation
Option A. It is the interview's choice, costs nothing, and works with any DNS (ours is Route 53, DR-037). It also needs no npm package, so the stack stays as it is. Fail closed, because a booking or ticket form being down for a minute costs less than a flood of fake holds. Keep the rate limit and caps from Option B as well. Turnstile is one of the five layers, not a replacement for the others.

## If Approved — Locks
- `docs/features/events-reservations/design.md` and `docs/features/ticketing/design.md → Rules`: "Every public write endpoint verifies a Turnstile token before any transaction; failure writes nothing (fail closed)."
- Env: `TURNSTILE_SITE_KEY` (web) · `TURNSTILE_SECRET_KEY` (api) added to the `.env.example` files by the first brief that uses it; test keys in e2e.
- `docs/infra.md`: one row "Cloudflare Turnstile — bot check on public forms (free, standalone; no DNS dependency)".

---

## Decision — Field only
**Decision:** Approved: A — Cloudflare Turnstile on every public write endpoint, verified before any transaction, fail closed; rate limits and caps stay.
**Why:** free, usually invisible, works with any DNS, no npm package; rate limits alone miss rotating IPs.
**Date:** 2026-12-09 · recorded by Cowork on Field's explicit instruction in session ("DR-037 -> A" — raised as DR-037, renumbered to DR-040 on 2026-12-09 after a number clash with main)


> **Note (Field, in session, 2026-12-10, CD-23 PS1):** both public forms (reservation requests and ticket holds) return one shared error `BOT_CHECK_FAILED` 403 on a failed check; `TURNSTILE_FAILED` is retired. Decision unchanged.
