# Audit — BRIEF-152 The public site gets its header bar, and contact and opening hours share one row (DEFECT-030)

| | |
|---|---|
| **Auditor** | Cowork (Claude app — separate tool from the builder's Claude Code; assigned by the brief header) · **Date** 2026-12-14 |
| **Brief revision** | 2 · **Audited S** `8e1e369` · **Lock commit** `c072238` |
| **Flags** | none hard |
| **Recommendation** | **PASS** |

Read from the main checkout (on `main`) by ref: `git diff origin/main...8e1e369`, `git show 8e1e369:<path>`; screenshots by path in `.claude/worktrees/brief-152-923a12/.field-kit/proof/`. The branch base is the current `origin/main` (`7781653`).

## Rows
| Row | Result | Evidence |
|---|---|---|
| repro | pass | header spec "repro, AC 1" red at the lock ("banner … element(s) not found"), green on S; run proof replays `/events` and `/events/book/table` under the bar |
| A1–A4 | pass | `public-site-header.spec.ts` "AC 1" … "AC 4" (16 cases); `RP-public-home-1280.png`: bar with "THE LOFT BAR" left, nav อีเวนต์ (accent) · เกี่ยวกับร้าน · จองโต๊ะ · เหมาร้าน · ติดต่อ; `AC3-header-table-1280.png` (จองโต๊ะ current); `RP-public-menu-390.png`: [≡] in the bar, bottom sheet "เมนู" with the five links and ✕ |
| A5–A7 | pass | "AC 5" (1280, 1024), "AC 6", "AC 7" ×2; `AC5-contact-hours-1280.png`: one heading, contact card (address + note, phone, LINE + hint, IG / FB, button row เปิดแผนที่ · โทร · LINE) beside the 320 px hours card with "วันนี้ พฤ. 18:00 – 02:00" and พฤ bold, equal height; `RP-hours-cleared-1280.png`: hours card "ยังไม่ได้ตั้งเวลาเปิด" in place |
| A8 | pass | "AC 8" ×2 (computed `uppercase`, text content as stored); run proof footer "© THE LOFT BAR · …" from the stored "The Loft Bar" |
| A9 | pass | `public-site.spec.ts` green with the one §9 line |
| T1 | pass | outcome assertions throughout (landmarks, hrefs, `aria-current`, bounding boxes for row vs stack and header clearance, text and computed style) |
| T2 | pass | first `test(BRIEF-152): acceptance (red)` = `c072238`; `git diff c072238 8e1e369 -- app/frontend/e2e app/frontend/playwright.config.ts` = only `public-site.spec.ts:173` (scoped to `main`, exactly the §9 line), commit `6f9211a` with `Approved-by: Field (e2e-change)` and an *Owner approvals* row; the new spec unchanged since the lock; red output = 16 assertion failures |
| P1 | pass | protected paths: `app/frontend/e2e/public-site.spec.ts:173` (§9 unlock + trailer); the brief (seed); `docs/defects/DEFECT-030-…` (carried by the seed per §9, Status `In progress · Fixed by BRIEF-152`) |
| P2 · P3 | pass | web only, as triaged; no file outside the code map |
| F | n/a | no flag |
| U1 | pass | board public header (`showPub`, `pubNav`) and the contact + hours block implemented; the §8 "decided here" items as written (nav name, sticky, sheet, no-hours text, upper-case footer name, equal height, [LINE] without a handle, LINE hint) |
| U2 | pass | opened `RP-public-home-1280.png`, `RP-public-menu-390.png`, `AC5-contact-hours-1280.png`, `RP-hours-cleared-1280.png`, `AC3-header-table-1280.png`; each shows its AC's result and matches the board frame (header) and block (contact + hours) |
| R1 | pass | bans gate pass; header uses tokens (`z-(--z-sticky)`, `bg-bg-sunken`, `tracking-caps`), no arbitrary `px`; nav items are `Link`s; sheet mounted only while open (`PublicHeader.tsx`); hours `h3` text exactly "เวลาเปิด", today line a `<p>` sibling (`HoursCard.tsx`) |
| D1 | pass | DEFECT-030 status updated; no design / ui doc change in scope |
| D2 | pass | handoff complete: gates (local typecheck failure explained, CI typecheck green on the last code commit), lock and red output, owner approvals, pre-handoff review, run proof with teardown and the narrowed cover upload, disclosures (worktree location accepted by Field, typecheck layout) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | CORE-02 (spirit) | Suggest | `app/frontend/e2e/public-site-header.spec.ts:107` | `hrefs[index] ?? ""` satisfies indexed access; it cannot hide a failure (the list and the loop share one length) but reads as a fallback → iterate the `[label, href]` pairs instead, next time this locked file is touched (needs `Approved-by: Field (e2e-change)`) |

`Suggest` never blocks PASS.

## Outside the checklist
| # | Kind | Note |
|---|---|---|
| 1 | risk | **Fresh-install typecheck fails** (`@types/react` 19.2.18 hoisted from the mobile app's copy; `YearChart.tsx:59` collides) — it also blocks the pre-push hook on any fresh worktree. CI and the main checkout hoist 19.3.0, so CI is green. Owner decides: a small chore brief to pin the web's `@types/react` (dependency change → DR) · accept. |
| 2 | risk | **Worktree location:** the desktop-app session could not write in `.worktrees/BRIEF-152`, so the branch ran in `.claude/worktrees/brief-152-923a12`, against CLAUDE.md hard rule 7 — accepted by Field in session for this brief. Same as BRIEF-139 / 150. Lesson candidate: the rule and the app's worktree binding disagree; either the rule names both locations or the app session is pointed at `.worktrees/`. |
| 3 | risk | The dev S3 bucket refuses browser uploads from the proof port (CORS), so run proofs on non-default ports cannot upload images (BRIEF-150's ran from another origin). Note for future run proofs. |
| 4 | taste | Next's dev indicator ("N") overlaps the last sheet link in the 390 shots — dev only. |
| 5 | risk | BRIEF-146 (ticketing T⑤, draft) will render under this header: its spec must scope the "จองโต๊ะ" / "LINE" locators (from the Dry Run hand-off). |

## Recommendation
**PASS.** DEFECT-030 is fixed: every public page opens under the board's header with the nav (phone sheet at 390), and contact and opening hours share one row with a no-hours state; the locked BRIEF-150 spec stays green with the one approved line.

## Re-audit — 2026-12-14 · `320ab2a` · round 1
Auditor: Cowork (Claude app — separate tool from the builder; assigned by the brief header). Scope (`audit.md` §4): only the fix round — the merge of `main` (BRIEF-146, `bef3754`) in `a12798e` and the handoff `320ab2a`; code that passed round 1 is not re-opened.

| Row | Result | Evidence |
|---|---|---|
| Merge resolution | pass | `git show a12798e --cc -- app/frontend/src/mocks/public-site.ts`: both sides kept — this brief's `noHours` / `noHoursNull` / `mixedCaseName` controls, `VenueHours` import and venue handler, and BRIEF-146's ticket types, `holdRefusal` / `slipRefusal` / `eventsFail` / delay controls and hold / slip / e-ticket handlers; no hand edit elsewhere (`PublicFooter.tsx`, `public-site.test.ts` merged clean, both rules present) |
| T2 | pass | `git diff c072238 320ab2a` on the locked specs = still only the approved `public-site.spec.ts:173`; `public-site-header.spec.ts` unchanged |
| New interaction | pass | BRIEF-146's ticket pages render under this header with no nav item current (P-2: any other path → none); `ticket-buy.spec.ts` green unchanged (the Dry Run hand-off risk did not materialise); `RP-ticket-page-header-1280.png` listed |
| Gates | pass | re-run at `a12798e`: lint 0, unit 883 passed, e2e `public-site-header` + `public-site` + `ticket-buy` 65 passed, lock and bans pass; typecheck 0 with the 19.3.0 link — DR-069 (PR 233, the `@types/react` pin) has since merged to `main` (`bdc8387`), closing round-1 *Outside* #1 |
| Main since | pass | `origin/main` moved past the merge base (`bef3754` → `bdc8387`: DR-069, root dependency files only); `comm` of those files with this branch's diff is empty — no overlap, no second merge needed (workflow §3.4) |
| D2 | pass | the fix round is in the handoff with the owner's OK for resolving ("Yes, resolve it"), gates, run proof replay and callers |

**Re-audit result: PASS.** Round-1 *Outside* #1 (fresh-install typecheck) is resolved on `main` by DR-069; the rest of round 1 stands.
