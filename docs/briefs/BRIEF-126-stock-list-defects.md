# BRIEF-126 — Stock list fixes: names readable at 1024 and cards at 390; bar can open a bottle when stock is out; out-row copy and minus sign

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Defect |
| **Link** | `Defect: DEFECT-019` · `DEFECT-020` · `DEFECT-021` (all found by the BRIEF-118 QA run, findings F-1 … F-3) · `Feature: stock` → [ui](../features/stock/ui.md) CD-16, CD-17 |
| **Status** | Ready — Field, in session, 2026-12-12 ("ready") · **Revision** 2 |
| **Depends on** | BRIEF-099, BRIEF-102, BRIEF-108, BRIEF-114 — merged · **Unblocks** none |
| **Sections on** | `e2e` `repro` `runproof` `ui` `guard` |
| **UI** | screens — `/pos/stock` manager list at 1024 (columns) and 390 (cards, CD-16 `list · 390`); bar row copy |
| **Run with** | build: standard / medium · audit: standard / medium |
| **Flags** | none |

## 1. Goal
The owner and manager can read and click every item name on the stock list at 1024 and use the list on a phone. The bar can tap เปิดของใหม่ on an item whose stock is at or below 0, so opening the claimed bottle settles a "ยังมีของ" claim, as design L2 says. The out row no longer claims the menus are auto-86'd, and negative stock shows "−" (U+2212).

