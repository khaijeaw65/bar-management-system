# infra/deployment-plan/

How to roll merged `main` out to the AWS **dev** stack (`bar-dev-*`, `ap-southeast-1`) without breaking it, and what each pending release needs. Commands and scripts: `infra/terraform/README.md`. Design: `docs/infra.md`. The stack stays up 10–14 Dec and is destroyed after the exam (Field, 2026-12-09).

> Deploys run from Field's laptop from **merged `main`** only (`docs/infra.md` *Until BRIEF-082*). `push-api.sh` / `push-web.sh` build the committed tree at `HEAD` (`git archive`), so a migration that is not committed is not in the image.

## Release order (every deploy)

| # | Step | Command | Why this order |
|---|---|---|---|
| 0 | Pre-flight | `git checkout main && git pull` · `git status` clean · CI green on `HEAD` · `export AWS_PROFILE=bar-dev AWS_REGION=ap-southeast-1 DOMAIN_NAME=loftbar-pos.com` | the image is built from `HEAD` |
| 1 | See what is live | `infra/terraform/scripts/run-task.sh -- node node_modules/typeorm/cli.js migration:show -d dist/providers/database/data-source.js` (after step 2, so the task runs the new image) | lists applied `[X]` and pending `[ ]` migrations |
| 2 | Push the api image | `infra/terraform/scripts/push-api.sh` | moves `bar-dev-api:dev` to `HEAD`; running tasks keep the old image until step 4 |
| 3 | **Run migrations** | `infra/terraform/scripts/run-task.sh -- node node_modules/typeorm/cli.js migration:run -d dist/providers/database/data-source.js` | **before** the api redeploy: new api code reads the new columns (`migrationsRun: false`, `database-options.ts:18`) |
| 4 | Redeploy api | `infra/terraform/scripts/redeploy.sh api` | waits until stable; circuit breaker rolls back a failing task |
| 5 | Push + redeploy web | `infra/terraform/scripts/push-web.sh` · `infra/terraform/scripts/redeploy.sh web` | web reads the new API fields, so it goes after the api |
| 6 | One-time data steps | the release's rows in *Pending releases* | e.g. turning a venue flag on |
| 7 | Smoke check | below | |

### Smoke check (after every deploy)
```bash
curl -s https://api.loftbar-pos.com/api/health                    # {"status":"ok","db":"up"}
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' https://api.loftbar-pos.com/api/auth/demo-login > /dev/null
curl -s -b /tmp/o https://api.loftbar-pos.com/api/venue | jq '.data | {shiftCloseEnabled, depositPerHead}'
```
Then in the browser (`https://pos.loftbar-pos.com`, demo manager): the กะ rail item opens, a shift opens and closes; demo owner: รายงาน › ประวัติกะ lists it.

## Tonight — 13–14 Dec (`b53c765` → `aa4ca8d`)

