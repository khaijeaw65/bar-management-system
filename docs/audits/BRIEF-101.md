# Audit — BRIEF-101 Guest booking requests, public rate limits, daily phone purge (events slice E③)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 1 · **Audited S** `0202d26` · **Lock commit** `3f6d293` (re-cut under DR-052) |
| **Flags** | external integration · personal data · new pattern (owner-accepted oversize) → INT-1…5 · SEC-1…6 · TX-1…6 |
| **Recommendation** | PASS |

Read from the main checkout by ref (`main` @ `17e6864` is an ancestor of the branch). Implementer tool: Claude Code — not the auditing tool.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1–A12 | pass | handoff *AC check*: each AC → a named case in `reservation-requests.e2e-spec.ts` / `phone-purge.e2e-spec.ts` + unit specs; run proof against real Cloudflare test keys: 201 ×3, phone 429 (`Retry-After 86400`), IP 429 on the 6th POST (`599`), 403 `BOT_CHECK_FAILED` with the fail key, rows with `consent_at`, 30-day purge date, `created_by` NULL, scheduler key next run 04:00 +07 |
| T1 | pass | every §6 row asserts bodies / rows / headers / fake calls / scheduler shape; failure cases AC 3–9 |
| T2 | pass | lock `3f6d293` = first `test(BRIEF-101): acceptance (red)` in `git log main..0202d26` (test files only — DR-052 A moved the port file into `f3d4cbf` before it); red output is assertions except AC 10's prescribed dynamic-import miss (brief §6); `git diff 3f6d293 0202d26 -- app/backend/test` touches only `set-auth-env.ts` (not locked); `check-lock.sh` pass; no `.skip` / `.only` |
| P1 | pass | protected paths: the brief (seed `5998f1c`), `design.md` (*Slices* E③ + *Code map*), `docs/decisions/DR-052…` (`Approved-by: Field (decision)` in `fe1c7d2`, *Owner approvals* row); force-push + `--no-verify` recorded as Field's instruction in *Owner approvals* |
| P2 | pass | runtime ↔ `runproof` · contracts + env ↔ `guard` · no screens |
| P3 | pass | files outside §4 disclosed with reasons (writer / purge-service splits for NEST-71 and the transaction boundary, one-class-per-file helpers, BRIEF-100 spec stubs, DR-052) |
| F: INT-1 | pass | `fetch` + 3 s `AbortSignal.timeout`; every failure → `false` → 403 (verifier spec: false, duplicate, non-200, unreadable, timeout, network, empty secret) |
| F: INT-2 | n/a | no webhook |
| F: INT-3 | pass | raw Cloudflare body never returned; log `turnstile.failed reason=<error-code>` only (run proof 9) |
| F: INT-4 | pass | scheduler template `attempts 3`, fixed 60 s backoff, `removeOnComplete`, `removeOnFail {count:30}` (AC 11); limiter keys carry TTLs |
| F: INT-5 | pass | `ReservationRequestService.admitCaller` (limits + verify) runs before `ReservationRequestWriter.insert` (`@Transactional`) — a class boundary |
| F: SEC-1 | pass | `@Public` POST + GETs by design; staff list (AC 12) unchanged under `reservation:write` |
| F: SEC-2 · SEC-3 · SEC-4 | n/a | no ids, tokens or money in the body |
| F: SEC-5 | pass | logs carry id + scope only; phone stored as a hash key in Redis; fake test phones `08000000xx`; AC 10 asserts no digits in the purge log. See *Outside* 1 on the hash |
| F: SEC-6 | pass | no CORS change; `trust proxy 1` matches the single ALB hop (`docs/infra.md` note added) |
| F: TX-1 · TX-5 | pass | P-10 (single-use tokens, duplicate row accepted); limiter counter atomic in one MULTI |
| F: TX-2 | pass | writer: night locks → horizon → overlap → insert in one transaction (`reservation-request-writer.ts:27-49`) |
| F: TX-3 | n/a | no constraint caught |
| F: TX-4 | pass | no external call inside the writer transaction |
| F: TX-6 | pass | handoff *Callers affected* (repository port, `phonePurgeAt`, horizon helper, `trust proxy` for every route incl. guest-QR throttle); re-run e2e listed, full suite green |
| R1 | pass | NEST-02 (`ITurnstileVerifier`), NEST-11 (pre-handoff fix), NEST-13 (service never touches `Response`), NEST-50 (`save()` in the purge), NEST-55, NEST-71 (split). NEST-82 fixed vs exponential backoff: Pre-decided P-7 wins (disclosed) |
| D1 | pass | design *Slices* E③ + *Code map*; I-3 now enforced by the job + AC 10 |
| D2 | pass | gates with exits (two load flakes outside the diff, disclosed), lock story (DR-052), run proof, Builder's choices in bounds, questions, callers, deploy note (empty secret → every request 403) |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The phone bucket key is an unsalted SHA-256 of a ~10-digit number: anyone who can read Redis can brute-force it back to the phone in seconds. P-5 asked for a plain hash, so this follows the brief. An HMAC with a server secret (or a per-deploy salt) would close it. | `application/public-rate-limit.ts` | small follow-up: HMAC with a new env secret · or accept (Redis is private, keys live ≤ 24 h) |
| 2 | `risk` | Process: brief §6 told the builder to put the port file in the lock commit, which the workflow's lock rule (test files only) forbids → DR-052, a branch re-cut and a force-push. Planner error (Cowork). | brief §6 | `/lesson`: "lock commit = test files only; a port the spec imports lands in a commit before the lock" |
| 3 | `risk` | The branch was force-pushed with `--no-verify` (Field's instruction) because the pre-push hook times out under host load; CI was green on the tip. Same load class as BRIEF-089 / 093 / 100. | handoff *Gates* | accept · or add `--concurrency=1` to the pre-push hook (kit change) |
| 4 | `taste` | `Retry-After` is set in two places (guard and controller catch); one place in the exception filter would be tidier but is `common/`. | handoff Suggest 5 | accept |
| 5 | `risk` | Deploy: `TURNSTILE_SECRET_KEY` must be set on `api`, or every guest request is a 403 (fail closed by design). | `.env.example` | add to the deploy checklist / Terraform secret when the infra brief lands |
| 6 | `risk` | Cowork-owned: `events-reservations/design.md` *As-is* still says no events built (E①–E③ now built). | `design.md:15` | apply on a docs branch after merge |

## Next
▶️ **Next → Claude Code (host)** · model standard · effort low — audit PASS, package the report
```text
ship BRIEF-101
```
