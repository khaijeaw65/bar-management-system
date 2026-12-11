# Handoff — BRIEF-081 Demo login switch for the AWS dev stack (DR-038)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Sonnet 5.5) · **Brief revision** 1 · **Date** 2026-12-09 |
| **Branch** | `feat/BRIEF-081-demo-login-flag` (worktree `.worktrees/BRIEF-081`) |
| **Status** | Audit PASS |

> Committed as S. After the push, **Work commit** and **CI run** are appended below (uncommitted — they land in H).

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/backend lint` · `pnpm --filter @bar/frontend lint` | 0 · 0 | |
| Typecheck | `… typecheck` (both) | 0 · 0 | |
| Unit | `… test` (both) | 0 · 0 | backend + frontend green |
| e2e | `pnpm --filter @bar/backend test:e2e` (no bar-api / dev backend running) | 0 | all green incl. 4 new demo-login cases |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | |
| Web build | `pnpm --filter @bar/frontend build` | 0 | |
| Docker | `docker build -f infra/docker/web.Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://localhost:8081/api --build-arg NEXT_PUBLIC_DEMO_LOGIN=enabled -t bar-web .` | 0 | AC7; `bar-web:before` (no arg) also builds |

**`--no-verify` used once**, with Field's OK in session: the lock commit `be7a411` was pushed with `git push --no-verify` because `.githooks/pre-push` runs the full suite and rejects the intentionally red lock. All later pushes ran the hook normally.

## Acceptance lock
Lock commit `be7a411930241c4e3a50041bcc6be32153b0c7d6` (pushed right after Step 0). Red on assertions:
```text
configuration.spec.ts  AssertionError: expected [Function] to throw an error   (AC4, 'yes')
configuration.spec.ts  AssertionError: expected undefined to be true           (AC4, 'true')
demo-login.e2e-spec.ts Error: expected 200 "OK", got 404 "Not Found"           (AC2 ×3 roles)
LoginCard.test.tsx / StaffAccount.test.tsx  "…with the demo flag" × 2          (AC6)
```
Already true today (guard existing behaviour, as the brief says): AC1, AC3, AC5. CI run on the lock: none red-recorded locally beyond the push; see CI link below.

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date |
|---|---|---|---|
| none | | (the `--no-verify` push OK was in chat, not a trailer commit) | 2026-12-09 |

## Pre-handoff review
self-review (diff `main...HEAD` vs core.md / backend.md / frontend.md) · 0 Must / 0 Suggest · n/a.

## Brief check
pass · 2026-12-09 (scan line in §10; brief unchanged since).

## Builder's choices
| Item | Chosen | Why |
|---|---|---|
| Helper | `app/frontend/src/lib/demo-login.ts`, `export function isDemoLoginVisible()` | bound: one named export |
| Test structure | e2e `it.each` + a `withConfig` helper using `Object.defineProperty` / `Reflect.deleteProperty` (no type cheat, works before the getter exists) | asserts every §6 *Then* |
| Controller method | `assertDemoLoginAllowed` | per bound |
| Step 0 typecheck | no hook blocked the lock commit | n/a |
| `.env.example` placement | after `EXPO_ACCESS_TOKEN` / `NEXT_PUBLIC_API_MOCKING` | per bound |
| Unit mock `auth.controller.spec.ts` | not changed | optional |

## Questions the brief did not answer
- The pre-push hook rejects the red lock push the workflow tells the executor to make (resolved with Field's `--no-verify` OK). The kit may want a lock-commit allowance.
- Run-proof snippet uses `$ENVS` word-splitting, which fails under zsh; flags had to be inline. Fresh worktrees also need `pnpm --filter @bar/contracts build` before any test runs.
- After login the manager lands on `/pos/tables`; `/pos` itself is a 404.

## Read beyond the Read list
`infra/docker/api.Dockerfile` usage and `.githooks/pre-push` (to explain the rejected push). Nothing else.

## Files outside the code map
- `docs/briefs/BRIEF-081-demo-login-flag.md`, `docs/features/staff-access/design.md` — seed commit (P6, pre-written rule line).
- No other files.

## Run proof
`COMPOSE_PROJECT_NAME` not used; reused the running `infra` Postgres/Redis. Built `bar-api` (NODE_ENV=local, empty/unset `DEMO_LOGIN_ENABLED` — boots, health 200, demo-login 200), `bar-web:before` (no flag) on :8083 and `bar-web` (flag) on :8082. Playwright against them: before `/login` → 0 demo buttons; after `/login` → 3; clicking "Demo ผู้จัดการ" lands on `/pos/tables` as Demo ผู้จัดการ; account menu → 3 role-switch items. Backend production + flag path is proven by the AC2 e2e (runs for real on AWS in BRIEF-080). Containers removed afterwards.
Screenshots in `.field-kit/proof/BRIEF-081/` (untracked): `before-login.png`, `after-login.png`, `after-pos-account-menu.png`.

## AC check
| AC | Met? | Evidence | Screenshot |
|---|---|---|---|
| 1 | ✅ | e2e 'returns 404 and no cookies in production when the flag is off' | n/a (no screen) |
| 2 | ✅ | e2e `it.each` owner/manager/staff (cookies, `/me` displayName, permissions group) | n/a |
| 3 | ✅ | existing demo-login e2e (nodeEnv=test) unchanged and green | n/a |
| 4 | ✅ | `configuration.spec.ts` (yes → throws naming key; true; '', false, unset) | n/a |
| 5 | ✅ | `LoginCard.test.tsx`, `StaffAccount.test.tsx` flag-unset production cases; image without arg | `.field-kit/proof/BRIEF-081/before-login.png` — /login with no demo section |
| 6 | ✅ | flag-on production cases in both tests; Playwright run | `.field-kit/proof/BRIEF-081/after-login.png` — 3 demo buttons · `.field-kit/proof/BRIEF-081/after-pos-account-menu.png` — role-switch items |
| 7 | ✅ | docker build with and without the arg, exit 0 | n/a |

**Work commit:** `329b432d963224280918fb0091705651a969d7f8` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48275921877 (in progress at handoff) · CI on the red lock `be7a411`: https://github.com/khaijeaw65/bar-management-system/actions/runs/48274283066
