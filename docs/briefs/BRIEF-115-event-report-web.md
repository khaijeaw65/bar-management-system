# BRIEF-115 — The owner sees whether an event night paid off: event report screen (events W8)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) R2 · [design](../features/events-reservations/design.md) *Slices* W8 · [ui](../features/events-reservations/ui.md) CD-20 `cms` ·11–15 |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-109 (E⑧ report API, merged #177) · BRIEF-111 (W1a events list, merged #188) · **Unblocks** none |
| **Sections on** | `e2e` `runproof` `ui` |
| **UI** | screens (CD-20 rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: standard / high · audit: standard / medium |
| **Flags** | none hard (web only, on the built E⑧ API; no backend, contract or schema change) |

## 1. Goal
The owner or manager (`event:manage`) opens an event from การจอง › อีเวนต์ and sees its night report: takings inside the event's time window, the average of the last normal same weekdays (no event) in the same window, the difference in baht and %, and what is left after the performer fee. When fewer normal weeks exist, or bills from the window are still open, the screen says so. Requirement: R2.

## 2. Scope
**In:**
- A **รายงาน** button on event rows and cards (P-1).
- Report page `/pos/reservations/events/[id]/report` (`cms` ·11, ·12, ·13, ·14, ·15): header with back, 4 tiles, baseline weeks table, summary, alerts, unavailable / not found / error states, phone layout.
- Mocks, unit tests for the display rules, Playwright specs.

**Out:** any backend or contract change · cancelling events · W4 bookings · ticket sales numbers (T④ report, later) · exporting the report.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Event rows: published + started (running or ended, any kind incl. ส่วนตัว) · draft · cancelled · published not started | "รายงาน" button (chart-column icon, `aria-label="รายงาน {title}"`) on the first only, on table rows and phone cards; it opens `/pos/reservations/events/<id>/report` (P-1) |
| 2 | Report page loads for an ended event with 4 normal weeks (board numbers) | page header crumb "การจอง › อีเวนต์ › รายงาน", title "รายงาน · {title} {ศ. 4 ธ.ค.}", back to the list; tiles in board order: ยอดช่วงงาน ฿38,400.00 ("ศ. 4 ธ.ค. 21:00–02:00") · ฐาน (เฉลี่ย 4 สัปดาห์) ฿29,100.00 ("ศุกร์ปกติ") · เทียบฐาน +32.0 % ("+฿9,300.00", up tone) · หลังหักค่านักดนตรี ฿6,300.00 ("ค่านักดนตรี ฿3,000.00") (`cms` ·11) |
| 3 | Same report: weeks table and summary | "ฐานเทียบ: ศุกร์ปกติ 4 สัปดาห์ล่าสุด (ไม่มีอีเวนต์)" · "ช่วงเวลาเดียวกัน 21:00–02:00"; one row per returned week, oldest first (the API sends newest first; the screen reverses it, as the board lists them — P-3): date + revenue, or "— ข้าม (มีอีเวนต์)" / "— ข้าม (ก่อนเริ่มขาย)" with "—"; summary "สรุป · ยอดช่วงงาน − ฐาน − ค่านักดนตรี": ยอดช่วงงาน · − ฐานเฉลี่ย · − ค่านักดนตรี · **ส่วนเพิ่มสุทธิ** (P-3) |
| 4 | `weeksUsed` 2 (1–3) | ฐาน tile label "ฐาน (เฉลี่ย 2 สัปดาห์)", table header "… 2 สัปดาห์ล่าสุด …", info Alert "ใช้ 2 สัปดาห์ที่มี" + "ร้านมี{weekday}ปกติ (ไม่มีอีเวนต์) แค่ 2 สัปดาห์ — ฐานจะแม่นขึ้นเมื่อครบ 4" (`cms` ·12; weekday per P-3) |
| 5 | `weeksUsed` 0 (`average` null) | ยอดช่วงงาน tile filled; ฐาน · เทียบฐาน · หลังหักค่านักดนตรี show "—"; info Alert "ยังไม่มีศุกร์ปกติให้เทียบ — ตัวเลขเทียบจะขึ้นเมื่อมีวันปกติอย่างน้อย 1 สัปดาห์"; summary shows only ยอดช่วงงาน and − ค่านักดนตรี (P-4) |
| 6 | `final` false (running event, or `openBills` > 0) | warning Alert "ตัวเลขยังไม่สุดท้าย" + "มีบิลช่วงงานที่ยังไม่ปิด {n} บิล — ตัวเลขอัปเดตเมื่อปิดบิลครบ" (n = `openBills`; `openBills` 0 and running → "อีเวนต์ยังไม่จบ — ตัวเลขอัปเดตเมื่อจบงานและปิดบิลครบ") (`cms` ·13, P-5) |
| 7 | Negative result: revenue below baseline (Halloween fixture) | เทียบฐาน "−12.4 %" with "−฿2,550.00" in down tone; หลังหักค่านักดนตรี "−฿2,550.00" in down tone (P-3) |
| 8 | API 409 `EVENT_REPORT_UNAVAILABLE` (`reason` draft · cancelled · not_started) · 404 · 500 · delayed | in-page message "ยังดูรายงานอีเวนต์นี้ไม่ได้" + "อีเวนต์นี้ยังเป็นร่าง" / "อีเวนต์นี้ถูกยกเลิก" / "อีเวนต์ยังไม่เริ่ม" + back button · "ไม่พบอีเวนต์" + back · `LoadError` + ลองอีกครั้ง · skeleton (P-6) |
| 9 | Staff without `event:manage` opens the URL | shared denied screen (`RequirePermission`, `cms` ·14) |
| 10 | Viewport 390 | tiles 2 × 2, table and summary full width, header back works (`cms` ·15); 1024 desktop layout |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/lib/api/events.ts` | + `getEventReport(id)` (`GET /events/:id/report`, `EventReportSchema`) |
| `app/frontend/src/mocks/events.ts` | + report handler, fixtures, `reportMode` control (P-7); only this mock serves the URL; `mocks/handlers.ts` already spreads `eventsHandlers` (no edit) |
| `app/frontend/src/app/pos/reservations/events/_lib/row.ts` (+ new `row.test.ts`) | + `canReport(event, now)` (P-1) |
| `app/frontend/src/app/pos/reservations/events/_lib/when.ts` (+ test) | + `formatDay(iso)` → "ศ. 4 ธ.ค." (the date part of `formatWhen`) |
| `app/frontend/src/app/pos/reservations/events/_components/EventsTable.tsx` · `EventCards.tsx` · new `ReportButton.tsx` | button next to แก้ไข; actions column `w-20` → `w-28` (two 44 px icon buttons) |
| `app/frontend/src/app/pos/reservations/events/[id]/report/page.tsx` · `_components/**` (incl. local `ReportHeader`, `ReportTile`) · `_hooks/**` · `_lib/report-view.ts` (+ test) (new) | page, tiles, weeks table, summary, alerts, states; pure display rules (P-2–P-5). Header and tile are local: `stock/purchasing/_components/PageHeader.tsx` and `reports/_components/StatTile.tsx` stay where they are (FE-08; `StatTile` takes a numeric % delta only) |
| `app/frontend/e2e/events-report.spec.ts` (new) | §6 |
| `docs/features/events-reservations/design.md` (§9 unlock) | Step 7 sync only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | R2 | the rule |
| `docs/features/events-reservations/design.md` | Decisions: *Event report baseline* · Contract additions PS8 · Code map row `event-report.service.ts` … · *Slices* W8 | what the numbers mean |
| `docs/features/events-reservations/ui.md` | Screen × State row *Event report* · Action-table row *Event report* · Messages: "Report:" line | states + copy |
| `docs/features/events-reservations/design-source/CD-20/project/` | `Cms3.dc.html` ·11–15 · `Screen.dc.html` `RP` block (lines ~148–154) and the `isReport` template · `PAGES.report` (crumb, back) | look + copy |
| `app/packages/contracts/src/schemas/events.ts` | `EventReportSchema`, `EventReportWeekSchema`, `EventReportUnavailableDataSchema` | shape |
| `app/backend/src/modules/events/application/event-report.service.ts` | `report`, `toWeek`, `buildReport` (null rules, `final`) | exact behaviour the mock copies |
| `app/frontend/src/app/pos/reservations/events/**` (BRIEF-111) | `_lib/row.ts`, `_lib/when.ts`, `EventsTable.tsx`, `EventCards.tsx`, `EditButton.tsx`, `mocks/events.ts` | where the button and mock go |
| `docs/handoffs/BRIEF-111.md`, `BRIEF-112.md` | *Questions the brief did not answer*, *Fix round 1* | e2e lessons (alert filter, 390 checks `main`, nav wait) |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one at a time):
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/contracts typecheck
pnpm --filter @bar/backend typecheck
```

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits the test file only as `test(BRIEF-115): acceptance (red)`. Locked from then on. The spec drives mocks through `window.__posMock.events.control({ kind: "reportMode", mode })` (P-7) and the role through `sessionStorage "pos-mock-role"`. Clock: `page.clock.setFixedTime(new Date("2026-12-10T11:00:00Z"))` (18:00 Bangkok) before `page.goto`; the 22:00 cases set `new Date("2026-12-10T15:00:00Z")` before their own `page.goto` (never moved mid-page — `useNow` re-reads only each minute). Fixture weeks below are written in API order, **newest first**; the screen shows them oldest first. Alerts are found with `getByRole("alert").filter({ hasText })` (Next's route announcer is also an alert — BRIEF-112 handoff). At 390, layout checks measure `main` (the shared top bar overflows — BRIEF-112 *Outside* #1).

**Fixtures** (added to the BRIEF-111 event set in `mocks/events.ts`; report bodies keyed by event id):
| Event (BRIEF-111 fixture) | Report fixture |
|---|---|
| Live jazz — Somchai Trio (ศ. 4 ธ.ค. 21:00–02:00, ended, fee 3000.00) | board numbers: revenue 38400.00, `performerFee` 3000.00, weeks ศ. 27 พ.ย. 27000.00 · ศ. 20 พ.ย. skipped `event` · ศ. 13 พ.ย. 31400.00 · ศ. 6 พ.ย. 30200.00 · ศ. 30 ต.ค. 27800.00 → `weeksUsed` 4, average 29100.00, `vsBaseline` 9300.00, `vsBaselinePercent` "32.0", `netAfterPerformer` 6300.00, `openBills` 0, `final` true |
| Halloween Night (อา. 29 พ.ย. 21:00–02:00, ended, fee null) | revenue 18000.00, `performerFee` "0.00" (API turns a null fee into "0.00"), 8 weeks: อา. 22 พ.ย. 20100.00 · อา. 15 พ.ย. 21000.00 · อา. 8 พ.ย. · 1 พ.ย. · 25 ต.ค. · 18 ต.ค. · 11 ต.ค. · 4 ต.ค. all skipped `before_first_sale` → `weeksUsed` 2, average 20550.00, `vsBaseline` -2550.00, `vsBaselinePercent` "-12.4", `netAfterPerformer` -2550.00, `final` true |
| Acoustic Thursday — Fon & Pete (พฤ. 10 ธ.ค. 21:00–01:00, fee 2500.00; opened at 22:00) | revenue 9200.00, `performerFee` 2500.00, weeks พฤ. 3 ธ.ค. 8100.00 · 26 พ.ย. 7900.00 · 19 พ.ย. 8200.00 · 12 พ.ย. 7800.00 → average 8000.00, `vsBaseline` 1200.00, `vsBaselinePercent` "15.0", `netAfterPerformer` -1300.00, `openBills` 2, `final` false |
| Live jazz with `reportMode: "noBaseline"` | revenue 38400.00, `performerFee` 3000.00, 8 weeks all skipped `before_first_sale`, `weeksUsed` 0, average / `vsBaseline` / `vsBaselinePercent` / `netAfterPerformer` null, `final` true |
| any other event, by rule (as `event-report.service.ts`): draft → 409 `reason` "draft" · cancelled → "cancelled" · `startsAt` after the clock → "not_started" | Vinyl Night vol.4 (draft) · งานเลี้ยงบริษัท (เหมาร้าน) (cancelled) · Vinyl Night vol.3 (starts ส. 12 ธ.ค.) opened by direct URL; unknown id → the mock's existing 404 "ไม่พบอีเวนต์" |

Titles in the spec are the full fixture titles (`mocks/events.ts:44-51`). The fixture set has no started private event, so "any kind incl. ส่วนตัว" in P-1 is proven by `row.test.ts`, not e2e.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | fixtures, clock 18:00 · then a new page at 22:00 | read rows (1280) and cards (390); click รายงาน on Live jazz | 18:00: รายงาน only on Live jazz (default chip) and Halloween (จบแล้ว chip), none on Acoustic Thursday / drafts / cancelled / future; 22:00: Acoustic Thursday has รายงาน and แก้ไข; URL `/pos/reservations/events/<id>/report` | `e2e/events-report.spec.ts` |
| 2–3 | Live jazz report | open | header, 4 tiles values + deltas, table rows incl. the skipped row, summary 4 lines with ส่วนเพิ่มสุทธิ ฿6,300.00 | same |
| 4 | Halloween report | open | "ฐาน (เฉลี่ย 2 สัปดาห์)", "อาทิตย์ปกติ", info Alert "ใช้ 2 สัปดาห์ที่มี" + "ร้านมีอาทิตย์ปกติ (ไม่มีอีเวนต์) แค่ 2 สัปดาห์ — …", two rows "— ข้าม (ก่อนเริ่มขาย)" | same |
| 5 | Live jazz + `reportMode: "noBaseline"` | open | "—" in 3 tiles, info Alert "ยังไม่มีศุกร์ปกติให้เทียบ …", summary without the ฐาน line | same |
| 6 | Acoustic Thursday, clock 22:00 | open | warning Alert with "2 บิล"; หลังหักค่านักดนตรี "−฿1,300.00" down | same |
| 7 | Halloween report | open | "−12.4 %", "−฿2,550.00" with `data-tone="down"` on both comparison tiles | same |
| 8 | direct URLs for draft / cancelled / not-started ids · unknown id · `reportMode: "error"` then `null` + ลองอีกครั้ง · `reportMode: "delay"` | open | reason copy + back · ไม่พบอีเวนต์ · `LoadError` then the report after retry · skeleton (`aria-busy`) | same |
| 9 | role staff | open a report URL | denied screen, no tiles | same |
| 10 | 390 · 1024 | open Live jazz report | tiles in 2 columns at 390, `main` fits; 1024 one row of 4 | same |

## 7. Run proof  *(runproof)*
As BRIEF-099 §7 (throwaway DB `bar_proof_115` in all four places, health polling, web `:3010`, API `:3011`, demo login), plus `pnpm seed:demo-history` after `seed:menu` so normal weeks have sales. Then, owner, through the API:
```bash
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
# an open event last Friday 21:00–02:00 inside the seeded history, fee 3000.00, then publish (dates: the builder picks the latest Friday the seed covers — record it)
curl -s -b /tmp/o localhost:3011/api/events/<id>/report | jq '.data | {revenue, baseline: .baseline.average, weeksUsed: .baseline.weeksUsed, vsBaselinePercent, netAfterPerformer, final}'
```
Then in the browser: การจอง › อีเวนต์ › จบแล้ว → รายงาน on that event → the tiles show the same numbers as the curl (screenshot). Record raw output when a path returns `null`. If the seed leaves no normal week in range, record that and show the AC 5 state live instead. Screenshots: one per screen AC from the e2e runs at 1280 / 390 (+ 1024 for AC 10), plus the live one.

## 8. UI  *(ui)*
`screens` — CD-20 rev 6: `cms` ·11 (report), ·12 (2-week baseline), ·13 (not ended), ·14 (denied), ·15 (390). HeroUI v3 + DS tokens; copy from `Screen.dc.html` `RP` unless a P-item says otherwise. Not on the board, decided here: the รายงาน button rule (P-1), the 0-week state (P-4), the "ก่อนเริ่มขาย" skip label (P-3), the running-with-0-open-bills copy (P-5), the unavailable / 404 states (P-6). Token drift `docs/features/stock/ui.md` D1 / D2 applies: map board `var(--…)` to the existing Tailwind utilities (FE-10).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `docs/features/events-reservations/design.md` — Step 7 only: *Slices* W8 row (append " · **built — BRIEF-115**" to its Slice cell, as the W1 row does), Code map row `app/frontend/src/app/pos/reservations/**` (add "event report `events/[id]/report`"), and the *As-is* line "screens W1–W8 not built yet" → "screens: W1 (BRIEF-111, 112) and W8 (BRIEF-115) built; W2–W7 not yet".
- **Pre-decided:**
  - **P-1 report button** — `canReport(event, now)` = `status === "published"` and `Date.parse(startsAt) ≤ now`, any kind (incl. ส่วนตัว). Shown on table rows (actions cell, before แก้ไข when both apply; column `w-28`) and phone cards. `aria-label="รายงาน {title}"`, lucide `ChartColumn` icon (board `EV` `report`). Link `` `/pos/reservations/events/${id}/report` as Route `` (typedRoutes on; precedent `NotificationBell.tsx:46`). Page = `[id]/report/page.tsx` with async `params` as `stock/[id]/page.tsx`. *Source: Field, in session, 2026-12-12.*
  - **P-2 header** — crumb "การจอง › อีเวนต์ › รายงาน" and back (board `PAGES.report`, `back: S === 'report'`); title "รายงาน · {title} {formatDay(startsAt)}" (e.g. "รายงาน · Live jazz — Somchai Trio ศ. 4 ธ.ค."); the event title comes from the events list query (`EVENTS_KEY`, `useEvents.ts:6`) by id — the report body has no title; while the list loads or lacks the id the title is "รายงาน · {formatDay(startsAt)}". Until the report has loaded, and in the unavailable / not-found / error states, the title is "รายงาน". Weekday and dates always come from the report's `startsAt` / `endsAt`. Header = a local `ReportHeader` (back link to `/pos/reservations/events`, crumb, h1), same shape as `stock/purchasing/_components/PageHeader.tsx`. The sub-tab bar stays (layout). *Source: board; title source: Cowork proposal.*
  - **P-3 numbers** — money via `formatTHB` (`lib/utils/format.ts:6`) on the absolute value; signed values: `vsBaseline` is prefixed "+" or "−"; `netAfterPerformer` takes "−" when negative and no sign otherwise (U+2212, built by hand — `formatTHB` would print a hyphen); both carry `data-tone` "up" (> 0, `text-success-fg`) / "down" (< 0, `text-text-danger`) / "neutral" (0 or null, `text-text-muted`), the same classes as `StatTile`'s delta; on the หลังหักค่านักดนตรี tile the tone is on the value, and the ค่านักดนตรี line stays muted; `vsBaselinePercent` "32.0" → "+32.0 %", "-12.4" → "−12.4 %". Full weekday names (a table in `report-view.ts`: อาทิตย์ จันทร์ อังคาร พุธ พฤหัสบดี ศุกร์ เสาร์) from the Bangkok start, in "ฐาน … {weekday}ปกติ" and the alerts; window "ช่วงเวลาเดียวกัน HH:MM–HH:MM" from `splitRange` (`when.ts`). Week rows: shown **oldest first** (API order reversed); date as `formatDay`; `skipped "event"` → "{date} — ข้าม (มีอีเวนต์)", `"before_first_sale"` → "{date} — ข้าม (ก่อนเริ่มขาย)", value "—" in `text-text-faint`. *Source: board `RP`; skip label: Field, in session, 2026-12-12.*
  - **P-4 no baseline** — `average === null`: tiles ฐาน · เทียบฐาน · หลังหักค่านักดนตรี show "—" (delta lines hidden; the ฐาน tile label is "ฐาน" and the table header "ฐานเทียบ: {weekday}ปกติ (ไม่มีอีเวนต์)", with no week count; other labels kept); info Alert "ยังไม่มี{weekday}ปกติให้เทียบ — ตัวเลขเทียบจะขึ้นเมื่อมีวันปกติอย่างน้อย 1 สัปดาห์"; summary lines: ยอดช่วงงาน and − ค่านักดนตรี only. `weeksUsed` 1–3 → the board's info Alert with the number. Info alerts use HeroUI `Alert status="accent"` (repo precedent `VarianceView.tsx:37`), the not-final one `status="warning"`. *Source: Field, in session, 2026-12-12.*
  - **P-5 not final** — `final === false`: warning Alert title "ตัวเลขยังไม่สุดท้าย"; body "มีบิลช่วงงานที่ยังไม่ปิด {openBills} บิล — ตัวเลขอัปเดตเมื่อปิดบิลครบ" when `openBills > 0`, else "อีเวนต์ยังไม่จบ — ตัวเลขอัปเดตเมื่อจบงานและปิดบิลครบ". Both alerts (P-4 / weeks and P-5) may show together, warning first. No polling; React Query defaults (refetch on window focus). *Source: board `RP.alert`; 0-bill copy: Cowork proposal.*
  - **P-6 errors** — 409 `EVENT_REPORT_UNAVAILABLE`: an in-page empty state (not a Toast) "ยังดูรายงานอีเวนต์นี้ไม่ได้" + reason line (draft "อีเวนต์นี้ยังเป็นร่าง" · cancelled "อีเวนต์นี้ถูกยกเลิก" · not_started "อีเวนต์ยังไม่เริ่ม") + "กลับไปหน้าอีเวนต์"; 404 → "ไม่พบอีเวนต์" + the same back button; other errors → `LoadError` with retry. The report query uses `retry: false` (as the BRIEF-111 queries) and reads `ApiError.code` + `data` parsed with `EventReportUnavailableDataSchema`. *Source: API (`event-report.service.ts` reasons); copy: Cowork proposal.*
  - **P-7 mock control** — `{ kind: "reportMode", mode: "noBaseline" | "error" | "delay" | null }`, sticky like the list's mode control, added to `EventsControl`, `defaults` and `resetEvents` in `mocks/events.ts`; "error" answers 500 until set back to null; "delay" holds the answer 1.5 s. *Source: Cowork proposal (existing control pattern, `mocks/events.ts:92-136`).*

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`origin/main` `7b7f07d`).
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | `e2e/events-report.spec.ts` (new) | `__posMock.events` (`mocks/events.ts:114`), role switch, `page.clock` (BRIEF-111) | control names → P-7 · clock moves → §6 (new page per clock, `useNow` reads each minute, `useNow.ts:8`) |
| 1 | `lib/api/events.ts:11-43`, `mocks/events.ts` | `EventReportSchema` (contracts), `apiGet` (`client.ts:173`), `ApiError` (`errors.ts:5`), `notFound()` (`mocks/events.ts:132`), fixture ids `eventId(n)` | control shape → P-7 · events without a fixture → rule row in §6 · 409 `data` via `json()` (`:125`) |
| 2 | `_lib/report-view.ts`, `row.ts`, `when.ts` (+ tests) | `hasEnded` (`filter.ts`), `formatTHB` (`format.ts:6`), `splitRange` / `formatWhen` (`when.ts:31`) | **weeks order: API newest first (`event-report.service.ts:49`) vs board oldest first** → P-3 reverses · weekday full names → P-3 table · date part → `formatDay` · U+2212 sign → P-3 |
| 3 | `EventsTable.tsx:28,46-48`, `EventCards.tsx:19`, `ReportButton.tsx` (new) | `EditButton.tsx` pattern; lucide `ChartColumn` (used in `PosRail.tsx`) | actions cell 80 px → `w-28` (P-1) · icon → P-1 |
| 4 | `[id]/report/**` (new) | `stock/[id]/page.tsx` (async params), `as Route` (`NotificationBell.tsx:46`), `EVENTS_KEY` (`useEvents.ts:6`), `RequirePermission` + `pos-routes.ts:20` | `PageHeader` / `StatTile` in other routes (FE-08; `StatTile` numeric delta only) → local `ReportHeader` / `ReportTile` (code map) · Alert "info" → `status="accent"` (P-4) · tone classes → P-3 |
| 5 | same | `LoadError`, HeroUI `Skeleton`, `EventReportUnavailableDataSchema` | `retry: false`, code / data parsing → P-6 · skeleton shape → Builder's choice |
| 6 | layout | board `RP.tileCols` 4 / 2 | breakpoint → Builder's choice |
| 7 | `design.md:15,146,206` | lines exist | W8 cell to edit → §9 |

**Fixture and arithmetic checks:** titles / dates match `mocks/events.ts:44-51`; every weekday checked against the 2026 calendar; Live jazz (27800 + 30200 + 31400 + 27000) / 4 = 29100.00, +9300.00, "32.0" (`percentAgainst`, half away from zero), net 6300.00; Halloween (21000 + 20100) / 2 = 20550.00, −2550.00, "-12.4", fee "0.00" (`event-report.service.ts:73`); Acoustic set to explicit numbers (fee 2500.00); AC 7 corrected (was −12.5 % / ฿3,600.00); Halloween lists all 8 API rows (the API returns up to 8 candidates when fewer than 4 are usable).

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook split, query key | inside `[id]/report/**`; key under `["events", …]`; FE-30 / 31 / 32 |
| Skeleton shape | HeroUI `Skeleton`, `aria-busy="true"` on the container |
| Tile grid breakpoint | 2 columns on phone, 4 from the desktop breakpoint already used in BRIEF-111 |

| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | frontend / contracts / backend package scripts; `check-brief.sh` exit 0 | pass |
| B | Depends-on merged · overlap | BRIEF-109 (#177), BRIEF-111 (#188) on `origin/main`; open 113 / 114 touch none of `mocks/events.ts`, `reservations/**`, `lib/api/events.ts`; `handlers.ts:698` already spreads `eventsHandlers` | pass |
| C | Design snapshot; tokens | CD-20 `Cms3` ·11–15, `Screen.dc.html` `RP` (:148-154), `PAGES.report` (:224); D1 / D2 drift line in §8 | pass |
| D | Run proof feasible | `seed:demo-history` refuses only production (`demo-history.ts:47-49`), fills 30 business days to yesterday (`:27,52`), Fri volume (`plan :14`); `POST /events` takes a past start (only end > start); demo login (`auth.controller.ts:117`); weeksUsed 3–4 likely, fallback to AC 5 written | pass |
| E | Read list sections exist | requirements R2 (:46); design E4 (:34), PS8 (:105), report row (:121), W8 (:206); ui.md (:42, :75); CD-20 boards; BRIEF-111 / 112 handoffs on main | pass |

`Reviewed: subagent · standard · BR gaps 14 closed · 2026-12-12`

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write `e2e/events-report.spec.ts` from §6 → run red (assertions, not import errors) → lock commit, spec file only | red output in handoff |
| 1 | `getEventReport` in `lib/api/events.ts`; report handler, fixtures and controls in `mocks/events.ts` | typecheck green |
| 2 | `_lib/report-view.ts` (P-3–P-5 pure rules: tiles, rows oldest first, summary, alerts) + `canReport` in `row.ts` + `formatDay` in `when.ts`, with unit tests (`row.test.ts` covers a started private event) | unit green |
| 3 | รายงาน button on table rows and cards | AC 1 green |
| 4 | Report page: header, tiles, weeks table, summary, alerts | AC 2–7 green |
| 5 | States: unavailable reasons, 404, error, skeleton, denied | AC 8–9 green |
| 6 | 390 / 1024 layout | AC 10 green |
| 7 | Gates + run proof + screenshots; `design.md` sync per §9 | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork) — report button rule, 0-week state, ก่อนเริ่มขาย label (Field, in session) |
| 2 | 2026-12-12 | Dry Run gaps closed (weeks order newest-first → shown oldest-first, AC 7 numbers, full 8-week Halloween fixture, explicit Acoustic numbers, P-7 control, local header / tile, Alert `accent`, `w-28`, `formatDay`); Field marked **Ready** (in session) |
| 3 | 2026-12-12 | Brief check gaps: no "+" on net after fee, 0-week labels, title before the report loads · Source: Field, session, 2026-12-12 |
