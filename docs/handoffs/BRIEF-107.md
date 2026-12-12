# Handoff — BRIEF-107 The manager runs purchasing on the POS (slices ⑤ ⑥ ⑦) + MenuEditor CI flake chore

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5; brief named agy — Field ran `execute BRIEF-107` here) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-107-purchasing-web` (worktree `.worktrees/BRIEF-107`) |
| **Status** | Audit PASS — every gate green (e2e 169/169) · one open Field item outside this brief: the run proof stock numbers are off by a pre-existing `units_per_purchase` conflict (Blocker 2) |


## Blockers (Field)
1. ~~**e2e-change needed on 3 locked files**~~ — **resolved**: Field approved in session (2026-12-12), applied in `13fdbb9` with `Approved-by: Field (e2e-change)`. The 390 test had 2 `noHorizontalScroll` calls, not 3 as first written; the 1024 test keeps the whole-document check. After it: purchasing specs 61/61, full frontend e2e 169/169. The change as applied:
   - `app/frontend/e2e/purchasing-receive.spec.ts` `cashBuy()` — `getByRole("button", { name: "ซื้อหน้าร้าน" })` → `{ name: "ซื้อหน้าร้าน", exact: true }`. Why: P-11 names each cash-buy row's cancel icon "ยกเลิกใบรับ ซื้อหน้าร้าน {date}", which the substring match also hits (strict-mode violation). Unblocks AC 10 (fail case) + AC 11 ×5.
   - `app/frontend/e2e/purchasing-receipts.spec.ts` AC 15 390 test — replace the three whole-document `noHorizontalScroll` calls with a check that `main` does not scroll (`main.scrollWidth <= main.clientWidth`). Why: AC 15 asks "no horizontal scroll" at 1024 only; at 390 the shared POS top bar (clock + theme buttons, 609 px, outside this brief) overflows the document. Unblocks AC 15 390.
   - `app/frontend/e2e/stock-loss.spec.ts:90` and `:339` (BRIEF-106, locked) — expected tab lists gain the third tab: `["รายการสต็อก", "นับสต็อก / ของหาย", "จัดซื้อ"]` and `["รายการ", "นับ / ของหาย", "จัดซื้อ"]`. Why: P-1 shows จัดซื้อ to `purchasing:manage`, which the default mock owner holds.
   The `contentFits` check is a new helper in the same spec file, used only by the 390 test.
2. **`units_per_purchase` means two things** (Guard: data) — found by the run proof. The stock editor (BRIEF-099, `docs/schema.sql:358` "base units per purchase unit") saves "1 ลัง = 12 ขวด" as `8400.000`; purchasing X3 (`docs/features/purchasing/design.md:29`, BRIEF-098 receive) treats it as containers and multiplies by `container_size` again → 1 ลัง of Gin became 5,880,000 ml, average cost ฿0.0014. The server PO message reads "1 ลัง (8400 ขวด)" for the same reason. This brief's screens follow X3 (P-5 "=", P-8 effect line, P-5 prefill), so with real data they show the same wrong factor. Not fixed here (backend / stock editor, outside the brief) — needs a Field decision and a defect brief.

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 268 passed |
| Frontend lint | `pnpm --filter @bar/frontend lint` | 0 | clean |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Frontend unit | `pnpm --filter @bar/frontend test` | 0 | 97 files · 471 passed |
| Frontend e2e | `pnpm --filter @bar/frontend exec playwright test` (run.sh `e2e-final`, after `13fdbb9`) | 0 | 169 passed |
| Backend | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 126 files · 680 passed (no file changed) |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | clean (no file changed) |

e2e ran while other worktrees shared port 3100 one at a time (waited for the port before each run). No `--no-verify`.

## Acceptance lock
Lock commit `3557a0f` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48894870264 (failure, as expected) — local red: 61 failed / 0 passed, every one on an assertion (`element(s) not found` / `toBeVisible` / `toHaveText` / `toHaveURL` / `toHaveAttribute`; no action timeout, no import error):
```text
21) e2e/purchasing-orders.spec.ts:169:7 › AC 2 — suppliers list states › 500 → error and ลองอีกครั้ง reloads
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('tablist', { name: 'จัดซื้อ' })
    Error: element(s) not found
