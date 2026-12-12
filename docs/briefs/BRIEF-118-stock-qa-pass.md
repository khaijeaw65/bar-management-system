# BRIEF-118 — QA pass: test the whole stock module end to end on a live stack, as a tester, and report what breaks (no code changes)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Chore (QA) |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) (P1–P4, *Slices* ①–⑨ all built) · [ui](../features/stock/ui.md) CD-16, CD-17, G2 · DR-048 A1 · DR-056 A |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | BRIEF-085, 087, 090, 094, 096, 099, 102, 106, 108, 114 — all merged (`origin/main` `11ef078`) |
| **Sections on** | `runproof` |
| **UI** | none (tests existing screens; builds none) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none |

## 1. Goal
Each stock slice was tested on its own, mostly on MSW mocks. This brief tests them **together, on the real API and database**, the way a bar uses them over one night:

- set up stock;
- sell;
- open bottles;
- run out;
- override with ยังมีของ;
- count the next morning;
- read loss and history.

The deliverable is a QA report: every case with its expected result (and where that expectation comes from), the actual result, and evidence. Every failure is written up so it can become a defect.

**No app code, test or spec changes.** A bug is reported, never fixed.

## 2. Scope
**In:**
- web POS — `/pos/stock` list and editor, menu recipe section, bar open + undo, ของหาย list / detail / explain / adjust, ยังมีของ, นับสต็อก, ประวัติ, order entry ยังมีของ;
- guest QR `/customer/menu`, `/customer/cart`;
- the stock API under `/api/inventory/*`, plus the menu and order endpoints the flows touch.

Roles: Owner, Manager, Staff (demo logins). Sizes: 1280 and 1024 (POS), 390 (owner screens, guest).

**Out:**
- mobile Expo app (CD-28 not built);
- purchasing screens (only `POST` receive through the API as a stock-raising path, §6 C-10);
- load / performance;
- security testing beyond the role checks below;
- fixing anything.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | The QA run finishes | `docs/quality/qa/QA-BRIEF-118-stock.md` exists. It lists every case of §6 with **ID · steps · expected (with its source) · actual · PASS / FAIL / BLOCKED · evidence**, plus a summary count. |
| 2 | A case fails | A *Findings* entry with: severity (S1 wrong stock / money / data · S2 flow blocked or wrong state · S3 UI, copy or layout), exact repro steps from a clean dataset, expected vs actual, evidence (screenshot path and / or API request + response), and suspected area (file or endpoint, optional). |
| 3 | A case cannot run (missing seed, env, crash) | Marked BLOCKED with the reason; never PASS. |
| 4 | The run ends | `git diff --stat origin/main...HEAD` shows only `docs/quality/qa/**` and `docs/handoffs/BRIEF-118.md`. |
| 5 | The stack starts and the run ends | the run used only its own Postgres and Redis containers and ports (§6 *Isolation*), proven by the checks listed there; the shared containers (5432, 6379) and dev ports (3010, 3011) were never used or flushed; both QA containers are removed at teardown |

## 4. Code map
| File | Owns |
|---|---|
| `docs/quality/qa/QA-BRIEF-118-stock.md` (new) | the report (AC 1–3) |
| `docs/handoffs/BRIEF-118.md` | handoff |
| `.field-kit/proof/qa/` (gitignored — `.gitignore` covers `.field-kit/proof/`) | screenshots, throwaway Playwright / curl scripts, raw API outputs |