## 2. Scope
**In:** web only, `app/frontend` — the stock list (manager table, new phone cards, bar row), the open rule in `open-copy.ts`, `formatStock`'s negative branch, the stock mock (one new control), one new e2e file, one locked e2e edit (§9 P-7), the ui.md Rev 3 notes row (§9 P-8).
**Out:**
- backend, contracts, database — no change. The API already accepts an open at stock ≤ 0 (BRIEF-094 has no such guard).
- the bar (staff) list layout at 390 (QA found it fine at 1024; not drawn for phones) · the shell header at 390 · widths 768–1023 (not a drawn size; the reduced table applies there, the name may be narrow).
- a `claimOpen` field (DEFECT-020 option B — not chosen).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Bar staff, `/pos/stock`, an A item with a container at status `out` (DEFECT-020 repro) | the row reads "หมด — รอรับของ" **and** has the เปิดของใหม่ button; pressing it sends one `POST /inventory/items/<id>/open` with a fresh `clientKey`, and the usual open Toast follows |
| 2 | Same row, `auto86Enabled: true` (DEFECT-021) | the row reads exactly "หมด — รอรับของ"; "(ปิดขายอัตโนมัติอยู่)" appears nowhere on the page |
| 3 | An item with `quantityOnHand` `-20.000` ml (DEFECT-021) | its คงเหลือ cell reads "−20 ml" (U+2212), in the bar row and the manager row; no "-20 ml" (ASCII) on the page |
| 4 | Owner, `/pos/stock` at 1024 × 800 (DEFECT-019 repro) | every row's name link is visible and at least 200 px wide; the header shows ชื่อ · คงเหลือ · ภาชนะที่เปิดอยู่ · สถานะ, and not หมวด or ปิดขายเมื่อหมด; under each name a second line reads "<หมวด label> · <meta>"; clicking Gin's name opens `/pos/stock/<Gin id>` |
| 5 | Owner, `/pos/stock` at 1280 × 1000 | the table is as before: all 6 headers (ชื่อ · หมวด · คงเหลือ · ภาชนะที่เปิดอยู่ · สถานะ · ปิดขายเมื่อหมด) and no second line under the name |
| 6 | Owner, `/pos/stock` at 390 × 844 | no table; a list named "รายการสต็อก" with one card per item (5 in the default mock — Bulleit is inactive): name link, "<หมวด label> · <meta>", คงเหลือ, the status word, and — for A / B items with a container — the open status and the เปิดของใหม่ button; the list's `scrollWidth` ≤ its `clientWidth`, and Jameson's button is fully inside the viewport |
| 7 | All of the above | gates green; the locked e2e pass with only the §9 P-7 edit |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/app/pos/stock/_lib/open-copy.ts` (+ `open-copy.test.ts`) | P-1, P-2: the `out` state is openable, no suffix |
| `app/frontend/src/lib/stock/quantity.ts` · `stock.test.ts` · `signed.ts` (comment only) | P-3: U+2212 for negative stock |
| `app/frontend/src/app/pos/stock/_components/StockTable.tsx` · `StockRow.tsx` · `_hooks/useIsBelowXl.ts` (new) · `_lib/list-copy.ts` (new) | P-4, P-5a: column visibility and widths below 1280, the name's second line, shared row copy |
| `app/frontend/src/app/pos/stock/_components/StockCards.tsx` (new) · `StockList.tsx` | P-5: phone cards |
| `app/frontend/src/mocks/inventory.ts` (+ `inventory.test.ts`) — defines `__posMock.stock.control` and the `sinceOpen` control | P-6: one new control |
| `app/frontend/e2e/stock-list-fixes.spec.ts` (new) | AC 1–6 |
| `app/frontend/e2e/stock-open.spec.ts` (locked) | P-7 only |
| `docs/features/stock/ui.md` | P-8 only |
| `docs/defects/DEFECT-019…021` | ride in the seed commit; executor sets *Fixed by* |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/defects/DEFECT-019-…` · `DEFECT-020-…` · `DEFECT-021-…` | all (short) | repro, root cause, the chosen option A |
| `docs/features/stock/ui.md` | CD-16 *Screens* row `list · 390` · CD-16 *Behaviour decisions* "Standard questions" line · CD-17 *Screens* row `open · POS` · *Rev 3 notes* table | the card board, min sizes, the open board, where P-8 goes |
| `docs/features/stock/design-source/CD-16/project/ListPhone.dc.html` | the card | card look (P-5) |
| `docs/features/stock/design-source/CD-17/project/Screen.dc.html` | `:471` (`canOpen: !r.out`) | the rule P-1 replaces |
| `docs/features/stock/design.md` | *Rules* row **Override resolution (L2)** | why an open at ≤ 0 must be possible |
| `docs/briefs/BRIEF-102-…` | §3 AC 8 · §9 P-4, P-6, P-12 | the open column, the rule replaced |
| `docs/briefs/BRIEF-108-…` | §8 signed format | U+2212 |
| `app/frontend/e2e/stock-open.spec.ts` | `:1-75` helpers · AC-8 test | mock controls, the locked edit |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one command at a time):
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
```
A red e2e file this branch does not touch is re-run alone and recorded; CI on S is the clean full run.

## 6. Acceptance test plan  *(e2e · repro)*
Written at Step 0 in `app/frontend/e2e/stock-list-fixes.spec.ts` (same mock helpers as `stock-open.spec.ts:1-75`), run red, locked with the P-7 edit in the lock commit.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 (repro DEFECT-020) | staff role; Gin is `out` in the mock | `/pos/stock` via the rail; press Gin's เปิดของใหม่ | button visible; one `POST …/inventory/items/<Gin id>/open` in `writes()`, body `clientKey` a UUID; a Toast shows | `stock-list-fixes.spec.ts` |
| 2 | staff; Gin `out`, `auto86Enabled: true` | open `/pos/stock` | Gin row's open cell text = "หมด — รอรับของ"; `page.getByText("ปิดขายอัตโนมัติอยู่")` count 0 | same |
| 3 | staff, then owner; control `quantity` sets Gin to `-20.000` | open `/pos/stock` | Gin row contains "−20 ml"; `getByText("-20 ml")` count 0 | same |
| 4 (repro DEFECT-019) | owner; viewport 1024 × 800 | open `/pos/stock` | each row's name link `boundingBox().width` ≥ 200; headers as AC 4; Gin's second line equals the literal text P-4 gives for the mock's Gin fixture (e.g. "A · นับแม่น · ml · ขวด 700 ml" — written out in the test from `src/mocks/inventory.ts`, not computed); click Gin → URL `/pos/stock/<Gin id>` | same |
| 5 | owner; 1280 × 1000 | open `/pos/stock` | 6 headers visible; no second line | same |
| 6 | owner; 390 × 844 | open `/pos/stock` | `getByRole("table")` count 0; `getByRole("list", { name: "รายการสต็อก" })` has one `listitem` per item with the AC 6 parts; list `scrollWidth ≤ clientWidth`; Jameson's button box inside 0…390 | same |
Each test asserts the outcome text / request, not CSS classes. AC 1 and AC 4 must fail red on current code (no button; name width 0).

## 7. Run proof  *(runproof)*
Replay DEFECT-020 on a live, isolated stack (recipe: BRIEF-118 §6 *Isolation* and *Stack*, with these values — never 5432 / 6379 / 3010 / 3011):

| Thing | Value |
|---|---|
| Postgres | container `bar-fix-126-pg`, port **55126**, DB `bar_fix_126` |
| Redis | container `bar-fix-126-redis`, port **56126** |
| API / Web | **3261** / **3260** |

Shell for every stack command (zsh — no trailing `#` comments on command lines):
```bash
export PGHOST=localhost PGPORT=55126 PGDATABASE=bar_fix_126 REDIS_URL=redis://localhost:56126 PORT=3261 FRONTEND_URL=http://localhost:3260 DEMO_LOGIN_ENABLED=true
```
Web: `NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3261/api pnpm --filter @bar/frontend exec next dev -p 3260`. `FRONTEND_URL` must be exactly `http://localhost:3260` (CORS).

