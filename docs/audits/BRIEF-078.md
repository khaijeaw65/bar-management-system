# Audit — BRIEF-078 Container images for `api` and `web`

| | |
|---|---|
| **Auditor** | Claude / Cowork (separate tool from the implementer Claude Code; assigned by the brief header) · **Date** 2026-12-09 |
| **Context** | Run from the main checkout while it was on `docs/stack-pack-merge-backend-frontend`, not `main` (Field override in session, 2026-12-09: "audit in branch"). Read through git refs only; diff base = `git merge-base origin/main feat/BRIEF-078-container-images` = `e83b1d8` (local `main` is behind `origin/main`). |
| **Brief revision** | 1 · **Audited S** `41f39ea` · **Lock commit** none (no `e2e` / `repro` section) |
| **Flags** | new pattern — no hard-flag checklist applies |
| **Recommendation** | **PASS** |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `infra/docker/api.Dockerfile:12` builds contracts then backend; handoff Gates: build exit 0, `dist/main.js` present; CMD `node dist/main` (`:30`) = `start:prod` |
| A2 | pass | `web.Dockerfile:7` fails before install with `ERROR: build arg NEXT_PUBLIC_API_URL is required`; handoff Gates: with arg exit 0, without → fails |
| A3 | pass | handoff Run proof: `GET /api/health` → 200 `{"status":"ok","db":"up"}` |
| A4 | pass | handoff Run proof: migration override exit 0, "No migrations are pending", env from container only; `.dockerignore:6` `**/.env*` |
| A5 | pass | screenshot `ac5-pos-tables.png` opened: POS "โต๊ะ" page, user "Field (demo)", 14 tables (C1–C8, T1–T6), "ใช้งาน 8 · ว่าง 6", live totals and "ออเดอร์ใหม่" badges → data from `bar-api`. Handoff: REST all 200, no console errors after the DR-036 fix; `/login` shows no demo buttons. *When* deviated: login made from the web origin, not `/api/docs` (CORS allows only `FRONTEND_URL`, `configure-app.ts:58-73`) — disclosed; *Then* met |
| A6 | pass | `api.Dockerfile:28` `USER node`; `web.Dockerfile:24` `USER node`; handoff: uid 1000, `clean` for both; runtime stage installs `--prod` only (`api.Dockerfile:21-22`) |
| A7 | pass | handoff Gates: `pnpm --filter @bar/frontend build` exit 0, standalone at `.next/standalone/app/frontend/server.js` |
| T1 · T2 | n/a | no Acceptance test plan / lock (sections off). New `socket.test.ts` has no `.skip` / `.only` (CORE-07) |
| P1 | pass | protected paths in diff: `.dockerignore`, `infra/docker/api.Dockerfile`, `infra/docker/web.Dockerfile`, `infra/README.md` (one row) — all in brief §9 unlock list. `docs/decisions/DR-036-…md`: Pending DR created by executor (allowed, `agent-boundaries.md:49`); its Decision was written by the executor — **Field confirmed in this audit session (2026-12-09) that he decided Option B**; recorded here by Cowork per `agent-boundaries.md:49` |
| P2 | pass | runtime code changed (`socket.ts`) ↔ `runproof` on; no schema, deps or screen files |
| P3 | pass | outside the code map: `app/frontend/src/lib/socket/socket.ts`, `socket.test.ts`, DR-036 — each disclosed with reason in handoff *Disclosures* and covered by DR-036 B (`Approved-by: Field (session)` on `c5d3ee5` + *Owner approvals* row) |
| F | n/a | no hard flag on the brief |
| U1 · U2 | n/a | `ui` off (screenshot reviewed under A5) |
| R1 | pass | CORE-01 no casts/ignores in diff · CORE-02 no new fallback (`socket.ts:14` `?? "http://localhost:3011/api"` is pre-existing, unchanged line) · CORE-03 `socket.test.ts` mocks the external boundary `socket.io-client` only and asserts the URL it receives (the function's observable output) · CORE-04 hardcode removed, no leftover branch · CORE-07 no skipped/focused tests |
| D1 | pass | `infra/README.md:8` row added as the brief asks; no invariants touched; `docs/infra.md` needs no change for this brief |
| D2 | pass | handoff has gates with exits + image sizes, run proof, Builder's choices (all inside §10 bounds: WORKDIR `/repo/app/backend`, `node app/frontend/server.js`, `!app/mobile/package.json`, tracing root `path.resolve(__dirname, "../..")`), Owner approvals, Questions the brief did not answer, Read beyond, disclosures |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | `RUN chown -R node:node /repo` rewrites every file of the prod `node_modules` into a second layer (likely a large share of the 686 MB) and leaves the app code writable by the process user. `COPY --chown=node:node` on the two `dist` copies, with `node_modules` left root-owned and read-only, gives a smaller image and read-only code. Matters for ECR storage and the Fargate pull time in BRIEF-079 | `infra/docker/api.Dockerfile:27` | fix now · accept · add to `audit.md` |
| 2 | `taste` | Build stages `COPY . .` before `pnpm install`, so any source change re-runs the install (slower builds; CI in BRIEF-080 will feel it). Copying manifests first, then the source, keeps the install layer cached | `api.Dockerfile:9-11`, `web.Dockerfile:14-16` | — |
| 3 | `risk` | Run proof saw one burst of Redis `ETIMEDOUT` in `bar-api` logs, not investigated (attributed to Docker Desktop network warm-up). Worth watching on ECS → ElastiCache in BRIEF-079 run proof | handoff *Run proof* | fix now · accept · add to `audit.md` |
| 4 | `taste` | Planning gap (brief, not the build): AC5's "demo login via `/api/docs`" could not work — the API's CORS rule rejects the docs page origin. The Dry Run missed it; the executor handled it correctly and reported it under *Questions the brief did not answer*. Ask this up front in BRIEF-079/080 (which origins call the API) | brief §3 AC5 | — |

## FIX
None — PASS.

## Next
`Next → in Claude Code: ship BRIEF-078`