Nothing under `app/**`, `infra/**`, `.github/**` or `docs/features/**` changes.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/design.md` | P1–P3, P4, *Rules* | expected behaviour |
| `docs/features/stock/ui.md` | CD-16 and CD-17 *Behaviour decisions*, *Action table*, *Rev 3 notes*; G2 *Rules* R1–R15 | expected screens and copy |
| `docs/decisions/DR-048-staff-app-stock-access.md` · `DR-056-stock-claim-per-ingredient.md` | *Decision* | read rule; claim per ingredient |
| `docs/briefs/BRIEF-094-stock-open-loss-adjust.md` · `BRIEF-096-stock-count.md` · `BRIEF-106-stock-loss-screens.md` · `BRIEF-108-stock-count-override-history.md` · `BRIEF-114-stock-claim-on-order-entry.md` | §9 Pre-decided (open / loss maths, count + claim settlement, loss list and detail, count / claims / history, ยังมีของ) | exact rules for expected values |
| `docs/handoffs/BRIEF-114.md` | *Run proof* | the live-stack commands this brief repeats |

## 5. Gates
No build gates: nothing compiles changes. Before handoff:
```bash
git diff --stat origin/main...HEAD
```
It must list only the AC 4 paths. CI runs on the branch as usual.

## 6. QA plan — cases  *(runproof)*
**Isolation — this run shares nothing with other worktrees.** Other briefs run e2e, `start:dev` APIs and BullMQ workers on the shared Postgres (5432), Redis (6379) and ports 3010 / 3011 at the same time. A shared Redis lets their `flushdb` drop this run's sessions, and their workers take its jobs (BRIEF-106 *Gates*). So this run gets its own containers and ports:

| Thing | Value |
|---|---|
| Postgres | container `bar-qa-118-pg` (`postgres:16-alpine`), host port **55118**, user / password `bar` / `bar`, DB `bar_qa_118` |
| Redis | container `bar-qa-118-redis` (`redis:7-alpine`), host port **56118** |
| API | port **3181** |
| Web | port **3180** |

**Stack** (based on `docs/handoffs/BRIEF-114.md` *Run proof*; the worktree needs `app/backend/.env`, gitignored — copy it from the main checkout; the variables below are set in the shell, which Node's `--env-file` does not override):
```bash
docker run -d --name bar-qa-118-pg -e POSTGRES_USER=bar -e POSTGRES_PASSWORD=bar -e POSTGRES_DB=bar_qa_118 -p 55118:5432 postgres:16-alpine
docker run -d --name bar-qa-118-redis -p 56118:6379 redis:7-alpine
export PGHOST=localhost PGPORT=55118 PGDATABASE=bar_qa_118 REDIS_URL=redis://localhost:56118 PORT=3181 FRONTEND_URL=http://localhost:3180 DEMO_LOGIN_ENABLED=true
pnpm --filter @bar/backend migration:run
pnpm --filter @bar/backend seed:venue
pnpm --filter @bar/backend seed:menu
pnpm --filter @bar/backend start:dev        # :3181, poll GET http://localhost:3181/api/health
NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3181/api pnpm --filter @bar/frontend exec next dev -p 3180
```
- Each command runs in a shell with the `export` line (new terminals repeat it).
- **Prove the isolation before D0**, and record each output in the handoff:
  - `docker ps --filter name=bar-qa-118` shows both containers;
  - `psql -h localhost -p 55118 -U bar -d bar_qa_118 -c 'select count(*) from venue'` → 1;
  - after the first demo login, `docker exec bar-qa-118-redis redis-cli dbsize` > 0;
  - `curl -s localhost:3181/api/health` → db up.
- Never point a command at 5432, 6379, 3010 or 3011; never run `flushdb` / `flushall`, `dropdb` or `docker compose down` against the shared services.
- Log in with `POST http://localhost:3181/api/auth/demo-login {"role":"owner"|"manager"|"staff"}`.
- Browse `http://localhost:3180`, not `127.0.0.1`: CORS and the socket origin match `FRONTEND_URL` exactly.
- Guest: open `http://localhost:3180/scan/<qr_token>` for T1 (the token is random — read it from the tables API as Owner, or with `psql` on 55118).

**Order of work.** Run **phase 1** (D0–D16 + C-17) first, on Gin / Syrup / Lime and the two menus only, with nothing else touching them. **Phase 2** (the side checks of the C-cases marked *phase 2*) runs afterwards on a separate item **Rum** (A, ml, ขวด 700, opening 2 ขวด, ฿700 / ขวด, low-stock threshold 1 ขวด, auto-86 on, recipe ลีโอขวด = Rum 50 — no modifier groups) and on โอลด์แฟชั่น (two variants, required น้ำแข็ง group) for the variant-row check. That way a cancel, undo, archive or receive never moves the phase-1 numbers.

**Dataset (phase 1, night scenario)** — run in this order. Each step lists the state to check at that point.

