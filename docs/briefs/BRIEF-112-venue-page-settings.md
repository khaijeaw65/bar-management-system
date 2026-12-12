# BRIEF-112 — The owner edits the public venue page on the POS: profile, hours, cover, gallery with reorder, booking settings (events W1b + DR-055)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) · [design](../features/events-reservations/design.md) *Slices* W1 (ตั้งค่า › หน้าเว็บร้าน part) · [ui](../features/events-reservations/ui.md) CD-20 `cms` ·10, ·14, ·18 · [DR-055](../decisions/DR-055-venue-gallery-reorder-endpoint.md) |
| **Status** | Ready · **Revision** 2 |
| **Depends on** | BRIEF-093 (E① venue profile API, merged) · BRIEF-111 (for the reused upload wiring only; not blocking — see P-6) · **Unblocks** W2 public page (real data to show) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-20 rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | concurrency/tx (the reorder runs under the profile-row lock beside add / remove) — 1 hard flag · **owner-accepted oversize**: backend endpoint + web screen in one brief (Field, in session, 2026-12-12: "One brief, oversize") |

**W1 split** (Field, in session, 2026-12-12): BRIEF-111 = events · **BRIEF-112** = ตั้งค่า › หน้าเว็บร้าน + the DR-055 reorder endpoint.

## 1. Goal
The owner or manager (`event:manage`) opens ตั้งค่า › หน้าเว็บร้าน and edits what the public page will show: name, tagline, about, address and map, phone, LINE OA, socials, email, hours per weekday, getting-here note, privacy notice, the cover photo and a gallery of up to 8 photos that they can reorder. They also set the booking settings (deposit per head, booking horizon, show-before minutes). Requirements: R3 (venue part), R18, R20, R21.

## 2. Scope
**In:**
- **Backend (DR-055):** `PUT /venue-profile/photos/order`, its contract schema, `openapi.json`, unit + e2e tests.
- **Web:** settings tab **หน้าเว็บร้าน** at `/pos/settings/website` (P-1); the profile form, hours, booking settings and one "บันทึก" (`cms` ·10, ·18); cover upload; gallery add / remove / reorder (saves at once); denied (`cms` ·14); 390 single column.
- Mocks + Playwright specs.

