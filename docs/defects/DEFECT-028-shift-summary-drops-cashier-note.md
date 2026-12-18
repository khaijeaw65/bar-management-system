# DEFECT-028 — The owner's closed shift summary drops the cashier's note on a hand-confirmed "อื่นๆ" transfer

| | |
|---|---|
| **Status** | Logged |
| **Fixed by** | none |
| **Surface** | web back office — รายงาน › ประวัติกะ › closed summary (`/pos/reports/shifts/[id]`), hand-confirmed list · **Severity** Low (S3 — information missing on screen; data and totals correct) |
| **Found** | 2026-12-13 · BRIEF-144 QA pass (Claude Code) · audit · observation O-2 (Cowork) |
| **Should have been caught at** | DOC — `ui.md` PS2 names the list item shape without the cashier's `note` (the contract later added it), so BRIEF-133 AC 9 never asked for it and the Dry Run had nothing to check against |

## 1. Summary
When a cashier hand-confirms a PromptPay transfer with the reason "อื่นๆ", they must type a note — the only explanation of why the transfer was accepted. The POS close stepper (②) shows it: "เหตุผล: อื่นๆ · ลูกค้าส่งรูปโอนทางไลน์". The owner's locked summary shows only "เหตุผล: อื่นๆ", although the API returns the note. The owner is the person who reviews unchecked transfers, and is the one who cannot see why it was accepted.

Expected: the closed-summary row shows the note after the reason, like the POS row. Actual: the note is not shown.

## 2. Steps to reproduce
1. Open a shift; on a table, checkout พร้อมเพย์ → ยืนยันด้วยตนเอง → reason "อื่นๆ", note "ลูกค้าส่งรูปโอนทางไลน์" → ยืนยันว่าชำระแล้ว.
2. Close the shift with that transfer unticked.
3. Owner: รายงาน › ประวัติกะ → the shift → the hand-confirmed row reads "ยืนยันโดย … HH:mm · เหตุผล: อื่นๆ" with no note.
4. `GET /api/shifts/<id>` → `handConfirmed[]` item has `"note":"ลูกค้าส่งรูปโอนทางไลน์"`.

## 3. Evidence
QA-BRIEF-144 P16 and O-2: `.field-kit/proof/qa/shots/P16-summary-shift1-1280.png` and `P16-reviewed-1280.png` (T5 row "ยืนยันโดย Demo ผู้จัดการ 20:37 · เหตุผล: อื่นๆ"); the API answer with the note in `calls.log` (P13 `GET /shifts/<shift 1>`).

## 4. Root cause
`app/frontend/src/app/pos/reports/shifts/_components/LockedManualRow.tsx:7-10` — `confirmedLine` builds who · time · reason and never reads `row.note`. The POS row builds the same line and appends the note (`app/frontend/src/app/pos/shift/_components/ManualRow.tsx:13-17`). The contract carries it on both screens (`app/packages/contracts/src/schemas/shift.ts:56`, `HandConfirmedItemSchema.note`). `docs/features/shift-cash-close/ui.md` PS2 lists the item as `{ paymentId, tableLabel, amount, confirmedByName, confirmedAt, reason, checked }`, without `note`.

## 5. Fix options
- **A (recommended):** `LockedManualRow` appends ` · <note>` when `note` is not null, the same as `ManualRow` (the line already truncates with a `title` tooltip). Add `note` to `ui.md` PS2 and the closed·1 row. One component, one `ui.md` edit; one web e2e assertion on the summary row.
- **B:** move `confirmedLine` to a shared helper in `shift/_lib/shift-format.ts` used by both rows, so the two lines cannot drift again. Same behaviour as A, one more file touched.
- **C:** accept — the owner opens the payment elsewhere to read the note (no such screen exists today).