| # | Action (role) | Expected state |
|---|---|---|
| D0 | Staff opens a visit on T1 (POS tables) | an open visit to order on |
| D1 | Owner creates, in the editor: **Gin** (A, ml, ขวด 700, opening 2 ขวด, cost ฿700 / ขวด, low-stock threshold **1 ขวด** — the field takes containers, so typing 700 would mean 700 bottles; auto-86 on) · **Syrup** (B, ml, no container, opening 1000, cost ฿0.10 / ml, no threshold, auto-86 off) · **Lime** (C, piece, auto-86 off). Through the API the same is `openingQty "1400"`, `openingUnitCost "1"` (Gin), `"1000"` / `"0.1"` (Syrup), `lowStockThreshold "700"` | Gin 1,400 ml (2 ขวด), average cost 1.0000 / ml, ปกติ · Syrup 1,000 ml · Lime not tracked; history: one `opening` row each for Gin and Syrup |
| D2 | Recipes: เนโกรนี ปกติ = Gin 30 · ไฮบอลมะนาวโซดา ปกติ = Gin 45 + Syrup 20 + Lime 1 | saved; Lime line accepted, deducts nothing (C) |
| D3 | Staff orders 10 × เนโกรนี on T1 | Gin 1,100 |
| D4 | Staff taps เปิดของใหม่ on Gin (POS) | first open: Toast with no previous-bottle loss; undo offered 5 s |
| D5 | Staff orders 12 × ไฮบอลมะนาวโซดา | Gin 560 (ใกล้หมด, ≤ 700), Syrup 760 |
| D6 | Staff taps เปิดของใหม่ on Gin again | previous: used 540 / 700, missing 160 (22.86 % → over the 10 % threshold, warning Toast); a `loss` row −160 → Gin 400 |
| D7 | Owner: ของหาย → Gin → ใส่เหตุผล 40 ml แตก / หก | row: missing 160, explained 40, หายไม่ทราบเหตุ "120 ml · 17%" (120 ÷ 700), ฿120.00; Gin on-hand **unchanged** 400 |
| D8 | Staff orders 14 × เนโกรนี | Gin −20 → POS tiles เนโกรนี **and** ไฮบอลมะนาวโซดา: **หมด** + ยังมีของ; guest cards **หมดชั่วคราว** |
| D9 | Staff: ยังมีของ on เนโกรนี, 1 ขวด → เปิดขายต่อ | one claim (Gin, claimed 700, system −20); **both** menus back on sale (DR-056); guest cards back |
| D10 | Staff: ยังมีของ on ไฮบอลมะนาวโซดา (it already sells) | the button is not shown; if called through the API, 200 with the existing claim and no new row |
| D11 | Staff orders 5 × เนโกรนี | Gin −170; the menus stay on sale (claim open) |
| D12 | Owner: นับสต็อก → Gin 0 ขวด + 100 ml, Syrup 760 → ส่งยอดนับ | variance Gin: counted 100, system −170, ต่าง +270 ml (no % — system ≤ 0), +฿270.00; Syrup ตรง |
| D13 | Owner: ยืนยันปรับยอด 1 รายการ | Gin 100; claim **unmet 450** = min(700, max(0, −170 − (−20) + 700 − 100)) (BRIEF-096 P-5); claim cleared (stock > 0); history `count` +270 |
| D14 | Owner: ของหาย (7 วันล่าสุด) | **Screen:** Gin column หายไม่ทราบเหตุ "120 ml · 17%", มูลค่า **฿570.00** with sub-line "รวม ยังมีของ ไม่ตรง ฿450.00"; tile ต้องตรวจ 1. **API** `GET /inventory/loss`: `missing "160.000"`, `explained "40.000"`, `unmetQty "450.000"`, `unaccounted "570.000"` (160 − 40 + 450), `unaccountedValue "570.00"` |
| D15 | Owner: ของหาย → Gin → **ปรับยอด** (detail header) → ลด 0 ขวด + 50 ml, แตก / หก | Gin 50; history `adjustment` −50 |
| D16 | Owner: ยังมีของ tab → Gin row ไม่ตรง → ตรวจแล้ว with a note | row "ตรวจแล้ว · {owner} {date}"; tab "ยังมีของ (n)" goes 1 → none (phase 1 has exactly one claim) |

