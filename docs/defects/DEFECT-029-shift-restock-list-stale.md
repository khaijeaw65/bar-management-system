# DEFECT-029 — The shift close ③ low-stock list is read once per page load, so items that went low later are missing until a reload or a focus change

| | |
|---|---|
| **Status** | Logged |
| **Fixed by** | none |
| **Surface** | web POS — `/pos/shift` close stepper ③ ของใกล้หมด (and the ④ "ของใกล้หมด n รายการยังไม่ได้ส่ง" line built from it) · **Severity** Low (an item can be left off the restock checklist; it still reaches ต้องสั่ง through `GET /purchasing/reorder` once at its warning level) |
| **Found** | 2026-12-13 · BRIEF-144 QA pass (Claude Code) · audit · observation O-1 (Cowork) |
| **Should have been caught at** | DOC — `ui.md` and BRIEF-130 / 128 say what ③ lists, but not when the list is read; nothing in the Dry Run asked how long a page stays open during a shift |

## 1. Summary
A manager may open `/pos/shift` early in the night and keep it open until close. ③ shows the stock items at or below their warning level (category ≠ C). The list is fetched when the stepper mounts and refetched only when the browser window regains focus. Items that drop to their warning level during the night (sales, loss, a count) do not appear in ③ on a page that stays in front.

Expected: when the manager reaches ③ (and ④'s summary line), the list reflects stock now. Actual: it reflects stock at page load or at the last focus change.

## 2. Steps to reproduce
1. Manager: open `/pos/shift` with a shift open; leave the page in front.
2. In another browser (owner): สต็อก → add an item with no opening stock and a warning level (status หมด).
3. Back on the manager's page, without switching windows or reloading: go to ③ → "ไม่มีของถึงเกณฑ์เตือน" (the new item is missing).
4. Reload → the item appears.

## 3. Evidence
QA-BRIEF-144 P10 and O-1: ③ first read "ไม่มีของถึงเกณฑ์เตือน" after Gin and Tonic were created in the owner's context; after a reload, `P10-step3-1280.png` shows both. The run's headless page received no focus events, which is the case on a POS screen that stays in front.

## 4. Root cause
`app/frontend/src/app/pos/shift/_hooks/useRestock.ts:39` — `useQuery({ queryKey: ["inventory", "items"], queryFn: getInventoryItems, retry: false })`, called once from `CloseStepper.tsx:36`, so it mounts with the stepper, not with step ③. The app's `QueryClient` uses the defaults (`app/frontend/src/app/providers.tsx:29`): a refetch happens only on remount, window focus or reconnect. Stock writes on this device invalidate the key (e.g. `stock/_hooks/useStockSave.ts:44`), but writes from other devices or from sales send no event that touches it.

## 5. Fix options
- **A (recommended):** refetch the stock list when the manager opens ③ and when ④ is shown (`refetch()` on step change, or move the query into the ③ / ④ panels with `refetchOnMount: "always"`). Small, inside `shift/`; keeps the page-local ticks and sent ids (P-9).
- **B:** A plus `refetchInterval: 60_000` while ③ is the active step.
- **C:** accept — the manager reloads or switches windows; items at their warning level still reach ต้องสั่ง through the reorder list.