```
Already true before the build: none.

## Owner approvals
| Trailer | Commit | What | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `13fdbb9` | `purchasing-receive.spec.ts` `cashBuy()` exact match · `purchasing-receipts.spec.ts` 390 test checks `main` fits (`contentFits`) · `stock-loss.spec.ts:90`, `:339` tab lists gain "จัดซื้อ" (Blocker 1) | 2026-12-12 |

## Pre-handoff review
subagent · general-purpose (sonnet, a different tier from the builder's Opus) · 10 Must: 9 fixed in `fix(BRIEF-107): pre-handoff review …`, the 10th (CODE-2: AC 10 fail-case, AC 11 and 390 receive / cash-buy screenshots) closed by the green run after `13fdbb9` · 13 Suggest: 3 taken (sheet message passed in, closed-PO guard on `/receive`, Toast copy built once), 10 open (listed below) · 2026-12-12

Fixed Musts: FE-32 (`useSupplierForm`, `useReceiptForm` back to 3 `useState`) · CORE-01 (`as SupplierField` → key list; mock presign body parsed with `CreateImageUploadUrlSchema`) · CORE-02 (PO body built from the checked values, no `?? line.qty`; unknown / archived supplier → credit unknown, start unpaid with no date instead of `?? 0` → paid) · P-6 (แชร์… rendered only where `navigator.share` exists) · P-2 (mark paid also refreshes `["inventory"]`) · P-10 (a new pick clears the old photo, so a failed upload saves `photoKey: null`).
Open Suggests (Field's call): own `Picker` / `SideDrawer` / `SendSheet` instead of HeroUI Select / Modal (Builder's choices table) · forms hand-rolled, not react-hook-form (FE-27) · two components in some files (FE-03) · relative imports across route folders (FE-06) · `initialPageParam: undefined as string | undefined` (TanStack idiom) · overdue query key carries `today` · display-only `??` defaults in totals · focus trap on own overlays · mark-paid line keeps the board's "(ใบรับแก้ได้เฉพาะวันที่จ่าย)" (`Screen.dc.html:340`) · mock `?? ""` names.

## Brief check
pass · 2026-12-12 (execute §1b) — gaps found: 0 at the check, closed in session: 0. Gaps found later in the build (missed at the check): 2 — (a) P-1's third tab breaks BRIEF-106's locked `stock-loss.spec.ts` tab lists (Blocker 1); (b) §6 row 12 "page size 3" cannot exercise the เลยกำหนด cursor with 2 unpaid seed receipts — the spec uses page size 1 for that case (still the same control). Gate baseline on `main`: green (`8d60034`, run 48890518115).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component / hook split | as the §10 expected shape, under `app/pos/stock/purchasing/` (`_components/`, `_hooks/`, `_lib/` + route folders) | FE-30…33; shared receive / cash-buy form in `_components/receipt/` |
| Sub-tab control | HeroUI `Tabs` (secondary), `router.push` on select | same as `LossSubTabs` / `StockTabs` |
| Spec file split | the three files in §4 | as §6 |
| Pickers (ผู้ขาย, เพิ่มรายการ, ร้าน, line รายการ) | own `Picker` = HeroUI `Button` + `Popover` + `ListBox` | HeroUI `Select` names its trigger value-first ("เจริญผล ลิคเคอร์ ผู้ขาย"), so a screen reader hears the value before its field; the trigger reads "label · value" |
| PO status chip / receipt chip | PO chip in the URL (`?status=`), receipt chip in component state | receipts already carry `?new=` |
| Drawer / send sheet | own overlays (`SideDrawer`, `SendSheet`) on the `LossDrawer` pattern | the sheet must be a 560 px dialog ≥ md and a full-width bottom sheet at 390 (P-13) |

## Questions the brief did not answer
- PO / receipt date control for the due date (P-8 names none): HeroUI `DateField` (en-GB, as P-11's mark-paid). Its `DateField.Group` is marked `role="presentation"` — HeroUI otherwise gives the wrapper and the input the same labelled `group` role.
- Effect box after a receive: P-8 lists the payment line for cash buy only; receive shows item lines + the PO close line.
- New PO number in the mocks: next after the seed (PO-0014).

## Read beyond the Read list
- `docs/features/purchasing/design.md:29` (X3) and `docs/schema.sql:358` — to explain the run-proof numbers (Blocker 2).
- `node_modules/react-aria` `useSelect` and HeroUI `popover` / `date-input-group` — to see why the anchored picker names and the date `group` locators failed.
- `app/backend/src/modules/purchasing/application/receipt-canceller.service.ts:88`, `supplier.service.ts:75`, `purchase-order.service.ts:175` — the exact API messages for the mocks (P-14).

## Run proof
Stack: shared `infra` Postgres + Redis; DB `bar_proof_107` created → `migration:run` → `seed:venue` → `seed:menu` → API on **3111** (`PORT=3111 FRONTEND_URL=http://localhost:3110 PGDATABASE=bar_proof_107 DEMO_LOGIN_ENABLED=true`), web on **3110** (`NEXT_PUBLIC_API_URL=http://localhost:3111/api`) — not 3010 / 3011, which BRIEF-108's session was using; `/api/health` 200. Steps 1–6 driven by a throwaway Playwright script (deleted), demo owner. Only my two servers were stopped (by id); DB dropped.