1. Owner (demo login): create Gin (A, ml, ขวด 700, opening 700, auto-86 on); recipe เนโกรนี ปกติ: Gin 30 ml.
2. Staff: open Gin once; order 24 × เนโกรนี (Gin −20); `POST /api/inventory/overrides {"menuItemId":<เนโกรนี>,"claimedQty":"700"}` → 200.
3. Staff, web at 1280: `/pos/stock` → screenshot the Gin row (button visible, "−20 ml", no suffix) → press เปิดของใหม่ → screenshot the Toast.
4. Owner: `GET /api/inventory/overrides` (needs `inventory:manage`) → the claim's `status` is `met` or `unmet` and `resolvedByType` is `container_open` — record the raw line.
5. Owner, web at 1024 and 390: screenshot `/pos/stock`.
6. Teardown: stop servers by PID; `docker rm -f bar-fix-126-pg bar-fix-126-redis`; `docker ps --filter name=bar-fix-126` → empty.
Screenshots in `.field-kit/proof/` — one per screen AC (1, 2, 3, 4, 6) plus the before shots (§8).

## 8. UI  *(ui)*
- **Before shots** (Step 0, current code, mocks): `before-owner-1024.png`, `before-owner-390.png`, `before-bar-out-1280.png`.
- **Screens:** manager list at 1024 (P-4) · manager list at 390 = CD-16 `list · 390` cards (`ListPhone.dc.html`, P-5) · bar row `out` state (P-1, P-2). Tokens and components: the ones the rows already use (`StockStatusBadge`, `OpenStatus`, `OpenAction`, `text-small text-text-muted`, `bg-accent-soft` for the fresh row). Nothing new.
- The board draws the card before BRIEF-102 added the open column; P-5 fixes where that goes.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - `app/frontend/e2e/stock-open.spec.ts` — the exact P-7 edit only, in the lock commit with trailer `Approved-by: Field (e2e-change)`;
  - `docs/features/stock/ui.md` — the P-8 row only;
  - `docs/defects/DEFECT-019…021` — the *Fixed by* line only.
