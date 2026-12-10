# DR-047 — Drop gateway mode; slip verify is the anti-fraud answer

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork · 2026-12-11 |
| **Brief / Feature** | `docs/features/payments/` · BRIEF-026 (cancelled) · FRD §7 · supersedes DR-046 |
| **Category** | Flow/Architecture · Sensitive (money) |

## Context
FRD §7 named gateway webhook auto-confirm the headline payment feature, because bars eyeball fake slips. Since then, slip verification against the bank (EasySlip, BRIEF-025) is built: reference unique, receiver = venue PromptPay, amount ≥ bill. Omise (DR-046) needs a registered business for live use; the target is small, often unregistered counter bars that avoid per-sale fees (own PromptPay is already the default, DR-014 #6). Gateway mode is not built — `payment_mode = 'gateway'` returns `409 PAYMENT_MODE_UNAVAILABLE` (`app/backend/src/modules/payment/application/payment.service.ts:247`) and the POS shows it disabled ("เร็วๆ นี้").

## Options
### A — Drop gateway mode *(chosen)*
- Pros / Cons: two money briefs (create + webhook) saved for ML and remaining features; fits unregistered bars, no fee / no fully automatic confirm — staff still scan the slip (one tap, bank-checked).
### B — Build on Omise test mode for the demo only
- Pros / Cons: shows a webhook flow / two hard-flag briefs for a mode no target bar can turn on.

## Recommendation
A.

## If Approved — Locks
- FRD §7 and `payments/requirements.md`: own PromptPay + slip verify is the only transfer path; gateway = future work (when a venue is a registered business). R1 / R5 / I-1 reworded.
- BRIEF-026 cancelled (number not reused); BRIEF-085 not created.
- **Schema / code untouched:** `venue_payment_mode 'gateway'`, `payment.gateway_tx_id UNIQUE`, `confirmed_via 'webhook'` stay as already migrated, marked *reserved — future gateway*; the backend keeps refusing gateway mode; the POS radio stays disabled.
- CLAUDE.md / AGENTS.md *Payment* row → "PromptPay QR (amount-locked) + slip verify (EasySlip) — gateway reserved (DR-047)" and the `gateway_tx_id` DB rule marked reserved — protected, Field's OK on the exact diff.
- DR-046 → Superseded by DR-047.

---

## Decision — Field only
**Decision:** Approved: A
**Why:** Omise needs a real business; slip verify already covers fake slips
**Date:** 2026-12-11 (Field, in session — recorded by Cowork)
