# DEFECT-022 — PO message greets "สวัสดีครับ คุณคุณเอ็ม" when the contact name already starts with "คุณ"

| | |
|---|---|
| **Status** | Logged |
| **Fixed by** | none |
| **Surface** | backend purchasing — `POST /purchasing/orders/:id/send` message · **Severity** Low (S3 — copy the supplier sees) |
| **Found** | 2026-12-12 · BRIEF-127 QA pass (Claude Code) · audit · finding F-1 |
| **Should have been caught at** | DOC-1 — BRIEF-091's pre-decided line 1 `สวัสดีครับ คุณ{contactName}` was not compared with the board, whose drawer stores the contact as "คุณเอ็ม" (`Screen.dc.html:379`) and whose message reads "สวัสดีครับ คุณเอ็ม" (`:470`) |

## 1. Summary
Expected "สวัสดีครับ คุณเอ็ม"; actual "สวัสดีครับ คุณคุณเอ็ม" whenever the owner types the honorific into ผู้ติดต่อ, as the board itself does.

## 2. Steps to reproduce
1. `POST /purchasing/suppliers {"name":"เจริญผล ลิคเคอร์","contactName":"คุณเอ็ม", …}`.
2. Create a PO for that supplier and `POST /purchasing/orders/:id/send`.

## 3. Evidence
QA-BRIEF-127 F-1: `"message":"สวัสดีครับ คุณคุณเอ็ม\nThe Loft Bar ขอสั่งของครับ (PO-0001 · 12 ธ.ค.)…"` (`.field-kit/proof/qa/p7-message.txt`, repro on `bar_qa_127_repro`).

## 4. Root cause
`app/backend/src/modules/purchasing/application/po-message.ts` `buildPoMessage`: `` `สวัสดีครับ คุณ${input.contactName}` `` — exactly BRIEF-091 §9 line 1 (`BRIEF-091-purchasing-suppliers-po.md:224`). Spec conflict with the board's sample data.

## 5. Fix options
- **A (recommended):** add "คุณ" only when the trimmed name does not already start with "คุณ". One line + unit cases; no data change; both ways of typing read right.
- **B:** never add "คุณ" — the owner types what they want. Breaks every existing contact typed without the honorific.
- **C:** keep the code; change the drawer placeholder to "ชื่อ (ไม่ต้องใส่ คุณ)". Relies on users reading it.