- **Pre-decided:**
  - **P-1** `openStateOf`, status `out` (`open-copy.ts:83-86`) → `{ text: "หมด — รอรับของ", tone: "danger", barPct: null, openable: true, note: "" }`. The rest of BRIEF-102 P-4 stays (C items, no container). This replaces BRIEF-102 P-4 "not `out`" and CD-17 `Screen.dc.html:471`. Update the doc comment at `:79`. — Source: Field, in session, 2026-12-12 ("pick A" on DEFECT-020).
  - **P-2** No " (ปิดขายอัตโนมัติอยู่)" suffix anywhere in the out state. — Source: Field, 2026-12-12 ("pick A", DEFECT-021).
  - **P-3** `formatStock` (`quantity.ts:21-33`): a negative quantity returns `"−"` (U+2212) + the trimmed absolute value + the unit word, e.g. `"−20 ml"`; no thousands separators (as now). `stock.test.ts:29` expectation → `"−30 ml"`. `signed.ts:5-6` comment: formatStock now uses U+2212 too. Every `formatStock` caller changes with it — list them in the handoff *Callers affected* (rows, editor `CurrentStock`, reorder rows, loss forms, `useStockSave` Toast). — Source: Field, 2026-12-12 ("pick A", DEFECT-021).
  - **P-4** Manager table below 1280 (`xl`):
    - the หมวด and ปิดขายเมื่อหมด `th` / `td` use `hidden xl:table-cell` (was `md:table-cell`);
    - ภาชนะที่เปิดอยู่ header `md:w-64 xl:w-80`;
    - below 1280 the ชื่อ cell gets a second line, `block text-small text-text-muted`: `` `${CATEGORY_LABELS[item.category]} · ${listMetaOf(item)}` ``. It is **rendered only** when a new hook `useIsBelowXl()` (`_hooks/useIsBelowXl.ts`, same shape as `useIsPhone.ts`, query `(max-width: 1279px)`, server snapshot `false`) is true — never a CSS-hidden span. Reason: Playwright `toHaveText` reads `textContent`, which includes `display:none` children, so a hidden span would break the locked `stock-items.spec.ts:74, :119, :122, :126` at 1280 (Dry Run 2026-12-12);
    - ≥ 1280 renders exactly as today — same DOM — so the locked e2e (run at 1280) pass unchanged.
    — Source: Field, 2026-12-12 ("pick A", DEFECT-019); CD-16 "names truncate in table", min desk 1024.
  - **P-5** Phone (`useIsPhone()` true, < 768): `StockList` renders `StockCards` instead of `StockTable`:
    - `<ul aria-label="รายการสต็อก">`, one `<li>` per item, `bg-accent-soft` when `opener.freshId === item.id`;
    - line 1: name `Link` to `/pos/stock/<id>` (one line, truncate) and `StockStatusBadge` on the right;
    - line 2: `` `${CATEGORY_LABELS[category]} · ${listMetaOf(item)}` ``, muted small;
    - line 3: คงเหลือ `formatStock(item)` (danger when `out`), then `listWarningOf(item)` when not null;
    - line 4 (only A / B with a container): `OpenStatus` + `OpenAction size="sm"`, as the row;
    - no ปิดขายเมื่อหมด on the card (the board has none; the editor shows it).
    — Source: CD-16 `list · 390` ("การ์ดแทนตาราง (ชื่อ · หมวด + ภาชนะ · คงเหลือ · สถานะ)"); open line from BRIEF-102 P-6; Field "pick A" (DEFECT-019), 2026-12-12.
  - **P-5a** `metaOf` and `warningOf` move from `StockRow.tsx:12-23` (private) to a new `_lib/list-copy.ts`, exported as `listMetaOf` and `listWarningOf` (named apart from `open-copy.ts:56` `metaOf`, the bar's meta). `StockRow` and `StockCards` import them; bodies unchanged.
  - **P-6** Stock mock: one new control `{ kind: "quantity"; item: string; value: string }` that sets that item's `quantityOnHand` (and its `status` as the list would derive it: ≤ 0 → `out`). Default fixture data unchanged.
  - **P-7** Locked `stock-open.spec.ts`, AC-8 test only (approved by Field, in session, 2026-12-12: "Approve change"):
    - title → `"AC-8 rows that cannot be opened say why and have no button; an out row and a never-opened row have one (DEFECT-020)"`;
    - `for (const name of ["มะนาว", "Syrup", "ปีกไก่", "Gin"])` → `["มะนาว", "Syrup", "ปีกไก่"]`;
    - add after it: `await expect(openButton(page, "Gin")).toBeVisible();`.
    Nothing else in the file.
  - **P-8** `ui.md` *Rev 3 notes*, new row R3-5: Where `CD-17 Screen.dc.html:471` (`canOpen: !r.out`) · Now says "out rows have no เปิดของใหม่, row reads "(ปิดขายอัตโนมัติอยู่)"" · Should say "A / B rows with a container can be opened at any status; the out row reads "หมด — รอรับของ" with no suffix — opening the claimed bottle settles the claim (L2)" · Source "DEFECT-020 A, DEFECT-021 A — Field, in session, 2026-12-12".

## 10. Dry Run — walk the build steps (before Ready)
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| seed | brief · `docs/defects/DEFECT-019/020/021` (*Fixed by* `:6`) | defect files untracked in main → copy into the worktree | number collision with the purchasing QA brief → resolved: that brief moved to 127 (Rev 2) |
| 0 | `src/mocks/inventory.ts` (union `:210-239`, `control()` `:392-407`) · new spec · `stock-open.spec.ts:87-96` | helpers `stock-open.spec.ts:1-61` ✓ · `sinceOpen` control `:401` ✓ · status derived on read (`withStatus` `:433`), so P-6 needs no status write ✓ · mock open accepts any item with a container (`:578-596`) ✓ · staff role `mocks/permissions.ts:42` ✓ | viewport AC 1–3, 1024 locator, Gin write filter → Builder's choice rows · P-7 Gin line red until step 1 → noted in step 0 |
| 1 | `_lib/open-copy.ts:79-86` · `open-copy.test.ts:55-56` | ✓ | none (after an open Gin still reads "หมด — รอรับของ" — mock qty unchanged; fine for AC 1) |
| 2 | `lib/stock/quantity.ts:26-27` · `stock.test.ts:29` · `signed.ts:5-6` | callers: `StockRow.tsx:56`, `BarStockRow.tsx:29`, `editor/CurrentStock.tsx:26`, `ReorderDesktopRow.tsx:53`, `ReorderPhoneRow.tsx:34`, `ReorderSourceCell.tsx:26`, `loss-forms.ts:82,110`, `AdjustDrawer.tsx:35`, `useStockSave.ts:56` | no other test asserts an ASCII minus (grepped) |
| 3 | `StockTable.tsx:23,29,35` · `StockRow.tsx:45-53,70` · new `_hooks/useIsBelowXl.ts` | `CATEGORY_LABELS` `_lib/filter.ts:36-40` ✓ · `useIsPhone.ts:7` pattern ✓ | **blocker:** CSS-hidden second line breaks locked `stock-items.spec.ts:74,119,122,126` (`toHaveText` reads `textContent`) → P-4 now renders the line by JS hook only |
| 4 | new `StockCards.tsx` · `StockList.tsx:33` · new `_lib/list-copy.ts` | `useIsPhone` `_hooks/useIsPhone.ts:15` ✓ · `StockList` owner / manager only (`StockScreen.tsx:12`) ✓ · owner has `inventory:open_container` (`mocks/permissions.ts:23`) ✓ | `metaOf` / `warningOf` private + name clash with `open-copy.ts:56` → P-5a |
| 5 | `docs/features/stock/ui.md` Rev 3 table | 5 columns match P-8 ✓ | main has uncommitted CD-28 edits in ui.md (incl. `:14` "R3-1…R3-4") — P-8 adds the row only; `:14` not touched |

Width check (AC 4): rail `w-22` 88 px (`PosRail.tsx:96`) + main `p-6` (`app/pos/layout.tsx:15`) → wrapper 888 px at 1024; fixed columns 176 + 256 + 112 = 544 → name ≈ 320 px ✓. At 390 the content is 254 px wide; the card fits ✓.

**Builder's choice**
| Item | Bound |
|---|---|
| Card markup and spacing inside P-5 | follow `ListPhone.dc.html`; DS tokens only; no new component outside `_components/` |
| Mock control internals (P-6) | `src/mocks/inventory.ts` only; default data unchanged |
| Helper names, test split inside `stock-list-fixes.spec.ts` | that file only |
| Viewport for AC 1–3 | 1280 × 1000, as `stock-open.spec.ts:5` |
| Row locator at 1024 (the row header's accessible name includes the second line there) | locate by the name **link** (`getByRole("link", { name, exact: true })`) or a regex `/^Gin/` as `stock-loss.spec.ts:125`; never by exact rowheader name at 1024 |
| Open-write filter for Gin | a Gin-id variant of `openWrites` (`stock-open.spec.ts:44`) inside the new spec |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/frontend/package.json:11-15`; contracts `build` `:18` | pass |
| B | Depends-on merged · no overlap in flight | 099 `17e6864`, 102 `10bca34`, 108 `3115e4e`, 114 `11ef078` on main; no open `feat/BRIEF-*` touches `pos/stock`, `lib/stock`, `mocks/inventory.ts`, stock e2e or stock ui.md | pass |
| C | Design snapshot approved | `design-source/CD-16/project/ListPhone.dc.html:22` · `CD-17/project/Screen.dc.html:471` | pass |
| D | Run proof feasible | `POST /inventory/overrides` `stock-overrides.controller.ts:18-41` (staff) · `GET /inventory/overrides` `stock-override-review.controller.ts:27` (owner), row has `status`, `resolvedByType` (`contracts stock.ts:500-504`) · no ≤ 0 open guard `container-open.service.ts:80-88` | pass |
| E | Read list sections exist | ui.md `:33`, `:88`, `:109`, Rev 3 table · BRIEF-102 `:36`, `:134`, `:136`, `:154` · BRIEF-108 `:158-159` · design.md L2 `:36`, `:104` | pass |

`Reviewed: subagent · standard · BR gaps 6 closed · 2026-12-12` (no hard flag → no BR-10 subagent)

## 11. Build steps (1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| seed | Brief + DEFECT-019…021 (*Fixed by* `BRIEF-126`) | seed commit |
| 0 | Before shots (§8) · P-6 mock control · write §6 tests + P-7 edit → run red (AC 1, 4 at least red for the defect reason; the P-7 Gin line in `stock-open.spec.ts` is red too until step 1) → lock commit `test(BRIEF-126): acceptance (red)` with `Approved-by: Field (e2e-change)` | red output in handoff |
| 1 | P-1, P-2 in `open-copy.ts` + unit tests | unit green; AC 1, 2 green |
| 2 | P-3 `formatStock` + `stock.test.ts` + comment | unit green; AC 3 green |
| 3 | P-4 table (+ `useIsBelowXl`) | AC 4, 5 green; `stock-open` / `stock-items` e2e green unchanged |
| 4 | P-5a move helpers · P-5 cards | AC 6 green |
| 5 | P-8 ui.md row · gates · run proof (§7) · handoff | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Field picked A for DEFECT-019/020/021; locked AC-8 change approved; one brief) |
| 2 | 2026-12-12 | Number stays 126 (the purchasing QA brief moved to 127); isolated ports 55126 / 56126 / 3261 / 3260. Dry Run fixes: P-4 second line rendered by a JS hook, not CSS-hidden (keeps locked `stock-items.spec` green); P-5a helper home; §7 export line, role, zsh note; Builder's-choice rows for viewport, 1024 locator, Gin open filter |
| 2 | 2026-12-12 | Status → Ready (Field, in session: "ready") |
