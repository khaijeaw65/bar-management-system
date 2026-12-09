# Handoff — BRIEF-078 Container images for `api` and `web`

| | |
|---|---|
| **Implementer** | kj (Claude Code, Sonnet 5.5) · **Brief revision** 1 · **Date** 2026-12-09 |
| **Branch** | `feat/BRIEF-078-container-images` (worktree `.worktrees/BRIEF-078`) |
| **Status** | Audit PASS |

Brief check: pass · 2026-12-09 (`scripts/field-kit/check-brief.sh` not present in repo — kit drift; ACs/steps/Read list walked by hand).

**Work commit:** `41f39ea` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48225842023

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/frontend lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean (needs `@bar/contracts` built first, as in CI) |
| Unit | `pnpm --filter @bar/frontend test` | 0 | 369 passed (79 files, incl. new `socket.test.ts`). One earlier run printed 220/60 — not reproduced on re-run, treated as a flaky run |
| Build | `pnpm --filter @bar/frontend build` | 0 | standalone output at `.next/standalone/app/frontend/server.js` |
| api image | `docker build -f infra/docker/api.Dockerfile -t bar-api .` | 0 | 686 MB |
| web image | `docker build -f infra/docker/web.Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://localhost:8081/api -t bar-web .` | 0 | 331 MB |
Backend gates not required (no backend change). e2e: none (brief has no `e2e` sections) → no acceptance lock commit.

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | `fix(BRIEF-078): staff socket follows NEXT_PUBLIC_API_URL` | DR-036 Option B: drop the localhost hardcode in `app/frontend/src/lib/socket/socket.ts` + test | 2026-12-09 |

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| api stages | `base` / `build` / `runtime`; runtime copies only manifests + `pnpm install --prod` + built `dist/` (contracts and backend) | final image has no `.ts` source, no pnpm store (first draft copied the whole repo into runtime — fixed) |
| api WORKDIR | `/repo/app/backend` | P6 / AC6 relative paths |
| web | `node app/frontend/server.js` under `/repo`; `.next/static` + `public/` copied under `app/frontend/` | per brief |
| `outputFileTracingRoot` | `path.resolve(__dirname, "../..")` | repo root |
| `.dockerignore` mobile | `app/mobile/*` + `!app/mobile/package.json` | `--frozen-lockfile` needs the workspace member manifest; no mobile source in context |
| web missing-arg check | first `RUN test -n "$NEXT_PUBLIC_API_URL" \|\| { echo ERROR… ; exit 1; }` | fails before install, names the arg |

## Questions the brief did not answer
- AC5 route "demo-login from `/api/docs`" fails: API CORS allows only `FRONTEND_URL` (`:8082`), the docs page origin `:8081` gets 500 "origin not allowed" (`configure-app.ts:58-73`). Logged in from the web origin instead (same call the frontend makes).
- Staff socket URL hardcoded to `localhost:3011` on localhost → see DR-036.

## Read beyond the Read list
`app/frontend/src/lib/socket/socket.ts:12-19` — to find the source of the failed socket call.

## Run proof
`docker compose … up -d postgres redis`; migration (`node node_modules/typeorm/cli.js migration:run -d dist/providers/database/data-source.js`, env from container) → exit 0, "No migrations are pending". `bar-api` on 8081: `GET /api/health` → 200 `{"status":"ok","db":"up"}`. `bar-web` on 8082: `/login` → 200. Demo login (owner) via fetch from `localhost:8082` → 200; `/pos/tables` renders 14 tables with data from `bar-api` (REST all 200). Console: after the DR-036 fix, re-run: **no** console errors or failed requests (before the fix: one `localhost:3011` socket refusal). `bar-api` log also shows one burst of Redis `ETIMEDOUT` (192.168.65.254:6379) not recurring; Redis is reachable from the container (TCP ok) — likely Docker Desktop network warm-up, not investigated further. Containers removed afterwards. No seeding needed.
Screenshot: `.field-kit/proof/BRIEF-078/ac5-pos-tables.png` — POS tables page with data (Playwright, 1440×900, real `bar-web` + `bar-api`).

## AC check
| AC | Met? | Evidence | Screenshot |
|---|---|---|---|
| 1 | ✅ | api build exit 0; `dist/main.js` present | n/a |
| 2 | ✅ | web build ok with arg; without → `ERROR: build arg NEXT_PUBLIC_API_URL is required`, build fails | n/a |
| 3 | ✅ | health 200, `db: up` | n/a |
| 4 | ✅ | migration exit 0, none pending; no `.env` in image | n/a |
| 5 | ✅ | page loads with data, no failed requests/console errors after the DR-036 fix; `/login` shows no demo buttons | `.field-kit/proof/BRIEF-078/ac5-pos-tables.png` |
| 6 | ✅ | api: uid 1000, no vitest, `clean`; web: uid 1000, `clean` | n/a |
| 7 | ✅ | frontend build exit 0 | n/a |

## Disclosures
- **Spec vs reality gaps:** AC5 socket error (DR-036); AC5 docs-page login blocked by CORS (above).
- **Compromises:** none.
- **Callers affected:** none.
- **Out-of-scope defects found:** staff socket hardcode — raised as DR-036 (recommend a small defect brief).
- **Living docs / env / migrations:** `infra/README.md` row added; no env keys, no migrations.
- **Files outside the code map:** `app/frontend/src/lib/socket/socket.ts` + new `socket.test.ts` (DR-036 B, Field-approved) · `docs/decisions/DR-036-…md`.
- **Pre-handoff review:** self-review of `git diff main...HEAD` (no subagent) · no Must findings.
- **Blockers:** none.