**Out:**
- **ดูหน้าเว็บ** button → W2 (same rule as BRIEF-111's copy link; Field, in session, 2026-12-12).
- Public page itself (W2) · event screens (BRIEF-111).
- Any schema change (`venue_photo.sort_order` already exists).

## 3. Acceptance Criteria
**Backend**
| AC | When | Then |
|---|---|---|
| 1 | Owner, gallery [A, B, C] → `PUT /venue-profile/photos/order { ids: [C, A, B] }` | 200 `[C, A, B]` with `sortOrder` 0, 1, 2; `GET /venue-profile` `photos` and `GET /public/venue` `photos` in that order |
| 2 | `ids` missing one active photo · with an unknown id · with a duplicate · with a removed photo · more than 8 · not UUIDs | 400 `VALIDATION_ERROR` "รายการรูปไม่ตรงกับแกลเลอรีปัจจุบัน — โหลดใหม่" (the set checks) or the schema message (shape); order unchanged |
| 3 | Empty gallery → `{ ids: [] }` | 200 `[]` |
| 4 | Staff without `event:manage` · no session | 403 · 401 |
| 5 | Reorder and an add (`POST /venue-profile/photos`) sent at the same time | no 500; statuses (200, 201) or (400, 201); active photos end with distinct `sortOrder` values; PUT 200 → order C, A, B, D, else A, B, C, D |
| 5b | Reorder and a remove (`DELETE /venue-profile/photos/:id` of B) sent at the same time | no 500; B is never active at the end; the reorder returns 200 (B not in the final gallery) or 400 |
| 6 | After a reorder, add a photo | the new photo is last (`maxSortOrder + 1`) |

**Web**
| AC | When | Then |
|---|---|---|
| 7 | Owner / manager open ตั้งค่า · staff opens `/pos/settings/website` | tab "หน้าเว็บร้าน" in the settings nav (after "ร้าน"), page title "หน้าเว็บร้าน" · the shared denied screen (`cms` ·14) |
| 8 | Page loads · delayed · 500 | form filled from `GET /venue-profile` (`cms` ·10) · skeleton · error + "ลองอีกครั้ง" |
| 9 | Edit tagline, hours (จ. off, ศ. 18:00–02:00), deposit 100.00, horizon 6, show-before 60 → บันทึก | one `PUT /venue-profile` with the whole P-3 body → Toast "บันทึกแล้ว"; form shows the response |
| 10 | Name empty · map link "abc" · phone "12" · email "x@" · horizon 13 · show-before −1 · deposit "1.234" → บันทึก | inline messages from `VenueProfileWriteSchema` (contract copy) under each field; Alert "ยังบันทึกไม่ได้ — แก้ 7 จุด"; no request |
| 11 | Cover: เปลี่ยนรูปปก → jpg · upload fails · ลบรูปปก | presign `POST /venue-profile/image-upload-url` → upload → preview; บันทึก sends `coverPhotoKey` = `tmp/…` · "อัปโหลดรูปไม่สำเร็จ", the form still saves · บันทึก sends `coverPhotoKey: null` |
| 12 | Gallery: เพิ่มรูป → jpg · 8 photos · `VENUE_PHOTO_LIMIT` 409 · remove a tile · upload fails | presign → upload → `POST /venue-profile/photos { key }` with `Idempotency-Key` → tile appears last, no "บันทึก" needed · add tile hidden, counter "8 / 8" · Toast "ใส่รูปได้ไม่เกิน 8 รูป" + refetch · confirm "ลบรูปนี้?" → `DELETE /venue-profile/photos/:id` → tile gone · Toast "อัปโหลดรูปไม่สำเร็จ" |
| 13 | Gallery reorder: "ย้ายรูป 3 ไปซ้าย" twice · drag tile 3 before tile 1 · server 400 | one `PUT /venue-profile/photos/order` per move with all ids in the new order → tiles in that order · same result by drag (proven in the live run proof, not e2e — no Playwright drag precedent) · Toast "ลำดับรูปเปลี่ยนจากที่อื่น — โหลดใหม่แล้ว" + refetch |
| 14 | Unsaved form changes + a gallery action | the gallery action does not save or reset the form fields |
| 15 | Viewport 1024 · 390 | 1024 per `cms` ·18 · 390 one column, gallery 2 per row, no horizontal scroll |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/events.ts` | + `ReorderVenuePhotosSchema` `{ ids: UuidSchema[] max 8 }`, `VenuePhotoListSchema` (P-2) |
| `app/backend/src/modules/events/infrastructure/http/venue-profile.controller.ts` | + `@Put('photos/order')` (`event:manage`) — declared before `photos/:id` routes |
| `app/backend/src/modules/events/application/venue-profile.service.ts` (+ `.spec.ts`) | + public `reorderPhotos(ids)` (no tx) → private `@Transactional() saveOrder(ids)` → after commit fresh read + present (P-2) · `removePhoto` takes the profile lock first (P-9) |
| `app/backend/src/modules/events/domain/ports/venue-profile.repository.port.ts` · `infrastructure/persistence/venue-profile.typeorm-repository.ts` (+ the fake repo in `venue-profile.service.spec.ts`) | reuse `listPhotos()` (port:10) for the active set; + one write method `saveOrder(ids)` (find by ids, set `sortOrder`, `photos().save()`, as `removePhoto` repo:77-86) |
| `app/packages/contracts/src/schemas/events.test.ts` | schema tests for `ReorderVenuePhotosSchema` |
| `docs/api/openapi.json` | regenerated (`pnpm --filter @bar/backend openapi:export`) |
| `app/backend/test/venue-gallery-order.e2e-spec.ts` (new) | AC 1–6 (FakeStorage as `events-cms.e2e-spec.ts`) |
| `app/frontend/src/lib/api/venue-profile.ts` (new) | `GET/PUT /venue-profile`, photos add / remove / order, presign |
| `app/frontend/src/mocks/venue-profile.ts` (new) · `mocks/handlers.ts` | handlers + controls (delay / 500, limit 409, order 400, upload fail) |
| `app/frontend/src/lib/permissions/pos-routes.ts` (+ `pos-routes.test.ts`) · `app/pos/settings/_components/SettingsNav.tsx` (+ `SettingsNav.test.tsx`) | rule + tab (P-1); one new test row each |
| `app/frontend/src/app/pos/settings/website/page.tsx` · `_components/**` (incl. new `VenueCoverField`, `GalleryGrid`) · `_hooks/**` (new) | form, hours, booking settings, cover, gallery |
| `docs/features/events-reservations/design.md` (§9 unlock) | Step 8 sync only |
| `app/frontend/e2e/venue-page.spec.ts` (new) | AC 7–15 |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-055-venue-gallery-reorder-endpoint.md` | Option A, Locks | the endpoint |
| `docs/features/events-reservations/requirements.md` | R3, R18, R20, R21 | what the page holds |
| `docs/features/events-reservations/design.md` | Decisions: *Public page = one-page venue site* · *Whole-bar calendar months (R20)* · Contracts P1 `venue_profile`, `venue_photo` · P2 *Events* venue rows · *Contract additions — E① triage* (uploads, `venue_profile` row) · Code map `venue-profile.service.ts`, `event-photo.service.ts` rows | build against |
| `docs/features/events-reservations/ui.md` | Screen × State row *ตั้งค่า › หน้าเว็บร้าน* · Action table row *Venue profile* · Messages: CMS line · Design gaps PG1 | behaviour + copy |
| `docs/features/events-reservations/design-source/CD-20/project/` | `Cms2.dc.html` ·10 · `Cms3.dc.html` ·14 · `Cms4.dc.html` ·18 · `Screen.dc.html` venue template (`isVenue`, `VP`, `days`) | look + copy |
| `app/packages/contracts/src/schemas/events.ts` | venue profile section | shapes + messages |
| `app/backend/src/modules/events/application/venue-profile.service.ts` | `insertPhoto` (lock + limit), `removePhoto`, `get` | the lock to reuse |
| `app/backend/src/modules/menu/application/menu-write.service.ts` `reorderCategories` · `menu.controller.ts` `@Put('categories/order')` | the pattern DR-055 copies | — |
| `app/backend/test/events-cms.e2e-spec.ts` | set-up (FakeStorage, sessions) | e2e scaffolding |
| `app/frontend/src/app/pos/settings/**` (`SettingsNav`, `VenueSettingsScreen`, `useSettingsForm`) · `app/pos/menu/_hooks/usePhotoUpload.ts` · `_components/editor/PhotoField.tsx` · `_components/categories/CategoryRow.tsx` (drag + arrows) | patterns to reuse | — |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one command at a time; e2e with this brief's own `PGDATABASE_TEST` and a throwaway Redis, run alone):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
PGDATABASE_TEST=bar_test_112 pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
```

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits the test files only as `test(BRIEF-112): acceptance (red)`. Locked from then on. Web specs do not import mock modules: they drive mocks through `window.__posMock.venueProfile` controls and the role through `sessionStorage "pos-mock-role"` (`pos-permissions.spec.ts:4-6`), so red = a failed assertion (route / mocks missing), never an import error. Mock profile = the board values (`Screen.dc.html` venue template: THE LOFT BAR, hours `days`, deposit 100.00, horizon 6, show-before 60) with 6 photos. Backend e2e uses the `events-cms.e2e-spec.ts:35-66` set-up and its add-photo helper (:360-362).
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1, 6 | owner session, 3 photos added through `POST /venue-profile/photos` (FakeStorage) | `PUT …/order [C, A, B]`; then add D | response + both GETs ordered C, A, B; D last | `app/backend/test/venue-gallery-order.e2e-spec.ts` |
| 2 | same gallery; one removed photo R | each bad body from AC 2 | 400 + message; GET order unchanged | same |
| 3 | empty gallery | `{ ids: [] }` | 200 `[]` | same |
| 4 | staff session · none | `PUT …/order` | 403 · 401 | same |
| 5 | 3 photos | `Promise.all([PUT order, POST add])` | invariants only: no 500; statuses (200, 201) or (400, 201); final distinct `sortOrder`; GET order matches the PUT status (AC 5) | same |
| 5b | 3 photos | `Promise.all([PUT order [C, A, B], DELETE B])` | no 500; B absent from `GET /venue-profile` photos; PUT 200 or 400 | same |
| 7 | mock role owner / staff | open `/pos/settings` · `/pos/settings/website` | tab + title · denied | `app/frontend/e2e/venue-page.spec.ts` |
| 8–10 | mock profile (board values) | load · delay · 500; edit + save; invalid values | skeleton / retry; `PUT` body (route spy) = P-3; inline + Alert, zero requests | same |
| 11–13 | mock with 6 photos | cover / gallery add, 8-limit, remove, arrow-button reorder, 400 control | requests and tiles per AC; Toasts (drag: run proof only) | same |
| 14 | form edited, not saved | add a photo | form values kept, no `PUT /venue-profile` | same |
| 15 | 1024 · 390 | open page | layout per AC 15 | same |

## 7. Run proof  *(runproof)*
As BRIEF-099 §7 (throwaway DB `bar_proof_112` in all four places, health polling, web `:3010`, API `:3011`, demo login). No local S3, so cover / photo uploads are proven by the e2e only. Gallery rows for the live reorder are inserted straight into the throwaway DB:
```bash
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -d bar_proof_112 -c "insert into venue_photo (photo_key, sort_order) values ('venue/gallery/a.jpg',1),('venue/gallery/b.jpg',2),('venue/gallery/c.jpg',3)"
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
IDS=$(curl -s -b /tmp/o localhost:3011/api/venue-profile | jq -c '[.data.photos[].id] | [.[2], .[0], .[1]]')
curl -s -b /tmp/o -X PUT -H 'content-type: application/json' -d "{\"ids\":$IDS}" localhost:3011/api/venue-profile/photos/order | jq '[.data[] | {id, sortOrder}]'
curl -s localhost:3011/api/public/venue | jq '[.data.photos[].id]'
```
Expected: the PUT returns the three ids in the new order with `sortOrder` 0, 1, 2; `curl -s -b /tmp/o localhost:3011/api/venue-profile | jq '[.data.photos[].id]'` lists the same order. The public call may return `[]` locally: it drops photos whose URL can't be signed (`public-events.service.ts:108-111`). Record its raw output; the order is proven by the e2e (AC 1) and the `GET /venue-profile` line. In the browser, owner: ตั้งค่า › หน้าเว็บร้าน → tagline "Proof tagline", ศ. 18:00–02:00, จ. off, deposit 100.00 → บันทึก → reload → values kept; drag the last tile first → reload → order kept. Screenshots: one per web AC from the e2e runs at 1280 / 1024 / 390, plus live screenshots of the saved form and the reordered gallery.

## 8. UI  *(ui)*
`screens` — CD-20 rev 6: `cms` ·10, ·14, ·18. HeroUI v3 + DS tokens; copy from `Screen.dc.html`. Board deviations decided here: added fields อีเมล + ประกาศความเป็นส่วนตัว (P-3) · no ดูหน้าเว็บ (W2) · gallery saves per action, the form saves on บันทึก (P-5) · URL inputs for LINE OA / Instagram / Facebook (P-4). Token drift `docs/features/stock/ui.md` D1 / D2 applies (same DS bytes): map board `var(--…)` names to the existing Tailwind utilities (FE-10); never add the missing DS variables here.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `docs/features/events-reservations/design.md` — Step 8 only: the DR-055 *Locks* lines (P2 *Events*, Code map `venue-profile.service.ts`) and the *Slices* W1 row (design.md header: "each brief updates this file in its own PR"). (`docs/decisions/DR-055-…md` rides in the seed commit with trailer `Approved-by: Field (decision)` — lesson L-005; the executor does not edit it.)
- **Pre-decided:**
  - **P-1 nav** — route `/pos/settings/website`; `pos-routes.ts` rule `/^\/pos\/settings\/website(\/|$)/` → `["event:manage"]` placed before the general settings rule; `SettingsNav` tab `{ href: "/pos/settings/website", label: "หน้าเว็บร้าน" }` after "ร้าน". *Source: design.md "venue profile / public page settings under ตั้งค่า" (Field, 2026-12-10); slug + rule: Cowork proposal.*
  - **P-2 endpoint (DR-055 A)** — `PUT /venue-profile/photos/order`, body `ReorderVenuePhotosSchema = z.strictObject({ ids: z.array(UuidSchema).max(8, 'ใส่รูปได้ไม่เกิน 8 รูป') })`; public `reorderPhotos(ids)` (no transaction) calls private `@Transactional() saveOrder(ids)`: `profileRepository.lock()` (`SELECT … FOR UPDATE` on the profile row, as `insertPhoto`) → load rows `where { id: In(ids), deletedAt: IsNull() }` and the active count → set equal (size, no duplicate, no unknown / removed) else `DomainException('VALIDATION_ERROR', 'รายการรูปไม่ตรงกับแกลเลอรีปัจจุบัน — โหลดใหม่', 400)` before any write → change only `sortOrder = index` on those loaded rows → `save(rows)` (no `update()`, no raw SQL; unchanged rows get no UPDATE). After commit: a fresh gallery read + the existing present / URL signing (as `addPhoto` / `get`), never an echo of the request ids. 200, `@ApiEnvelopedOk(VenuePhotoListSchema)`. No `Idempotency-Key` gate: the same body twice gives the same order. *Source: DR-055 Approved A (Field, in session, 2026-12-12); tx split + save shape: BR-10 review.*
  - **P-10 error count** — Alert "ยังบันทึกไม่ได้ — แก้ n จุด": n = number of top-level `VenueProfileWriteSchema` fields failing (all `hours` rows count as one field). Non-UUID ids keep `UuidSchema`'s own message. *Source: Cowork proposal (`useSettingsForm.ts` pattern).*
  - **P-9 remove takes the lock** — `removePhoto` calls `profileRepository.lock()` first inside its existing transaction, the same as `insertPhoto`, so every gallery write (add, remove, reorder, profile PUT) runs one at a time under the profile row and a reorder can never re-activate a removed photo (a stale `save()` would write `deleted_at = NULL`). The remove tests in `events-cms.e2e-spec.ts` are re-run, not edited. *Source: DR-055 step 2 ("cannot race an add or remove"); found by the BR-10 review, 2026-12-12.*
  - **P-3 PUT body** — the whole `VenueProfileWriteSchema` every save: text fields trimmed, empty → `null` (except `name`); `socials` = `{ instagram?, facebook? }` with empty keys omitted, `null` when both empty; `hours` = all 7 days always sent (P-7); `depositPerHead` empty → `null`; new fields **อีเมล** (`email`) and **ประกาศความเป็นส่วนตัว** (`privacyNotice`, textarea, hint "แสดงที่ลิงก์ นโยบายความเป็นส่วนตัว ท้ายหน้าเว็บ"). *Source: Field, in session, 2026-12-12 (add both fields); rest: contract.*
  - **P-4 links** — LINE OA / Instagram / Facebook / map are full-URL inputs (the contract takes URLs), placeholders `https://line.me/R/ti/p/@theloftbar` · `https://instagram.com/theloftbar` · `https://facebook.com/theloftbar.ari` · `https://maps.app.goo.gl/…`. *Source: Cowork proposal (board shows handles; the API stores URLs).*
  - **P-5 save model** — profile fields + hours + booking settings + cover: one "บันทึก" (`PUT`). Gallery add / remove / reorder: saved at once by their own calls, and never touch the form state. A hint under the gallery: "รูปในแกลเลอรีบันทึกทันที". *Source: Cowork proposal (the API splits photos from the profile PUT).*
  - **P-6 upload** — new `VenueCoverField` (wide preview, "เปลี่ยนรูปปก" / "ลบรูปปก", file input label "เลือกไฟล์รูปปก") and `GalleryGrid` tiles, both on `usePhotoUpload` (menu `_hooks`, BRIEF-107 P-10 precedent) with the venue presign. Menu `PhotoField` is not reused (menu-only labels, `PhotoDraft` type, 4:3 size); no menu file changes. Upload error: cover → inline "อัปโหลดรูปไม่สำเร็จ" under the cover (form still saves); gallery → Toast "อัปโหลดรูปไม่สำเร็จ". If BRIEF-111 merged first with `presignEventImage` in `lib/api/events.ts`, call it; otherwise define it in `lib/api/venue-profile.ts`. *Source: design E① triage upload line; components + error surface: Cowork proposal.*
  - **P-7 hours** — per weekday row: switch "เปิด {อา…ส}" + open / close time (HH:MM); off → `closed: true` (times kept). `hours: null` from the API → form starts with every day off, 18:00–02:00. Order อา จ อ พ พฤ ศ ส (board). *Source: board `days`; null default: Cowork proposal.*
  - **P-8 gallery UI** — 8 slots (`VP.gal`): photos then one add tile while < 8; react-aria `GridList layout="grid"` + `useDragAndDrop` (the `CategoriesModal.tsx:7,16-33` hook, grid layout; `react-aria-components` already a dependency), drag handle "ลากเพื่อย้ายรูป {n}" + buttons "ย้ายรูป {n} ไปซ้าย" / "ย้ายรูป {n} ไปขวา" per tile; remove = icon button → confirm dialog "ลบรูปนี้?" [ลบ] [ยกเลิก]. `POST` uses `Idempotency-Key` = one UUID per picked file. *Source: board `cms` ·10; arrows + confirm: Cowork proposal (keyboard access, menu precedent).*

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`origin/main` `b150e38`); BR-10 risk by a second fresh subagent.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | `test/venue-gallery-order.e2e-spec.ts`, `e2e/venue-page.spec.ts` (new) | FakeStorage `test/fake-storage.ts`; `staffSession` / `clearStaffAndVenue` `test/staff-session.ts:34-65`; set-up `events-cms.e2e-spec.ts:35-66`, add-photo :360-362 | red meant import failure; mock data place → §6 lead (controls, board values, spec files only) |
| 1 | `contracts/src/schemas/events.ts` (+ `events.test.ts`) | `UuidSchema` `common.ts:3`, `VenuePhotoSchema` `events.ts:141`, menu reorder schema precedent | schema test file not in code map → added · non-UUID message → P-10 |
| 2 | service + spec, port, repo, controller | `lock()` port:7 / repo:28-35 (`pessimistic_write`); `listPhotos()` port:10 already returns active photos in order; `VenuePhotoEntity extends BaseEntity` (entity:7); `@Transactional` from `@nestjs-cls/transactional`; `urlFor` signs (`event-photo.service.ts:54-62`) | tx vs signing contradiction → P-2 split (`addPhoto` / `insertPhoto` :63-100 pattern) · duplicate read → reuse `listPhotos` · fake repo in service spec → code map · NEST-11 pipeline → private validate method · **`removePhoto` lacks the profile lock (repo:77-87, service:70-75): stale `save()` can re-activate a removed photo** → P-9 + AC 5b + unit lock-order spec · route order: different verbs, no conflict |
| 3 | `docs/api/openapi.json` | `openapi:export` / `openapi:check` (`backend/package.json:33-34`); CI diff (`ci.yml:116-117`) | check diffs the index → Step 3 stages first |
| 4 | `lib/api/venue-profile.ts`, `mocks/venue-profile.ts`, `mocks/handlers.ts` (~:690), `pos-routes.ts`, `SettingsNav.tsx` | `apiGet/apiPut/apiPost/apiDelete` `client.ts:173-193`; mock manager has `event:manage`, staff not | typedRoutes needs the page → Step 4 stub · `pos-routes.test.ts`, `SettingsNav.test.tsx` → code map |
| 5 | `settings/website/_components/**`, `_hooks/**` | `useSettingsForm.ts` (draft + `fieldErrors` from the contract); every AC 10 message in `VenueProfileWriteSchema`; `LoadError` | "7 จุด" source → P-10 |
| 6 | cover + gallery | `usePhotoUpload` generic; `PhotoField` menu-only (label "รูปเมนู", `PhotoDraft`, 4:3); `CategoriesModal.tsx:7,16-33` `useDragAndDrop` | → P-6 new components + error surface · grid drag → P-8 `GridList layout="grid"` · no Playwright drag precedent → AC 13 arrows in e2e, drag in run proof |
| 7 | CSS | — | none |
| 8 | gates, proof, `design.md:87,123,199` | protected `docs/features/**` | → §9 unlock · public venue drops unsigned photos (`public-events.service.ts:108-111`) → §7 expected via `GET /venue-profile` |

**BR-10 risk (concurrency/tx)** — Blocker: remove vs reorder (fixed by P-9, AC 5b). Should: tx split + `save()` shape (P-2); AC 5 invariants only + unit lock-order spec (§6, Step 2). Notes: `lock()` is `SELECT … FOR UPDATE`, READ COMMITTED, so the active read after the lock sees all prior commits; two reorders serialize (last wins); no unique index on `sort_order` (`schema.sql:1309` non-unique); with P-9 every gallery write takes the profile lock first → no lock-order cycle; PUT is idempotent by nature (no key gate). Verdict after fixes: covered.

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook split, names, React Query keys | inside `app/pos/settings/website/**` and `lib/api/venue-profile.ts`; FE-30 / FE-32 limits |
| Private method names in the service / repo | inside the files in the code map; NEST-11 pipeline shape |
| Time inputs for hours | HeroUI v3 `TimeField` or the existing settings control; no new dependency |
| Mock photo ids / keys | any valid UUIDs / `venue/gallery/*.jpg` |

| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | backend `lint` (oxlint + `check-class-files.mjs`, :17), `test:e2e`, `openapi:export/check` (:33-34); contracts `lint` / `test`; frontend `test` / `test:e2e`. `PGDATABASE_TEST` form per `test-database.ts:12`; e2e runs all files serially and flushes Redis → nothing else on that Redis while it runs | pass |
| B | Depends-on merged · overlap | BRIEF-093 merged; 060 / 065 / 074 no diff on these paths; 110 backend purchasing tests only. BRIEF-111 (draft) also edits `pos-routes.ts`, `mocks/handlers.ts`, adds a presign wrapper (P-6 handles) — second to merge rebases | pass |
| C | Design snapshot approved; tokens | CD-20 rev 6 approved; D1 / D2 drift line in §8 | pass with note |
| D | Run proof feasible | `venue_photo` insert valid (`schema.sql:846-856`, nullable audit cols); `venue_profile` seeded (`EventsCore` :46); `/api/public/venue` prefix (`configure-app.ts:18`); no local S3 → uploads by e2e only | pass |
| E | Read list sections exist | design.md :37-38, :80-82, :86-87, :110-112, :115-123; ui.md :41, :74, :112; menu reorder :93 / :107 | pass |

`Reviewed: subagent · standard · BR gaps 15 closed · 2026-12-12` · `BR-10 risk: subagent · strongest · 1 Blocker + 3 Should closed`

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write §6 specs (`venue-gallery-order.e2e-spec.ts`, `venue-page.spec.ts`) → run red (failed assertions / 404s, not import errors) → lock commit, spec files only | red output in handoff |
| 1 | Contracts: `ReorderVenuePhotosSchema`, `VenuePhotoListSchema` + `events.test.ts` rows | contracts gates green |
| 2 | Backend: repository read + order write, `reorderPhotos` / `saveOrder`, P-9 lock in `removePhoto`, controller route; unit spec asserts `lock()` is called before any photo read or write in both `saveOrder` and `removePhoto`, and a set mismatch throws before any `save` | unit + AC 1–6 e2e green; `events-cms.e2e-spec.ts` still green |
| 3 | `openapi.json` regenerated and staged in the same commit (`openapi:check` diffs against the index) | `openapi:check` green after commit |
| 4 | Web: `lib/api/venue-profile.ts`, `mocks/venue-profile.ts` (registered in `mocks/handlers.ts` + `posMockControls.venueProfile`), nav (P-1) + `pos-routes.test.ts` / `SettingsNav.test.tsx` rows, `settings/website/page.tsx` with the title only (typedRoutes needs the page) | AC 7 green |
| 5 | Web: form + hours + booking settings + validation + save | AC 8–10 green |
| 6 | Web: cover + gallery add / remove / reorder | AC 11–14 green |
| 7 | 1024 / 390 | AC 15 green |
| 8 | Gates + run proof + screenshots; sync `design.md` (P2 *Events* + Code map lines from DR-055 *Locks*, *Slices* W1 row "W1b built — BRIEF-112") | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork) — W1 split; DR-055 A reorder endpoint in this brief as owner-accepted oversize; email + privacy notice added (Field, in session) · Dry Run + BR-10 closed: P-9 remove lock + AC 5b, P-2 tx split, P-6 own upload components, P-10, Step 3 / 4 fixes, design.md unlock, §7 expected |
| 2 | 2026-12-12 | Field marked the brief **Ready** (in session) |
