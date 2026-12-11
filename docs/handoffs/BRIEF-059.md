# Handoff — BRIEF-059 Staff app: queue on the real API, live updates, card actions (M3)

| | |
|---|---|
| **Implementer** | methee (Claude agent, Cowork session, then Claude Code on Metee's Mac for push, gates and Sonar — executor per DR-030) · **Brief revision** 2 · **Date** 2026-11-20 · fix round 1 2026-12-11 |
| **Branch** | `feat/BRIEF-059-mobile-queue-live-actions` (worktree `.worktrees/BRIEF-059`) |
| **Status** | Audit PASS — `docs/audits/BRIEF-059.md` round 3 (2026-12-11) · AC-10 ran on an Android emulator, accepted by Field (see *Owner approvals*) |

> After the push, **Work commit** and **CI run** are appended below (uncommitted — they land in the ship commit H).

**Work commit:** `776770c` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48745606134 (green on attempt 2 — attempt 1 failed in backend e2e: `demo-history-seed.e2e-spec.ts` hung 120 s and later specs timed out in setup; docs-only commit, same suite green on `6ca01ed`)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Unit / component | `pnpm --filter @bar/mobile test` | 0 | 19 suites, 92 passed |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | Android Hermes bundle `.hbc` 8.6 MB, on the Mac (first run was on x86_64 Linux; the Cowork VM is aarch64 and the Hermes `linux64-bin/hermesc` cannot run there) |
| Sonar | `pnpm sonar` + `pnpm sonar:report` | 0 | Quality Gate **OK** — see *Sonar* below |

Baseline on the untouched branch (`819f197`): lint 0 · typecheck 0 · test 48/48 · export bundling OK (Hermes step as above).
First run: on a clean `pnpm install --frozen-lockfile` copy of the worktree (Cowork). Re-run on Metee's Mac in the worktree, at `6257875` and again after the Sonar fix `d61154c`, with the same results each time (lint 0 · typecheck 0 · test 19 suites / 92 passed · export 0). Jest prints "A worker process has failed to exit gracefully" after the run (exit stays 0). No `--no-verify`.

## Sonar
Local SonarQube Community Build 26.9 (`http://localhost:9000`, the script's default; `SONAR_HOST_URL` is not set in `.env`).

**Repo scan** (`pnpm sonar` + `pnpm sonar:report`, project `bar-management`):
- Scanned commit: `d61154c`
- Quality Gate: OK
- Failed conditions: none
- Issues by severity: BLOCKER 1 · HIGH 6 · MEDIUM 16 · LOW 7 · INFO 0, all in `app/backend` / `app/frontend`, none touched by this brief

`sonar-project.properties` sets `sonar.sources` to backend, frontend and contracts only, so the repo scan does **not** cover `app/mobile`. To check this brief's code, a second scan ran with a one-off override (`SONAR_SCANNER_JSON_PARAMS`, local project key `bar-management-mobile`, sources `app/mobile/src`, tests `app/mobile/src` + `app/mobile/test`). Nothing committed was changed for it.

**Mobile scan** (project `bar-management-mobile`, 2,220 ncloc):
- Before the fix (`6257875`): Quality Gate OK · 22 open issues · 7 on lines this brief added
- Fixed in `d61154c` (`fix(BRIEF-059): sonar findings`, no behaviour change):
  - S6759 ×5: props read-only in `OrderCard`, `OrderItemLines`, `QueueList`, `QueueNotices`, `TicketActionButton`
  - S6606 ×2: `??=` in `lib/api/client.ts` `refreshAccessToken()` and in `mocks/tickets.ts` `currentMockState()`
- After the fix (`d61154c`): Quality Gate **OK** · bugs 0 · vulnerabilities 0 · security hotspots 0 · duplication 5.2 % · 15 code smells, all on lines from before this brief (git blame), so left alone:
  - S7746 ×4 and S3358 ×1 in `lib/api/client.ts` (BRIEF-022 interceptor)
  - S7781 ×4 and S8786 ×1 in `lib/auth/pkce.ts`
  - S6759 ×3 in `LoginView.tsx` ×2 and `QueueFilterChips.tsx`
  - S6478 ×2 in `app/(tabs)/_layout.tsx`

## Acceptance lock
None — BRIEF-059 finishes under Rev 23 (workflow §6 *Finish under Rev 23*: no lock commit, CI `lock` skips it via `LEGACY_BRIEFS`). The brief has no e2e section; the ACs are covered by the component/unit tests below.

## Owner approvals
| What | Approved by | When / where | Proof |
|---|---|---|---|
| AC-10 run on an Android emulator instead of a physical phone | Field (KJ) — "run ac10 บน emu ได้เลย ตรวจก่อน ship" | LINE chat "Field", 2026-12-11 16.10 | `.field-kit/proof/AC10-field-approval-line.png` (gitignored) · audit round 3 |

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Toast variants | served = `success` · new order and "{ชื่อ} รับออเดอร์" = `default` (info) · stale 409 / 403 = `warning` · network = `danger` | HeroUI Native Toast has no `info` variant; `default` is the neutral one |
| 409 Toast duration | `persistent` | CD-08 §8: "Toast duration 0 for … 409" |
| 403 Toast copy | the read-only line "บัญชีนี้ดูคิวได้อย่างเดียว — เปลี่ยนสถานะไม่ได้ ให้ผู้จัดการตรวจสิทธิ์" | the brief asks for a warning Toast without copy; this is the CD-08 §6 read-only string |
| Network failure on an action | danger Toast "บันทึกไม่สำเร็จ / สถานะยังไม่เปลี่ยน ตรวจการเชื่อมต่อแล้วกดอีกครั้ง", state unchanged | CD-08 §4 action table, failure column; without it the error would be silent |
| `{items}` in the served Toast | "{n} รายการ · ดูได้ที่สรุปโต๊ะ" (active lines) | same wording as the new-order Toast; CD-08 gives no item-list format |
| Tab badge | count of `order.created` events since the ออเดอร์ tab was last focused/pressed | queue·5; highlight itself fades after 3 s (§7) |
| Buttons before venue/permissions load | hidden until both are known | avoids showing "เสิร์ฟแล้ว" on a kitchen-on table before `/venue` arrives |
| 409 when the refetched ticket is gone from the queue (e.g. already sent) | warning Toast | brief: info only when "now accepted or later" *and* the name is known |
| Socket token refresh | reuses the REST client's single refresh promise (`refreshAccessToken()` extracted in `lib/api/client.ts`) | brief: "refresh tokens once via the BRIEF-022 client"; a failed refresh already routes to login·5 |
| Socket file | `src/lib/realtime/socket.ts` (brief §2) | `mobile.md` says `lib/socket.ts`; the brief path is the exact item |

## Questions the brief did not answer
- `mobile.md` names `lib/socket.ts`, the brief names `src/lib/realtime/socket.ts` — followed the brief; `mobile.md` could be aligned by Field.
- CD-08 §9 says the highlight lasts "until acted on or the user leaves the tab"; the brief Pre-decided "~3 s" — followed the brief.

## Read beyond the Read list
- `app/frontend/src/lib/socket/socket.ts` — to mirror the web's `/staff` URL and `unauthorized` recovery.
- `app/backend/src/modules/notifications/{notifications.gateway,handshake-token}.ts` — to confirm namespace `/staff` and `auth.token`.
- DR-030 — learning-mode lines in the brief are overridden.

## Run proof
Automated: the real-API branch is exercised by component tests that stub the axios transport (`/tickets`, `/venue`, `/me/permissions`, `/tickets/:id/{accept,ready,send}`) and a fake socket.io client (`order.created`, `ticket.status_changed`, drop/reconnect, `unauthorized`).

Manual, 2026-12-11, at `6ca01ed` (no app code changed since):
- **Setup:** Android emulator `Medium_Phone_API_36.1` (API 36, 3 cores / 2 GB) running the Expo dev build, `EXPO_PUBLIC_USE_MOCKS=0`, `EXPO_PUBLIC_API_URL` = the ngrok static domain → local dev backend (built `dist/main.js`) on Docker Postgres + Redis. POS = Next dev server in this worktree, signed in as the Demo roles. Staff signed in on the emulator with real LINE login as Metee (group เจ้าของ). No mocks.
- **AC-10:** POS sends an order → card + Toast "ออเดอร์ใหม่ …" on the emulator in about 1 s → emulator รับออเดอร์ → POS board shows "กำลังเตรียม · Metee" → emulator เสิร์ฟแล้ว → card gone on both. Race on a second order: POS and emulator taps fired at the same scheduled instant (JS timer in the browser + `adb shell input tap`) → POS won (`accepted` at 15:01:15.679 by Demo ผู้จัดการ), the emulator's `POST /accept` got 409 and showed the info Toast "Demo ผู้จัดการ รับออเดอร์ #… แล้ว"; the card refetched to "กำลังเตรียม · Demo ผู้จัดการ". Recording: `.field-kit/proof/AC10-ac10-1.mp4` … `AC10-ac10-5.mp4` (one run, in order). Repeated in light theme for AC-5 (`accepted` 15:27:42.109 by Demo เจ้าของ, phone 409 + info Toast).
- **Screenshots:** 12 files, dark + light, listed in *AC check*. AC-6 needed a staff without `orders:update_status`; every seeded group has it, so a temporary local read-only policy was attached to Metee and Metee's group membership paused, then both reverted after the shot. AC-3 turned the venue's จอครัว on in POS settings; it was set back off (original value) afterwards.
- **Also closes BRIEF-022 AC-9** (LINE login on an Android dev build over the tunnel), which was deferred to this run.

### Not run
- AC-11 extra: the `EXPO_PUBLIC_USE_MOCKS=1` app smoke on a device (AC-11's gate part is green; the mock-mode case is covered by `orders-live.test.tsx` AC-11).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `orders-actions.test.tsx` AC-1 · `lib/api/tickets.test.ts` · emulator run (cards from the real `/tickets`) | every screenshot below is the real-API queue |
| 2 | ✅ | `orders-actions.test.tsx` AC-2 (only `accept` + `send` posted) · `next-action.test.ts` | `AC2-orders-kitchen-off-dark.png` · `-light.png` |
| 3 | ✅ | `orders-actions.test.tsx` AC-3 · `next-action.test.ts` | `AC3-orders-kitchen-on-dark.png` · `-light.png` |
| 4 | ✅ | `seat-line.test.ts` · `orders-actions.test.tsx` AC-4 | — (only single-ticket orders on screen: no station label, the AC's second case) |
| 5 | ✅ | `orders-actions.test.tsx` AC-5 ×2 (one POST, refetch, info / warning Toast) · emulator race (one `POST /accept` → 409) | `AC5-orders-conflict-toast-dark.png` · `-light.png` |
| 6 | ✅ | `orders-actions.test.tsx` AC-6 ×2 · `useVenueAndPermissions.test.tsx` (refetch on foreground) | `AC6-orders-read-only-dark.png` · `-light.png` |
| 7 | ✅ | `orders-live.test.tsx` AC-7 ×2 · `socket.test.ts` | `AC7-orders-new-order-dark.png` · `-light.png` |
| 8 | ✅ | `orders-live.test.tsx` AC-8 · `socket.test.ts` (exactly one refresh, new token) · emulator airplane mode on/off | `AC8-orders-disconnected-dark.png` · `-light.png` |
| 9 | ✅ | `orders-actions.test.tsx` AC-9 (chip inside the issue ticket's own card, `6ca01ed`) · `next-action.test.ts` | — (not in the screenshot list) |
| 10 | ✅ (emulator) | *Run proof* — Android emulator, not a physical phone | `AC10-ac10-1.mp4` … `AC10-ac10-5.mp4` |
| 11 | ✅ (gates) | gates above · `orders-live.test.tsx` AC-11 (mock mode: no socket, no banner); mock-mode app smoke on a device still pending | — |

## Disclosures
- **Spec vs reality gaps:** none in the API — `/tickets`, `/venue`, `/me/permissions`, WS `/staff` with `auth.token` all exist as the brief says.
- **Compromises:** export:check first ran on x86_64 Linux; it has since been re-run green on Metee's Mac. The Sonar mobile coverage comes from a one-off scanner override, not the committed config (see *Sonar*).
- **For Field:** `sonar-project.properties` leaves out `app/mobile`, so `pnpm sonar` never scans the staff app. Adding `app/mobile/src` to `sonar.sources`/`sonar.tests` is a quality-config change (Field-owned), so it is not made here.
- **Callers affected:** `lib/api/client.ts` refresh logic was moved into `refreshAccessToken()` (same behaviour, now shared with the socket) — BRIEF-022 client tests re-run green. BRIEF-010 tests updated: the พร้อมเสิร์ฟ filter now needs kitchen on, and the station label shows only on split orders (R18, as the brief says).
- **Out-of-scope defects found:** BRIEF-022 — the LINE callback `barapp://auth?error=not_registered` (first login before Metee was seeded) lands on expo-router's "Unmatched Route" screen instead of the login error. Not fixed (not this brief).
- **Seen on the emulator run, not changed:**
  - The 409 conflict Toast is `persistent` (CD-08 §8, *Builder's choices*): it stays until swiped away and can cover the filter chips.
  - Turning the venue's จอครัว on/off in POS, and switching the system theme, reach the open app only after it restarts (no live venue refresh in this brief).
  - The ออเดอร์ tab badge keeps counting new orders while the user is already on the tab.
  - The disconnect banner appeared ~15–18 s after airplane mode (socket.io ping timeout, beyond the 3 s grace); reconnect took ~65 s after the network came back.
  - One native crash on an app relaunch (`SIGSEGV` in `UIManager::completeSurface`, Mac down to ~73 MB free RAM); the next launch was fine and it did not recur.
- **Living docs / env keys / migrations:** none. `.env` needs `EXPO_PUBLIC_USE_MOCKS=0` + `EXPO_PUBLIC_API_URL=https://<ngrok>/api` for the device run; `SONAR_HOST_URL` for Sonar.

### Fix round 1 — `6ca01ed`
Audit report: `docs/audits/BRIEF-059.md` (2026-11-20, CHANGES REQUIRED). FIX list = #1, #2, #3.
- #3 [A9] ✓ `6ca01ed` — status chip has `testID="ticket-status-<id>"`; AC-9 asserts "มีปัญหา" inside #0048's chip. Reproduced first: with the issue label renamed, the old test passed and the new one fails ("Unable to find an element with text: มีปัญหา"); real code passes. Gates: lint 0 · typecheck 0 · test 19 suites / 92 · export:check 0
- #1 [A10] ✓ AC-10 run 2026-12-11 on an Android **emulator** dev build against the dev backend over the ngrok tunnel, every step shown (see *Run proof*); recording `.field-kit/proof/AC10-ac10-1..5.mp4`; AC-10 ✅ (emulator); status no longer BLOCKED. No physical Android phone was available — Field to accept the emulator or ask for a phone run
- #2 [U2] ✓ 12 screenshots (AC2/3/5/6/7/8 × dark + light) in `.field-kit/proof/`, taken from the running app at `6ca01ed`, each showing its AC's result; *AC check* Screenshot column filled

Found, not fixed: BRIEF-022 "Unmatched Route" on `error=not_registered` (see *Disclosures*).
Waiting on Field: confirm the Claude Code audit stands in for Cowork; decide O1 / O2 (not in the FIX list, so not touched); ~~accept the emulator for AC-10~~ — accepted 2026-12-11 (see *Owner approvals*).
