# Audit — BRIEF-081 Demo login switch for the AWS dev stack (DR-038)

| | |
|---|---|
| **Auditor** | Claude / Cowork (separate tool from the implementer Claude Code; assigned by the brief header) · **Date** 2026-12-09 |
| **Context** | Main checkout on `main` (= `origin/main`); read through git refs (`git diff main...feat/BRIEF-081-demo-login-flag`), handoff and screenshots from the worktree. |
| **Brief revision** | 1 · **Audited S** `329b432` · **Lock commit** `be7a411` |
| **Flags** | **auth** (hard) → SEC-1…SEC-6 · owner-accepted oversize (backend + web) |
| **Recommendation** | **PASS** |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | e2e `returns 404 and no cookies in production when the flag is off` — `withConfig({nodeEnv:'production', demoLoginEnabled:false})`, `expect(404)`, `setCookieHeaders(res) = []` |
| A2 | pass | e2e `it.each` owner / manager / staff `logs in as demo $role in production when the flag is on` — 200 `{ok:true}`, both cookies, `/api/auth/me` `displayName` = `Demo <role>`, `/api/me/permissions` groups contain `เจ้าของ` / `ผู้จัดการ` / `พนักงาน` |
| A3 | pass | existing demo-login e2e (`nodeEnv = test`) unchanged and green (handoff gates) |
| A4 | pass | `configuration.spec.ts` `DEMO_LOGIN_ENABLED`: `yes` throws `/DEMO_LOGIN_ENABLED/`; `true` → `true`; `''`, `false`, unset → `false`. Code: `configuration.ts` schema `z.enum(['true','false'])` + map unset/`''` → `'false'` (P1) |
| A5 | pass | `LoginCard.test.tsx` / `StaffAccount.test.tsx` "…without the demo flag" (`NEXT_PUBLIC_DEMO_LOGIN` stubbed `undefined`) · screenshot `before-login.png`: production image `/login` card has only the LINE button and "เฉพาะพนักงานที่ลงทะเบียนแล้ว" — no demo section |
| A6 | pass | "…with the demo flag" cases in both tests (three buttons, `demoLogin("manager")`; role-switch section) · `after-login.png`: same card plus "เข้าสู่ระบบทดสอบ (Dev / Demo)" and the three buttons Demo เจ้าของ / ผู้จัดการ / พนักงาน · `after-pos-account-menu.png`: POS tables page as "Demo ผู้จัดการ", account menu open with สลับเป็น เจ้าของ / ผู้จัดการ / พนักงาน + ออกจากระบบ |
| A7 | pass | `web.Dockerfile`: `ARG NEXT_PUBLIC_DEMO_LOGIN` + added to the build-stage `ENV` (no check — optional, P4); handoff: build exit 0 with and without the arg |
| T1 | pass | every §6 row has an outcome assertion (status + cookies + `/me` + permissions; config values; rendered buttons / sections); AC1/3/5 green by design as §6 states |
| T2 | pass | lock `be7a411` = first `test(BRIEF-081): acceptance (red)` in `main..S`; red output in handoff is assertion failures (AC2 404 vs 200, AC4, AC6); `git diff be7a411 329b432 -- <locked files>` is empty — nothing weakened; no `.skip` / `.only` |
| P1 | pass | protected paths in the diff: `infra/docker/web.Dockerfile` (§9 unlock — ARG + ENV only) · `docs/features/staff-access/design.md` (Cowork-written rule line, Field OK'd the exact diff, seed commit) · `docs/briefs/…` (seed) · `docs/handoffs/BRIEF-081.md` |
| P2 | pass | runtime code (backend + web) ↔ `e2e` + run proof; screens ↔ `ui small`; no schema / deps / contract change (P7 — `DemoLoginRole` untouched) |
| P3 | pass | outside the code map: only the seed files (brief, `design.md`) — disclosed |
| F: SEC-1 | pass | the route stays `@Public` by design (demo login); the gate is server-side in `assertDemoLoginAllowed()` — 404 in production unless the env flag is on; the web flag only hides / shows buttons |
| F: SEC-2 | n/a | no client-sent record ids |
| F: SEC-3 | n/a | session / token issue path unchanged (`writeCookies` as before) |
| F: SEC-4 | n/a | no money |
| F: SEC-5 | pass | no secret or token logged; `.env.example` values empty |
| F: SEC-6 | n/a | CORS / socket origins unchanged |
| U1 | n/a | `ui small` |
| U2 | pass | before / after screenshots opened (A5, A6); only the demo section differs between `before-login.png` and `after-login.png` |
| R1 | pass | CORE-01 no casts (e2e uses `Object.defineProperty` / `Reflect.deleteProperty`, restored in `finally`) · CORE-02 `''`/unset → `'false'` is Pre-decided P1, not invented · CORE-03 outcome assertions · CORE-04 `assertNonProduction` removed, no leftover · CORE-07 none skipped |
| D1 | pass | `staff-access/design.md` *Rules* has the DR-038 line (verbatim); both `.env.example` documented; `docs/api/openapi.json` regenerated (`openapi:check` exit 0) |
| D2 | pass | gates with exits, lock red output, Builder's choices inside bounds, run proof + 3 screenshots, `--no-verify` on the lock push disclosed (workflow §6 *pre-push* row requires disclosure — met; Field's OK was in chat) |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | Formatter reflow of two untouched statements in `auth.controller.ts` (`mobile/token` summary, `refreshMobile` call) — no behaviour change, only diff noise | `auth.controller.ts:141-163` | — |
| 2 | `taste` | New tests call `vi.unstubAllEnvs()` at the end of the test body (existing pattern in these files): if an assertion fails first, the stubbed env leaks into later tests. An `afterEach(() => vi.unstubAllEnvs())` would be safer | `LoginCard.test.tsx`, `StaffAccount.test.tsx` | — |
| 3 | `risk` | Workflow gap: `.githooks/pre-push` runs the suite and rejects the intentionally red lock commit the workflow asks the executor to push, so every e2e brief needs a `--no-verify` exception. A kit fix (let pre-push pass when every pushed commit is `test(BRIEF-###): acceptance (red)`) would remove it | `.githooks/pre-push` · workflow §6 | fix now (kit / `/sync-rules`) · accept · add to `audit.md` |
| 4 | `taste` | Planning note: the brief's run-proof `$ENVS` string relies on bash word-splitting and breaks under zsh (Field's shell); future briefs should inline the flags or use an array | brief §7 | — |

## FIX
None — PASS.

## Next
`Next → in Claude Code: ship BRIEF-081`