Last deploy on record: BRIEF-080 images at `b53c765` (9 Dec, `docs/handoffs/BRIEF-080.md`); the *Log* below is empty, so tonight covers every merge since then — 92 PRs up to `aa4ca8d` (#232, rechecked 14 Dec 03:54). A merge after `aa4ca8d` needs the same check: new migration, env key, `NEXT_PUBLIC_*`, `infra/**`. If step 1 shows some migrations already `[X]`, a later deploy ran them; `migration:run` only applies what is pending.

**What ships (runtime only — docs, CI and QA-pass PRs left out)**
| Area | Briefs |
|---|---|
| Stock | 085, 087, 090, 094, 096, 099, 102, 106, 108, 114, 126 |
| Purchasing | 091, 098, 104, 107, 110, 113 |
| Payments | 089 slip ledger |
| Events / bookings | 093, 100, 101, 103, 105, 109, 111, 112, 115, 116, 129, 136, 137 · 150 public site `/events` |
| Ticketing | 140, 141, 142, 143, 145, 146, 147, 151 |
| Shift close | 117, 128, 130, 133 |
| Finance / P&L | 122, 131, 134, 135, 149 |
| ML | 088, 092, 097 (DB + offline job only, see *Not in tonight's deploy*) |
| Mobile (not ECS) | 059, 060, 062, 074, 075, 076 |
| Build only | DR-069 (#233): root `pnpm.overrides` `@types/react` 19.3.0 — lockfile updated, no runtime change |

**Pre-flight on this checkout (step 0)**
- Local `main` = `origin/main` = `aa4ca8d` (pulled 14 Dec; the 11 #218 doc copies are gone). Run `git pull --ff-only` once more just before step 2 and recheck this section if `HEAD` moved.
- CI green on `HEAD` does **not** include e2e right now: repo variable `SKIP_E2E=true` (`ci.yml:80-84`, "TEMP until 2026-12-14"). The ticketing briefs ran their own e2e files locally only (BRIEF-141 handoff). Treat the smoke check as the only live proof.
- The other uncommitted docs (`BACKLOG.md`, `lessons.md`, staff-schedule, new briefs and defects) do not touch the image: `push-*.sh` build `git archive HEAD`. `push-api.sh` prints its "uncommitted … not in the image" warning; that is expected.
- No Terraform change since `b53c765` (only `infra/terraform/README.md`) → no `apply.sh` tonight. No new `NEXT_PUBLIC_*` key → `push-web.sh` as is.

**Run order tonight:** 0 → 2 (push api) → 1 (`migration:show`: expect 10 `[ ]`) → 3 (`migration:run`) → 1 again (all `[X]`) → 4 → 5 → 6 → 7. Step 1 needs the new image, so it runs after step 2.

**Turnstile (BRIEF-146 / 150) — needs the wiring patch.** The public request forms (`/events/book`) and ticket buy (`/events/[id]/tickets`) need `NEXT_PUBLIC_TURNSTILE_SITE_KEY` baked into the web image and `TURNSTILE_SECRET_KEY` on `api`. Both real keys exist locally (`app/frontend/.env.local`, `app/backend/.env`), but `HEAD` reads neither: `push-web.sh` passes no such build arg (and `.env*` never reach the build — `git archive` + `.dockerignore`), and the api secret list has no such key. Without the patch the page shows ระบบยืนยันบอทยังไม่พร้อม — ทักทาง LINE and the API answers 403 `BOT_CHECK_FAILED` (fail closed, DR-040).
- Patch: `.field-kit/tmp/turnstile-aws.patch` (6 files, all `infra/**`: `web.Dockerfile` ARG/ENV · `push-web.sh` reads the site key from env or `app/frontend/.env.local` · `variables.tf` · `secrets.tf` · `ecs.tf` `app_secret_keys` · `apply.sh` export). Commit before step 2 — `push-*.sh` build `HEAD`.
- Cloudflare dashboard → Turnstile → the widget's hostnames must include `pos.loftbar-pos.com`, or the widget errors on AWS.
- Run order with the patch: 0 → 2 → 1 → 3 → **T1** `apply.sh plan` (expect: secret version, `api` + `ops` task definitions, `api` service — nothing else) → **T2** `apply.sh apply -target=aws_secretsmanager_secret_version.app` (the secret holds the key before any task asks for it) → **T3** `apply.sh apply` (new `api` task definition; this rolls `api` onto the `:dev` image, so it must come after step 3) → 4 → 5 (`push-web.sh` warns if the site key is empty) → 6 → 7.
- Smoke: `/events/book` shows the widget (no "ยังไม่พร้อม" text) and a table request returns success; the request appears in การจอง.

**Permission cache (BRIEF-093 P-15).** The migrations add `inventory:*`, `purchasing:manage`, `event:manage`, `reservation:write`, `shift:manage`, `finance:manage`, `ticket:check_in`. The api caches a user's permission set for up to 15 min (`CACHE_TTL_CAP_SECONDS`, `effective-access.ts:3`). A user who used the stack in the 15 min before step 4 can miss the new rail items (or get 403) until the entry expires. Leave the stack idle for 15 min before step 4, or wait 15 min after it, before checking the new screens.

**Data steps (step 6)**
| # | Step | When |
|---|---|---|
| a | `shift_close_enabled = true` — *Shift close* row below | always (else กะ stays hidden) |
| b | Deposit: `venue.deposit_per_head` is NULL after `EventsCore` → no deposit in booking confirm / POS checkout (BRIEF-136, 137). Set it in ตั้งค่า › เว็บไซต์ (booking fields) | if the demo shows deposits |
| c | PromptPay ID on the venue. Ticket holds answer 409 `PROMPTPAY_NOT_SET` without it (BRIEF-141 AC 14); deposits and transfers need it too. Check the venue payment settings; set it if empty | if the demo sells a ticket or takes a transfer |
| d | Ticket sale is per event: turn it on in the event editor's sale section (BRIEF-145) and publish the event | if the demo sells a ticket |

**Smoke check additions (step 7)** — demo owner, after the permission-cache wait: การจอง list opens · สต็อก opens, and สต็อก › จัดซื้อ (`/pos/stock/purchasing`) · รายงาน › P&L (`/pos/reports/pnl`) and › ประวัติกะ · `https://pos.loftbar-pos.com/events` (public site, no login) loads venue and events · demo manager: open and close a shift (as in *Shift close*). Any 500 → CloudWatch `api` stream first; a missing-column error means step 3 did not run.

**Not in tonight's deploy (known, no action)**
- EasySlip (ticket slip upload, BRIEF-142 / 146): `EASYSLIP_API_KEY` is set in `app/backend/.env` and `apply.sh` exports it (`apply.sh:40`), so it is in Secrets Manager if the stack was applied after the key was added. A 503 ตรวจสลิปไม่ได้ชั่วคราว on slip upload means it is empty there.
- ML: `MlInsightCore` creates tables only. The daily forecast job (BRIEF-097) has no AWS task yet (later brief) and the web has no forecast screen → nothing to run.
- Mobile (059, 060, 062, 074, 075, 076) ships in the Expo app, not ECS. For a device demo against this stack: `EXPO_PUBLIC_API_URL=https://api.loftbar-pos.com/api`, `EXPO_PUBLIC_USE_MOCKS=0`.

## Pending releases

### Shift close S①–S④ (BRIEF-117, 128, 130, 133) — merged 12–13 Dec
| Item | Detail |
|---|---|
| Migrations | `ShiftCore1764200000000` (`shift`, `shift_payment_check`, `shift:manage` seed) · `ShiftOpenTabCount1764400000000` (`shift.open_tab_count INT NULL`, DR-065). Both run in step 3; check them with step 1. |
| **Order (BRIEF-133 P-8)** | `ShiftOpenTabCount` **must run before `redeploy.sh api`**. The new api selects `shift.open_tab_count` on every shift read and close; without the column every `/shifts` call fails. The old api keeps working once the column exists (explicit columns), so migrating first is safe. A shift closed by an old task in that window keeps `NULL` (no count shown). |
| Venue flag | `seed:venue` only creates a new venue, so the existing venue keeps `shift_close_enabled = false` and the กะ rail item stays hidden. There is no settings toggle yet (PG1). Turn it on once after step 4: `infra/terraform/scripts/run-task.sh -- node -e "const {Client}=require('pg');const c=new Client();c.connect().then(()=>c.query('UPDATE venue SET shift_close_enabled = true')).then(r=>{console.log('rows',r.rowCount);return c.end()})"` (the `ops` task has `PG*` and `PGPASSWORD` from the task definition; try the same line locally first). Expect `rows 1`; the rail shows กะ within 60 s (venue query `staleTime`). |
| Check | smoke check: `shiftCloseEnabled: true`; open and close a shift; the closed summary shows "บิลค้าง n โต๊ะ ยกไปกะถัดไป". |

### Earlier migrations not yet confirmed live
The services were created on 9 Dec (BRIEF-080, images at `b53c765`). Every migration merged after that is pending unless a later deploy ran them; step 1 shows which. In timestamp order (10):

| Migration | Brief | Merged | Adds |
|---|---|---|---|
| `StockCore1763700000000` | 085 | 11 Dec | stock tables, `inventory:manage` + `inventory:open_container`, `venue.loss_threshold_pct` (default 10) |
| `SlipLedger1763800000000` | 089 | 11 Dec | `used_slip` — P-7: run before the new code serves |
| `PurchasingCore1763900000000` | 091 | 11 Dec | supplier / PO / receipt tables, `purchasing:manage` — P-1: run before `redeploy.sh api` |
| `MlInsightCore1764000000000` | 092 | 11 Dec | `ml_*` tables only |
| `EventsCore1764100000000` | 093 | 11 Dec | event / reservation tables, `event:manage` + `reservation:write`, `venue.deposit_per_head` (NULL) |
| `ShiftCore1764200000000` | 117 | 12 Dec | `shift`, `shift_payment_check`, `shift:manage` |
| `FinanceCore1764300000000` | 122 | 13 Dec | expense tables, `finance:manage` |
| `ShiftOpenTabCount1764400000000` | 133 | 13 Dec | `shift.open_tab_count` (DR-065) |
| `TicketingCore1764500000000` | 140 | 13 Dec | `ticket_hold`, `ticket`, `ticket:check_in` |
| `FinanceEventPerformerCategory1764600000000` | 149 | 13 Dec | one system row in `expense_category`: ค่านักดนตรี (อีเวนต์) |

`migration:run` applies every pending one in timestamp order in one task. Each is additive with a working `down`. All of them run in step 3, **before** `redeploy.sh api`: the new api reads these tables (BRIEF-089 P-7, BRIEF-091 P-1, BRIEF-133 P-8), and the old api ignores them.

## Rollback
1. **api / web only:** re-tag the previous image (`bar-dev-api:<previous sha>` → `:dev` in ECR, or `git checkout <previous sha> && push-api.sh`), then `redeploy.sh api|web`. The new columns can stay: old code does not select them.
2. **A migration:** only after the api that needs it is rolled back. `migration:revert` undoes the **last** migration only (repeat per migration): `infra/terraform/scripts/run-task.sh -- node node_modules/typeorm/cli.js migration:revert -d dist/providers/database/data-source.js`. Reverting `ShiftOpenTabCount` drops the stored counts; reverting `ShiftCore` drops every shift.

## Log
| Date | `HEAD` deployed | Migrations applied | Data steps | By |
|---|---|---|---|---|
| 2026-12-14 | 672b52c | StockCore, SlipLedger, PurchasingCore, MlInsightCore, EventsCore, ShiftCore, FinanceCore, ShiftOpenTabCount, TicketingCore, FinanceEventPerformerCategory (10) + Turnstile secret/task defs (apply) | a: shift_close_enabled=true (rows 1); b–d not run | Field |
