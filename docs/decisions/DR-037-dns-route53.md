# DR-037 — DNS and domain on Route 53 instead of Cloudflare for the AWS demo stack

| | |
|---|---|
| **Status** | Approved (B) |
| **Raised by** | Cowork (planning, BRIEF-079 triage) on Field's request · 2026-12-09 |
| **Brief / Feature** | BRIEF-079 (Terraform foundation), BRIEF-080 (edge + services) · `docs/infra.md` |
| **Category** | Flow/Architecture · Infra |

## Context
DR-033 and `docs/infra.md` lock DNS on **Cloudflare** ("DNS stays Cloudflare (Route 53 rejected)"), and DR-001 makes Terraform manage **AWS + Cloudflare**. In the BRIEF-079 triage (2026-12-09) Field said he is thinking of **Route 53** (AWS's own DNS service, which can also register the domain). No domain exists yet.

A domain is required either way: in `production` the session cookies are `secure` (`auth-cookies.ts:15`), so login only works over HTTPS, and ACM (AWS Certificate Manager, the free TLS certificate on the ALB) only issues a certificate for a domain whose DNS you control. The target is AWS live on 14 Dec (5 days).

Turnstile (Cloudflare's bot check, planned for ticketing) is a standalone widget — it does not need Cloudflare DNS — and is a separate future DR anyway (`ticketing/design.md:26`).

## Options

### Option A — Cloudflare DNS, as approved in DR-033 *[familiar baseline]*
- **Pros / Cons:** free DNS + free WAF (web application firewall) / DDoS shield in front of the ALB; matches today's docs / two Terraform providers (`aws` + `cloudflare`) and a Cloudflare API token to manage; the domain is bought at a registrar and its nameservers moved to Cloudflare (propagation can take hours); ACM validation records are written through the Cloudflare provider; the Cloudflare proxy adds its own timeouts and WebSocket settings to check.
- **Under the hood (guest opens the POS):**
  1. Browser → Cloudflare edge (`pos.<domain>`, proxied, TLS terminated at Cloudflare).
  2. Cloudflare → ALB over HTTPS (Full strict, ACM cert) → `web` / `api` target group by host rule.
  3. Terraform: `aws` creates the ALB + ACM cert; `cloudflare` writes the validation CNAMEs and the `pos.` / `api.` records.
  - **Transaction boundary:** none (DNS / edge only).
  - **Failure & cleanup:** nameservers not moved yet → ACM validation waits and `apply` times out; re-run after propagation. `destroy` removes records from both providers.

### Option B — Route 53 for domain + DNS *[new to Field]*
- **Pros / Cons:** one Terraform provider (`aws` only); ACM DNS validation and the ALB alias records are created in the same `apply`; buying the domain in Route 53 creates the hosted zone automatically (usually live in minutes to a few hours, no nameserver move); no proxy layer between browser and ALB / no free WAF (the ALB gets only AWS Shield Standard, the free basic DDoS layer); hosted zone ~$0.50 / month + domain (~$14 / year for `.com`); reverses a line in DR-033 and three docs.
- **Under the hood (guest opens the POS):**
  1. Browser → Route 53 resolves `pos.<domain>` (alias A record) → ALB IP.
  2. Browser → ALB HTTPS :443 (ACM cert) → host rule → `web` / `api` target group on :8080.
  3. Terraform: `data "aws_route53_zone"` (zone created by the purchase, kept outside `destroy`) → `aws_acm_certificate` + validation records + `aws_acm_certificate_validation` → alias records to the ALB.
  - **Transaction boundary:** none (DNS / edge only).
  - **Failure & cleanup:** domain registration still pending → zone not found, `plan` fails before creating anything; ACM validation stuck → `apply` times out and the half-made cert stays until the next `apply` / `destroy`. The hosted zone and domain are not in the demo stack, so `destroy` never deletes them.

## Recommendation
**Option B.** With 5 days to the demo, one provider and one `apply` that creates DNS, certificate and ALB together removes the slowest, least familiar step (nameserver move + second provider). The free WAF matters less for a few days of demo traffic than a working login does. Cost is ~$0.50 / month plus the domain. The domain purchase itself is a manual step for Field in the AWS console (payment).

## If Approved — Locks
- `CLAUDE.md` / `AGENTS.md` Stack → Infra (protected — Field OKs the exact diff): "Terraform for AWS + Cloudflare (`infra/terraform/`, DR-001) · DNS on Cloudflare" → "Terraform for AWS (`infra/terraform/`, DR-001) · domain + DNS on Route 53 (DR-037)".
- `docs/infra.md`: diagram (Cloudflare node → Route 53), *Routing*, *Inbound* flow, cost table row "DNS / edge" (Route 53 ~$0.50 / month, no WAF), rollout step 11 → Route 53 alias records + ACM validation.
- DR-033: DNS line superseded by DR-037; DR-001: Cloudflare part superseded (Terraform manages AWS only).
- The Route 53 hosted zone is created outside the demo stack (by the purchase) and read with a `data` source — `terraform destroy` never touches it.

---

## Decision — Field only
**Decision:** Approved: B (domain + DNS on Route 53; Terraform manages AWS only)
**Why:** One provider and one `apply` for DNS, ACM certificate and ALB within the 5-day window to 14 Dec. (Stated by Field in the BRIEF-079 planning session; recorded by Cowork.)
**Date:** 2026-12-09
