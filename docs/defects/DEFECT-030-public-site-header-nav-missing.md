# DEFECT-030 — The public site has no header bar: no venue name and no nav to อีเวนต์ · เกี่ยวกับร้าน · จองโต๊ะ · เหมาร้าน · ติดต่อ

| | |
|---|---|
| **Status** | In progress |
| **Fixed by** | BRIEF-152 |
| **Surface** | web public — `/events`, `/events/book/table`, `/events/book/whole-bar` (shell `app/frontend/src/app/(public)/events/_components/PublicShell.tsx`) · **Severity** Medium (S2 — guests on a form page have only "กลับหน้าร้าน"; desktop guests cannot jump to contact or booking) |
| **Found** | 2026-12-14 · Field, manual check on local web after BRIEF-150 merged |
| **Should have been caught at** | Dry Run check C (design snapshot vs frontend) and audit U2 — BRIEF-150 §2 listed the home *sections* from board object `PH` but not the public shell's header, which the board draws outside `PH` (`Screen.dc.html` `showPub` header + `pubNav`); the planner wrote the gap and the audit compared sections, not the header |

## 1. Summary
The approved board CD-20 draws a public header on every public page: a 56 px bar on `bg-sunken` with a hairline bottom border, the venue name left ("THE LOFT BAR", accent, letter-spaced), and on desktop a `nav` "เมนูหลัก" with อีเวนต์ · เกี่ยวกับร้าน · จองโต๊ะ · เหมาร้าน · ติดต่อ (the current page in accent); on phone a menu icon button "เปิดเมนู" (nav name per BRIEF-152 P-1). The built pages start straight with the hero (home) or "กลับหน้าร้าน" (forms) — no header, no nav.

## 2. Steps to reproduce
1. Run the web locally (mocks or API), open `http://localhost:<port>/events` at 1280 and at 390.
2. No header bar, no venue name above the hero, no nav links; same on `/events/book/table`.

## 3. Evidence
Field's screenshot 2026-12-14 01:42 (local, real API): `/events` at desktop width opens on the hero with "ร้านของฉัน" and the event cards; no bar above. Board: `docs/features/events-reservations/design-source/CD-20/project/Screen.dc.html` — `<sc-if value="{{showPub}}"><header …>` with `<nav aria-label="เมนูหลัก">` over `pubNav` (`:240`: อีเวนต์, เกี่ยวกับร้าน, จองโต๊ะ, เหมาร้าน, ติดต่อ; active colour per page), phone variant `IconButton icon="menu" label="เปิดเมนู"`.

## 4. Root cause
Spec gap: BRIEF-150 §2 *In* / §3 ACs / §4 code map name `PublicShell` "no POS rail, no login, footer" and the home sections, but no header. The builder followed the brief (`PublicShell.tsx` renders children + footer).

## 5. Fix options
- **A (recommended):** `PublicHeader` in `PublicShell`: venue name (from `GET /public/venue`, as stored, CSS upper-case like the hero) linking to `/events`; desktop `nav "เมนูหลัก"` (nav name per BRIEF-152 P-1: เมนูหน้าร้าน): อีเวนต์ → `/events#events`, เกี่ยวกับร้าน → `/events#about`, จองโต๊ะ → `/events/book/table`, เหมาร้าน → `/events/book/whole-bar`, ติดต่อ → `/events#contact` (active item in accent, `aria-current="page"`); phone: [เปิดเมนู] opens a sheet with the same links (nav name per BRIEF-152 P-1). Section ids on the home. A locked-e2e change only if an existing assertion counts links or headings it would add to (check BRIEF-150's `public-site.spec.ts`). Small web-only brief.
- **B:** phone and desktop both use a single "จองโต๊ะ" button in the bar, no nav. Smaller, but departs from the board.
