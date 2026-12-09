# BRIEF-078 — Container images for `api` and `web`

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Chore |
| **Link** | `standalone` — `docs/infra.md` *Workloads (DR-033)* + *CI/CD*; DR-033 Option A; DR-001 (infra files under `infra/`) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | none · **Unblocks** BRIEF-079 (Terraform demo stack), BRIEF-080 (deploy workflow) |
| **Sections on** | `runproof` `guard` |
| **Flags** | new pattern (first Docker images in the repo) — no hard flag |
| **Run with** | Claude Code · Sonnet-class build model · effort medium |

## 1. Goal
Field can build two production images from the repo root — `api` (NestJS) and `web` (Next.js standalone) — and run them on his Mac against the local Postgres/Redis, so BRIEF-079 only has to push and run them on ECS.

## 2. Scope
**In:** `infra/docker/api.Dockerfile`, `infra/docker/web.Dockerfile`, root `.dockerignore`, `output: "standalone"` in `app/frontend/next.config.ts`, a row in `infra/README.md`. The `api` image also runs DB migrations (command override, same image).
**Out:** ECR push, Terraform, ECS task definitions (BRIEF-079) · GitHub Actions build/push/deploy (BRIEF-080) · `worker` entrypoint / `WORKER=1` (worker-split brief, DR-033) · `ml` image (no `app/ml/` yet) · mobile · any `src/` change in backend or frontend (incl. the `/login` demo-button condition, `LoginCard.tsx:42`) · any new package · root `.npmrc`.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `docker build -f infra/docker/api.Dockerfile -t bar-api .` from repo root | exits 0; image contains `dist/main.js` |
| 2 | `docker build -f infra/docker/web.Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://localhost:8081/api -t bar-web .` | exits 0 · the same command **without** `NEXT_PUBLIC_API_URL` fails with a message naming the missing arg |
| 3 | `bar-api` runs with compose Postgres + Redis (§7) | `GET http://localhost:8081/api/health` → 200, body data `{ status: "ok", db: "up" }` |
| 4 | Same `bar-api` image, migration command (P6), run **before** the server (§7) | exits 0 (applies pending migrations or reports none pending) — no `.env` file inside the image |
| 5 | Demo session created against `bar-api` (`POST http://localhost:8081/api/auth/demo-login`, body `{"role":"owner"}`, from the browser via `http://localhost:8081/api/docs`), then the browser opens `http://localhost:8082/pos/tables` | POS tables page loads with data from `bar-api`, no console errors from failed API/socket calls (screenshot). `/login` in this image shows **no** demo buttons — expected (`LoginCard.tsx:42`, production build) |
| 6 | `docker run --rm --entrypoint sh bar-api -c 'id -u; test ! -e node_modules/vitest && test -z "$(find / -xdev -name ".env*" -not -path "/proc/*" 2>/dev/null)" && echo clean'` · `bar-web`: same without the vitest test | uid ≠ 0 and `clean` — non-root, no dev deps (api), no env files anywhere in the image |
| 7 | `pnpm --filter @bar/frontend build` on the host after the `next.config.ts` change | exits 0 (standalone output does not break the normal build) |

