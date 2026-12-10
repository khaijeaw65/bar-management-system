# DR-046 — Payment gateway: Omise (Opn Payments) instead of GB Prime Pay

| | |
|---|---|
| **Status** | Superseded by DR-047 (gateway mode dropped, 2026-12-11) |
| **Raised by** | Cowork · 2026-12-11 (BRIEF-026 triage) |
| **Brief / Feature** | BRIEF-026 (gateway QR) · webhook brief · `docs/features/payments/` |
| **Category** | Flow/Architecture · Sensitive (money) |

## Context
The locked stack (CLAUDE.md / AGENTS.md *Payment*) and DR-014 #6 name **GB Prime Pay** as the first gateway, Omise as a later adapter. Nothing gateway-specific is built yet: `payment_mode = 'gateway'` is rejected with `409 PAYMENT_MODE_UNAVAILABLE` (`app/backend/src/modules/payment/application/payment.service.ts:247`); the schema is ready (`payment.gateway_tx_id UNIQUE`, `confirmed_via 'webhook'`). Field chose Omise as simpler to use (2026-12-11).

Omise facts (docs.omise.co, checked 2026-12-11):
- One server call: `POST /charges` with `amount` (satang), `currency=THB`, `source[type]=promptpay`, optional `expires_at` (≤ 24 h), secret key. Response `source.scannable_code` has `image.download_uri` (SVG) and `raw_data` (null in the doc examples).
- Webhook `charge.complete`; signed with HMAC-SHA256 (`Omise-Signature`, `Omise-Signature-Timestamp`) when a webhook secret is set; Omise recommends re-fetching `GET /charges/:id` to confirm status.
- Test mode: mark a charge Successful / Failed from the dashboard.

## Options
### A — Omise *(chosen)*
- Plain HTTPS with Node `fetch` (same as the EasySlip adapter, `infrastructure/easyslip/easyslip-slip-verifier.ts:37`) — **no new package**.
- Pros / Cons: clear docs, dashboard test actions, signed webhooks / per-transaction fee to verify on Omise's pricing page before a real-bar pilot; own-PromptPay stays the default mode for low cost.
### B — GB Prime Pay (as locked)
- Pros / Cons: already named in the locked stack / harder to use, per Field.

## Recommendation
A (Field's choice).

## If Approved — Locks
- CLAUDE.md / AGENTS.md *Payment* row → "PromptPay QR + Omise (Opn) webhook (DR-046)" — protected, Field's OK on the exact diff.
- DR-014 #6 gateway order: Omise first; GB Prime Pay not planned.
- QR shown to the guest: prefer `scannable_code.raw_data` (EMV payload) → existing `payment.qr_payload`, rendered on the client (DR-018). If `raw_data` is null in test mode, the brief stops and raises a DR (image URL needs a contract / column decision) — never store a URL in `qr_payload` silently.
- Webhook trust: verify `Omise-Signature` over `timestamp + "." + raw body`, then `GET /charges/:id` before settling; `gateway_tx_id` = Omise charge id, checked first (CLAUDE.md DB rules).
- Credentials: never logged; where they live (env / Secrets Manager vs per-venue DB) is decided in BRIEF-026 triage.

---

## Decision — Field only
**Decision:** Approved: A
**Why:** easier to use
**Date:** 2026-12-11 (Field, in session — recorded by Cowork)
