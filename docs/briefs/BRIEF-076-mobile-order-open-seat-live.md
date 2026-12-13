# BRIEF-076 — Staff app: take order ③ — open a free seat, order from the table summary sheet (M6c)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (<tool>, executor agent — DR-030) · **Auditor** Cowork (fallback Codex) |
| **Decisions** | Field wrote the brief and first design · from Ready, Metee decides everything on this brief inside `app/mobile/**` / `app/frontend/**` — dependencies, design, scope / AC, brief edits, locked-e2e changes — with `Approved-by: Metee (session \| e2e-change \| decision)` and an *Owner approvals* row (DR-064) · Field keeps backend, contracts, schema, server-side auth / payment, architecture, FRD scope and the merge |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · design `docs/design/CD-14-handoff.md` rev 5 (J2, seat-sheet·1–3, §9) + `CD-08-handoff.md` R8 · Backlog: none — DR-009 "take order S1" |
| **Status** | Draft · **Revision** 4 |
| **Depends on** | **BRIEF-075 merged** (send, permissions gate) · **BRIEF-062 merged** (table summary sheet) — neither merged · BRIEF-011 merged ✅ (open / attach API) · **Unblocks** BRIEF-077 (AC 1 needs this brief's "สั่งออเดอร์") |
| **Sections on** | `e2e` `ui` `runproof` |
| **UI** | screens — CD-14 rev 5 (approved 2026-10-10, snapshot `docs/design/source/CD-14/`) + CD-08 R8 |
| **Run with** | build: standard / high (hard flag concurrency/tx) · audit: strongest / high (hard flag) |
| **Flags** | concurrency/tx (first-write-wins open / attach) — hard flags 1 |

## 1. Goal
A waiter can start a new table from the phone ("เปิดโต๊ะและสั่ง"), never joins someone else's table by accident (confirm dialog when the POS opened it a second earlier), and can start an order straight from the table summary sheet (CD-14 J2, CD-08 R8). Live menu updates and promo labels moved to BRIEF-095 (split, Field 2026-12-11).

## 2. Scope
### In
- **Free seat** (seat sheet, BRIEF-074) with `visits:open`: tile "เปิดโต๊ะและสั่ง" → `POST /visits { tableSeatId, via: 'app' }`; tile spinner "กำลังเปิด…", other seats disabled (J2·3).
  - `201 attached:false` → menu for the new visit + Toast "เปิดโต๊ะ {seat} แล้ว" / "เลือกเมนูเพื่อเริ่มสั่งได้เลย" (J2·4a).
  - `200 attached:true` → **confirm dialog first, never join silently** (CD-14 §9): "{seat} เพิ่งถูกเปิดไปแล้ว" · เปิดโดย `openedBy.displayName` · เวลา `openedAt` (HH:MM) · แขก `guestLabel` · body "ถ้าเป็นลูกค้ากลุ่มเดียวกัน…" · "สั่งเข้าโต๊ะเดิม (กลุ่ม{guestLabel})" (no "(กลุ่ม…)" when `guestLabel` is null) → menu + info Toast "สั่งเข้าโต๊ะ {seat} ของกลุ่ม…" / "ออเดอร์จะเข้าบิลเดียวกัน" · "เลือกโต๊ะอื่น" → back to the sheet, tables refetched (J2·4b–5b).
  - network → error Toast, stay on the sheet (retry is safe: attach creates nothing) · `403` → lock free tiles + Toast, refetch `/me/permissions`.
  - Without `visits:open` → BRIEF-074 behaviour (locked "ให้ POS เปิด" + seat-sheet·3 notice).
- **Table summary sheet** (BRIEF-062): primary "สั่งออเดอร์" → `order/{visitId}?seat={label}` (seat known, no seat sheet); hidden without `orders:create` (CD-08 R8, CD-14 R7). While a payment is pending and the staff has `payments:create`, CD-29 U1 makes it secondary under "สแกนสลิป" — BRIEF-077 owns that change; here it is always primary.

### Out (do NOT build here)
- Live menu refetch on `menu.availability_changed` / `menu.changed` / 60 s, socket-down notice, promo labels → **BRIEF-095**.
- Guest label entry when opening (POS / QR set it) · regenerate / show QR · close table (POS only, DR-009).
- Push notifications (BRIEF-065) · slip verify (BRIEF-077).
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
| Call | Permission | Body / returns |
|---|---|---|
| `POST /visits` | `visits:open` | `OpenVisitRequest { tableSeatId, via: 'app' }` → `201 / 200 OpenVisitResponse { visit, attached }`; `visit.openedBy` nullable |
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Free C3 tapped, server answers `201 attached:false` | exactly one `POST /visits` with `via:'app'`; menu "สั่งออเดอร์ — C3" + success Toast; other tiles disabled while pending |
| 2 | Server answers `200 attached:true` | dialog shows opener, HH:MM and guest label; menu **not** opened yet; "สั่งเข้าโต๊ะเดิม" → menu + info Toast; "เลือกโต๊ะอื่น" → sheet with C3 seated, no further request except `GET /tables` |
| 3 | `guestLabel` null / `openedBy` null | button reads "สั่งเข้าโต๊ะเดิม"; dialog leaves out the missing row (no "null", no empty label) |
| 4 | No `visits:open` · `POST` returns 403 | free tiles locked + notice · lock + Toast + permissions refetch |
| 5 | Table summary sheet for T3 with / without `orders:create` | "สั่งออเดอร์" opens the T3 menu directly / is hidden |
| 6 | Real device + gates | POS and phone open the same free seat within 1 s → one visit; the loser's phone shows the dialog (screen recording). Gates pass; mocks can return 201 / 200 |

## 4. Code map
| File | Owns |
|---|---|
| `src/lib/api/visits.ts` | new — `openVisit()` |
| `src/mocks/*` | edit — open-visit mock (201 / 200 / 403) |
| `src/components/order-entry/SeatSheet.tsx` | edit — free-tile flow |
| `src/components/order-entry/JoinDialog.tsx` | new |
| BRIEF-062 table summary sheet (file named at Step 0) | edit — "สั่งออเดอร์" |
| `src/app/order/[visitId].tsx` | edit — entry Toasts |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` | Flow 1, 6 · R1, R5, R6 | what this slice delivers |
| `docs/design/CD-14-handoff.md` rev 5 | J2 · seat-sheet·1–3 · §9 | open / join dialog |
| `docs/design/CD-08-handoff.md` | R8 | "สั่งออเดอร์" on the table summary sheet |
| `app/packages/contracts/src/schemas/visits.ts` | 54-74 · 85-105 | `Visit.openedBy`, `OpenVisitRequest/Response` |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint · pnpm --filter @bar/mobile typecheck · pnpm --filter @bar/mobile test · pnpm --filter @bar/mobile export:check
```
Acceptance set = §6 (074 §9 B2): written red at Step 0 and locked in `test(BRIEF-076): acceptance (red)`.

## 6. Acceptance test plan  *(e2e — component / unit acceptance set, 074 §9 B2)*
API module and `useMyPermissions` mocked; `GET /tables` fixture: C3 free, T3 seated.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | `visits:open` granted; `openVisit` mock → 201 `attached:false`, pending first | tap C3 "เปิดโต๊ะและสั่ง" | one call with `{ tableSeatId: C3, via: 'app' }`; C3 spinner "กำลังเปิด…", other tiles disabled · on 201: navigates to `order/{visit.id}?seat=C3`, Toast "เปิดโต๊ะ C3 แล้ว" | `src/__tests__/components/order-entry/SeatSheet-open.test.tsx` |
| 2 | mock → 200 `attached:true`, `openedBy.displayName 'POS-แคชเชียร์'`, `openedAt 21:02`, `guestLabel 'เอ'` | tap C3 · "สั่งเข้าโต๊ะเดิม (กลุ่มเอ)" · (again) "เลือกโต๊ะอื่น" | dialog shows the three rows, no navigation yet · navigates to the menu + info Toast · sheet stays, `GET /tables` refetched once, no second `openVisit` | `src/__tests__/components/order-entry/JoinDialog.test.tsx` |
| 3 | 200 `attached:true` with `guestLabel null` · `openedBy null` | dialog opens | button "สั่งเข้าโต๊ะเดิม" · opener row absent; no text "null" in the tree | `src/__tests__/components/order-entry/JoinDialog.test.tsx` |
| 4 | no `visits:open` · granted but mock → 403 | render sheet · tap C3 | "ให้ POS เปิด" locked + notice · tiles locked, Toast, permissions refetch called once | `src/__tests__/components/order-entry/SeatSheet-open.test.tsx` |
| 4 | mock rejects with a network error | tap C3 | error Toast; sheet stays; tile re-enabled | `src/__tests__/components/order-entry/SeatSheet-open.test.tsx` |
| 5 | summary sheet for T3 with / without `orders:create` | render · press "สั่งออเดอร์" | button shown and navigates to `order/{T3 visit}?seat=T3` / button absent | `src/__tests__/app/table-summary-order.test.tsx` (new file — 062's locked tests are not touched) |

## 7. Run proof
```text
POS and phone open the same free seat within 1 s → one visit; the loser's phone shows the dialog (screen recording). Gates pass; mocks can return 201 / 200
```
Needs two devices (POS browser + Android dev build). Screenshots dark + light (`mobile.md`), one result screenshot per screen AC, listed in the handoff's *AC check*.

## 8. UI
CD-14 rev 5 J2 + seat-sheet·1–3; HeroUI Native dialog / spinner / toast. Sheets reuse the sheet component BRIEF-074 lands with.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `none`
- **Pre-decided:**
  - **D1** Scope = open a free seat + "สั่งออเดอร์" from the summary sheet; live menu + promo labels split to BRIEF-095. Source: Field, in session, 2026-12-11 (Q-scope).
  - **D2** Acceptance set = §6, red at Step 0, locked. Source: Field, in session, 2026-12-09 (074 §9 B2).
  - Pending Field OK at Ready (Cowork Draft): no new package · attach needs the confirm dialog every time (CD-14 §9).

## 10. Dry Run — walk the build steps (before Ready)
**Walk after BRIEF-075 and BRIEF-062 merge** — step 2 edits 074's `SeatSheet`, step 3 edits 062's summary sheet; neither is on `main`. A **fresh agent with only this brief and the repo** walks §11 (workflow §3.2); BR-10 risk subagent for the concurrency/tx flag.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | | | |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |

**Builder's choice**
| Item | Bound |
|---|---|
| Mock 201 / 200 / 403 switch | inside `src/mocks/`, dev only |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:45-48` (Rev 1) | exist |
| B | Depends-on merged · no code-map overlap with briefs in flight | 075, 062 not merged · 062's summary-sheet file also edited by 077 → never in parallel with 077 | **open — Draft until merged** |
| C | Design snapshot approved; tokens/font match *(ui)* | CD-14 snapshot `docs/design/source/CD-14/` | re-check at walk |
| D | Run proof feasible *(runproof · ui)* | — | two devices for the open race (executor) |
| E | Every Read list section exists and names the exact rows | Rev 1 dry run rows | re-check at walk |

**Executor scan:** required (hard flag: concurrency/tx) — `scan BRIEF-076` before Ready

**Rev 1 planner check (2026-11-05, Cowork — old format, kept as evidence):**
| Check | Verified against repo | Result |
|---|---|---|
| Existing schema / entities | `contracts/src/schemas/visits.ts:54-74` (`VisitOpener`, `Visit.openedBy` nullable, `openedVia`) · `visits.ts:85-105` (`StaffOpenViaSchema` `pos`/`app`, `OpenVisitRequest`, `OpenVisitResponse`) | all exist |
| Wiring & protected files | `backend/src/modules/venue/infrastructure/http/visits.controller.ts:47-63` (`POST /visits`, `visits:open`, 200 on attach / 201 on create) · `IamCore.ts:79-92` (พนักงาน has `visits:open`) | app-side only; no protected file |
| Packages & peer versions | none needed | **no new package** |
| UI tokens & components | HeroUI Native `dialog`, `spinner`, `toast` present | none missing |
| Contract nullability vs DB | `visits.ts:69-70` `guestLabel`, `openedBy` nullable | AC 3 covers both |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0 | Confirm 075 + 062 merged; name 062's summary-sheet file · write §6 tests, run red, commit `test(BRIEF-076): acceptance (red)` | red + locked | — |
| 1 | `lib/api/visits.ts` `openVisit()` + mock (201 / 200 / 403) | unit green | 1–4 |
| 2 | Seat sheet free-tile flow + `JoinDialog` | component green | 1–4 |
| 3 | "สั่งออเดอร์" on the table summary sheet | component green | 5 |
| 4 | Run proof (two-device race) | all gates green | all |

## Open questions (Metee decides on this brief — DR-064; Field items: backend / contracts / schema / FRD scope)
- ~~**Q-lock — mobile acceptance tests.**~~ **Resolved 2026-12-09** by 074 §9 B2 (§9 D2).
- ~~**Q-scope — two flows.**~~ **Resolved 2026-12-11:** split — live menu + promo labels → BRIEF-095 (§9 D1).

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-11-05 | Initial Draft (Cowork) |
| 2 | 2026-11-15 | Reshaped to the field-kit 0.1.0 brief template (workflow Rev 24): Sections on / Flags replace Size / Audit depth; Read list, Code map, Run proof, Dry Run step-walk added (to do before Ready); Tasks folded into check D; local Sonar dropped (opt-in per brief). No scope or AC change. |
| 3 | 2026-11-15 | Linked to `features/staff-order-entry/` (Link row, Read list); feature-folder question resolved. |
| 4 | 2026-12-11 | Split (Field, Q-scope): live menu + promo labels (old AC 6–7) → BRIEF-095; no longer depends on 059 · `e2e` on with §6 acceptance plan (074 B2) · header aligned to 074 Rev 4 (UI, Run with) · old AC 8 → AC 6. Dry Run deferred until 075 + 062 merge. CD-29 U1 note on the summary-sheet button (077 owns the pending-payment layout). |
| 4 | 2026-12-12 | Decisions row: in-design deviations delegated to Metee (DR-057). No scope / AC change. |
| 4 | 2026-12-13 | Decisions row: Metee owns this brief from Ready (DR-064, replaces DR-057). No scope / AC change. |