## 4. Code map
| File | Owns |
|---|---|
| `infra/docker/api.Dockerfile` (new) | multi-stage: install workspace deps for `@bar/backend...` → build `@bar/contracts` then `@bar/backend` → runtime stage with prod deps (P9) + `dist/`, WORKDIR = the backend package dir |
| `infra/docker/web.Dockerfile` (new) | multi-stage: install `@bar/frontend...` → build `@bar/contracts` → `pnpm --filter @bar/frontend build` (runs `prebuild` = zxing wasm copy) with `NEXT_PUBLIC_*` build args → runtime stage with `.next/standalone` + `.next/static` + `public/` |
| `.dockerignore` (new, repo root) | `**/node_modules`, `**/.next`, `**/dist`, `**/.turbo`, `**/*.tsbuildinfo`, `**/.env*`, `.git`, `.worktrees`, `.field-kit`, `docs`, `presentation`, `app/mobile` (see Builder's choice) |
| `app/frontend/next.config.ts` | add `output: "standalone"` + `outputFileTracingRoot` (repo root) — rewrites unchanged |
| `infra/README.md` | one row: `infra/docker/` — images, build commands |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/infra.md` | *Workloads (DR-033)* table (:6) · *Inbound* flow (:50, port 8080 :33/:55) · *CI/CD* (:73) | image names, port, what 079/080 expect |
| `docs/decisions/DR-033-aws-ecs-service-split.md` | Option A table (:22) | `worker` = same NestJS image later (keep the api image entrypoint-agnostic) |
| `app/backend/package.json` | `scripts.build`, `start:prod`, `migration:run` | build + start + migration commands to copy (without `--env-file`) |
| `app/backend/tsconfig.json:16` · `nest-cli.json` | `incremental: true` · `deleteOutDir` | why `*.tsbuildinfo` must stay out of the context |
| `app/backend/src/providers/config/app/configuration.ts` | `AppEnvSchema` (:4-8) | `NODE_ENV` enum `local · test · production`, `PORT`, `FRONTEND_URL` (also read by `data-source.ts` → the migration command needs it) |
| `app/backend/src/providers/database/database-options.ts` | `postgresSsl` (:24) | SSL off only for `local` / `test` → run proof uses `NODE_ENV=local` |
| `app/backend/.env.example` | all keys | env the api container needs at runtime |
| `app/frontend/package.json:5-9` | `prebuild`, `build` | build through pnpm so the zxing wasm is copied |
| `app/frontend/.env.example` · `src/lib/api/client.ts:14` · `src/lib/socket/socket.ts:20` · `src/lib/socket/customer-socket.ts:14` · `src/app/pos/settings/tables/_components/QrPrintModal.tsx:26-28` | `NEXT_PUBLIC_*` reads | values baked at build time |
| `app/frontend/src/app/login/_components/LoginCard.tsx:42` | demo section condition | why AC5 logs in through the API, not the button |
| `app/frontend/next.config.ts` | whole file (short) | where `output` goes |
| `infra/docker-compose.yml` | `postgres`, `redis` | ports 5432 / 6379 for run proof |

## 5. Gates
```bash
pnpm --filter @bar/frontend lint · pnpm --filter @bar/frontend typecheck · pnpm --filter @bar/frontend test · pnpm --filter @bar/frontend build
docker build -f infra/docker/api.Dockerfile -t bar-api .
docker build -f infra/docker/web.Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://localhost:8081/api -t bar-web .
```
Backend gates: not required — no backend file changes (if one changes, run `pnpm --filter @bar/backend lint typecheck test` and say why in the handoff).

## 7. Run proof
Uses Field's existing local dev DB (already seeded). If the tables page is empty, seed with the image: `docker run --rm <same env as the migration line> bar-api node dist/cli/seed-venue-main.js` (then `seed-menu.js`) and note it in the handoff.
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
ENVS="--env-file app/backend/.env -e NODE_ENV=local -e PGHOST=host.docker.internal -e REDIS_URL=redis://host.docker.internal:6379 -e FRONTEND_URL=http://localhost:8082"
# AC4 — migrations first, same image, command override
docker run --rm $ENVS bar-api node node_modules/typeorm/cli.js migration:run -d dist/providers/database/data-source.js
# AC3 — server
docker run -d --name bar-api -p 8081:8080 $ENVS -e PORT=8080 -e OPENAPI_ENABLED=true bar-api
curl -s -w '\n%{http_code}\n' http://localhost:8081/api/health                                     # → 200
# AC5 — web
docker run -d --name bar-web -p 8082:8080 bar-web
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8082/login                               # → 200
# browser: http://localhost:8081/api/docs → POST /api/auth/demo-login {"role":"owner"} → http://localhost:8082/pos/tables
# screenshot → .field-kit/proof/BRIEF-078/ac5-pos-tables.png
docker rm -f bar-api bar-web
```
Record in the handoff: both image sizes (`docker images bar-api bar-web`), exact exits, and the screenshot path. Cookies are host-only `lax` and not `secure` outside production, so a cookie set by `localhost:8081` is sent to `localhost:8082` calls (`auth-cookies.ts`); CORS allows exactly `FRONTEND_URL` (`configure-app.ts:58-73`).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `infra/docker/api.Dockerfile` (new) · `infra/docker/web.Dockerfile` (new) · `.dockerignore` (new, repo root) · `infra/README.md` (add one row only). Nothing else under `infra/**`, `.github/**` or root config (no `.npmrc`).
- **Pre-decided** — *Source: Field, /new-brief session (explicit OK on P1–P9), 2026-12-09*:
  - **P1 Location:** Dockerfiles under `infra/docker/` (DR-001: all infra files under `infra/`), build context = repo root (pnpm workspace needs the root lockfile + `app/packages/contracts`).
  - **P2 Base + build order:** `node:22-alpine` for every stage (root `engines.node >=22`, CI uses 22); pnpm via `corepack enable` (version from root `packageManager`, pnpm 10.0.0); `pnpm install --frozen-lockfile` filtered to the target app and its workspace deps; `@bar/contracts` built before the app (its `main` is `./dist/index.js`); web built with `pnpm --filter @bar/frontend build` (not bare `next build`, so `prebuild` copies the zxing wasm). `NODE_ENV=production` is set only in the runtime stage. Final stage runs as the image's `node` user.
  - **P3 Port:** both images `ENV PORT=8080` + `EXPOSE 8080` (`docs/infra.md`: SG allows 8080 from the ALB only). `web` also sets `HOSTNAME=0.0.0.0`. `api` already reads `PORT` (`configuration.ts`).
  - **P4 `next.config.ts`:** add `output: "standalone"` and `outputFileTracingRoot` pointing at the repo root. Rewrites stay as they are (dev proxy; the client uses the absolute `NEXT_PUBLIC_API_URL`).
  - **P5 Web build args:** `NEXT_PUBLIC_API_URL` required (build fails if empty — AC2); `NEXT_PUBLIC_SCAN_BASE_URL` optional (empty → browser origin, `QrPrintModal.tsx:26-28`). `NEXT_PUBLIC_API_MOCKING` is never set in the image.
  - **P6 Migrations:** same `api` image, command override `node node_modules/typeorm/cli.js migration:run -d dist/providers/database/data-source.js`, run from the backend package dir; env comes from the container (no `--env-file`, no `.env` in the image) and must include `FRONTEND_URL` (`data-source.ts` calls `appConfiguration()`). BRIEF-079 runs this as a one-off ECS task.
  - **P7 No dependency changes:** no package added/removed/upgraded; no `src/` change in `app/backend` or `app/frontend`.
  - **P8 No `HEALTHCHECK` instruction:** ECS/ALB health checks live in BRIEF-079 (`/api/health`).
  - **P9 Prod deps for `api`:** pruned copy — copy the built workspace, then `pnpm install --prod --frozen-lockfile` filtered to `@bar/backend...` in the runtime stage (or a prune stage). Not `pnpm deploy`: pnpm 10 needs `inject-workspace-packages` (root `.npmrc`, not unlocked), and its packlist can drop the gitignored `dist/` of `@bar/contracts`. Done when `dist/main.js` and `node_modules/@bar/contracts/dist/index.js` resolve in the final stage.
- **Note for BRIEF-079 (not this brief):** in a `production` build the `/login` demo buttons are hidden (`LoginCard.tsx:42`) and the endpoint refuses (`auth.controller.ts:117-135`, `assertNonProduction`) → on AWS, login is LINE only (HTTPS + registered callback), or a DR.

## 10. Dry Run — walk the build steps (before Ready)
Walked 2026-12-09 by a fresh agent with only this brief and the repo (read-only, via the host shell; Docker not available there).
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 1 | new `.dockerignore` | patterns | root-only patterns miss `app/*/node_modules`, `app/backend/.env` → **Code map now `**/…`** · stale `app/backend/tsconfig.build.tsbuildinfo` + `incremental: true` (tsconfig.json:16) + `deleteOutDir` can make `nest build` emit nothing → **`**/*.tsbuildinfo` added** · `app/mobile` is a workspace member (pnpm-workspace.yaml:5) → **Builder's choice** |
| 2 | new `infra/docker/api.Dockerfile` | `dist/main.js` (tsconfig.build `outDir ./dist`, rootDir `./src`) ✓ · ESM (backend package.json:8) ✓ · `typeorm`, `pg` prod deps ✓ · contracts `main ./dist/index.js` → build first ✓ (P2) · no `patchedDependencies` in lockfile (patch file orphaned, mobile only) ✓ · no build-script allowlist needed ✓ | `pnpm deploy` on pnpm 10 needs `.npmrc` / may drop `dist` → **P9** · WORKDIR for relative paths → **Builder's choice** |
| 3 | none | `/api/health` (health.controller.ts, prefix configure-app.ts:15) ✓ · `.env` keys unquoted → `--env-file` works ✓ · SSL off for `local` (database-options.ts:27) ✓ | §7 started the server before migrating → **§7 reordered** · migration needs `FRONTEND_URL` → **P6** |
| 4 | `app/frontend/next.config.ts:3-4` (unprotected) | Next 16.3.5 ✓ · rewrites :13-56 unchanged ✓ | `outputFileTracingRoot` value → **Builder's choice** |
| 5 | new `infra/docker/web.Dockerfile` | `@bar/contracts` imported across the frontend, resolves to `dist` → **build first (P2, Code map)** · `prebuild` zxing copy (package.json:7) → **build via pnpm (P2)** | standalone entry + static/public paths under the tracing root → **Builder's choice** · `NODE_ENV=production` before install skips devDeps → **P2** |
| 6 | none | cookies host-only `lax`, `secure` only in production (auth-cookies.ts) ✓ · CORS = `FRONTEND_URL` with credentials (configure-app.ts:58-73) ✓ | demo buttons hidden in production builds (`LoginCard.tsx:42`) → **AC5 rewritten: demo login via API docs** · empty DB → **§7 seed note** |
| 7 | `infra/README.md:5-8` (unlocked) | table format ✓ | none |

**Builder's choice**
| Item | Bound |
|---|---|
| Stage names, layer order, cache mounts (`--mount=type=cache`) | inside the two Dockerfiles; final stage holds no `.ts` source, no pnpm store |
| `api` WORKDIR | the backend package dir, so P6 and AC6 relative paths (`dist/`, `node_modules/`) work |
| `web` CMD and copy targets | `node app/frontend/server.js` under the tracing root; `.next/static` and `public/` copied under `app/frontend/` |
| `outputFileTracingRoot` expression | resolves to the repo root (e.g. `path.resolve(<config dir>, "../..")`), works in `next.config.ts` |
| `app/mobile` in `.dockerignore` | exclude it; if `--frozen-lockfile` then errors, keep `!app/mobile/package.json` only — no mobile source in the context |
| Extra `.dockerignore` entries | must not exclude `pnpm-lock.yaml`, `pnpm-workspace.yaml`, root `package.json`, `app/packages/**` source, `app/frontend/scripts/` |
| `infra/README.md` row wording | one row, existing table format |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/frontend/package.json` `lint` · `typecheck` · `test` · `build` | PASS |
| B | Depends-on merged · no code-map overlap with briefs in flight | Depends-on none · worktree `sync-field-kit-ccfe650` + branches BRIEF-022/059/060/062/065: none touch `next.config.ts`, `infra/`, `.dockerignore`; BRIEF-022 changes `pnpm-lock.yaml` (rebuild picks it up — no conflict) | PASS |
| D | Run proof feasible — Docker Desktop, compose 5432/6379, demo session in `local` | `infra/docker-compose.yml:8,15` · demo-login endpoint allowed outside production (`auth.controller.ts:117-135`) · AC5 rewritten for `LoginCard.tsx:42` | PASS (after AC5 + §7 fix) |
| E | Every Read list section exists and names the exact rows | rows checked; `customer-socket.ts:14`, `LoginCard.tsx:42`, `package.json:5-9`, `tsconfig.json:16` added | PASS |

`scripts/field-kit/check-brief.sh`: **not present in the repo** (kit drift → `/sync-rules`); not run.
**Executor scan:** not required — no hard flag.

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 1 | Add root `.dockerignore` (Code map list) | build context no longer includes `node_modules` / `.git` / `*.tsbuildinfo` (check the "transferring context" size) |
| 2 | Write `infra/docker/api.Dockerfile` (P1, P2, P3, P6, P9) and build it | AC1 green |
| 3 | Migration then server against compose (§7 order) | AC4, AC3 green; AC6 (api part) green |
| 4 | Add `output: "standalone"` + `outputFileTracingRoot` to `app/frontend/next.config.ts` (P4) | AC7 green; frontend lint / typecheck / test green |
| 5 | Write `infra/docker/web.Dockerfile` (P1, P2, P3, P5) and build it | AC2 green (success and missing-arg case) |
| 6 | Run `bar-web` with `bar-api` (§7), demo session via API docs, screenshot | AC5 green; AC6 (web part) green |
| 7 | Add the `infra/docker/` row to `infra/README.md`; gates + run proof recorded | all §5 gates green, sizes + screenshot in handoff |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-09 | Initial draft (triage: split Docker / Terraform / deploy into BRIEF-078 · 079 · 080; Field: 3 briefs, AWS live for 14 Dec) · Dry Run by fresh agent: 3 blockers (demo button hidden in prod build, contracts not built before web, stale tsbuildinfo) + 8 gaps closed — AC5 via API demo login, P2 build order, P9 pruned prod deps, `**/` ignore patterns, §7 migrate-first |
| 1 | 2026-12-09 | Ready — Field explicit OK in /new-brief session (P1–P9 approved as written) |
