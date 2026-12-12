# Audit — BRIEF-112 The owner edits the public venue page on the POS: profile, hours, cover, gallery with reorder, booking settings (events W1b + DR-055)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-12 — builder was Claude Code (handoff *Implementer*); Cowork wrote the brief (planning) and did not build, fix or pair |
| **Brief revision** | 2 · **Audited S** `25479cc` · **Lock commit** `a553c87` |
| **Flags** | concurrency/tx (TX-1…TX-6) · owner-accepted oversize (backend + web) |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `venue-gallery-order.e2e-spec.ts` "AC 1, 6": PUT [C, A, B] → `[id, sortOrder]` [[c,0],[a,1],[b,2]], `staffOrder()` and `publicOrder()` both [c, a, b]; run proof curl (`.field-kit/proof/runproof-api.txt`) |
| A2 | pass | e2e "AC 2": 5 set mismatches (missing, unknown, duplicate, removed, removed-in-place) → 400 `VALIDATION_ERROR` + exact message; 4 bad shapes → 400; 9 ids → "ใส่รูปได้ไม่เกิน 8 รูป"; order unchanged after all; unit "refuses %s before any write" asserts calls `['lock','listPhotos']` only |
| A3 | pass | e2e "AC 3": `{ ids: [] }` → 200 `[]` |
| A4 | pass | e2e "AC 4": Staff → `[403, 'FORBIDDEN']`, no session → 401; route `@RequirePermissions('event:manage')` (`venue-profile.controller.ts`, `@Put('photos/order')`) |
| A5 | pass | e2e "AC 5": `Promise.all([PUT, POST])` → POST 201, PUT ∈ {200, 400}, distinct `sortOrder`, order matches the PUT status (invariant form per brief §6); 3/3 repeat runs (handoff gates) |
| A5b | pass | e2e "AC 5b": PUT ‖ DELETE B → DELETE 200, PUT ∈ {200, 400}, B absent from `GET /venue-profile` and from `venue_photo WHERE deleted_at IS NULL` |
| A6 | pass | e2e "AC 1, 6": D added after the reorder lands last ([c, a, b, d]) |
| A7 | pass | `venue-page.spec.ts` "AC 7" ×2 (tab index = ร้าน + 1, heading; staff → "บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้", no form); `pos-routes.ts` rule before the general settings rule; `SettingsNav.tsx` tab after ร้าน |
| A8 | pass | "AC 8" ×3: form filled + 6 tiles + "6 / 8" · `[aria-busy='true']` skeleton · alert "โหลดข้อมูลไม่สำเร็จ" + ลองอีกครั้ง reloads |
| A9 | pass | "AC 9": one `PUT /venue-profile`, body `toEqual` the full P-3 body; Toast "บันทึกแล้ว"; live run: values kept after reload (`live-AC9-saved-after-reload.jpg`) |
| A10 | pass | "AC 10": Alert "ยังบันทึกไม่ได้ — แก้ 7 จุด", each contract message visible, zero PUTs; P-10 count in `venue-draft.ts` `validate()` (top-level fields, hours as one) |
| A11 | pass | "AC 11" ×3: tmp key in PUT + one presign · inline "อัปโหลดรูปไม่สำเร็จ" and the PUT still sent · `coverPhotoKey: null` |
| A12 | pass | "AC 12" ×4: two POSTs with distinct `Idempotency-Key`, 8 / 8, add tile gone, no profile PUT · 409 → Toast "ใส่รูปได้ไม่เกิน 8 รูป" + 6 tiles · confirm "ลบรูปนี้?" → one DELETE of photo 2 · upload fail → Toast, no POST |
| A13 | pass | "AC 13": arrows → tile order polled + one PUT per move with every id; drag handle present; 400 → Toast "ลำดับรูปเปลี่ยนจากที่อื่น — โหลดใหม่แล้ว" + server order back; drag proven live (`live-AC13-gallery-after-drag-reload.jpg`, API order in handoff) |
| A14 | pass | "AC 14": unsaved tagline kept after add + reorder, zero `PUT /venue-profile`; form state is local (`useVenueProfileForm.ts` `useState(() => draftOf(profile))`, gallery only writes `photos` in the query, `useGallery.ts`) |
| A15 | pass (note) | "AC 15": 1024 no overflow; 390 `main` fits, gallery 2 per row. The page-level check at 390 was narrowed to `main` by the Field-approved e2e change (`1ff5d93`) because the shared `PosTopBar` overflows (pre-existing, not in this brief's files) — see *Outside* #1 |
| T1 | pass | every §6 row has a test asserting the outcome (bodies, orders, DB rows, visible copy), failure cases present (AC 2, 4, 5b, 8, 10, 11, 12, 13) |
| T2 | pass | lock `a553c87` = first `test(BRIEF-112): acceptance (red)` in `git log main..S`; red output = assertions (404 / NOT_FOUND / missing control), handoff *Acceptance lock*; net `git diff a553c87 S` on locked files = `1ff5d93` only (nav wait, alert filter, label click, 390 `main`, `exact: true`), each in *Owner approvals* with `Approved-by: Field (e2e-change)`; none removes an outcome assertion; no `.skip` / `.only` / `xit` (grep empty) |
| P1 | pass | protected paths in diff: `docs/features/events-reservations/design.md` (§9 unlock, Step 8 lines only — diff touches P2 *Events*, Code map `venue-profile.service.ts`, *Slices* W1) · `docs/briefs/BRIEF-112…`, `docs/decisions/DR-055…` (seed `ad800d8`, `Approved-by: Field (decision)`, lesson L-005) · locked e2e `venue-page.spec.ts`, `settings-staff.spec.ts` (`1ff5d93`, `Approved-by: Field (e2e-change)`, *Owner approvals* row) |
| P2 | pass | runtime backend + web ↔ `runproof` · contract + new endpoint ↔ `guard` (DR-055) · screen files ↔ `ui` screens; no schema / migration (none in diff) |
| P3 | pass | every file is in §4 Code map, a test path, §9 unlock or brief docs, except `app/frontend/e2e/settings-staff.spec.ts` — listed under handoff *Files outside the code map* with reason; cross-feature imports (`movedIds`, `usePhotoUpload`) disclosed |
| F: TX-1 | pass | two reorders / reorder + add / reorder + remove all take `profileRepository.lock()` (`SELECT … FOR UPDATE`) first: `venue-profile.service.ts` `saveOrder`, `insertPhoto`, `removePhoto` (P-9) |
| F: TX-2 | pass | set check and write inside one `@Transactional() saveOrder` after the lock (`venue-profile.service.ts` `saveOrder` → `verifySameGallery` → `profileRepository.saveOrder`); repo loads `In(ids), deletedAt IsNull` and `save()`s only `sortOrder` (`venue-profile.typeorm-repository.ts` `saveOrder` / `withSortOrder`); remove-race e2e AC 5b |
| F: TX-3 | n/a | no constraint error is caught in the new code |
| F: TX-4 | pass | URL signing after commit: public `reorderPhotos` (no tx) → `saveOrder` (tx) → `listPhotos` + `presentPhotos` outside; unit asserts call order `['lock','listPhotos','saveOrder','listPhotos']` |
| F: TX-5 | pass | PUT is idempotent by content (same ids → same order, nothing created); no key gate, per P-2 |
| F: TX-6 | pass | `removePhoto` moved under the profile lock → handoff *Callers affected*: `events-cms.e2e-spec.ts` re-run green in the full backend e2e (78 files / 584 passed) |
| U1 | pass | `ui.md` *ตั้งค่า › หน้าเว็บร้าน* row: default cms·10 (AC 8), denied cms·14 (AC 7), 1024 cms·18 (AC 15); action-table *Venue profile* error 400 → inline + Alert (AC 10), server failure → Alert with the API message (`useVenueProfileForm.ts` `failure`); 390 not in the matrix, brief AC 15 covers it |
| U2 | pass | opened all 14 web shots + 2 live: `AC7-website-tab` (tab after ร้าน, title) · `AC7-website-denied` (lock icon, ไม่มีสิทธิ์) · `AC8-website-loaded` (cover, 6 tiles 6 / 8, hours อา–ส with จ off, booking 100.00 / 6 / 60, profile fields in board order, both alcohol-rule hints) · `AC8-website-skeleton` (two skeleton cards) · `AC8-website-error` (inline error + ลองอีกครั้ง) · `AC9-website-saved` (Toast, Proof tagline) · `AC10-website-invalid` (7 red fields + Alert) · `AC11-website-cover` (new preview — fake 4-byte jpeg shows the alt "รูปปก") · `AC11-website-cover-failed` (inline error under the buttons) · `AC12-website-gallery-full` (8 tiles, no add tile) · `AC12-website-remove-confirm` (dialog ลบรูปนี้? ยกเลิก / ลบ) · `AC13-website-reordered` · `AC15-website-1024` (two columns, hours stack) · `AC15-website-390` (one column, 2-per-row gallery) · live AC 9 / AC 13 (values and order kept after reload; images blank locally). Sections, copy and field order match the CD-20 venue template (`Screen.dc.html` `isVenue` / `VP` / `days`) with the brief's §8 deviations (อีเมล, ประกาศความเป็นส่วนตัว, no ดูหน้าเว็บ, per-action gallery save, URL inputs) |
| R1 | pass | CORE-01: no `any` / `@ts-` / `!`; `as Element` in `DayHoursRow.tsx` DOM event is not a listed cheat; `as unknown as` only in the locked e2e helper (Finding 1, Suggest) · CORE-02: `profile.x ?? ""` in `venue-draft.ts` `draftOf` is the P-3 input mapping reversed by `textOrNull` in `toBody` (menu `_lib/draft.ts:71` precedent), not an invented fallback; blank numbers are refused, not defaulted · CORE-03 outcome tests · CORE-04 no dead code (`MenuSwitch` use replaced by `DaySwitch` in `987d8dd`, nothing left behind) · CORE-07 · NEST-10 / 11 / 12 / 14 (`reorderPhotos` 2-call pipeline, `verifySameGallery` private check, repo invariant `Error` as in `container-open.typeorm-repository.ts:95`) · NEST-51 one find + one save · FE-30 / 32 (largest component 67 lines, ≤ 2 `useState`) · FE-10 token classes only |
| D1 | pass | `design.md` P2 *Events* line, Code map row and *Slices* W1 synced exactly as DR-055 *Locks* / brief Step 8; `docs/api/openapi.json` regenerated (`openapi:check` exit 0); no `INVARIANTS.md` row touched |
| D2 | pass | handoff: gates with commands + exits + counts, run proof (API + browser), Builder's choices inside bounds, questions, read-beyond, disclosures, approvals, pre-handoff review (0 Must, 2 Should fixed). *Work commit* / *CI run* lines land at ship (template note) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | CORE-01 (`as unknown as`) | Suggest | `app/frontend/e2e/venue-page.spec.ts:71` | `(window as unknown as {…}).__posMock` → a typed `posMock(page)` helper shared by all e2e specs. Same pattern in 10+ existing specs (`purchasing-*.spec.ts`, `customer-pay.spec.ts` …), and the file is locked — a repo-wide chore, not this brief |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | At 390 the shared POS top bar is wider than the phone, so every settings page (this one included) scrolls sideways. Pre-existing (also BRIEF-107); this brief's own content fits | `app/frontend/src/app/pos/_components/PosTopBar.tsx` | fix now · accept · add to `docs/rules/audit.md` — recommend: accept here, add a BACKLOG chore |
| 2 | `taste` | "ลบรูปปก" only shows when a preview URL exists; if signing ever fails (`coverPhotoUrl` null while `coverPhotoKey` is set) the owner cannot remove the cover until a reload signs it | `website/_components/VenueCoverField.tsx` (`preview ? … ลบรูปปก`) | — |
| 3 | `taste` | HeroUI `Switch` track-click wrapper now exists three times (`MenuSwitch`, `SettingSwitch`, `DaySwitch`) — a shared component later (handoff note) | `website/_components/DayHoursRow.tsx` `DaySwitch` | — |
| 4 | `taste` | Two presign wrappers will exist once BRIEF-111 merges (`presignVenueImage` here, `presignEventImage` there); the brief already says the second to merge drops one (P-6) | `lib/api/venue-profile.ts` | — |

## Next
▶️ **Next → Claude Code (host)** · model standard · effort low — audit PASS; ship adds *Work commit* / *CI run* and pushes H for `pr-review`.

```text
ship BRIEF-112
```
