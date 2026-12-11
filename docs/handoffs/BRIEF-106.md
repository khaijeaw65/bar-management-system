# Handoff — BRIEF-106 Owner sees what went missing (ของหาย list + detail), explains a loss and adjusts stock on the POS (stock slice ⑧a)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 4 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-106-stock-loss-screens` (worktree `.worktrees/BRIEF-106`) |
| **Status** | Implemented — awaiting audit |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

## Gates
On the branch at `9c5beda` (`origin/main` `eb31dff` unchanged since the seed — no merge needed). Backend code is unchanged since `6e5482a`; the web gates re-ran after the review fixes (`9c5beda`). Backend e2e on its own DB (`PGDATABASE_TEST=bar_test_brief106`), default Redis, as §5 says. BRIEF-104 / BRIEF-105 ran their own backend suites on the same host and Redis during this session (load average 5–10).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Setup | `pnpm install` · `pnpm --filter @bar/contracts build` | 0 | — |
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 265 passed (22 files) |
| Backend | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 648 passed (121 files) — first run 1 failed in `auth/token.service.spec.ts` (real Redis key gone while BRIEF-104 / 105 e2e ran `flushdb`); re-run in a quiet window green, file untouched here |
| Backend e2e | `pnpm --filter @bar/backend test:e2e` | 1 locally · CI on S decides | Four full local runs, each red only in files this branch does not touch, each time another worktree (BRIEF-104 / 105) was running its suite or a `start:dev` API on the same Redis (session flush → 401, BullMQ workers taking test jobs — backend.md *Tests* table): 511/525 · 524/525 (`push-tokens` socket hang up) · 522/525 (`payment` expiry, `push-delivery` jobs — BRIEF-104's API `dist/main` was up) · 523/525 (`menu-photos` parse error, `stock-bar-read` 401). Every failing file re-run alone → green (`stock-count` + 4 others 42/42 · `push-tokens` 3/3 · `payment` + `push-delivery` 17/17). The three files this brief touches (`stock-loss-flags`, `stock-loss-adjust`, `stock-count`) passed in every run. Local retries stopped (2-attempt rule); the clean full run is CI's "Backend e2e when affected" on S — recorded below with S. |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` regenerated in step 1 (two booleans on the loss row), no drift |
| Web | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 436 passed (90 files) — re-run after `9c5beda` |
| Web e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 108 passed — re-run after `9c5beda` |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | — |

No `--no-verify`.

## Acceptance lock
Lock commit `380743e` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48876975127 — `checks` failed on "Backend e2e when affected" (the red acceptance tests). Red output (assertions; every setup call 2xx — L-003):
```text
backend  test/stock-loss-flags.e2e-spec.ts   × AC 1   expected { …(11) } to deeply equal { …(13) }   (only overThreshold / soldBeyond missing)
backend  test/stock-loss-adjust.e2e-spec.ts  × AC 12  expected { items: [ { …(11) }, … ] } to deeply equal { items: [ { …(13) }, … ] }   (P-10)
backend  test/stock-count.e2e-spec.ts        × AC 16  expected [ … ] to deeply equal contain { …(13) }   (P-10)
web      e2e/stock-loss.spec.ts — 11 failed: "expect(locator).toBeVisible() failed" on the tablist สต็อก / "toHaveText failed" on the tab texts
         1 passed — already true: staff on /pos/stock/loss gets "ไม่มีสิทธิ์" (BRIEF-102 P-5 already gates ^/pos/stock/.+)
```

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `380743e` | Brief P-10, approved at Ready (Rev 3): `app/backend/test/stock-loss-adjust.e2e-spec.ts` after `flagged: true,` at `:129` add `overThreshold: true, soldBeyond: false,` (Jameson) and at `:142` add `overThreshold: false, soldBeyond: true,` (Gin); `app/backend/test/stock-count.e2e-spec.ts:538` add `overThreshold: false, soldBeyond: false,` (K1). Nothing else in a locked file. | 2026-12-12 |

## Pre-handoff review
subagent · general-purpose (Sonnet, a different tier from the builder's Opus) · 3 Must: 2 fixed in `9c5beda` (CORE-02 `threshold ?? ""` → the tiles wait for the threshold; CORE-02 `toScaled(unexplained) ?? 0` → API quantities in the drawer forms parse through the throwing `scaledQty`), 1 addressed by evidence (AC 11 full backend e2e — see *Gates*; CI on S is the clean run) · 13 Suggest: 4 fixed in `9c5beda` (no invented "0%" without a size base; dead 403 branch in `useLossWrite`; drawer takes focus on open, returns it on close, scrim click closes; the list follows the URL on back / forward), 2 were passes (locked files, P-items / maths / size rules), 1 n/a (no migration), 6 open with reason (below) · 2026-12-12
- Open, with reason: `as Route` in `lossListHref` / `lossDetailHref` — typed routes cannot see a run-time query; same cast as `TableGrid.tsx:33` (disclosed below) · FE-27 (Suggest) — the drawers use a `useState` draft + pure, unit-tested `check*` rules instead of `react-hook-form`, like `useStockDraft` (BRIEF-099) · decimal containers ("1.5 ขวด") accepted — BRIEF-099 P-6 types quantities in containers with up to 3 decimals · "ขายเกิน 1 ภาชนะ" for a sold-beyond row with no stock row — added to *Questions* · the drawer has initial / return focus but no Tab trap · proof frames: the Next dev indicator shows bottom-left, and `AC8-explain-pending` / `AC9-adjust-refused` keep the previous step's error Toast on screen (the locked spec shoots mid-flow; the AC result is visible in both).

## Brief check
`pass · 2026-12-12` (execute §1b) — `check-brief.sh` pass; gaps found: 2 · closed in session (brief Rev 4, Field): `other` reads "อื่น ๆ" on chips, the ตัดออกมีเหตุผล card and the explain Toast (radios keep the board label); explain 4xx other than 400 → form-level line, form kept. Gate baseline on `main` (`eb31dff`): CI green, run https://github.com/khaijeaw65/bar-management-system/actions/runs/48875133947.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component / hook split, file names | `app/pos/stock/_components/StockTabs` + `_hooks/useIsPhone`; `loss/page.tsx`, `loss/[id]/page.tsx`; `loss/_components/` list (`LossScreen`, `LossBody`, `LossSubTabs`, `PeriodChips`, `CustomRange`, `LossTiles`, `LossTable`, `LossTableRow`, `LossCards`, `LossBadge`, `LossStates`), detail (`LossDetailScreen`, `DetailHeader`, `DetailBody`, `ContainerTable`, `ContainerCards`, `ExplainButton`, `DetailNotes`, `NotFound`), drawers (`LossDrawer`, `ExplainDrawer`, `AdjustDrawer`, `QtyField`, `ReasonFields`, `ChoiceRadios`, `EffectLine`); `loss/_hooks/` (`useLossBasics`, `useLossPeriod`, `useLossList`, `useLossDetail`, `useExplainForm`, `useAdjustForm`, `useLossWrite`); `loss/_lib/` (`loss-period`, `loss-copy`, `loss-detail`, `loss-forms`, `reasons`) + tests | one visual boundary each, all inside `app/pos/stock/`; every component file ≤ 75 lines, JSX ≤ 40, ≤ 3 `useState` (FE-30 … FE-32); texts and maths in pure `_lib` / `lib/stock` functions with unit tests |
| Drawer component | the custom pattern of `TicketDrawer.tsx` (`aside role="dialog"`), right 480 px on desk, a full-width sheet from 120 px down at < 768 px | bound allows either; the custom one matches the board's sheet on phone (`drTop 120px`, `drW 100%`) without a second drawer API |

## Questions the brief did not answer
- **HeroUI `Radio` cannot take Playwright's `check()`** — its hidden input sits under the label / control, so the locked AC 8 / 9 `getByRole("radio").check()` times out ("intercepts pointer events"). The drawers use native radios inside their labels (`ChoiceRadios.tsx`), the pattern the two radios the app's e2e already clicks use (`SeatFormDialog.tsx:99`, `VoidCompModal.tsx:139`). No locked file changed.
- **Period chips vs URL race** — `router.replace` runs in a transition, so for a moment after a chip press the row links still carried the old period (AC 5 went to the detail without `?period=month`). `useLossPeriod` holds the period in state (seeded from the URL) and writes it through to the URL, so links change in the same tap.
- **ต้องดู with a period** — ui.md says period chips are single-select and ต้องดู is a filter; P-6's URL carries both. ต้องดู toggles on top of the chosen period; picking a period keeps it. Tiles and the ต้องดู count read the unfiltered period (board `loss·5` keeps the tiles of `loss·1`); rows read `flagged=true`.
- **Cells P-3 does not name** — a row whose stock item has no container: เปิดใหม่ "{opens}" without a word, หายไม่ทราบเหตุ without pct (as for opens 0); a sold-beyond row with no stock row (archived) reads "ขายเกิน 1 ภาชนะ". Detail of such an item: rows named "ภาชนะที่ n" (the board column header). Adjust for an item with no stock row (archived): sub "คงเหลือ —", effect without "before → after".
- **Detail % base** — P-5 says Σ unexplained ÷ (n × size); with per-open size snapshots the sum of the opens' `size` is used (equal to n × size when they match). A measured row with 0 unexplained reads "0 ml · 0%" (P-5's formula; P-3's "—" is for the list); with no size base the percent is left out rather than shown as 0. With no list row for the period the sum's ฿ is ฿0.00 (no loss row = no value).
- **Custom range typing** — each valid range the date fields reach while typing (e.g. a day typed into an in-range date) is committed and fetched; invalid ones never reach the URL or the server.
- **Mock rows "no flags"** — Syrup and ปีกไก่ have no container in the seed, so P-9's mock gives them opens with sizes 750 ml / 20 ชิ้น (a container since removed); the list still shows them without ควรได้.

## Read beyond the Read list
- `app/backend/test/customer-fixtures.ts`, `staff-session.ts` — §6 helpers' imports.
- Frontend code the screens build on: `app/pos/stock/_components/*` (StockScreen, StockList, StockFilters, StockRow, StockTable, list states), `_hooks/useStockItems`, `useContainerOpen` (retry rule), `_lib/open-copy` (`formatAmount`, `metaOf`, `wholePct`); `app/pos/reports/_components/PeriodSelect.tsx`, `ReportsTabs.tsx`, `_hooks/useOverviewReports.ts`; `app/pos/_components/RequirePermission.tsx`, `lib/permissions/pos-routes.ts`; `lib/api/client.ts` (network error = `ApiError(0, NETWORK_ERROR)`), `lib/api/errors.ts`; `mocks/inventory.ts`, `mocks/handlers.ts`; radios in `SeatFormDialog`, `VoidCompModal`, `CategoryRadios`, `MethodCards`; `app/pos/tables/_components/TableGrid.tsx` (`as Route` precedent).
- HeroUI type definitions (`tabs` variants, `radio`, `textarea`, `drawer`, `button.fullWidth`) and `globals.css` tokens (`--scrim`, `warning-fg`, `status-neutral-*`).
- `docs/briefs/BRIEF-099-stock-web-items-recipe.md` §7 and `docs/handoffs/BRIEF-102.md` *Run proof* — the recipe §7 points to.

## Run proof
Live stack on throwaway DB `bar_proof_106` (dropped after): `migration:run`, `seed:venue`, `seed:menu`; API `start:dev` with demo login on `:3011` — `GET /api/health` → `{"status":200,…,"data":{"status":"ok","db":"up"}}`; web `pnpm dev` on `:3010` against the API (mocks off).
Data through the API (owner / staff demo cookies): owner `POST /inventory/items` Gin (A, ml, ขวด 700, opening 2100 @ 1.0000 = ฿700 / ขวด) · `PUT /menu/variants/<เนโกรนี ปกติ>/ingredients` Gin 30 → `200` · staff open Gin → `previous: null` · `POST /visits` T1 + one order of 15 × เนโกรนี ปกติ → `201` · staff open Gin → `previous {"used":"450.000","size":"700.000","missing":"250.000","pct":"35.71","overThreshold":true,"soldBeyond":false}`.
A throwaway Playwright script (not committed) walked the owner's part in the browser:
```text
list row:      Gin A · ขวด 700 ml 1 ขวด 450 / 700 ml 250 ml · 36% ฿250.00 ฿1.00 / ml เกินเกณฑ์
detail row:    ขวดที่ 1 เปิดครั้งก่อน → 12 ธ.ค. 04:49 450 ml 250 ml · 36% เกินเกณฑ์ ใส่เหตุผล
after explain: ขวดที่ 1 … 450 ml 200 ml · 29% เกินเกณฑ์ แตก / หก 50 ml ใส่เหตุผล   (Toast "บันทึกเหตุผลแล้ว")
adjust effect: คงเหลือ 2 ขวด → 1 ขวด · −≈฿700.00 · บันทึกเป็น ปรับยอด
adjust toast:  Gin · −1 ขวด
```
Then §7's curls:
```text
$ curl -s -c o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login   → {"status":200,"code":""}
$ curl -s -b o 'localhost:3011/api/inventory/loss' | jq '.data.items[0] | {name, missing, explained, unaccounted, overThreshold, soldBeyond}'
{ "name": "Gin", "missing": "250.000", "explained": "50.000", "unaccounted": "200.000", "overThreshold": true, "soldBeyond": false }
$ curl -s -b o 'localhost:3011/api/inventory/items?q=gin' | jq -r '.data[0].quantityOnHand'
700.000
```
All as expected (2100 − 450 − 250 − 700; the explanation moved nothing). Servers stopped by task id; DB dropped. Live screenshots: `.field-kit/proof/runproof-1-loss-list.png` (Gin row เกินเกณฑ์ ฿250.00) · `.field-kit/proof/runproof-2-detail.png` · `.field-kit/proof/runproof-3-explained.png` (Toast, chip แตก / หก 50 ml, card line) · `.field-kit/proof/runproof-4-adjust.png` (drawer, effect line) · `.field-kit/proof/runproof-5-adjusted.png` (Toast "ปรับยอดแล้ว · Gin · −1 ขวด").
Screen-AC screenshots below: Playwright on the MSW mocks (the locked spec, `reducedMotion: "reduce"`) at the board sizes, from this branch's code; AC 5's two from a throwaway script on the same mocks.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `stock-loss-flags.e2e-spec.ts` AC 1 (Jameson `true/false`, Jim `false/true`, K1 `false/false`, other fields unchanged); P-10 `stock-loss-adjust` AC 12, `stock-count` AC 16; `stock.test.ts` (both flags required); run proof curl | n/a (no screen) |
| 2 | ✅ | `stock-loss.spec.ts` AC 2 ×2 | `.field-kit/proof/AC3-loss-loaded.png` — manager tabs, "นับสต็อก / ของหาย" selected, sub-tab ของหาย, list · `.field-kit/proof/AC2-loss-denied.png` — staff "ไม่มีสิทธิ์" |
| 3 | ✅ | `stock-loss.spec.ts` AC 3 ×2; `loss-copy.test.ts` (rows, tiles); `mocks/inventory.test.ts` (derived list) | `.field-kit/proof/AC3-loss-loaded.png` — 4 tiles (฿425.00 · 1 รายการ Jameson · 2 · ≈ ฿60.00), rows Jameson / ปีกไก่ / Syrup / Gin · `.field-kit/proof/AC3-loss-loading.png` · `.field-kit/proof/AC3-loss-empty.png` · `.field-kit/proof/AC3-loss-error.png` |
| 4 | ✅ | `stock-loss.spec.ts` AC 4 (GET `""` · `?from=…-01&to=today` · `?flagged=true`; 2026-01-01 → 2026-06-01 → "ช่วงเวลาต้องไม่เกิน 92 วัน", no GET); `loss-period.test.ts` | `.field-kit/proof/AC4-loss-flagged.png` — ต้องดู 2 pressed, rows Jameson + Gin |
| 5 | ✅ | `stock-loss.spec.ts` AC 5 (URL `/pos/stock/loss/<id>?period=month`; back → `?period=month`, chip pressed) | `.field-kit/proof/AC5-detail-month.png` — detail opened from เดือนนี้ · `.field-kit/proof/AC5-loss-back-month.png` — back on the list, เดือนนี้ pressed |
| 6 | ✅ | `stock-loss.spec.ts` AC 6; `loss-detail.test.ts` | `.field-kit/proof/AC6-detail-jameson.png` — breadcrumb, period line, sums, ปรับยอด, ขวดที่ 1…3 + ขวดที่เปิดอยู่, chips, card ตัดออกมีเหตุผล, ยังมีของ · ไม่ตรง · 100 ml |
| 7 | ✅ | `stock-loss.spec.ts` AC 7; `loss-detail.test.ts` (sold beyond) | `.field-kit/proof/AC7-detail-sold-beyond.png` — warning Alert, "—", no ใส่เหตุผล |
| 8 | ✅ | `stock-loss.spec.ts` AC 8 (body `{ qty: "60", reason: "spill" }`, same `Idempotency-Key` after the network failure); `loss-forms.test.ts`; run proof | `.field-kit/proof/AC8-explain-invalid.png` — qty and note errors, "แก้ 2 จุด" · `.field-kit/proof/AC8-explain-pending.png` — "กำลังบันทึก…" locked · `.field-kit/proof/AC8-explain-done.png` — Toast, row 90 ml · 13%, chip แตก / หก 60 ml |
| 9 | ✅ | `stock-loss.spec.ts` AC 9 (effect, client errors, 409 form line, body `{ direction: "out", qty: "700", reason: "spill", clientKey }` ×3 with one key); `loss-forms.test.ts`; run proof (on-hand 700.000) | `.field-kit/proof/AC9-adjust-form.png` — effect "คงเหลือ 1 ขวด + 420 ml → 0 ขวด + 420 ml · −≈฿1,050.00" · `.field-kit/proof/AC9-adjust-refused.png` — "รายการนี้ปิดใช้งานแล้ว" above the buttons · `.field-kit/proof/runproof-5-adjusted.png` — success Toast (live) |
| 10 | ✅ | `stock-loss.spec.ts` AC 10 ×2 (ellipsis at 1024; cards, short tabs, drawer width 390, ปรับยอด visible) | `.field-kit/proof/AC10-loss-1024.png` · `.field-kit/proof/AC10-loss-390.png` — cards, "รายการ" / "นับ / ของหาย" · `.field-kit/proof/AC10-detail-390.png` — container cards, ปรับยอด in the header · `.field-kit/proof/AC10-drawer-390.png` — full-width sheet |
| 11 | ✅ pending CI | *Gates* — contracts, backend unit, openapi, web unit, web e2e, mobile green with the P-10 edits; backend e2e locally red only in untouched files under shared-Redis contention, each green alone — CI on S is the clean full run (see *Work commit* / *CI run*) | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** run proof creates Gin and the recipe through the API (brief §7 allows the recipe by API; the item create screen is BRIEF-099's and unchanged here), and the 15 orders as one order of quantity 15 through `POST /api/visits/:id/orders` (no order screen change here).
- **Compromises:** native radios in the two drawers instead of HeroUI `Radio` (see *Questions*); the board's dot Badge is a small `LossBadge` span like `StockStatusBadge`; `as Route` in the two href helpers of `loss-period.ts` (precedent `TableGrid.tsx:33`); drawer forms without `react-hook-form` (FE-27 Suggest); no Tab focus trap in the drawer.
- **Callers affected:** business-date helpers moved to `lib/utils/business-date.ts` — `period.ts`, `DailyTable.tsx`, `RevenueChart.tsx`, `useOverviewReports.ts` re-pointed; `period.test.ts`'s business-day test moved to `business-date.test.ts`; reports unit + `reports.spec.ts` green. `StockScreen` now renders the tabs above the manager list — `stock-items.spec.ts`, `stock-open.spec.ts` green. `LOSS_LIST_SQL` gained two columns — `stock-loss-adjust`, `stock-count` e2e green. No transaction boundary moved; no port changed (`IStockLossRow` gained two fields; `stock-loss.query.spec.ts` builds no rows, so no fixture change).
- **Files outside the code map** (brief §4 / §9) — each with why: `app/frontend/src/lib/utils/business-date.test.ts` — the moved `businessToday` test plus tests for the two new formatters (`formatDateRange`, `formatShortDateTime`) the P-5 texts need.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/stock/design.md` *Slices* ⑧ status `in progress — BRIEF-106 (loss, explain, adjust)` only; `docs/api/openapi.json` regenerated. No env keys, no migration.
