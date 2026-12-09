# DR-038 — Demo login on the AWS dev environment (env flag)

| | |
|---|---|
| **Status** | Approved with change (B, all roles) |
| **Raised by** | Cowork (planning, BRIEF-079 triage) on Field's request · 2026-12-09 |
| **Brief / Feature** | BRIEF-080 (edge + services, AWS live) · `docs/features/staff-access/` |
| **Category** | Sensitive (auth) |

## Context
For the 14 Dec exam Field wants to log in on AWS with **real LINE as owner** and switch to the **other roles (manager, staff) through demo login**.

Today demo login exists only outside production:
- Backend: `POST /api/auth/demo-login` (`auth.controller.ts:117-135`) is public (no session needed) and calls `assertNonProduction()` (`:211-215`), which answers 404 when `NODE_ENV=production`. It signs in a fixed demo user per role (`demo-user.service.ts:21-40`: `U-demo-owner`, `U-demo-manager`, `U-demo-staff`) and adds it to that role's group.
- Web: the demo buttons render only when `process.env.NODE_ENV !== "production"` (`LoginCard.tsx:42`), which is always false in a built image.

The AWS stack must run `NODE_ENV=production` (SSL to RDS — `database-options.ts:24-28`; `secure` cookies for HTTPS — `auth-cookies.ts:15`). So the request needs a code change to auth behaviour, which the Guard routes to a DR.

The endpoint is public: on a public URL, anyone who finds it could sign in as the roles it allows.

## Options

### Option A — No demo login on AWS; other roles are real LINE accounts *[familiar baseline]*
- **Pros / Cons:** no code change; production behaviour stays as built and tested / each extra role needs another LINE account (e.g. Metee, a second phone) seeded with `seed:roster` and given a group; switching role during the demo = switching device or logging out and back in.
- **Under the hood:**
  1. Field signs in with LINE → `GET /api/auth/line/callback` → session for Field (owner group).
  2. Second LINE account signs in on another device → its seeded staff user → manager / staff group.
  - **Transaction boundary:** unchanged (existing login).
  - **Failure & cleanup:** an account not seeded → LINE login lands on the "not registered" page; seed it and retry.

### Option B — Env-gated demo login, non-owner roles only *[new to Field]*
- **Pros / Cons:** one-tap role switch during the demo; owner can never be reached through demo login; off by default in every environment that does not set the flag / a public, unauthenticated way into manager / staff sessions while the stack is up (10–14 Dec); a small backend + web change and its tests (a brief before or inside BRIEF-080).
- **Under the hood:**
  1. Backend config: `DEMO_LOGIN_ROLES` (comma list, default empty). `demo-login` is allowed when `NODE_ENV` is not `production` (as today, all roles) **or** the requested role is in `DEMO_LOGIN_ROLES`; `owner` is rejected in `production` even if listed. Otherwise 404 as today.
  2. Web build arg `NEXT_PUBLIC_DEMO_LOGIN_ROLES` (baked, like `NEXT_PUBLIC_API_URL`): `LoginCard` shows buttons for those roles in a production build; unset → no buttons (today's behaviour).
  3. Demo stack sets both to `manager,staff`; Field signs in as owner with LINE; manager / staff via the buttons.
  - **Transaction boundary:** unchanged — the existing demo-user provisioning and session write.
  - **Failure & cleanup:** flag left on after the exam → the stack is destroyed after 14 Dec (DR-037 / BRIEF-080 plan), which removes the endpoint with it; any future real-bar environment simply never sets the flag.

### Option C — Option B plus a shared demo key
- **Pros / Cons:** the public endpoint also requires a `DEMO_LOGIN_KEY` sent with the request, so a stranger who finds the URL cannot use it / a new input on the login screen (UI change, a `ui.md` row and a screenshot), one more secret in Secrets Manager, more work in a 5-day window.
- **Under the hood:** as B, plus step 1 compares the request's key with `DEMO_LOGIN_KEY` (constant-time) before anything else; wrong or missing → 404.
  - **Transaction boundary:** unchanged.
  - **Failure & cleanup:** as B; the key is rotated by updating the secret and restarting the `api` task.

## Recommendation
**Option B.** It gives Field the role switch he wants with a small, testable change, keeps `owner` behind real LINE login, and stays off everywhere unless a flag is set. The open-endpoint risk is bounded by demo data and a stack that lives five days and is destroyed after the exam. If the stack is kept up longer, or ever holds real bar data, move to C or A first.

## If Approved — Locks
- `docs/features/staff-access/design.md` → Rules: "Demo login is off in `production` unless the backend sets `DEMO_LOGIN_ENABLED=true` and the web image is built with `NEXT_PUBLIC_DEMO_LOGIN=enabled`; then all demo roles (owner, manager, staff) work as they do locally. Only the AWS dev stack sets them (DR-038)."
- Env keys documented in `app/backend/.env.example` (`DEMO_LOGIN_ENABLED`, default off) and `app/frontend/.env.example` (`NEXT_PUBLIC_DEMO_LOGIN`, default unset). `NODE_ENV=production` stays on AWS (RDS SSL, `secure` cookies).
- The AWS stack is a dev / demo environment, not a production bar: no real bar data on it while the flag is on.

---

## Decision — Field only
**Decision:** Approved with change: B's mechanism (env flag, off by default; `NODE_ENV=production` unchanged), but **all three demo roles** (owner, manager, staff) like local — not non-owner only. Flags: backend `DEMO_LOGIN_ENABLED=true`, web build arg `NEXT_PUBLIC_DEMO_LOGIN=enabled`.
**Why:** The AWS stack is a dev environment, not production; it should behave like local for demos. Field accepts that anyone with the URL can sign in as a demo user while the stack is up. (Stated by Field in the BRIEF-079 planning session; recorded by Cowork.)
**Date:** 2026-12-09
