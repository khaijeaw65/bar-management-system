# Audit — BRIEF-111 The owner runs event nights on the POS: events list, editor, publish and categories (events W1a)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-12 — builder was Claude Code (handoff *Implementer*); Cowork wrote the brief (planning) and did not build, fix or pair |
| **Brief revision** | 3 · **Audited S** `ea25c4f` · **Lock commit** `9cca3f7` |
| **Flags** | none hard (web only, on the built E① API) — no flag checklist applies |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `events-cms.spec.ts` AC 1 (owner rail link → `/pos/reservations/events`, tab "อีเวนต์" selected; staff: no link, denied screen; `/pos/reservations` redirect) · `pos-permissions.spec.ts` count 8 · `PosRail.tsx` item after ชำระเงิน, `CalendarDays`; `pos-routes.ts` `/^\/pos\/reservations(\/|$)/` → `event:manage`; `reservations/page.tsx` `redirect`; `ReservationsSubTabs.tsx` `aria-label="การจอง"` · shots `AC1-events-owner-nav`, `AC1-events-denied` |
| A2 | pass | AC 2: skeleton (`EventsBoard.tsx` `Loading`), 500 → `LoadError` + retry, empty copy + สร้างอีเวนต์ (`EventsEmpty`) · `AC2-events-list-1280`, `AC2-events-empty` |
| A3 | pass | AC 3 + `filter.test.ts`: counts 5 · 1 · 3 on the §6 fixtures; Live jazz (4 ธ.ค.) in default, Halloween (29 พ.ย.) only under จบแล้ว; empty chip copy · `filter.ts` P-2 (7 days, upcoming asc then ended desc, cancelled → จบแล้ว) · `useNow.ts` re-reads the clock each minute · `AC3-events-ended`, `AC3-events-chip-empty` |
| A4 | pass | AC 4: sub-lines and chips per P-3 (`row.ts` `statusBadge`, `subLine`, `isEditable`); private row "มาจากการจองเหมาร้าน · แก้ที่การจอง", no แก้ไข · `AC4-events-draft-row`, `AC2-events-list-1280` |
| A5 | pass | AC 5–6 "บันทึกร่าง → one POST with Idempotency-Key": body = P-5 incl. `endsAt` next day (`when.ts` `joinRange`), key matches UUID, Toast, ร่าง +1 · `AC5-editor-filled` |
| A6 | pass | AC 5–6 publish: `POST` then `publish` (`useSaveEvent.ts` `send`), Toast "เผยแพร่ Christmas Blues แล้ว" + "ขึ้นหน้าเว็บร้าน" · `AC6-published` (count 6, row เผยแพร่แล้ว) |
| A7 | pass | AC 7 + `form.test.ts`: inline messages, Alert "ยังบันทึกไม่ได้ — แก้ 3 จุด" with the field messages, zero requests (`form.ts` `errorsOf`, `EditorAlert.tsx`) · `AC7-editor-invalid` |
| A8 | pass | AC 8 both cases: POST 409 → Alert, dialog kept; PATCH ok + publish 409 → dialog stays "แก้อีเวนต์ · Vinyl Night vol.4", row ร่าง (`useSaveEvent` `onPublishRefused` → `useEventEditor` `setSaved`) · live run: real `RESERVATION_CONFLICT` · `AC8-editor-conflict`, `live-4-conflict` |
| A9 | pass | AC 9: draft edit → one whole-form `PATCH`, Toast "บันทึกแล้ว"; draft → `PATCH` then `publish` · `AC9-editor-draft` |
| A10 | pass | AC 10: published → kind radios disabled (`KindField` `locked`), one "บันทึก"; 409 `INVALID_STATE_TRANSITION` → danger Toast, close, refetch (`useSaveEvent` `onError`) · `AC10-editor-published`, `AC10-events-saved` |
| A11 | pass | AC 11: presign `POST /venue-profile/image-upload-url` → `posterKey` tmp key · fail → inline "อัปโหลดรูปไม่สำเร็จ", save still sent · ลบโปสเตอร์ → `null` · untouched → stored key (`form.ts` `draftOf` / `checkDraft`) · `AC11-poster-preview-real`, `AC11-poster-failed` |
| A12 | pass | `events-categories` AC 12 from toolbar and from the editor link; rows: handle, ↑ ↓, name + "n อีเวนต์", status chip, pencil, switch; hint lines from the board · `AC12-categories-1280` |
| A13 | pass | AC 13: add / empty / taken ("มีหมวดชื่อนี้แล้ว" inline) / rename / deactivate (`PATCH {isActive:false}`) / move (`PATCH {sortOrder}` only for rows whose stored order changed — `reorder.ts` `orderChanges`); refetch after each (`useCategoryActions` `onSettled`) · `AC13-categories-name-taken` |
| A14 | pass | AC 14: หมวด lists ไม่มีหมวด + active in order; the event's switched-off category stays selected as "DJ (ปิดใช้)" (`CategoryField.tsx`) · `AC14-editor-inactive-category` |
| A15 | pass | AC 15: 1024 table + dialogs fit (`noHorizontalScroll`, `contentFits`); 390 cards (5 `listitem`, no table), bottom sheet ≥ 388 wide to the bottom edge, editor ≥ 840 tall (full screen) · `AC15-*` ×6 |
| T1 | pass | every §6 row has outcome assertions (request bodies via the write log, counts, row text, dialog title, Toast text); failure cases present (AC 2, 7, 8, 10, 11, 13) |
| T2 | pass | lock `9cca3f7` = first `test(BRIEF-111): acceptance (red)` in `git log main..S`; red = assertion failures (34 / 34, handoff); net `git diff 9cca3f7 S -- e2e`: `pos-permissions.spec.ts:70` 7 → 8 (`4e2ebdf`) and the four category-switch steps click the visible track instead of `press("Space")` (`f7bd624`), assertions unchanged — both `Approved-by: Field (e2e-change)` with *Owner approvals* rows; `events-cms.spec.ts` untouched since the lock; no `.skip` / `.only` / `xit` |
| P1 | pass | protected paths in diff: `e2e/pos-permissions.spec.ts` (§9 unlock, trailer) · `e2e/events-categories.spec.ts` post-lock (trailer + approval row) · `docs/features/events-reservations/design.md` (§9 unlock — diff touches only the W1 *Slices* row and the `app/frontend/src/app/pos/reservations/**` Code map row) · `docs/briefs/BRIEF-111…` (seed `499ad0e`; Rev 3 brief-check edits carry Field's session source in the changelog) |
| P2 | pass | web runtime ↔ `runproof` · screens ↔ `ui` screens; no schema, contract or dependency change (`guard` off is right) |
| P3 | pass | outside the Code map: `events/_lib/{row,form,failure,reorder}.ts` + tests (pure rules split for FE-30) and the `MenuSwitch` import — both listed under handoff *Files outside the code map* with reasons; `mocks/events.test.ts` is a test path |
| F | n/a | no hard flag on the brief |
| U1 | pass | `ui.md` rows *Events CMS* (cms·1, ·2, ·6, ·7, ·8, ·14, ·16, ·19), *Event editor* (cms·3, ·6, ·7, ·8, ·14, ·17 without the ticket section), *Categories* (cms·9, ·14, ·20) implemented; the ticket states cms·4, ·5 and the "seats below sold" 400 are deferred to T⑧ in brief §2 Out; action-table *Events CRUD / publish* 409 and *Event categories* 400 handled |
| U2 | pass | opened all 25 AC shots + 5 live: list with chips 5 · 1 · 3, rows and badges as the board's `EV` (`AC1/AC2`); denied lock screen; empty state with board copy; ended chip incl. cancelled private (ยกเลิกแล้ว, red); draft row; editor dialog fields in board order with รายละเอียด added (P-5), date / start / end, fee + PS8 hint, 4:5 poster box + hint, ยกเลิก · บันทึกร่าง · เผยแพร่ (`AC5`); invalid Alert listing 3 messages (`AC7`); conflict Alert "ขายตั๋ววันนี้ไม่ได้ — มีงานเหมาร้าน" (`AC8`, live); published editor with disabled kinds and one บันทึก (`AC10`); poster preview / failure (`AC11`); categories dialog with counts and switches, name-taken inline (`AC12/13`); "DJ (ปิดใช้)" selected (`AC14`); 1024 table, 390 cards / bottom sheet / full-screen editor (`AC15`). Matches CD-20 `cms` boards (`Screen.dc.html` CMS block) with the §8 deviations only |
| R1 | pass | CORE-01 none (no `any` / `@ts-` / `as unknown as` in `src`) · CORE-02: both `catch` blocks surface the error (`useCategoryName` inline, `send` returns the refusal) · CORE-03 outcome tests · CORE-04 · CORE-07 · FE-30 / 31 / 32 (largest editor hook has 3 `useState`; components ≤ 70 lines) · FE-10 token classes · FE-08 cross-route imports (`MenuSwitch`, `usePhotoUpload`, `useIsPhone`) = Suggest, disclosed |
| D1 | pass | `design.md` W1 row "W1a built — BRIEF-111" and Code map row updated as §9 allows; no `INVARIANTS.md` row touched |
| D2 | pass | handoff: gates with commands + exits (on `0fc3a7d`, main merged in), lock + red proof, approvals, pre-handoff review, brief check (Rev 3), Builder's choices inside bounds, run proof (API + browser + 5 shots), disclosures incl. the §7 count difference and the grid-list focus note. *Work commit* / *CI run* land at ship |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | U2 | brief §9 P-5 ("`ส่วนตัว` radio shown disabled with 'มาจากการจองเหมาร้านเท่านั้น'") | Suggest | `events/_components/editor/KindField.tsx` (`event-kind-hint` span) | The hint sits under the whole ชนิดอีเวนต์ group and is wired to the group, so it reads as if every kind comes only from a whole-bar booking (visible in every editor shot) → tie it to ส่วนตัว, e.g. "ส่วนตัว: มาจากการจองเหมาร้านเท่านั้น", or describe only the ส่วนตัว radio |
| 2 | R1 | FE-08 | Suggest | `categories/CategoryRow.tsx` (`MenuSwitch` import) · `editor/EventEditor.tsx` / `EventsBoard.tsx` (`useIsPhone`) | Route-only components imported across routes → move shared ones to `components/ui` in a later chore (already disclosed) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | Brief §7 expected one event after the walk-through; confirming a whole bar also creates its private event (R1), so two rows is correct. The expectation was the brief's error, not the build's | brief §7 | — |
| 2 | `taste` | `design.md` *As-is* still says "screens W1–W8 not built yet" — outside this brief's unlock; Cowork syncs it on a docs branch after W1a/W1b merge | `docs/features/events-reservations/design.md:15` | — |
| 3 | `risk` | A category switch focused by script / screen reader inside the react-aria grid list can lose its key press (handoff *Compromises*); mouse and keyboard-only use pass. The menu categories dialog shares the component | `categories/CategoryList.tsx` · menu `CategoriesModal.tsx` | fix now · accept · add to `docs/rules/audit.md` — recommend: accept, BACKLOG a11y check on both dialogs |
| 4 | `taste` | The editor shows a saved fee as "2500.00" while the list shows "฿2,500.00" | `form.ts` `draftOf` (`fee`) | — |
| 5 | `risk` | Same as BRIEF-112 audit: at 390 the shared `PosTopBar` is wider than the phone (visible in `AC15-events-list-390`) | `pos/_components/PosTopBar.tsx` | covered by the BRIEF-112 decision |

## Next
▶️ **Next → Claude Code (host)** · model standard · effort low — audit PASS; ship adds *Work commit* / *CI run* and pushes H for `pr-review`.

```text
ship BRIEF-111
```

## Re-audit — 2026-12-12 · 77e6f5a · round 1
Auditor: Cowork (separate tool)
Scope: not an audit finding — `main` moved after the PASS (BRIEF-112 merged, #187) and touched files this branch edits (execute §ship step 1). Checked only `ea25c4f..77e6f5a`: merge `73f1b09`, fix `6fc1a93`, handoff `77e6f5a` (`docs/rules/audit.md` §4).

| Row | Result | Evidence |
|---|---|---|
| Merge `73f1b09` | pass | conflicts only in `mocks/handlers.ts` and `design.md`, both sides kept: `posMockControls` has `events` and `venueProfile`, `resetVenueProfile()` in `resetFloor`, `...eventsHandlers` before `...venueProfileHandlers`; W1 row names W1a (BRIEF-111) and W1b (BRIEF-112). `git diff origin/main 77e6f5a` = BRIEF-111's own files only (59 files, the audited set + the mock fix); `design.md` vs main = this brief's two rows only |
| Fix `6fc1a93` (P3 · T1) | pass | `mocks/events.ts` presign handler returns nothing unless the events `uploadFail` switch is on, so MSW falls through to `mocks/venue-profile.ts`; on failure it logs to the shared write log and answers 500 as before. Before the fix the events mock always answered first, so `venue-page.spec.ts` AC 11 / 12 upload-failure cases were red on `73f1b09` (handoff: 242 pass / 3 fail); after it, web e2e 245 / 245 on `6fc1a93` (handoff *Fix round 1*). Unused `CreateImageUploadUrlSchema` import removed. `mocks/venue-profile.ts` untouched |
| T2 (lock) | pass | `git diff ea25c4f 77e6f5a -- e2e/events-cms.spec.ts e2e/events-categories.spec.ts e2e/pos-permissions.spec.ts` empty; `venue-page.spec.ts` / `settings-staff.spec.ts` equal `origin/main` (came in with the merge, not edited) |
| P1 | pass | protected paths in the round: `design.md` W1 row only (§9 unlock); no e2e edits |
| D2 | pass (note) | handoff *Fix round 1* lists the merge, the mock clash with red → green proof, and gate exits. The CI run on the new S is not written down; `pr-review` checks CI on H |

Findings: none. Round-1 Suggests (#1 kind hint, #2 FE-08) and the *Outside* rows stand as written. The duplicate presign helpers (`presignEventImage` / `presignVenueImage`) are now both on main → BACKLOG chore (handoff *Disclosures*).

**Recommendation:** PASS.

▶️ **Next → Claude Code (host)** · model standard · effort low — re-audit PASS on `77e6f5a`.

```text
ship BRIEF-111
```