Server PO message (step 3): `สวัสดีครับ / The Loft Bar ขอสั่งของครับ (PO-0001 · 12 ธ.ค.) / • Gin — 1 ลัง (8400 ขวด) / ขอบคุณครับ — Demo เจ้าของ`.

| After | `quantityOnHand` | `averageCost` | receipt `{paid, cancelledAt, total}` | PO `{poNo, status}` | Expected (§7) |
|---|---|---|---|---|---|
| step 5 | `5880000.000` | `0.0014` | `{true, null, "8400.00"}` | `{PO-0001, received}` | `8400.000` · `1.0000` · paid · `8400.00` · received |
| step 6 | `0.000` | `0.0014` | `{true, "2026-12-11T23:35:39.657Z", "8400.00"}` | `{PO-0001, sent}` | `0.000` · average kept · cancelled · sent |

Flows (send, copy, receive, mark paid, cancel, PO reopen) behave as specified; the stock quantity and cost are wrong by ×700 = Blocker 2 (Gin `unitsPerPurchase` was saved as `"8400.000"`). Live screenshots: `.field-kit/proof/RP-send-sheet-live.png` (send sheet with the server message), `.field-kit/proof/RP-receive-live.png` (receive defaults, ยังไม่จ่าย), `.field-kit/proof/RP-step4-receipts-live.png` (step 4 result: receipts row ค้างจ่าย, highlighted), `.field-kit/proof/RP-step5-paid-live.png` (row จ่ายแล้ว), `.field-kit/proof/RP-step6-cancelled-live.png` (row ยกเลิก + Toast).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | orders spec AC 1 ×3 green | `.field-kit/proof/AC1-purchasing-denied.png` — staff gets ไม่มีสิทธิ์ (tabs: `.field-kit/proof/AC4-po-list.png`) |
| 2 | ✅ | orders spec AC 2 ×4 green | `.field-kit/proof/AC2-suppliers-list.png` — four rows per P-3 |
| 3 | ✅ | orders spec AC 3 ×6 green | `.field-kit/proof/AC3-supplier-drawer.png` — เพิ่มผู้ขาย drawer, เครดิต 30 |
| 4 | ✅ | orders spec AC 4 ×6 green | `.field-kit/proof/AC4-po-list.png` — rows, chips with counts |
| 5 | ✅ | orders spec AC 5 ×4 green | `.field-kit/proof/AC5-po-editor.png` — prefilled lines; `.field-kit/proof/AC5-po-invalid.png` — มากกว่า 0 + Alert |
| 6 | ✅ | orders spec AC 6 ×5 green (PATCH body, both cancels, read-only PO-0010 / PO-0009) | `.field-kit/proof/AC15-po-editor-1024.png` — editor of a sent PO (no read-only screenshot — the spec takes none) |
| 7 | ✅ | orders spec AC 7 ×4 green | `.field-kit/proof/AC7-send-sheet.png` — sheet; `.field-kit/proof/AC7-sent-toast.png` — Toast + เลิกทำ |
| 8 | ✅ | receive spec AC 8 green | `.field-kit/proof/AC8-receive-default.png`, `.field-kit/proof/AC8-receive-shortfall.png` (+฿120.00, ขาด 2 ลัง), `.field-kit/proof/AC8-receipts-after-receive.png` |
| 9 | ✅ | receive spec AC 9 ×7 green | `.field-kit/proof/AC9-receive-invalid.png` — ใส่ราคา + Alert; `.field-kit/proof/AC9-receive-saving.png` — กำลังบันทึก… |
| 10 | ✅ | receive spec AC 10 ×2 green (upload + fail case) | `.field-kit/proof/AC10-cash-photo-error.png` — อัปโหลดรูปไม่สำเร็จ · บันทึกได้โดยไม่มีรูป; `.field-kit/proof/RP-receive-live.png` — photo control (live) |
| 11 | ✅ | receive spec AC 11 ×5 green; form logic unit-tested (`receipt-form.test.ts`) | `.field-kit/proof/AC11-cash-empty.png`, `.field-kit/proof/AC11-cash-filled.png` — stock + expense lines, รวม ฿480.00, จ่ายแล้ว · เงินสด; `.field-kit/proof/AC11-cash-invalid.png` |
| 12 | ✅ | receipts spec AC 12 ×7 green | `.field-kit/proof/AC12-receipts-all.png`, `.field-kit/proof/AC12-receipts-unpaid.png`, `.field-kit/proof/AC12-receipts-empty.png` |
| 13 | ✅ | receipts spec AC 13 ×3 green | `.field-kit/proof/AC13-mark-paid.png` — dialog, วันที่จ่าย |
| 14 | ✅ | receipts spec AC 14 ×2 green | `.field-kit/proof/AC14-cancel-confirm.png`, `.field-kit/proof/AC14-cancelled-row.png`, `.field-kit/proof/AC14-cancel-blocked.png` |
| 15 | ✅ | receipts spec AC 15 1024 + 390 green (390: content fits `main`; the shared top bar overflows the phone width, outside this brief) | `.field-kit/proof/AC15-po-list-1024.png`, `.field-kit/proof/AC15-po-editor-1024.png`, `.field-kit/proof/AC15-receipts-1024.png`, `.field-kit/proof/AC15-suppliers-1024.png`, `.field-kit/proof/AC15-receive-1024.png`, `.field-kit/proof/AC15-send-sheet-390.png`, `.field-kit/proof/AC15-receive-390.png`, `.field-kit/proof/AC15-cash-buy-390.png` |
| 16 | ✅ | §12 below | n/a (no screen) |
| 17 | ✅ | unit 471/471, e2e 169/169 (after `13fdbb9`) | n/a (no screen) |