**Cases** (each also checks its screen copy against the board and R3 notes):

| ID | Area | Check | Expected source |
|---|---|---|---|
| C-01 | Items *(phase 2 for edit / archive — on Rum)* | create A / B / C · duplicate name → 409 text · edit · archive · archived item kept in old recipe lines, blocked as a new line | CD-16, BRIEF-099, S2 |
| C-02 | Items list | status ปกติ / ใกล้หมด / หมด after D1, D5, D8 · filters, search (trimmed, substring) · 1024 truncation, 390 cards | CD-16 |
| C-03 | Read rule | Staff sees the stock list **without** any cost; Manager / Owner with cost | DR-048 A1 |
| C-04 | Recipe | per-variant save; C ingredient deducts nothing (D2–D5 history has no Lime row) | design P2, R2 |
| C-05 | Deduction *(cancel / waste: phase 2 on Rum)* | D3, D5, D8, D11 on-hand · as Owner `POST /api/order-items/:id/void {"reason":"wrong_order"}`: while the ticket is still `pending` (not accepted on the bar display) → `cancel`, stock returns; after accept → `waste`, stock stays used. Staff needs a manager PIN, which demo users lack — Owner / Manager only | design L1, BRIEF-087, `order-adjustment.service.ts:143-146` |
| C-06 | Auto-86 | D8 POS / guest states; a manual 86 (sold_out) on another item wins and shows no ยังมีของ; an order placed while blocked → refused with the out-of-stock reason; waiting orders untouched | design P3, G2 R1, R13 |
| C-07 | Open + undo *(undo checks: phase 2 on Rum)* | D4 / D6 Toasts · undo within 5 s from the Toast restores (loss row reversed, claims reopened), then open again · undo after 5 s cannot be reached in the UI (the Toast closes): `DELETE /api/inventory/opens/:id` as the same Staff after > 5 s → 409 `UNDO_WINDOW_EXPIRED` "เลิกทำไม่ได้แล้ว" · double tap = one open · `sinceOpen` on the list | BRIEF-094, BRIEF-102, G3, `container-undo.service.ts` |
| C-08 | Loss list | D7 / D14 numbers; periods 7 วัน / เดือนนี้ / custom (> 92 days refused before any request); ต้องดู filter; tiles | BRIEF-106 P-3 … P-6 |
| C-09 | Loss detail | containers oldest first ("ขวดที่ n"), explain chip, card ตัดออกมีเหตุผล, ปรับยอด drawer maths | BRIEF-106 P-5, P-7, P-8 |
| C-10 | Stock up paths *(phase 2 on Rum)* | take Rum to ≤ 0 (orders of ลีโอขวด), claim ยังมีของ on ลีโอขวด, then as Owner `POST /api/purchasing/receipts` `{ clientKey, source: "cash_buy", poId: null, supplierId: null, lines: [{ inventoryItemId: <Rum>, description: null, qtyPurchaseUnits: "1", lineTotal: "700.00" }], paymentMethod: "cash", paid: true, dueDate: null, photoKey: null }` → on-hand +700; the claim gets `clearedAt` but its status stays `open` (never settled by a receive, L2); average cost recomputed | design L2 / L3, `stock-receive.service.ts:61-70` |
| C-11 | Claims (POS) *(variant row, cart line, no-toggle: phase 2)* | D9 / D10 · variant row on โอลด์แฟชั่น (one variant blocked) · cart line after a 409 · no-toggle: as Owner remove `menu:toggle_availability` from the Staff group policy in settings on `bar_qa_118`, check Staff sees no button, then restore it | BRIEF-114, G2 |
| C-12 | Claims (owner) | D16; check is idempotent (second check keeps the first note); list ≤ 200 newest first | BRIEF-108 P-1, P-2 |
| C-13 | Count | blind (no system numbers before submit); draft saved and reloaded; validation (เศษ ≥ size, non-number); D12 / D13; no "แก้ยอดนับ" after submit | BRIEF-096, BRIEF-108 P-6 … P-8 |
| C-14 | History | rows of D1–D15 newest first with type labels and signed amounts (U+2212 minus); type chips; item search; โหลดเพิ่ม | BRIEF-108 P-9 |
| C-15 | Permissions | Staff: `/pos/stock` list + เปิดของใหม่ yes; `/pos/stock/loss`, `/overrides`, `/count`, `/history` → "ไม่มีสิทธิ์"; API `inventory:manage` routes → 403 | design P4, BRIEF-102 P-5 |
| C-16 | Live updates | two browser sessions (the QA Redis on 56118, origin `http://localhost:3180`): a claim or a block on one updates the other's tiles without reload | BRIEF-090 events, G2 R11 |
| C-17 | Cross-check | after D16, before phase 2: on-hand equals the sum of history deltas — Gin +1,400 −300 −540 −160 −420 −150 +270 −50 = 50; Syrup 1,000 − 240 = 760 | design P1 ledger |

