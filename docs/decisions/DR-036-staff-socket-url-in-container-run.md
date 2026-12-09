# DR-036 — Staff live-update socket ignores the API URL on localhost

| | |
|---|---|
| **Status** | Approved (B) |
| **Raised by** | kj (Claude Code) · 2026-12-09 |
| **Brief / Feature** | `BRIEF-078` (AC5, §2 Out: "any `src/` change in frontend") |
| **Category** | Brief deviation |

## Context
`staffSocketUrl()` in `app/frontend/src/lib/socket/socket.ts:12-19` returns the fixed address `http://localhost:3011/staff` whenever the page is opened on `localhost` or `127.0.0.1`; only other hostnames derive the socket address from `NEXT_PUBLIC_API_URL`. REST calls use `NEXT_PUBLIC_API_URL` (`api/client.ts:14`) and work.

In BRIEF-078's run proof the `bar-web` image is opened at `http://localhost:8082` with the API at `http://localhost:8081`. REST calls succeed (`/api/auth/me`, `/api/tables`, `/api/tickets` → 200, POS tables page renders with data), but the browser also polls `http://localhost:3011/socket.io/...` → `net::ERR_CONNECTION_REFUSED`. AC5 requires "no console errors from failed API/socket calls", and the brief forbids any `src/` change, so AC5 cannot be met as written. Same on a real `localhost` run of the production image, so it also affects live updates (new-order badges) for anyone testing a built image locally; on AWS (non-localhost host) the code path is already correct.

Separate finding (no decision needed, noted for the brief): the brief's AC5 route "demo-login from `/api/docs`" is refused by the API's CORS rule (`configure-app.ts:58-73` allows only `FRONTEND_URL`; the docs page origin is `:8081`) → 500 "origin not allowed". The run proof logged in from the web origin (`:8082`) instead, which is what the frontend itself does.

## Options

### Option A — Relax AC5: accept the one socket error for the localhost run *[familiar baseline]*
- **Pros / Cons:** No `src/` change, BRIEF-078 stays image-only and can ship now (AWS path unaffected) / live updates stay untested in the container run; the localhost hardcode stays.
- **Under the hood:**
  1. Browser on `localhost:8082` loads `bar-web`; REST goes to `:8081` (works).
  2. Socket client connects to hardcoded `localhost:3011` → refused → client retries quietly.
  - **Transaction boundary:** none (frontend only).
  - **Failure & cleanup:** nothing stored; the page just shows the offline-live-updates state.

### Option B — Fix the socket URL in this brief (small `src/` change)
- **Pros / Cons:** Socket follows `NEXT_PUBLIC_API_URL` everywhere, so AC5 passes cleanly and live updates work in the container run / needs unlocking `socket.ts` and a unit test (touches frontend rules, widens a Chore brief).
- **Under the hood:**
  1. Remove the `localhost` special case so `staffSocketUrl()` always derives from `NEXT_PUBLIC_API_URL` (default `http://localhost:3011/api` already gives `:3011` for local dev).
  2. Rebuild `bar-web`, re-run AC5.
  - **Transaction boundary:** none.
  - **Failure & cleanup:** if someone relied on the hardcode with a different API URL in dev, their socket moves to the API URL — the correct target.

### Option C — Same fix as B, but as its own small defect brief; BRIEF-078 ships with Option A's relaxed AC5
- **Pros / Cons:** Keeps BRIEF-078 scope clean and still gets the fix tracked / one more brief before the socket works in container runs.

## Recommendation
Option C. BRIEF-078 is image-only and AWS (the 14 Dec target) takes the already-correct non-localhost path; fix the hardcode as a tiny follow-up defect brief rather than widening this chore's scope.

## If Approved — Locks
none

---

## Decision — Field only
**Decision:** Approved with change: B (fix `socket.ts` inside BRIEF-078), not C.
**Why:** The localhost hardcode was only for the last local demo session; the socket should follow `NEXT_PUBLIC_API_URL` like REST and the customer socket. (Stated by Field in session 2026-12-09; recorded by kj.)
**Date:** 2026-12-09
