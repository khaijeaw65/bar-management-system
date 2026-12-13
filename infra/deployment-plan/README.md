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

## Pending releases

### Shift close S①–S④ (BRIEF-117, 128, 130, 133) — merged 12–13 Dec
| Item | Detail |
|---|---|
| Migrations | `ShiftCore1764200000000` (`shift`, `shift_payment_check`, `shift:manage` seed) · `ShiftOpenTabCount1764400000000` (`shift.open_tab_count INT NULL`, DR-065). Both run in step 3; check them with step 1. |
| **Order (BRIEF-133 P-8)** | `ShiftOpenTabCount` **must run before `redeploy.sh api`**. The new api selects `shift.open_tab_count` on every shift read and close; without the column every `/shifts` call fails. The old api keeps working once the column exists (explicit columns), so migrating first is safe. A shift closed by an old task in that window keeps `NULL` (no count shown). |
| Venue flag | `seed:venue` only creates a new venue, so the existing venue keeps `shift_close_enabled = false` and the กะ rail item stays hidden. There is no settings toggle yet (PG1). Turn it on once after step 4: `infra/terraform/scripts/run-task.sh -- node -e "const {Client}=require('pg');const c=new Client();c.connect().then(()=>c.query('UPDATE venue SET shift_close_enabled = true')).then(r=>{console.log('rows',r.rowCount);return c.end()})"` (the `ops` task has `PG*` and `PGPASSWORD` from the task definition; try the same line locally first). Expect `rows 1`; the rail shows กะ within 60 s (venue query `staleTime`). |
| Check | smoke check: `shiftCloseEnabled: true`; open and close a shift; the closed summary shows "บิลค้าง n โต๊ะ ยกไปกะถัดไป". |

### Earlier migrations not yet confirmed live
The services were created on 9 Dec (BRIEF-080). Migrations merged after that may be pending — step 1 shows which. In order: `MlInsightCore1764000000000` · `EventsCore1764100000000` (11 Dec) · `ShiftCore1764200000000` · `FinanceCore1764300000000` (12 Dec, BRIEF-122) · `ShiftOpenTabCount1764400000000` (13 Dec). `migration:run` applies every pending one in timestamp order in one task. Nothing else needs a set order: each is additive with a working `down`.

## Rollback
1. **api / web only:** re-tag the previous image (`bar-dev-api:<previous sha>` → `:dev` in ECR, or `git checkout <previous sha> && push-api.sh`), then `redeploy.sh api|web`. The new columns can stay: old code does not select them.
2. **A migration:** only after the api that needs it is rolled back. `migration:revert` undoes the **last** migration only (repeat per migration): `infra/terraform/scripts/run-task.sh -- node node_modules/typeorm/cli.js migration:revert -d dist/providers/database/data-source.js`. Reverting `ShiftOpenTabCount` drops the stored counts; reverting `ShiftCore` drops every shift.

## Log
| Date | `HEAD` deployed | Migrations applied | Data steps | By |
|---|---|---|---|---|
| | | | | |
