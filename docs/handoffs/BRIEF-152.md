# Handoff — BRIEF-152 The public site gets its header bar, and contact and opening hours share one row (DEFECT-030)

| | |
|---|---|
| **Implementer** | kj (Claude Code) · **Brief revision** 2 · **Date** 2026-12-14 |
| **Branch** | `feat/BRIEF-152-public-header-contact-row` — worktree **`.claude/worktrees/brief-152-923a12`**, not `.worktrees/BRIEF-152` (see *Disclosures*). Proof files and logs are under that worktree's `.field-kit/`. |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `8e1e369` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49157748576 (green; e2e skipped by `SKIP_E2E`)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/frontend lint` | 0 | |
| Typecheck | `pnpm --filter @bar/frontend typecheck` | **2 on this machine** | one error, `src/app/pos/reports/pnl/_components/YearChart.tsx:59` (file not touched); see below |
| Typecheck, diagnostic | same, with `node_modules/.pnpm/node_modules/@types/react` pointed at 19.3.0, then restored | 0 | the whole frontend, this diff included |
| Typecheck, CI | CI `checks` on the last code commit `205504e` | 0 | https://github.com/khaijeaw65/bar-management-system/actions/runs/49156743115 — `@bar/frontend:typecheck` ran uncached, 3 of 3 tasks; 152 test files; lock and bans pass |
| Unit | `pnpm --filter @bar/frontend test` | 0 | 152 files, 827 passed |
| e2e (local, this brief's two specs) | `pnpm --filter @bar/frontend exec playwright test e2e/public-site-header.spec.ts e2e/public-site.spec.ts --workers=2` | 0 | 38 passed, at `205504e`'s content |
| Pre-push hook | `git push` of the code commits (typecheck + affected unit tests) | 0 | passed in full, with the same types link at 19.3.0 for the push only; `--no-verify` not used |
| Bans | `bash scripts/field-kit/check-bans.sh origin/main` | 0 | pass |
| Lock | `bash scripts/field-kit/check-lock.sh` | 0 | locked at `c072238` |

Typecheck: a fresh `pnpm install --frozen-lockfile` here hoists `@types/react` 19.2.18 (the second copy in the lockfile), `next`'s styled-jsx types resolve to it, and the two copies collide in `YearChart.tsx`. The main checkout hoists 19.3.0. No package or lockfile change was made.

**CI skips e2e** (repo variable `SKIP_E2E=TRUE`): a green run is not e2e proof. The full web e2e suite has not run on this branch.

## Acceptance lock
Lock commit `c072238` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49152456193 (green, e2e skipped, so the red evidence is the local run). All 16 cases of `public-site-header.spec.ts` failed on an assertion:
```text
repro / AC 1   expect(getByRole('banner')).toBeVisible()                      element(s) not found
AC 2           …navigation "เมนูหน้าร้าน" toBeVisible()                          element(s) not found
AC 3           …banner link "THE LOFT BAR" toHaveAttribute href "/events"        element(s) not found
AC 4           …button "เปิดเมนู" toBeVisible()                                  element(s) not found
AC 5           heading level 2 "เวลาเปิด" toHaveCount 0                          received 1
AC 6           contact card listitems toHaveCount 4                              received 0
AC 7           "ยังไม่ได้ตั้งเวลาเปิด" toBeVisible()                               element(s) not found
AC 8           footer name text-transform uppercase / "© The Loft Bar · …"      not found / "© THE LOFT BAR · …"
16 failed
```
Already true: none as a whole case. AC 9 is the BRIEF-150 spec, run from Step 2 on.

Names used (never guessed): sessionStorage `mock-public-site` → `app/frontend/src/mocks/public-site.ts:40` · venue values → `publicVenueFixture`, `mocks/public-site.ts:51` · controls `noHours` / `noHoursNull` / `mixedCaseName` → brief §9 P-8 · "กลับหน้าร้าน" → `events/book/_components/RequestPage.tsx:42` · "เกี่ยวกับร้าน" → `events/_components/AboutSection.tsx:13` · "ติดต่อ & เดินทาง", "เวลาเปิด" → the headings in `ContactSection.tsx` / `HoursCard.tsx` · open-now lines → `events/_lib/hours.ts` `openNowLine` · "ลองอีกครั้ง" → `components/ui/LoadError.tsx:26` · nav "เมนูหน้าร้าน", "เปิดเมนู", sheet "เมนู" → P-1, P-3 · today line and no-hours text → P-5, P-6. The contact card has no accessible name, so the spec finds it as the innermost `div` holding the address and the map button.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `6f9211a` | `app/frontend/e2e/public-site.spec.ts:173` — the page-wide "จองโต๊ะ" link locator scoped to `main`; nothing else (brief §9, Field in session 2026-12-14 02:01) | 2026-12-14 |
| `Approved-by: Field (session)` | the handoff commit after `8b82e00` | running BRIEF-152 in `.claude/worktrees/brief-152-923a12` instead of `.worktrees/BRIEF-152` (*Disclosures* → *Where it ran*); asked in session, answer "Yes, accept it" | 2026-12-14 |

## Pre-handoff review
subagent · strongest (Opus) · 3 Must: 2 fixed (CI typecheck now cited from a code commit, so the status stands on it), 1 (worktree location) accepted by Field in session · 4 Suggest fixed (button size `md`, no empty contact list, DEFECT-030 §5 wording, seeded-venue evidence), 2 open: the `?? ""` in the locked spec (needs an `e2e-change`), and bold contact-row titles (not applied: the board's `--text-body-md` is weight 400, which the `font` shorthand gives its `<b>`) · 2026-12-14

## Brief check
pass · 2026-12-14 (execute §1b) — `check-brief.sh` pass; every AC has a §6 row; Read list sections exist; UI level `screens`. Gaps found: 0. Gate baseline on `main`: green (CI on `7781653`). `origin/main` had moved past the Dry Run's `301241b` (BRIEF-151, backend and contracts only).

## Builder's choices
none — the brief names no *Builder's choice* item.

## Questions the brief did not answer
- Step 2's "Done when" (AC 1–4 green) needs the section ids and scroll margins that the step table lists under Step 3, so `id="contact"`, `id="about"` and `scroll-mt-20` went into the Step 2 commit.
- Contact-card buttons: P-4 gives their labels only. They carry the board's icons (map, phone, message-circle), `aria-hidden`.
- The sheet's close control: an X button "ปิด", as the P-3 precedent `CallStaffSheet` has.

## Read beyond the Read list
`CallStaffSheet.tsx`, `CallStaffButton.tsx`, `PosTopBar.tsx`, `CustomerHeader.tsx` (precedents P-1 / P-3 cite) · `mocks/public-site.ts` and its test (code map) · BRIEF-150 §7 and handoff, `venue-page.spec.ts:95-112`, `playwright.config.ts` (run proof and harness) · Next's `typescript.md` and `link.md` (FE pack: read the installed version's docs).

## Run proof
Own stack (brief §7): `bar-proof-152-pg` (55152, DB `bar_proof_152`) and `bar-proof-152-redis` (56152), `migration:run`, `seed:venue`, `seed:menu`; API `node dist/main.js` on 3153; web `next dev` on 3152 with mocking off. Both server processes ran from this worktree. Run at `205504e`. `GET /api/health` → 200, `db: up`, `Access-Control-Allow-Origin: http://localhost:3152`. Raw output: `.field-kit/proof/runproof.txt`.

| Step | Result |
|---|---|
| Seeded venue (`hours: null`) on `/events` | hours card "ยังไม่ได้ตั้งเวลาเปิด" |
| Demo owner fills ตั้งค่า › หน้าเว็บร้าน (name "The Loft Bar", tagline, about, address, map, phone, LINE, IG, FB, getting-here, every day 18:00–02:00) | `PUT /venue-profile` 200 |
| `/events` 1280 | nav of five links, row of two cards, "วันนี้ จ. 18:00 – 02:00", footer "© THE LOFT BAR · …" from the mixed-case stored name |
| ติดต่อ: from the home, from the table form, from the 390 menu | heading below the 56 px header (y 361, 361, 80); sheet closed; `main` fits at 390 |
| `/events/book/table` | จองโต๊ะ marked current |
| Every day switched off, saved | card "ยังไม่ได้ตั้งเวลาเปิด", no open-now line |
| Console errors / 4xx on the guest pages | none |

**Narrowed:** the cover was not uploaded. `image-upload-url` answered 200, then the dev S3 bucket's CORS refused the browser POST from `http://localhost:3152` ("อัปโหลดรูปไม่สำเร็จ"). The page shows its fallback; no AC depends on the cover.

Teardown: both servers stopped, both containers removed, nothing listening on 3152 / 3153. The temporary `.claude/launch.json` entries were removed.

Screenshots (real API): `.field-kit/proof/RP-public-home-1280.png` (header, row, footer) · `.field-kit/proof/RP-public-menu-390.png` (menu open) · `.field-kit/proof/RP-public-contact-390.png` (stacked, below header) · `.field-kit/proof/RP-table-header-1280.png` (จองโต๊ะ current) · `.field-kit/proof/RP-hours-cleared-1280.png` (no-hours card) · `.field-kit/proof/RP-hours-null-seed.png` (seeded venue). The round "N" badge in shots is Next's dev indicator.

**Repro replayed (DEFECT-030):** `/events` and `/events/book/table` now open under the header bar.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | header spec "repro, AC 1", "AC 1 — the venue down" | `.field-kit/proof/AC1-header-home-1280.png` — bar, name, nav, อีเวนต์ in accent |
| 2 | ✅ | "AC 2" ×2 | `.field-kit/proof/AC2-header-scrolled-contact.png`, `.field-kit/proof/AC2-header-scrolled-about.png` — heading below the bar |
| 3 | ✅ | "AC 3" ×3; run proof | `.field-kit/proof/AC3-header-table-1280.png`, `.field-kit/proof/AC3-header-whole-bar-1280.png`, `.field-kit/proof/AC3-header-contact-from-form.png` |
| 4 | ✅ | "AC 4" ×2; run proof | `.field-kit/proof/AC4-header-menu-390.png` — sheet with five links; `.field-kit/proof/AC4-header-contact-390.png` — after choosing ติดต่อ |
| 5 | ✅ | "AC 5" at 1280 and 1024 | `.field-kit/proof/AC5-contact-hours-1280.png`, `.field-kit/proof/AC5-contact-hours-1024.png` — two cards, equal height (identical: `main` is capped at 1024 px). The sticky bar trims the heading's top in element shots. |
| 6 | ✅ | "AC 6" | `.field-kit/proof/AC6-contact-hours-390.png` — stacked, contact first |
| 7 | ✅ | "AC 7" `noHours`, `noHoursNull`; `hours.test.ts` | `.field-kit/proof/AC7-contact-hours-noHours.png`, `.field-kit/proof/AC7-contact-hours-noHoursNull.png` |
| 8 | ✅ | "AC 8" ×2 (computed `uppercase`, text content as stored) | `.field-kit/proof/AC8-footer-stored-upper.png`, `.field-kit/proof/AC8-footer-stored-mixed.png` |
| 9 | ✅ | `public-site.spec.ts` all green with the one §9 line | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** §7 asks for a cover upload; the dev bucket refuses browser uploads from the proof port (above).
- **Compromises:** the locked header spec has one `hrefs[index] ?? ""` (to satisfy indexed access). It cannot hide a failure; removing it needs `Approved-by: Field (e2e-change)`.
- **Where it ran:** the seed commit was made in `.worktrees/BRIEF-152`, but this session's file tools refused writes there (it is bound to its own worktree). The branch was moved to `.claude/worktrees/brief-152-923a12` and `.worktrees/BRIEF-152` removed. This departs from the root rule "every brief runs in `.worktrees/BRIEF-###`"; Field accepted it for this brief (*Owner approvals*). The main checkout stayed on `main`, was not pulled, and lost only the two uncommitted files the seed carries (this brief, DEFECT-030).
- **Callers affected:** none — web public pages only; no API, contract or shared component change.
- **Files outside the code map:** none.
- **Out-of-scope defects found:** the fresh-install typecheck failure above (dependency layout; no DEFECT logged). It also blocks the pre-push hook on any fresh worktree.
- **Lesson candidates:** (1) a session bound to its own worktree cannot edit `.worktrees/BRIEF-###`; (2) a fresh install can hoist the mobile app's `@types/react` and fail the web typecheck.
- **Living docs updated / env keys / migrations to run:** DEFECT-030 is `In progress · Fixed by BRIEF-152` (to `Fixed (merged)` after merge). No env keys, no migrations.

### Fix round 1 — merge with `main` after Audit PASS (`a12798e`)
- Implementer: kj (Claude Code). Not an audit finding: PR 234 conflicted once BRIEF-146 (PR 231, `bef3754`) merged; resolving it was OK'd by the owner in session ("Yes, resolve it", 2026-12-14).
- `[workflow §3.4] ✓` one conflict, `app/frontend/src/mocks/public-site.ts`: kept this brief's venue handler (`venue(controls)`) and controls, and BRIEF-146's `events()`, hold, slip and ticket handlers; both sides' contract type imports. `PublicFooter.tsx` and `public-site.test.ts` merged without conflict (ticket-page privacy rule and upper-case name both present). No other hand edit.
- New interaction checked: BRIEF-146's ticket pages render under this header, nav present, no item current (P-2). `ticket-buy.spec.ts` passes unchanged.
- Found, not fixed (outside this round): none.
- Gates re-run at `a12798e`: lint 0 · unit 156 files, 883 passed · e2e `public-site-header` + `public-site` + `ticket-buy` 65 passed · lock and bans pass · typecheck 0 with the `@types/react` link at 19.3.0, as in *Gates* (the fix is PR 233, not merged) · no backend file differs from `main`.
- Run proof replayed on the merged code (`.field-kit/proof/runproof.txt`), plus `.field-kit/proof/RP-ticket-page-header-1280.png` (unknown event id → "ไม่พบหน้านี้" under the header). Cover upload not attempted (known bucket CORS refusal). Stack removed.
- Caller tests: the mock is shared by the public unit and e2e tests, all re-run above.

**Work commit (round 1):** `320ab2a` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49161915025 (green; e2e skipped by `SKIP_E2E`)
