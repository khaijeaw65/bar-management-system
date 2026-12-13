# BRIEF-152 — The public site gets its header bar (venue name + nav), and contact and opening hours share one row (DEFECT-030)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Defect |
| **Link** | `Defect: DEFECT-030` ([file](../defects/DEFECT-030-public-site-header-nav-missing.md)) · `Feature: events-reservations` → [ui](../features/events-reservations/ui.md) CD-20 `public`, `public · 390` · board `Screen.dc.html` public header (`showPub`, `pubNav` :240) and contact + hours row (`PH.contact`, `PH.hours`, `hoursW`) |
| **Status** | Ready · **Revision** 2 |
| **Depends on** | BRIEF-150 (W2 + W3, merged #229) |
| **Sections on** | `e2e` `repro` `runproof` `ui` `guard` |
| **UI** | screens (CD-20 rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: standard / high · audit: standard / medium |
| **Flags** | none hard (web only, no API change) |

## 1. Goal
Every public page (`/events`, `/events/book/table`, `/events/book/whole-bar`) opens with the board's header bar: the venue name (link home) and a nav อีเวนต์ · เกี่ยวกับร้าน · จองโต๊ะ · เหมาร้าน · ติดต่อ on desktop, a menu button with the same links on a phone. On the home, "ติดต่อ & เดินทาง" shows the contact card and the opening-hours card side by side, as the board draws them; a venue with no hours set shows "ยังไม่ได้ตั้งเวลาเปิด" instead of seven "ปิด" rows. The footer prints the venue name upper-case, like the hero.

## 2. Scope
**In:** `PublicHeader` in `PublicShell` (desktop nav, phone sheet, active page) · section ids on the home for the nav anchors · contact + hours in one row (contact rows + button row; hours card header with today's hours) · no-hours state · footer name upper-case · repro of DEFECT-030 · a new acceptance spec · one locked-e2e line (§9).
**Out:** a "เมนู" nav link or any public menu (R18 — no public drink menu; Field did not ask for a food-only menu, so none is added — assumption stated 2026-12-14, 01:46) · changing the hours data model or the venue page · changing the "ร้านของฉัน" seed name (data, set in ตั้งค่า › หน้าเว็บร้าน) · any backend or contract change.

## 3. Acceptance Criteria
Mock clock and fixtures as BRIEF-150 §6 (พฤ. 10 ธ.ค. 2026 19:56 Bangkok, venue "THE LOFT BAR", hours Mon closed, Thu 18:00–02:00).
| AC | When | Then |
|---|---|---|
| 1 | `/events` at 1280 | a header bar (`banner` landmark) above `main`: link "THE LOFT BAR" → `/events` (the venue name as stored, shown upper-case, not a heading), `navigation "เมนูหน้าร้าน"` with links in order อีเวนต์ → `#events` · เกี่ยวกับร้าน → `#about` · จองโต๊ะ → `/events/book/table` · เหมาร้าน → `/events/book/whole-bar` · ติดต่อ → `#contact`; อีเวนต์ has `aria-current="page"` and the accent colour; the header stays at the top while scrolling |
| 2 | Click ติดต่อ · click เกี่ยวกับร้าน | the page scrolls so the heading "ติดต่อ & เดินทาง" / "เกี่ยวกับร้าน" is in view and not hidden under the header |
| 3 | `/events/book/table` · `/events/book/whole-bar` at 1280; then ติดต่อ from the table form | the same header; จองโต๊ะ / เหมาร้าน has `aria-current="page"`; อีเวนต์ → `/events#events`, เกี่ยวกับร้าน → `/events#about`, ติดต่อ → `/events#contact`; "กลับหน้าร้าน" still there · clicking ติดต่อ lands on `/events#contact` with "ติดต่อ & เดินทาง" in view below the header |
| 4 | 390 | no nav links in the bar; [เปิดเมนู] (icon button) opens a sheet "เมนู" with the same five links (current page marked); choosing ติดต่อ closes the sheet and scrolls to "ติดต่อ & เดินทาง"; `main` fits (`scrollWidth <= clientWidth`) |
| 5 | Home "ติดต่อ & เดินทาง" at 1280 and 1024 | one heading; two cards in one row: the contact card (rows: address + getting-here note; phone number; LINE; Instagram / Facebook links; then a button row [เปิดแผนที่] [โทร {phone}] [LINE]) and the hours card (320 px wide, same height): header "เวลาเปิด" + "วันนี้ พฤ. 18:00 – 02:00", then 7 rows อา … ส with พฤ bold; no separate "เวลาเปิด" section heading |
| 6 | Same at 390 | the two cards stack (contact first, hours full width) |
| 7 | Control `noHours` (every day closed) · control `noHoursNull` (`hours: null`) | the hours card stays in its place and shows "ยังไม่ได้ตั้งเวลาเปิด"; no rows; the hero shows no open-now line |
| 8 | Footer | "© THE LOFT BAR · 88/12 ซ.อารีย์ 4 พญาไท กรุงเทพฯ" with the name in upper-case style (same class as the hero); with a mixed-case name ("The Loft Bar", control `mixedCaseName`) the footer renders it upper-case and its text content stays as stored |
| 9 | BRIEF-150's locked spec | every BRIEF-150 test still green (one line changed, §9) |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/app/(public)/events/_components/PublicHeader.tsx` (new) · `PublicNavSheet.tsx` (new) · `_lib/public-nav.ts` (new, + test) | header, nav items + active rule (P-1 – P-3) |
| `_components/PublicShell.tsx` | header above `main` |
| `_components/PublicHome.tsx` · `ContactSection.tsx` · `HoursCard.tsx` · `AboutSection.tsx` (`id="about"`) · `EventsSection.tsx` (`scroll-mt`) | the contact + hours row, ids (P-4 – P-6) |
| `_lib/hours.ts` (+ test) | `todayLine(hours, now)` and the "no hours set" rule (P-5) |
| `_components/PublicFooter.tsx` | upper-case name (P-7) |
| `app/frontend/src/mocks/public-site.ts` (+ test) | controls `noHours`, `noHoursNull`, `mixedCaseName` (`PublicSiteControlsSchema` :25-32, venue handler :207-209, as `noEvents` :213) |
| `app/frontend/e2e/public-site-header.spec.ts` (new) · locked `app/frontend/e2e/public-site.spec.ts:173` | §6 · §9 |
| `docs/defects/DEFECT-030-public-site-header-nav-missing.md` (uncommitted in the main checkout — not on `origin/main`) | added by the seed commit with Status / Fixed by (§9) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/defects/DEFECT-030-public-site-header-nav-missing.md` | all | the defect |
| `docs/features/events-reservations/design-source/CD-20/project/Screen.dc.html` | the `showPub` header (desk `nav` over `pubNav`, phone `IconButton icon="menu"`), `pubNav` :240, the "ติดต่อ & เดินทาง" block (contact card rows + button row, hours card with `ch` header "เวลาเปิด" + `วันนี้ {{PH.today}}`, `hoursW` 320 px) | look + copy |
| `docs/briefs/BRIEF-150-public-site-and-requests.md` | §6 fixtures, P-1, P-2, P-9 | what exists |
| `app/frontend/e2e/public-site.spec.ts` | :165-182 (AC 1), :245-298 (AC 5) | locked assertions this brief must keep |
| `app/frontend/src/app/(public)/events/**` | shell, home, contact, hours, footer, `_lib/hours.ts` | extend |

## 5. Gates
**Setup:** `pnpm install` · `pnpm --filter @bar/contracts build`
**Local gates:**
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend exec playwright test e2e/public-site-header.spec.ts e2e/public-site.spec.ts --workers=2
bash scripts/field-kit/check-bans.sh origin/main
```
**CI:** full suite on every push (`ci-wait.sh`).

## 6. Acceptance test plan  *(e2e · repro)*
**Repro first:** on `main`, `/events` at 1280 has no `banner` landmark and no `navigation "เมนูหน้าร้าน"` — the first test of the new spec, red at Step 0.
New file `app/frontend/e2e/public-site-header.spec.ts`, written at Step 0, run red, committed alone as `test(BRIEF-152): acceptance (red)`. Same harness as `public-site.spec.ts` (mock clock, `sessionStorage "mock-public-site"` controls, the Turnstile `addInitScript` stub, `page.goto` per page). Locators: `getByRole("banner")`, `getByRole("navigation", { name: "เมนูหน้าร้าน", exact: true })`, links inside the nav by exact name, `getByRole("button", { name: "เปิดเมนู", exact: true })`, the sheet `getByRole("dialog", { name: "เมนู", exact: true })`, `region(page, "ติดต่อ & เดินทาง")`, `region(page, "เวลาเปิด")`. Side by side = the two cards' `boundingBox().y` equal within 1 px and the hours card `x` greater; stacked = hours `y` below contact. "Not hidden under the header" = the heading's `boundingBox().y >=` the header's bottom.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| repro, 1–3 | default | home, forms at 1280 | banner, nav, hrefs, `aria-current`, sticky, scroll targets | `app/frontend/e2e/public-site-header.spec.ts` |
| 4 | 390 | menu sheet | links, close + scroll, `main` fits | same |
| 5–6 | default | home at 1280 / 1024 / 390 | one row vs stacked, card contents, header line | same |
| 7 | `noHours` · `hours: null` | home | no-hours text, no rows, no open-now line | same |
| 8 | default · `mixedCaseName` | footer | text content and upper-case style | same |
| 9 | — | run the locked BRIEF-150 spec | green | `public-site.spec.ts` |

## 7. Run proof  *(runproof)*
As BRIEF-150 §7 with its own copies: Postgres `bar-proof-152-pg` (55152, DB `bar_proof_152`), Redis `bar-proof-152-redis` (56152), API 3153 (`FRONTEND_URL=http://localhost:3152`, Turnstile test secret), web 3152 (`NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3153/api NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA`). Owner sets the venue page (name, address, getting-here, phone, LINE, hours for every day, cover) through ตั้งค่า › หน้าเว็บร้าน. Screenshots, settled: `/events` at 1280 (header + contact / hours row), at 390 (menu sheet open), `/events/book/table` at 1280 (header, จองโต๊ะ current). Then clear every day's hours (all closed) and screenshot the home's hours card ("ยังไม่ได้ตั้งเวลาเปิด"). Teardown by PID and `docker rm -f`.

## 8. UI  *(ui)*
`screens` — CD-20 public header and the contact + hours block. HeroUI v3 + DS tokens; copy from the board except the nav's accessible name (P-1). Decided here, not on the board: the nav name, sticky header, the sheet for the phone menu, the no-hours text, upper-case footer name, the hours card stretching to the contact card's height (the board aligns them to the top — Field asked for the two to "share same row"; equal height keeps the row tidy — Field, in session, 2026-12-14 02:01: Ready), the [LINE] button without a handle (no handle field in `PublicVenue`), the LINE row hint "จองโต๊ะ / ถามอีเวนต์".

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:**
  - `app/frontend/e2e/public-site.spec.ts:173` — the hero's link and the header's nav link are both named "จองโต๊ะ" with the same `href`, so the page-wide locator becomes ambiguous: `await expect(page.getByRole("link", { name: "จองโต๊ะ", exact: true })).toHaveAttribute("href", "/events/book/table");` → `await expect(page.getByRole("main").getByRole("link", { name: "จองโต๊ะ", exact: true })).toHaveAttribute("href", "/events/book/table");` (the header sits outside `main`); nothing else. Own commit, `Approved-by: Field (e2e-change)`. *Source: Field, in session, 2026-12-14 02:01 ("Ready").*
  - `docs/defects/DEFECT-030-…` — the file exists only uncommitted in the main checkout; the seed commit carries it into the branch (as it carries the brief) with Status `In progress` / `Fixed by: BRIEF-152`, and §1 / §5 gain "nav name per BRIEF-152 P-1"; `Fixed (merged)` after merge.
- **Pre-decided:**
  - **P-1 header** — `<header>` (banner) above `main`: `sticky top-0 z-(--z-sticky) h-14 border-b border-line-hairline bg-bg-sunken` (tokens `globals.css:133, :156`; precedents `PosTopBar.tsx:10,12`, `CustomerHeader.tsx:15`); inside a `max-w-5xl` row: the venue name as a `Link` to `/events` with `text-small font-bold uppercase tracking-caps text-text-accent` (text as stored — not a heading, so the hero keeps the only `h1`); on `md` and up `nav aria-label="เมนูหน้าร้าน"` (the board's "เมนูหลัก" is taken: BRIEF-150's locked AC 1 asserts no `navigation "เมนูหลัก"` to prove the POS rail is absent, `public-site.spec.ts:169`); below `md` an icon button "เปิดเมนู" (lucide `Menu`). The name comes from the same `usePublicVenue()` (`usePublicSite.ts:12`, no new query key, one GET as the locked spec counts); while loading **or on a venue error** the bar shows without the name and shows no alert or load error of its own (the locked AC 6 expects exactly one alert). *Source: board `showPub` header; nav name and sticky: Cowork proposal.*
  - **P-2 nav items** — `_lib/public-nav.ts`: อีเวนต์ (`/events` page → `#events`, else `/events#events`), เกี่ยวกับร้าน (`#about` / `/events#about`), จองโต๊ะ (`/events/book/table`), เหมาร้าน (`/events/book/whole-bar`), ติดต่อ (`#contact` / `/events#contact`); active: `/events` → อีเวนต์, `/events/book/table` → จองโต๊ะ, `/events/book/whole-bar` → เหมาร้าน; active item `aria-current="page"` + accent, others muted (board colours). Every item is a `Link` with an `href` typed `Route` (typed routes accept `#x` and `/events#x`; precedent `BookingCards.tsx:2,38`) — a plain `<a>` to `/events#…` would reload, lose the query cache and land before the sections exist, and trips `@next/next/no-html-link-for-pages`. Any other path (e.g. T⑤'s future ticket page): no item active. *Source: board `pubNav`.*
  - **P-3 phone sheet** — mounted only while open (`{open ? <PublicNavSheet … /> : null}`, as `CallStaffButton.tsx:18`; the locked spec's `getByRole("dialog")` at `public-site.spec.ts:295` must stay unique); HeroUI v3 `Drawer` as `CallStaffSheet.tsx:64-97`: `Drawer.Backdrop isOpen` → `Content placement="bottom"` → `Dialog` → `Heading` "เมนู" (names the dialog); the five links stacked, `min-h-11` each, current marked; a link's `onClick` closes the sheet and the `Link` navigates / scrolls. *Source: board phone `IconButton icon="menu"`; sheet: Cowork proposal.*
  - **P-4 contact + hours row** — the `ติดต่อ & เดินทาง` section (`id="contact"`, `scroll-mt-20`) holds both cards in `flex flex-col gap-3 lg:flex-row lg:items-stretch`: contact card `lg:min-w-0 lg:flex-1`, hours card `lg:w-80 lg:shrink-0` (320 px; arbitrary `px` values are banned by `eslint.config.mjs:5`, FE-10); below `lg` one column, contact first. `HoursCard` takes `hours: VenueHours | null` and `now`, moves into `ContactSection` (which gains `now`), and `PublicHome.tsx:40` is removed. The contact card renders only when it has a row or a button; the nav's เกี่ยวกับร้าน link stays even when the about section is absent. Contact card rows (icon + text, board `PH.contact`): address + `gettingHereNote` · phone number (text, nothing else) · "LINE" + hint "จองโต๊ะ / ถามอีเวนต์" (text) · Instagram / Facebook links (as today); each row only when its field is set; then one button row: [เปิดแผนที่] (`mapUrl`, new tab) · [โทร {phone}] (`tel:`) · [LINE] (`lineOaUrl`, new tab) — each link appears once in the section (BRIEF-150's locked AC 5 uses single-match locators for these hrefs). Hours card = `section aria-labelledby` its own `h3` with text exactly "เวลาเปิด" (keeps `region "เวลาเปิด"` exact for the locked spec, `public-site.spec.ts:271, :319`); the today line is a `<p>` sibling between the `h3` and the `ul` — never inside either (inside the `h3` changes the region name; as an `li` breaks the 7-row count); then the 7 rows as today. `AboutSection` (`AboutSection.tsx:11`) gets `id="about"` and `scroll-mt-20`; `EventsSection` `scroll-mt-4` → `scroll-mt-20` (80 px clears the 56 px header). *Source: board block; ids: Cowork proposal.*
  - **P-5 no hours set** — `hours` null or every day `closed` → the hours card shows "ยังไม่ได้ตั้งเวลาเปิด" (muted) instead of the header line and rows; `openNowLine` (`_lib/hours.ts:15-26`) already returns null when no day opens (`nextOpenLine` :28-34, null at :33) — keep and unit-test it. The no-hours text is a `<p>` too. *Source: Cowork proposal (BRIEF-139 O-1: the first venue-page save stores every day closed).*
  - **P-6 today line** — `todayLine(hours, now)`: the Bangkok calendar day's row (same day as the bold row), `` `วันนี้ ${pick(WEEKDAYS_SHORT, weekday)} ${open} – ${close}` `` (`WEEKDAYS_SHORT` already ends in ".", `bangkok.ts:7`) → "วันนี้ พฤ. 18:00 – 02:00", or "วันนี้ปิด". *Source: board `PH.today`.*
  - **P-7 footer name** — the name inside the © line gets the hero's `uppercase` class with the text content kept exactly `© {name} · {address}` (locked `public-site.spec.ts:293` reads text content), e.g. `© <span className="uppercase">{name}</span>{` · ${address}`}`. *Source: BRIEF-150 audit Suggest #1.*
  - **P-8 mock controls** — `noHours` (every day `closed: true`), `noHoursNull` (`hours: null`), `mixedCaseName` (`name: "The Loft Bar"`), read like the BRIEF-150 controls. *Source: §6.*

## 10. Dry Run — walk the build steps (before Ready)
Walk by a fresh subagent on `origin/main` `301241b`, 2026-12-14, read-only. **Every assertion of the locked `public-site.spec.ts` checked against the new header, nav, sheet and contact row: only `:173` changes** (hero + nav link both "จองโต๊ะ"); the rest holds with the rules marked below. Gaps closed in Rev 2:
| Step | Gap | Closed by |
|---|---|---|
| seed | DEFECT-030 is uncommitted in the main checkout, not on `origin/main` | §4, §9: the seed commit carries it |
| 2 | header classes (`bg-sunken`, z-index token, tracking) · header on a venue error (locked AC 6 expects one alert) · cross-page hash links as `<a>` reload before the sections exist and trip lint · inactive paths · sheet mount (locked `getByRole("dialog")` uniqueness) · commit order vs the locked spec | P-1, P-2, P-3, Step 2 order |
| 3 | `#about` had no scroll margin (AC 2 would fail) · arbitrary `320px` banned by lint · "same height" differs from the board · today-line placement (inside `h3` breaks the region name; as `li` breaks the 7-row count) · LINE / phone row copy · empty contact card · HoursCard props and `PublicHome.tsx:40` | P-4, §8 "decided here" |
| 1 | double dot in "พฤ.." · wrong line refs · control names disagreed | P-5, P-6, AC 7, §4 |
| 4 | footer text content must stay exact | P-7 |
| 5 | web env not spelled out | §7 |
Verified (no change): `getByRole("banner")` matches a `<header>` nested in a `div` (the form page's `<header>` sits inside `main`, so the banner stays unique); sticky works (no overflow ancestor); HeroUI 3.2.6 `Drawer` with `Drawer.Heading` names the dialog; Thu 19:56 → "วันนี้ พฤ. 18:00 – 02:00"; all days closed → `openNowLine` null; nav "เมนูหน้าร้าน" does not match the locked "เมนูหลัก" check.
Whole-brief: **A** gates exist, `check-brief.sh` pass · **B** BRIEF-150 merged (#229); BRIEF-146 (draft) will inherit the header — its spec must scope "จองโต๊ะ" / "LINE" locators · **C** CD-20 snapshot unchanged · **D** run proof feasible · **E** Read list sections exist.
`Reviewed: subagent · general-purpose · BR gaps 19 closed · 2026-12-14`

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write `public-site-header.spec.ts` (repro + AC 1–8) → run red → lock commit, that spec only | red output in handoff |
| 1 | `_lib/public-nav.ts`, `todayLine` / no-hours rule in `_lib/hours.ts`, mock controls (+ unit tests) | unit green |
| 2 | First the `public-site.spec.ts:173` edit in its own commit (§9; green on `main` too), then `PublicHeader` + `PublicNavSheet` in `PublicShell` | AC 1–4 green; `public-site.spec.ts` green |
| 3 | Contact + hours row, ids, no-hours state | AC 5–7 green |
| 4 | Footer name | AC 8 green |
| 5 | Local gates + run proof + settled screenshots; DEFECT-030 status | all green, CI green on S |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 2 | 2026-12-14 | **Ready** — Field, in session, 02:01: `public-site.spec.ts:173` e2e-change and equal-height cards approved |
| 2 | 2026-12-14 | Dry Run gaps closed (§10): only `public-site.spec.ts:173` changes; header classes and error state, `Link` for every nav item, sheet mounted while open, `#about` scroll margin, flex row (no arbitrary px), today line as a `<p>`, footer text content kept, DEFECT-030 carried by the seed |
| 1 | 2026-12-14 | Initial draft (Cowork). Field, in session: header nav from the board (DEFECT-030), contact and hours "share same row", standby for the build; no "เมนู" link (assumption: R18, question unanswered) |
