# Audit — BRIEF-150 The public one-page venue site at /events, with the table and whole-bar request forms (events W2 + W3)

| | |
|---|---|
| **Auditor** | Cowork (Claude app — separate tool from the builder's Claude Code; assigned by the brief header) · **Date** 2026-12-14 |
| **Brief revision** | 3 · **Audited S** `46def6e` · **Lock commit** `efa2101` (after the DR-067 re-cut) |
| **Flags** | external integration (Turnstile widget) · personal data (guest name + phone) — INT-* and SEC-* checklists · owner-accepted oversize |
| **Recommendation** | **PASS** |

Read from the main checkout (on `main`) by ref: `git diff origin/main...46def6e`, `git show 46def6e:<path>`; handoff and screenshots by path in `.claude/worktrees/brief-150-467873/` (the worktree holding the branch). `origin/main` has not moved since the branch base (`git diff --name-only $(merge-base) origin/main` empty).

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1–A6 | pass | `public-site.spec.ts` "AC 1" … "AC 6" (22 tests green); `AC1-public-home.png`: banner "ส. 19 ธ.ค. ปิดรับลูกค้าทั่วไป (งานเหมาร้าน)", hero "เปิดอยู่ · ปิด 02:00" / THE LOFT BAR / [จองโต๊ะ] [ดูอีเวนต์], three cards (Acoustic Thursday and Vinyl Night vol.3 posters from the owner's set, ดูบอลคืนดึก colour fallback), "฿300 · เหลือ 8 ใบ" + [ซื้อตั๋ว], about + 8 gallery tiles, booking cards, contact, hours (พฤ bold), 20+ footer |
| A7–A10 | pass | "AC 7" … "AC 10"; `AC10-table-form-rate_limited.png`: Alert "ส่งคำขอบ่อยเกินไป · ลองใหม่ได้อีกครั้งใน 1 นาที หรือทักทาง LINE", fields kept, consent ticked; `AC8`, `AC9` shots listed in the handoff |
| A11–A13 | pass | "AC 11" … "AC 13"; `AC11-whole-bar-form.png`: ธ.ค. 2569, ‹ disabled, 1–9 faint, 19 struck "Private", hint "เลือกได้ถึง มิ.ย. 2570 (ล่วงหน้า 6 เดือน) · วันที่ขีดฆ่า = มีงานเหมาร้านแล้ว", start 19:00 / end 02:00 with "เลิกหลังเที่ยงคืน = เช้าวันถัดไป", unticked consent + privacy link |
| A14–A15 | pass | "AC 14", "AC 15" (`main` width, swipe hints); `RP-public-home-390.png` (real API + real S3 images): one column, swipe hints "1 / 1", "1 / 6" |
| A16 | pass | `cors-expose-headers.e2e-spec.ts`; `client.test.ts` (120 → 120, missing / date → null, timeout); run proof curl `Access-Control-Expose-Headers: Retry-After` |
| T1 | pass | every §6 row has outcome assertions (bodies via `postDataJSON`, request counts, URL search empty, `sessionStorage` keys, Alert / inline copy) |
| T2 | pass | first `test(BRIEF-150): acceptance (red)` in `git log origin/main..46def6e` = `efa2101`; net `git diff efa2101 46def6e` on locked files = one change in `public-site.spec.ts` (`check()` → `tickConsent()` clicking the label, 2 call sites, every assertion kept) with `Approved-by: Field (e2e-change)` (`24969cc`) and an *Owner approvals* row; `cors-expose-headers.e2e-spec.ts` and `playwright.config.ts` unchanged since; red run on the first lock (22 + 1 failures on the missing screen / header) |
| P1 | pass | protected paths: `app/frontend/playwright.config.ts` — §9 unlock, exact line, own commit `9feb499` before the lock (DR-067); `docs/features/events-reservations/design.md` — the §9 strings exactly; `docs/briefs/BRIEF-150-…` — seed + Rev 3 (`d9f2fc2`, `Approved-by: Field (session)`); `docs/decisions/DR-067-…` — new DR, decision recorded with `Approved-by: Field (decision)` |
| P2 · P3 | pass | triage matches (web + one backend CORS line); files outside the code map: none beyond DR-067 and the brief, both disclosed |
| F: INT-1 | pass | script load timeout 10 s + not-ready text (`TurnstileWidget.tsx:26`); POST timeout 15 s via abort signal (`public.ts:31`, `client.ts` `apiPost`) → "ส่งไม่สำเร็จ — ลองอีกครั้ง"; catch-all copy for any other code (`_lib/refusal.ts`) |
| F: INT-3 | pass | vendor failures map to `BOT_CHECK_FAILED` server-side; the screen never shows a raw server message except `VALIDATION_ERROR` (P-7) |
| F: INT-4 | pass | one shared script promise, cleared on failure, widget removed on unmount (`TurnstileWidget.tsx:12-30, 107`); unit tests cover inject-once, skip when present, retry after failure |
| F: SEC-3 | pass | widget `reset()` and token cleared after every failed send, network included (`useRequestForm.ts:52`) |
| F: SEC-5 | pass | no name / phone in URL, query keys, storage or `console.*` (`git grep` clean; `RequestForm.tsx:24-28` `method="post"` + preventDefault; e2e asserts empty search and storage keys); sent summary without phone; run proof: 0 matches for the proof names / phones in the API log |
| F: SEC-6 | pass | CORS origin unchanged; only `exposedHeaders: ['Retry-After']` added (`configure-app.ts`) |
| F: PDPA (R16) | pass | consent unticked, labelled, privacy link beside it on both forms (`AC11-whole-bar-form.png`) |
| U1 | pass | `ui.md` rows *Public home* (default, empty, error, conflict banner, 1024, 390), *Table request* (validation, in progress, success, conflict, rate limit, beyond horizon, bot), *Whole-bar request* (calendar months, last month) and Action table rows *Public page load*, *Whole-bar calendar*, *Send request* — each implemented; board items left out are the ones §2 *Out* names; the horizon follows Field's whole-month rule (no "ปิดรับ" days) |
| U2 | pass | opened `AC1-public-home.png`, `RP-public-home-390.png`, `AC11-whole-bar-form.png`, `AC10-table-form-rate_limited.png` (described above); each shows its AC's result and follows the board `PH` / `PF` layout and copy |
| R1 | pass | bans gate pass; no `as any` / `as unknown as` / `@ts-ignore` / silent catch in the diff; `<img>` with the documented eslint exception (precedent `MenuPhoto.tsx:8`); `ApiError` extras `retryAfterSeconds ?? null` normalises an optional field, not an invented value |
| D1 | pass | `design.md` As-is, Code map and *Slices* W2 / W3 synced per §9 (owner moved to KJ, built marks) |
| D2 | pass | handoff complete: gates with exits, lock and red output, owner approvals (3 trailers), pre-handoff review (1 fixed, 2 recorded), Builder's choices inside their bounds, run proof with real images and teardown, disclosures (DR-067 re-cut with old → new SHAs, e2e-change, `ApiError` constructor callers) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | P-2 | Suggest | `app/frontend/src/app/(public)/events/_components/PublicFooter.tsx` | The hero shows the name upper-case via CSS while the footer prints it as stored ("© The Loft Bar" in `RP-public-home-390.png`) → apply the same `uppercase` class in the footer, or show it as stored in both |
| 2 | R1 | FE-30 (size) | Suggest | `app/frontend/src/mocks/public-site.ts` (217 lines) · `_lib/request-form.ts` (130) | fine today; split fixtures from handlers if T⑤ adds its buy-page mock here |

`Suggest` never blocks PASS.

## Outside the checklist
| # | Kind | Note |
|---|---|---|
| 1 | risk | **Process (planner) — second time:** §9 put the runner-config line *in* the lock commit, which `check-lock.sh` refuses (same root as DR-052). The branch was re-cut under DR-067. Lesson for `/new-brief` §3 / Dry Run: a protected non-test file needed by the acceptance tests goes in its own commit **before** the lock, never in it; the Dry Run checks the Step 0 file list against `check-lock.sh`. Also: HeroUI v3 checkboxes need a label click, not `check()` — worth an FE-52 note. Candidates for `/lesson`. |
| 2 | risk | **Owner approvals recorded by the executor:** DR-067 decision ("A: re-cut once"), the e2e-change on `public-site.spec.ts` and Rev 3 all carry Field trailers from the Claude Code session. Cowork could not see that session; Field confirms they were his. |
| 3 | risk | The run proof left its uploaded images (cover, 6 gallery photos, 1 poster) in the dev S3 bucket with no DB row pointing at them. Harmless; clean up with the next demo-image chore if bucket tidiness matters. |
| 4 | risk | Production still needs the Turnstile keys (§2 *Out* names the `infra/**` files); until then the deployed form shows "ระบบยืนยันบอทยังไม่พร้อม — ทักทาง LINE" and the API refuses with `BOT_CHECK_FAILED`. |
| 5 | taste | Mock gallery entries 7 and 8 repeat photos 1 and 2 (the locked spec counts 8; the owner's set has 6) — mock only. Mock JPEGs are 240–500 KB at 1280 px. |

## Recommendation
**PASS.** Every AC is proven by a locked test or the run proof; the lock's one change has Field's e2e-change trailer; both hard-flag checklists are covered in code and tests; the run proof shows two real guest requests through the real Turnstile test widget, real images from S3, `Retry-After` exposed, and no personal data in the API log.