## 7. Run proof  *(runproof)*
The QA run **is** the run proof.
- **Handoff:** record the stack start commands, the health response, the DB name, and the exact Playwright / curl commands used (paths under `.field-kit/qa/`).
- **Report:** for every API-checked value, the raw response line.
- **Teardown:** stop the API and web servers by PID, then `docker rm -f bar-qa-118-pg bar-qa-118-redis` (this run's own containers only); record `docker ps --filter name=bar-qa-118` → empty.

## 8. Rules for the tester
- Never edit `app/**`, tests, specs, rules or briefs. If a case seems to need a code change to run, mark it BLOCKED and explain why. Data changes on the throwaway DB through the app or its API are fine (C-11 policy edit included).
- A FAIL needs a reproduction from a clean dataset (re-run D1 onward on a fresh DB, or the minimal steps) before it goes in *Findings*.
- Do not log defects yourself. *Findings* is the input; Cowork turns them into `DEFECT-###` files at audit.
- **Time box:** if the run passes 4 hours of work, stop. Report what ran and list the cases not reached as BLOCKED (time).
- **2-attempt rule:** if setup fails twice (stack, seed, login), stop and report.

## 9. Guard  *(not switched on — no protected file, no Pre-decided item)*

## 10. Dry Run — walk the build steps (before Ready)
Steps:
1. Start the stack on `bar_qa_118`.
2. Phase 1: D0–D16 + C-17.
3. Phase 2: side checks on Rum / โอลด์แฟชั่น.
4. Write the report and findings.
5. Handoff.

| Step | Walked (fresh subagent) | Closed |
|---|---|---|
| 1 | stack commands missing; `.env` gitignored; CORS exact origin | §6 commands; `localhost` rule; Rev 3: own containers and ports (*Isolation*) |
| 2 | D1–D16 and C-17 re-derived from code — all match (open loss row, 10 % default threshold, claim per ingredient, count settlement 450, L3 clear, loss ฿570); seed menus plain; staff has toggle + open | D1 threshold typed in containers (1 ขวด); API field values; D14 screen vs API fields; D0 visit; guest `/scan` token |
| 3 | side cases would move phase-1 numbers; C-05 endpoint, role, pending / accepted; C-07 late undo only through the API; C-10 exact receipt call; no demo role without toggle | phase 2 on Rum / โอลด์แฟชั่น; exact calls; C-11 policy edit on the throwaway DB |
| 4 | `.field-kit/qa/` not gitignored | `.field-kit/proof/qa/` |

Reviewed: subagent · general-purpose · BR gaps 15 closed · 2026-12-12

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field in session: "write a brief to let claude code act as QA to test stock module". |
| 2 | 2026-12-12 | Dry Run (fresh agent, 15 gaps) closed: stack commands; phase 1 / phase 2 split so side cases never move the scenario numbers; D1 threshold in containers; API vs screen values (D14); exact calls for C-05, C-07, C-10; C-11 no-toggle via a policy edit on the throwaway DB; scratch folder under `.field-kit/proof/qa/`; real brief paths. |
| 3 | 2026-12-12 | Field in session: renumbered 117 → 118 (collision with BRIEF-117 shift); isolation — own Postgres (`bar-qa-118-pg`, 55118) and Redis (`bar-qa-118-redis`, 56118) containers, API 3181, web 3180, isolation checks, AC 5. |
| 4 | 2026-12-12 | Ready — Field, in session ("ready"). |
