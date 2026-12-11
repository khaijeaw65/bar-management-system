# Audit — BRIEF-094 Stock open + loss: "เปิดของใหม่", what went missing, adjust and history (stock slice ④)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`) · **Date** 2026-12-11 — Cowork planned the brief and wrote the Rev 4 / Rev 5 edits and lessons L-002 / L-003; it did not build or fix code; implementer is Claude Code |
| **Brief revision** | 5 · **Audited S** `e1d263f` · **Lock commit** `244e688` |
| **Flags** | concurrency/tx + idempotency (hard) → TX-1 … TX-6 · owner-accepted oversize |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `stock-open.e2e-spec.ts` AC 1 · run proof OPEN 1 `previous: null` |
| A2 | pass | AC 2 · `loss-math.spec.ts` · run proof OPEN 2 `used 600 / missing 100 / 14.29 / overThreshold true`, history `loss -100.000` |
| A3 | pass | AC 3 (เนโกรนี recipe after P-15) · `loss-math.spec.ts` |
| A4 | pass | AC 4 · `loss-math.spec.ts` sold beyond |
| A5 | pass | AC 5 (comp + waste count, cancel 0) |
| A6 | pass | AC 6 (sequence, `Promise.all`, other item 409) · `container-open.service.ts` key lookup right after the item lock, before archived / size checks; `isClientKeyCollision` on `container_open_client_key_key` only |
| A7 | pass | AC 7 · `verifyOpenable` |
| A8 | pass | AC 8 (unmet 30 / unmet 100 / met; first open leaves open) · `stock-availability.sql.ts` `LEAST(COALESCE(claimed_qty, $3), $3)` |
| A9 | pass | AC 9 · `container-undo.service.ts` order: mark undone → reopen overrides → answer loss |
| A10 | pass | AC 10 (SQL time shift) · `SECONDS_SINCE_OPENED_SQL` uses `clock_timestamp()` after the locks; latest-active check |
| A11 | pass | AC 11a / 11b · `stock-events.publisher.spec.ts` (`stockChanged`) |
| A12 | pass | `stock-loss-adjust.e2e-spec.ts` AC 12 · run proof LOSS LIST (`unaccountedValue "100.00"`, flagged) |
| A13 | pass | AC 13 · run proof ITEM LOSS DETAIL (opener name, explanation) |
| A14 | pass | AC 14 · `loss-explanation.service.spec.ts` · `stock.test.ts` |
| A15 | pass | AC 15 (incl. Rev 4 `other` needs a note) · `stock-adjustment.service.ts` DB backstop on `reference_type 'manual'` + clientKey · run proof ADJUST |
| A16 | pass | AC 16 · `stock-history.query.spec.ts` (id cursor) · run proof HISTORY |
| A17 | pass | AC 17 · `venue-settings.service.spec.ts` · `menu.e2e-spec.ts` (P-14) |
| A18 | pass | AC 18 (no group → 403; Staff → 403 ×5) |
| T1 | pass | every §6 row asserts values / rows / bodies / socket payloads; failure cases present (AC 6, 7, 10, 14, 15, 16, 18) |
| T2 | pass | Lock `244e688` = first `test(BRIEF-094): acceptance (red)`; red on assertions (404 / 400 on new routes and field). Net `git diff 244e688 e1d263f` on the two locked files = the P-15 fixture swap only (`oldFashioned` → `negroni`, no assertion change), commit `1af5afb` with `Approved-by: Field (e2e-change)` + *Owner approvals* row. `menu.e2e-spec.ts` (locked earlier) gains one expected field in `f3ae691` with the same trailer (P-14). No `.skip` / `.only` / `xit`. |
| P1 | pass | Protected in `main...S`: `docs/api/openapi.json` (§9) · `menu.e2e-spec.ts` (P-14 trailer) · `docs/briefs/BRIEF-094-…md` — seed packaging + Rev 5 in `84155c8` with `Approved-by: Field (session)` · `docs/features/stock/design.md` *Slices* ④ status only (executor status row, §11 Step 6) |
| P2 | pass | runtime ↔ `runproof` · contracts / venue settings ↔ `guard` · no schema, no screens (frontend + mobile = fixture lines only) |
| P3 | pass | outside §4, each disclosed with a reason: `app/mobile/src/mocks/venue.ts` (BRIEF-059 ripple, mobile typecheck), new inventory domain / service files (Builder's choice bound), `docs/lessons.md` (planner rows) |
| F: TX-1 | pass | same open key → item lock + lookup (AC 6); key on another item → 409; adjust same key → Redis gate + DB backstop under the item lock (AC 15); explanation optional `Idempotency-Key` (AC 14); double undo → 200 same body (AC 10) |
| F: TX-2 | pass | interval bound exact: `container_open.opened_at` and every ledger `created_at` = `statement_timestamp()` of the INSERT taken after the item lock (`container-open.typeorm-repository.ts insert`, `stock-ledger.typeorm-repository.ts insertEntries`); sum bounded by the two opens' own `opened_at` in SQL; override resolve / reopen under the item lock; explanation sum under the open row lock |
| F: TX-3 | pass | `ContainerOpenKeyTakenError` (named constraint only) caught outside the `@Transactional` method, re-read, item check |
| F: TX-4 | pass | sink (`notifyStockChanged`) and logs after the transactional methods return in open, undo, adjust; publisher never throws |
| F: TX-5 | pass (Suggest #1) | replay answers before archived / size checks; adjust backstop; explanation key cancelled only when the write fails (`edbba25`). One edge open — Suggest #1 |
| F: TX-6 | pass | handoff *Callers affected*: ledger entry / `applyEntries`, sink object, `VenueSettingsSchema` — each with its tests; full e2e 54 / 393, frontend 79 / 371, mobile 19 / 92 |
| U1 · U2 | n/a | `UI: none` |
| R1 | pass | no type cheats / skips added in `app/**`; NEST-71 respected in the new services (≤ 5; undo split out for it); NEST-02/05 (Inventory → Iam only, no Venue import, P-13), NEST-11 (after `edbba25`), NEST-42 money strings, NEST-52 named constraint, NEST-55 |
| D1 | pass | `design.md` *Slices* ④ → `built — BRIEF-094`; I-1 untouched; L1–L3 enforced as P-2 / P-3 / P-11 |
| D2 | pass | gates with exits (flake disclosed with re-runs), isolated e2e DB / Redis, lock red output, owner approvals ×3, pre-handoff review, brief check gap + Rev 5 round, Builder's choices, run proof verbatim (on-hand arithmetic 1300 ✓), disclosures. *Work commit* + CI run appended uncommitted. |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | F: TX-5 | TX-5 · brief §9 P-1 (stored result) | Suggest | `app/backend/src/modules/inventory/application/container-open.service.ts` `storedResult` | Current: replaying an open whose measured predecessor was later undone (open K1, open K2, undo K2, undo K1 — all within 5 s — then replay K2) finds no active predecessor and throws → 500. → Updated: when the replayed open is itself undone, return its stored numbers with `size` from `findActiveBefore` **ignoring `undone_at`** (the container it actually measured), or answer 409 `UNDO_WINDOW_EXPIRED`; either way no 500. Disclosed by the builder (review Suggest #3). |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | Locked e2e helpers `onHand` return `?? ''` when no row (CORE-02 invented fallback, test-only; the next assertion fails either way). Changing it needs an e2e-change. | `stock-open.e2e-spec.ts`, `stock-loss-adjust.e2e-spec.ts` `onHand` | — |
| 2 | `risk` | e2e flakes seen once each (`envelope.e2e-spec.ts` probe route 404; `menu.e2e-spec.ts` sold-out variant) while other worktrees ran e2e — same shared-test-infra issue as BRIEF-089 / 090 audits #3. | handoff *Gates* | per-worktree test DB / Redis chore · or accept |
| 3 | `risk` | Accepted in §10: two different staff opening the same item seconds apart → near-whole-bottle false loss. Undo covers one person only. | brief §10 *Accepted* | keep accepted · or a min-interval guard in a later brief |

CI on S (run 48762841621): `lock` success, `checks` running at audit time — `pr-review` checks `ci` green on H.

## Next
▶️ **Next → kj (Claude Code)** · standard · low — PASS: commit this report unchanged with the handoff (H), push, open the PR.
```
ship BRIEF-094
```

## Re-audit — 2026-12-11 · `6ba54b2` · round 2 (merge after ship)
Auditor: Cowork (separate tool; assigned by brief header)
Scope: `main` moved during ship (BRIEF-091, PR #159). Only the merge commit `f8c3034` and the handoff commit `6ba54b2` after H `e3074d9` (`docs/rules/audit.md` §4); code that passed round 1 is not re-opened.

| Row | Result | Evidence |
|---|---|---|
| Merge resolution | pass | `git diff-tree -c f8c3034` → only the three conflicted files differ from both parents: `create-openapi-document.ts`, `errors.ts`, `docs/api/openapi.json`. Against the new `main` `f9e0348`, BRIEF-094's net change in the first two is exactly its own additions (4 controllers + 6 provider stubs; `UNDO_WINDOW_EXPIRED`); every BRIEF-091 line is kept. `openapi.json` regenerated from the export (`openapi:check` in CI). |
| Interaction with BRIEF-091 | pass | `main`'s change since the merge base touches no file under `inventory/`, `order/`, `venue/` or `contracts/…/stock.ts`; BRIEF-094 code is unchanged by the merge. |
| P1 (protected) | pass | `openapi.json` regenerated only (§9). `docs/schema.sql`, `docs/erd.html`, migrations, IAM e2e specs in the merge diff are BRIEF-091's own, already on `main`. |
| D2 | pass | handoff *Merge round* records the conflicts, the regeneration and the gates after the merge (contracts 204 · backend unit 477 · e2e 57 / 411 · frontend 79 / 371 · mobile typecheck), with the shared-`bar_test` re-runs disclosed. |

Findings: none new. Round 1 Suggest #1 and *Outside the checklist* #1–#3 stand as written.

CI on `6ba54b2`: `lock` success, `checks` running at re-audit time — `pr-review` checks `ci` green on the new H.

**Recommendation: PASS**

▶️ **Next → kj (Claude Code)** · standard · low — commit this report unchanged with the handoff as the new H, push; then `pr-review`.
```
ship BRIEF-094
```