### §12 chore (AC 16)
`pnpm --filter @bar/frontend exec vitest run MenuEditor --reporter=verbose`, 10 tests, all `userEvent.setup({ delay: null })` (10 calls, no other change), commit `9d343c0`.
| Run | Exit | Slowest test ("creates an item…") | `tests` time |
|---|---|---|---|
| before | 0 | 1069 ms | 4.05 s |
| after 1 | 0 | 1075 ms | 3.15 s |
| after 2 | 0 | 942 ms | 2.98 s |
| after 3 | 0 | 902 ms | 3.32 s |
| after 4 | 0 | 917 ms | 2.94 s |
Whole package after: `pnpm --filter @bar/frontend test` 90 files / 436 passed (at that commit), lint 0, typecheck 0.

## Disclosures
- **Spec vs reality gaps:** Blocker 2 (`units_per_purchase`). P-5 / P-8 copy and maths follow X3 as written.
- **Compromises:** none in the build. Note for the auditor: the live "+12 ขวด" effect line and the P-5 price prefill follow X3 (containers) as the brief says; they are not proof of the stock unit meaning (Blocker 2). The run-proof stack used ports 3110 / 3111 instead of BRIEF-099 §7's 3010 / 3011 (another session held them); socket rewrites still point at 3011 (purchasing uses no socket).
- **Callers affected:** `usePhotoUpload` takes the presign function first (P-10) — its one caller `MenuEditor.tsx` passes `createImageUploadUrl`; menu tests green. `StockTabs` reads permissions — its callers (stock list, loss screens) unchanged.
- **Files outside the code map** (brief §4 / §9): `app/frontend/src/test/setup.ts` — calls `resetPurchasing()` next to `resetInventory()` (P-14 "called wherever resetInventory is").
- **Out-of-scope defects found:** Blocker 2 (stock editor vs purchasing receive conversion; server PO message "(8400 ขวด)"). Not logged as a DEFECT file — planning work; recommended `/new-defect` in a planning session.
- **Living docs updated / env keys / migrations to run:** `docs/features/purchasing/design.md` *Slices* ⑤ ⑥ ⑦ → "status: built — BRIEF-107". No env keys, no migrations.

Work commit: `b030a27` · CI green: https://github.com/khaijeaw65/bar-management-system/actions/runs/48931263005
