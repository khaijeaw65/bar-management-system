# Audit — BRIEF-060 Staff app: order detail + report / resolve issue (M4)

| | |
|---|---|
| **Auditor** | Claude (Cowork session linked to Metee's Mac — separate tool; assigned by the brief: "Cowork (default)"). This session did not implement, fix or pair on BRIEF-060 · **Date** 2026-12-11 |
| **Brief revision** | 1 · **Audited S** `b507b83` (= `origin/feat/BRIEF-060-mobile-detail-issue` = worktree HEAD) · **Lock commit** none — Rev 23 legacy brief (workflow §8, `.github/workflows/ci.yml:106` `LEGACY_BRIEFS`); red-first commit `65df358` |
| **Flags** | none on the brief (Rev 23 format, no `Flags` line) · Audit depth Full (writes order state) |
| **Recommendation** | **CHANGES REQUIRED** — run proof, mock smoke, screenshots and Sonar not run (handoff status BLOCKED) · plus Field decisions B1–B3 ← Field makes the final call |

> Findings describe code and documents, not people. "Current → Updated" framing.
> Read from the main checkout against the branch ref. `main...S` has two merge bases (the branch merged `origin/main` and 059 several times), so the net diff was taken from a trial merge of S into current `main` `f9e0348` in a scratch clone outside the repo: **clean, 36 files, +1956 / −58** — all `app/mobile/**` plus the brief seed and the handoff. Jest / gates not re-run (CI's job); gate exits taken from the handoff.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | Card `Pressable` wraps the card, inner button is its own Pressable (CD-08 §9) `components/order/OrderCard.tsx:28-33`; `onPress` `QueueList.tsx:57`; header / seat line / chip / summary `TicketDetailView.tsx:18-29`; `lineSummary` excludes cancelled `lib/tickets/issue-copy.ts:63-67`; entry order = `FlatList data={ticket.items}`. Tests `ticket-detail.test.tsx` "AC-1" ×3 (button posts `/accept` and `router.push` not called; card tap → one push with `{ticketId, orderId}`; "#0044", "T3 · เจน", chip "กำลังเตรียม · บีม", "3 รายการ · 4 ชิ้น", line testIDs equal fixture order, no `/orders` call; modifiers + notes) |
| A2 | pass | `hooks/useTicketDetail.ts:26-30` (`enabled: !fromQueue && !queue.isLoading`); tests "AC-2" ×2 — `getCalls('/orders/:id') === 1` and ticket shown; skeleton `detail-loading` → "โหลดออเดอร์ไม่สำเร็จ" → "ลองอีกครั้ง" → ticket, 2 calls |
| A3 | pass | `cancellationLine` `issue-copy.ts:45-52` (POS reason → same labels as web void dialog); struck `DetailLine.tsx:13-16`; test "AC-3" — both strings, both `cancelled-line-*` present, active line not struck, "2 รายการ · 3 ชิ้น" |
| A4 | pass | `DetailFooter.tsx:71-79`; tests "AC-4" ×4 — sent footer + no buttons; next step + "รายงานปัญหา"; read-only notice + no buttons; step from detail → `/send` → sent footer, buttons gone, success Toast |
| A5 | pass | `useIssueForm.ts:27-35` (server's `FlagIssueRequestSchema`, CD-08 error text); submit disabled until a reason `IssueSheet.tsx:73`; tests "AC-5" ×4 — only non-cancelled lines listed; อื่นๆ + blank → field error, `posts()` = `[]`; ของหมด + line → `posts()` equals exactly one `{reason:'out_of_stock', itemId}`, sheet closed, chip มีปัญหา, Alert "จินโทนิค · ของหมด"; ยกเลิก → no request |
| A6 | pass | `DetailFooter.tsx:50-68`, badge `IssueAlert.tsx:21-25`; tests "AC-6" ×3 — one `resolve {escalate}`, badge, escalate button gone, substitute left; one `resolve {substitute}` → chip กำลังเตรียม, Alert gone; escalated ticket opens escalated |
| A7 | pass (see S1) | `useIssueActions.ts:18-33` reuses 059's `handleActionError` (`useTicketAction.ts:38-…`); sheet stays mounted on error `IssueSheet.tsx:52-55`; tests "AC-7" ×3 — 409 on flag: warning Toast "ออเดอร์นี้ถูกอัปเดตจากเครื่องอื่นแล้ว", sheet open, note kept; network on flag: danger "บันทึกไม่สำเร็จ", sheet open; 409 / network on resolve: both buttons kept, chip มีปัญหา |
| A8 | pass | `lib/tickets/change-notices.ts:53-64` (pure, diffs two snapshots); `hooks/useChangeNotices.ts:25-33` (fetch results only, own `setQueryData` moves the baseline silently). `change-notices.test.ts` (a) ×3 incl. split + POS-not-system, (b) ×3, (c), (d) `changeNotices(after, after)` and a structural copy → `[]`; `useChangeNotices.test.tsx` — first load silent, one Toast, same refetch none, own write none. Copy is CD-08 §6 line 121 (brief §6 "CD-08 §6 wins") — see T2. Gap for a ticket whose **last** line sells out → B2 |
| A9 | pass | `QueueList.tsx:25-42` (`cardFooter`: issue → "ดูปัญหา"); test "AC-9" — button text scoped with `within(...)`, press → push with detail params |
| A10 | fail → #1 | Handoff *AC check* row 10 / *Not run* 1 — real-device J2 + sold-out run and screen recording not done |
| A11 | fail → #2 | Gates ✅ (handoff: lint 0 · typecheck 0 · test 0, 24 suites / 130 · export:check 0); mock store ✅ `mocks/ticket-issues.test.ts` (flag → issue, escalate once, twice → 409 "ใบงานนี้ส่งให้ POS แล้ว", substitute → accepted; `fetchMockOrder` passes `OrderSchema`, 404). `EXPO_PUBLIC_USE_MOCKS=1` app smoke (brief §5) **not run** |
| T1 | pass | Every §5 Test Gate row has its suite; assertions are on rendered copy, exact request lists and Toast payloads; failure cases present (409 ×2, network ×3, bad link). Gap S1 (Suggest) |
| T2 | n/a · pass | No lock: Rev 23 legacy. Red-first commit `65df358` (red = `Cannot find module`, disclosed). Post-red diff `git diff 65df358 S` on the acceptance files: `fireEvent.press` → `userEvent.press`, `getBy` → `findBy`, `lucide` mock, AC-4 split into two cases (no assertion dropped); added: AC-4 outcome asserts, bad-link test, split-order notice test, `useChangeNotices.test.tsx`, `ticket-issues.test.ts`. One assertion **changed**: AC-8 (a) expected copy moved from brief §2 wording to CD-08 §6 line 121 — not weaker (more fields asserted), and inside brief §6 ("CD-08 §6 wins"); disclosed. No `.skip` / `.only` / `xit` / `xdescribe` (CORE-07) |
| P1 | pass | Protected paths in the net diff: `docs/briefs/BRIEF-060-…md` only — seed `86e595c` (`Approved-by: Field (session 2026-10-31)`), unchanged since (`git diff 86e595c S` touches other briefs only, via main merges). `app/mobile/jest.config.js` is app config, not root config (`agent-boundaries.md:15`). Nothing in `app/backend`, `app/frontend`, `app/packages` (Scope *Out*); no package added (brief §7) |
| P2 | pass | Legacy brief, no triage block; Affected apps = mobile ↔ diff = `app/mobile/**` + brief + handoff |
| P3 | pass | Brief has no code map; handoff *Disclosures* lists every file outside §2's routes with a reason (`lib/api/orders.ts`, `mocks/orders.ts`, `format.ts`, `seat-line.ts`, `jest.config.js`, `test/detailHarness.tsx`) and the six 059 files touched |
| F | n/a | No flags on the brief. Double-tap safety rests on the server's transitions + 409 (escalate twice → 409, mirrored in the mock) |
| U1 | pass, except B2 · B3 | CD-08 §3 Detail / Issue-sheet columns: default · loading (skeleton detail·7) · error + retry · validation (issue·4) · pending (buttons disabled, Spinner) · success in place · 409 / network · permission denied (·9, sheet entry hidden) · long text wraps · keyboard open (`KeyboardAvoidingView`, unverified on device → #3). §4 rows *Open detail*, *Report issue*, *Resolve issue*, *Receive POS resolution* implemented. **Not implemented and not deferred by the brief:** §4 *Sold out* "ticket `cancelled` if it was the last item" still owes the warning Toast (→ B2); §3 *signed out* (global, Detail column "←") — `/ticket/*` sits outside `(tabs)` and `AuthGate.tsx:17` redirects only there (→ B3). Both disclosed by the executor as Questions 1 and 6 |
| U2 | fail → #3 | No screenshots: `.worktrees/BRIEF-060/.field-kit/proof/` does not exist; *AC check* says "screenshot not taken" for AC-1…6, 9 |
| R1 | pass | CORE-01: no `as` casts, `@ts-*`, non-null `!` in the source diff; route params parsed with `UuidSchema` `app/ticket/[ticketId].tsx:8-13`. CORE-02: no silent catch; nullable stays nullable (`sentAt`, `issue.note`, `itemId`). CORE-03: outcomes asserted (S1 aside). CORE-04: chip map moved, not copied (`TicketStatusChip.tsx`), no dead code. CORE-05/06/07 clean. `mobile.md`: file ≤ 150 / route ≤ 100 lines (largest `IssueSheet.tsx` 91, route 15), JSX ≤ 40, no hex / `StyleSheet` / inline color, query key `['orders','order',id]`, Modal fallback = brief §7 Pre-decided |
| D1 | pass | No contract, schema or living-doc change; INV-03 only read |
| D2 | fail → #4, #5 | Handoff complete on gates (exits + setup notes), Builder's choices (all inside brief §2/§6/§7 or CD-08 §6/§8), disclosures (assertion change, DR-030 vs learning-mode line, AI usage High), Questions 1–9, pre-handoff review. Open: Sonar not run (#4); Blocker 1 is now out of date (#5); status BLOCKED |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A10 | AC-10 · brief §5 Test Gate (AC-10 manual) | Must fix | `docs/handoffs/BRIEF-060.md` *Not run* 1 | Current: J2 + sold-out run not done, no recording. → Updated: every AC-10 step run on the dev stack — phone reports ของหมด on a line → POS board shows the issue → phone "ส่งให้ POS" → POS cancels the item → phone shows กำลังเตรียม, struck line, info Toast "POS แก้ #n แล้ว"; then a menu item set sold out on POS with a waiting order → phone warning Toast. Screen recording linked; *AC check* row 10 ✅. Device = phone, or emulator only if Field accepts it for 060 (B1). Record what the phone shows if the sold-out order has a single line (B2) |
| 2 | A11 | AC-11 · brief §5 Test Gate (AC-11 command + smoke) | Must fix | handoff *Not run* 2 | Current: `EXPO_PUBLIC_USE_MOCKS=1` app smoke not run. → Updated: dev client in mock mode: card tap → detail, report issue, escalate, substitute, served from detail — each step written in the handoff with its result |
| 3 | U2 | `audit.md` U2 · `mobile.md` *Testing — Manual evidence* (Android, dark + light, each new screen) | Must fix | `.field-kit/proof/` (missing) · handoff *AC check* | Current: no screenshots. → Updated: the set the handoff itself lists — detail pending / accepted / issue / escalated / sent / read-only, sheet default and อื่นๆ error **with the keyboard open** (CD-08 §3 keyboard row; brief §7 *Likely DRs*), queue card "ดูปัญหา" — dark + light, named `AC<n>-<screen>-<state>.png`, *AC check* screenshot column filled. If the sheet is hidden by the Android keyboard → stop and tell Field (brief §7), no package |
| 4 | D2 | brief §5 *Local Sonar scan* — "Required: yes (always for Metee)" | Must fix | handoff *Gates* row Sonar | Current: `pnpm sonar` not run. → Updated: scan run (with the mobile override used in 059), quality gate result and every new issue either fixed or given a reason in the handoff |
| 5 | D2 | brief header *Depends on* (BRIEF-059 merged) · handoff *Blockers* 1 | Must fix | handoff *Blockers* 1, *Branch* row | Current: handoff says 059 is not merged and this branch must not merge before it. 059 is now on `main` (#158, `80133f4`, merged at the same `a1a3c43` this branch builds on); a trial merge of S into `main` `f9e0348` is clean. → Updated: `origin/main` merged into the branch, the four mobile gates re-run on the result (exits written), Blocker 1 removed / marked resolved |
| S1 | A7 · T1 | AC-7 ("keep their input") · CORE-03 | Suggest | `src/__tests__/app/issue-sheet.test.tsx:153-188` | Current: the 409 case checks the kept note only; the network case checks only that the sheet is open. → Updated: after the error, assert the picked reason (and line) is still selected and, in the network case, that the note is kept |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O1 | `risk` | **= B2.** A sold-out on the ticket's last waiting line turns the ticket `cancelled`; it leaves `GET /tickets?status=pending,accepted,ready,issue`, so `changeNotices` never sees the struck line and no "แจ้งลูกค้าโต๊ะ …" Toast shows. CD-08 §4 *Sold out* row names exactly this case and still expects the Toast. A one-line counter order is the common case, so the second half of AC-10 may show nothing. Options from the handoff: add `cancelled` to the queue query, or build the notice from the WS payload — both change M3 rules / contract use | `lib/tickets/change-notices.ts:57-59` · handoff Question 1 | fix now (with a brief / DR) · accept for M4 · add to `audit.md` |
| O2 | `risk` | The card `Pressable` has `accessibilityRole="button"` and a label, which makes it one accessible element; on TalkBack / VoiceOver the inner status button (059's main action) may no longer be reachable on its own. CD-08 §9 asks for the card summary as label **and** the status step as an `accessibilityActions` entry — neither is built (the label is "#0044 T3 · ต้น") | `components/order/OrderCard.tsx:28-33` | fix now · accept · add to `audit.md` |
| O3 | `risk` | **= B3.** Session expiry while on detail does not go to login·5: `AuthGate` redirects only when `segments[0] === '(tabs)'`, and `/ticket/*` is outside it (CD-08 §3 *signed out* is global). The fix is one condition in `AuthGate`, but it changes auth behaviour (Field Guard *Sensitive*) | `components/auth/AuthGate.tsx:17-18` · handoff Question 6 | fix now · accept · add to `audit.md` |
| O4 | `risk` | 409 on flag / resolve when detail is served from the order cache: only the queue is refetched, so detail keeps the old ticket until reopened (CD-08 §3 stale/conflict → detail·6 "latest state") | `hooks/useIssueActions.ts:21` · `useTicketAction.ts` `explainConflict` · handoff Question 7 | fix now · accept |
| O5 | `risk` | "POS แก้ #n แล้ว" is shown when a colleague's phone pressed "แก้แล้ว ทำต่อ" on an escalated ticket — the snapshot has no resolver (needs a contract field); and a refetch that started before the phone's own write can move the baseline back and raise one false Toast | `change-notices.ts:39-46` · `useChangeNotices.ts:25-33` · handoff Questions 4, 5 | accept · fix later via contract brief |
| O6 | `taste` | Private sub-components in one file (`Header`, `Bar`, `Note`, `WorkingButtons`, `IssueButtons`, `ChoiceFields`, `SheetBody`) vs `mobile.md` *Components* "one per file"; the repo already does this (`LoginView.tsx` `LoginAlert`), so not raised as a finding. Field may want the rule worded either way | `DetailFooter.tsx:22-68` · `IssueSheet.tsx:19-79` · `TicketDetailView.tsx:18` | — |
| O7 | `taste` | Card and detail can disagree on the station suffix for a partly served split order (order cache counts sent tickets); detail flashes the skeleton after "เสิร์ฟแล้ว" until `GET /orders` answers; back bar uses a fixed `pt-12` instead of the safe-area inset | `useTicketDetail.ts:35-38` · `DetailBackBar.tsx:11` · handoff Questions 8, 9 | — |
| O8 | `taste` | CD-08 §6 was applied to the sold-out Toast (brief §6) but the detail cancel line keeps the brief / AC-3 wording "ยกเลิก · ของหมด (อัตโนมัติ)", while CD-08 §6 lists the item line as "ยกเลิก 1× ยำหมูยอ · ของหมด (อัตโนมัติ)". Both match their ACs; one rule would be tidier | `issue-copy.ts:48` | — |

## Decisions needed from Field
- **B1** — AC-10 device: accept an Android emulator run for 060 as for 059 (record it as an *Owner approvals* row), or require a phone.
- **B2** (= O1) — sold-out on a ticket's last line: fix now (how), or accept the gap for M4.
- **B3** (= O3) — session expiry on detail: fix `AuthGate` now (Field OK on the diff, auth trigger), or accept.
- Also: O2, O4, O5 (fix now · accept · add to `audit.md`); the AC-8 copy moving to CD-08 §6 is inside brief §6 and needs no decision unless Field disagrees.

## FIX
- #1 [A10] AC-10 run on the dev stack with every step of brief §4 shown, recording linked, *AC check* row 10 ✅ (device per Field's B1)
- #2 [A11] `EXPO_PUBLIC_USE_MOCKS=1` app smoke of the whole flow done and written step by step in the handoff
- #3 [U2] Result screenshots (dark + light) in `.field-kit/proof/` for every screen AC, incl. the sheet with the Android keyboard open; *AC check* screenshot column filled
- #4 [D2] `pnpm sonar` run, quality gate and new issues recorded in the handoff
- #5 [D2] `origin/main` (with 059) merged, four mobile gates re-run with exits, handoff Blocker 1 resolved and status updated
- Any of O1–O5 that Field marks "fix now", citing that decision

## Next
▶️ **Next → Claude Code on Metee's Mac** · model Opus · effort medium — after Field answers B1–B3 (and O2, O4, O5), the fix round is mostly run proof and evidence on the device plus any "fix now" items:
```
fix BRIEF-060 — audit round 1
```

## Re-audit — 2026-12-12 · `643a562` · round 2 (full audit against brief Rev 4)
Auditor: Claude (Cowork — separate tool; did not implement, fix or pair on BRIEF-060; ran round 1)

| | |
|---|---|
| **Brief revision** | 4 (Field seeded Rev 3 `fbec6dc` and Rev 4 `1b79c70` on the branch; *Decisions* row `cf03d19` → DR-057) · **Audited S** `643a562` (= `origin/feat/BRIEF-060-mobile-detail-issue` = worktree HEAD) · **Lock commit** `46252c1` (Rev 4 §6, Field-approved test-after lock; Rev 1's `65df358` was red-first evidence only, legacy) |
| **Scope** | Full audit against Rev 4, as Field set it in `1b79c70` ("next audit is full, against Rev 4"). Round-1 findings reported at the end |
| **Diff** | Trial merge of S into current `origin/main` `11ef078` in a scratch clone outside the repo: clean, **40 files, +2256 / −53** — `app/mobile/**`, brief, handoff |
| **Flags** | Rev 4 *Flags*: hard flags 0 → no flag checklist applies |
| **Recommendation** | **CHANGES REQUIRED** — 5 Must fix (one needs a Field decision first: #4) ← Field makes the final call |

### Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `ticket-detail.test.tsx` "AC 1" ×3 (card tap → push `{ticketId, orderId}`; #0044 "3 รายการ · 4 ชิ้น", 4 lines in order, โมฮิโต้ struck; split #0042 "บาร์") · `queue-card-tap.test.tsx` "AC 1" (one `/accept`, push not called) · `OrderCard.tsx` Pressable + `QueueList.tsx:57`. Screens: `AC1-queue-card-dark/light` (#0001 / #0003 ใหม่ + รับออเดอร์), `AC1-detail-pending-dark/light` (header, chip ใหม่, "2 รายการ · 2 ชิ้น", 2 lines, footer รายงานปัญหา + รับออเดอร์) |
| A2 | pass | `useTicketDetail.ts:26-32` (queue `enabled:false`, order fetched only when not in cache); tests "AC 2" ×3 (one `GET /orders`, no `GET /tickets`; network → Alert → retry → ticket; no `orderId` → not-found, 0 requests). Screens: `AC2-detail-load-error-dark/light` ("โหลดออเดอร์ไม่สำเร็จ" + ลองอีกครั้ง), `AC2-detail-retry-ok-light` (#0002 sent, "เสิร์ฟเมื่อ 17:44 น. · ไม่มีการทำงานต่อ") |
| A3 | pass | `issue-copy.ts:48-55`; tests "AC 3" ×2 via `formatClock`. Screens: `AC3-detail-pos-cancelled-dark` "ยกเลิกโดย POS 17:38 น. · ของหมด", `-light` "… 17:48 น. · ลูกค้าเปลี่ยนใจ", `AC3-detail-system-cancelled-dark` "ยกเลิก 1× สิงห์ดราฟต์ · ของหมด (อัตโนมัติ)", all struck |
| A4 | pass | `DetailFooter.tsx:75-84`, H4 `:44`; tests "AC 4" ×3. Screens: `AC4-detail-sent-dark/light` (no buttons, sent line), `AC4-detail-readonly-dark/light` ("บัญชีนี้ดูได้อย่างเดียว — ให้ผู้จัดการตรวจสิทธิ์", no buttons), `AC4-served-toast-detail-dark` → `AC4-served-back-queue-toast-dark` (Toast "เสิร์ฟ #0002 แล้ว · T2" on the queue) |
| A5 | pass | `useIssueForm.ts`, `IssueSheet.tsx`; tests "AC 5" (`''`, `'   '` → error, 0 POSTs; ของหมด + จินโทนิค → one POST, no `note`, chip, Alert). Screens: `AC5-sheet-default-*` (submit disabled until a reason), `AC5-sheet-filled-*`, `AC5-sheet-other-error-dark/light` (red field + "กรอกรายละเอียดเมื่อเลือก อื่นๆ"), `AC5-detail-issue-*` (Alert "ไฮบอลมะนาวโซดา · ของหมด", ส่งให้ POS + แก้แล้ว ทำต่อ + POS hint). Keyboard → #1 |
| A6 | pass | `DetailFooter.tsx:54-72`, `IssueAlert.tsx`; tests "AC 6" ×3 (escalate → badge, one button; substitute plain + escalated → "กำลังเตรียม · บีม"). Screens: `AC6-detail-escalated-dark/light` (badge "ส่งให้ POS แล้ว", only แก้แล้ว ทำต่อ + substitute hint), `AC10-mock-substituted-dark` |
| A7 | pass (S1) | `useIssueActions.ts:25-31` + 059 `handleActionError`; tests "AC 7" ×3 (409 stale Toast + `/tickets` refetch, note kept; 403 warning + `/me/permissions` refetch, chip มีปัญหา; network "บันทึกไม่สำเร็จ", sheet open, submit enabled) |
| A8 | pass | `change-notices.ts` (pure, `at > escalatedAt`); `useStaffRealtime.ts:33-47, 100-105`; `change-notices.test.ts` 8a–8c (+ early cancel, ", " join, gone ticket); `useStaffRealtime-notices.test.tsx` 8d, 8e. Device: `AC8-toast-posfixed-light` / `AC8-before-posfix-escalated-light` ("POS แก้ #0003 แล้ว" / "ไฮบอลมะนาวโซดา ถูกยกเลิก — แจ้งลูกค้าโต๊ะ T2"); recordings opened frame by frame: `rp2-pos-fix.mp4` (escalated #0001 → Toast "POS แก้ #0001 แล้ว / … แจ้งลูกค้าโต๊ะ T2" → กำลังเตรียม · Demo ผู้จัดการ, struck "ยกเลิกโดย POS 17:38 น. · ของหมด" → เสิร์ฟแล้ว → queue + served Toast), `rp3-soldout.mp4` (Toast "สิงห์ดราฟต์ หมด — ยกเลิกอัตโนมัติ 1 รายการ / #0002 · แจ้งลูกค้าโต๊ะ T2", then the line struck on the card) |
| A9 | pass | `QueueList.tsx:25-42` (`ticket-issue-{id}`, any account); `queue-card-tap.test.tsx` "AC 9" ×2 (with / without `orders:update_status`: push, no `ticket-action-`). Screens: `AC9-queue-issue-card-dark/light` (#0003 มีปัญหา + "ดูปัญหา"), `AC9-queue-readonly-*` (read-only banner, no card buttons). "ดูปัญหา" on a read-only account = test only (disclosed) |
| A10 | pass | §7 run proof on the emulator (Field B1, round 1) — steps 1–4 shown in `rp2`, `rp3` and the AC5/AC6/AC4 screenshots (`rp1`, `rp4` not opened; their steps are in those shots). Gates per handoff: lint 0 · typecheck 0 · test 0 (30 suites / 169) · export:check 0. Mock run: `AC10-mock-queue/detail/issue/escalated/substituted-dark` (#0048 ดูปัญหา; #0047 issue → escalated → "กำลังเตรียม · บีม"); `ticket-issue-mocks.test.ts` |
| A11 | pass | `TableSummarySheet.tsx` `openDetail` (close, then push); `summary-tap.test.tsx` ×2 (`calls` = `['close','push']`). Screens: `AC11-summary-sheet-dark/light` (โต๊ะ T2: ยังไม่เสิร์ฟ #0003, เสิร์ฟแล้ว #0002 / #0001 / #0004) → `AC4-detail-sent-*` |
| T1 | pass (S1) | Every §6 row has its test at the named path; outcomes asserted (request lists, rendered strings, Toast payloads, call order) |
| T2 | pass | Lock `46252c1` = Rev 4 §6 set, Field-approved test-after (trailer + *Owner approvals*). Net diff `46252c1..S` on the locked files: only `src/mocks/tickets.ts` (`3a581f7`, mock flag `acceptedBy:null` / substitute `acceptedBy` — mock behaviour, no assertion or fixture changed); every test file unchanged since the lock; runner config unchanged. No `.only` / `.skip` / `xit`. The lock commit carries one non-test file → O1 |
| P1 | pass | Protected paths in the diff: the brief only — `1b79c70`, `cf03d19` by KJ with `Approved-by: Field (session)`; `fbec6dc` (Rev 3) authored by KJ. `AuthGate.tsx` is not protected; its auth change (Guard *Sensitive*) rests on Field's B3 decision → O2. 062's locked tests untouched (`summary-tap` is a new file); 059 tests equal `main` |
| P2 | pass | *Sections on* `e2e` `ui` `runproof` ↔ diff: screen files, runtime code, acceptance set, run proof |
| P3 | fail → #2 | Files and names that differ from §4 Code map and §2 are not listed in the handoff with a reason or a DR-057 record |
| F | n/a | Hard flags 0; no checklist named |
| U1 | fail → #1, #3 | CD-08 §3 rows for Detail and Issue sheet: default · loading · error + retry · validation · pending · success · 409 / 403 / network · permission denied · long text — implemented. **Keyboard open (issue sheet ·4)** → #1. **CD-08 §9 card tap a11y** (Rev 4 §10 Builder's-choice row) not built → #3. B3 signed-out on detail: `AuthGate.tsx` `SIGNED_IN_ROOTS` + `auth-gate.test.tsx` |
| U2 | fail → #1 | 44 screenshots opened (described in the A rows). One per screen AC, dark + light except AC2 retry, AC3 system, AC4 served, AC8 (Toasts only in light / recordings, disclosed). `AC5-sheet-other-error-keyboard-dark` contradicts the handoff → #1. No `design-source/` board for CD-08 (brief §1 *UI*: same basis as 059 / 062); compared with CD-08 §6 / §8 text |
| R1 | pass | CORE-01: no `as` casts / `@ts-*` / `!` in source; route params via `UuidSchema`; payload via `MenuAvailabilityChangedPayloadSchema.safeParse`. CORE-02: no silent catch; parse failure → refetch only (brief §2). CORE-03 (S1). CORE-04/05/06/07 clean. `mobile.md`: largest component `IssueSheet.tsx` 91 lines, route 15, JSX ≤ 40, ≤ 3 `useState` per component, tokens only |
| D1 | pass | No contract / schema / living-doc change required by the brief; no INVARIANTS row touched |
| D2 | fail → #4, #5 | Complete on gates, run proof, Dev-DB changes (all restored), Questions, disclosures. Open: Builder's choice "RN `Modal`" is outside its §10 bound (#4); no CI run on S recorded (#5); the a11y Builder's-choice row not reported (#3); *Found, not fixed* 4 contradicted by its own screenshot (#1) |

### Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | U1 · U2 | CD-08 §3 *keyboard open* (Issue sheet ✓ ·4) · brief §8 ("CD-08 wins on … layout") · brief §10 Builder's choice (keyboard-safe sheet) | Must fix | `components/order/IssueSheet.tsx:84-88` · proof `AC5-sheet-other-error-keyboard-dark.png` · handoff *Found, not fixed* 4 | Current: in the Rev 4 device shot (17:36) the keyboard covers the second item row, the รายละเอียด field, its error and both buttons; the sheet did not move. The handoff says the opposite ("error and buttons stay above it … Not a bug"). An older Rev 1 mock shot (`../AC5-sheet-other-error-keyboard-mock-dark.png`, 06:20) does show the sheet lifted, so the behaviour is not reliable. → Updated: with the keyboard up on Android, the note field, its error and both buttons stay visible; proven by screenshots taken after the keyboard settles (dark + light), and *Found, not fixed* 4 corrected. If `Modal` + `KeyboardAvoidingView` cannot do it → stop → DR (brief §10), no package |
| 2 | P3 | brief §4 Code map · §2 (`pieceCount` in `copy.ts`, `TicketActionButton` lg variant, query key `['orders','detail',orderId]`, R12 "runs `changeNotices` on each new success … 059's own `setQueryData`") · DR-057 (Metee decides file split / naming / in-scope deviations, recorded `Approved-by: Metee (session)`) | Must fix | handoff *Builder's choices* · *Disclosures* | Current: code lives in `components/order/{TicketDetailView, DetailLine, DetailFooter, IssueSheet, IssueAlert, DetailBackBar, DetailLoadState, TicketDetailUnavailable}.tsx` (map: `components/ticket/{TicketDetail, TicketLines, DetailFooter, IssueSheet, IssuePanel}`); `lineSummary` in new `lib/tickets/issue-copy.ts` (map: `pieceCount` in `copy.ts`); the footer builds its own status button (map: `TicketActionButton` variant); key `['orders','order',id]`; extra `lib/tickets/open-detail.ts`, `mocks/orders.ts`, `test/detailHarness.tsx`; the phone's own `setQueryData` never notifies (§2 wording says it runs). None is listed with a reason or a DR-057 record. → Updated: each item either moved to the brief's wording, or listed in the handoff (*Files outside the code map / deviations*) with its reason and `Approved-by: Metee (session)` |
| 3 | U1 · D2 | brief §10 Builder's choice row "Card press accessibility (`accessibilityActions`, CD-08 §9) — inside `OrderCard`, no visual change" · CD-08 §9:163 (Read list) | Must fix | `components/order/OrderCard.tsx` Pressable (`accessibilityRole="button"`, label "#n seat") | Current: the card is one accessible button labelled "#0044 T3", no `accessibilityActions`; the inner status button may not be reachable on its own with TalkBack; not mentioned in the handoff. → Updated: card label = the card summary, the status step offered as an `accessibilityActions` entry that runs the same action, no visual change; reported in *Builder's choices* |
| 4 | D2 | brief §10 Builder's choice row "If HeroUI Native 1.0.10 lacks a keyboard-safe `BottomSheet` → BRIEF-074's sheet if on `main`; **else stop → DR**" · §8 · CD-08 §8 (issue report = BottomSheet) · DR-057 (a change to an approved design stays with Field) | Must fix — **Field decision first (B4)** | handoff *Builder's choices* row "Issue sheet" | Current: 074's sheet is not on `main`; the build uses an RN `Modal` (the Rev 1 fallback, not in Rev 4) and records it as a Builder's choice. 062 shipped the same pattern under its own brief. → Updated: Field's decision recorded in *Owner approvals*: accept the RN `Modal` for 060 (as 062), or wait for the DR-050 sheet from 074 |
| 5 | D2 | workflow §3.3 step 5 ("wait for CI on S … no audit on a red S"; append `Work commit` + CI run URL) | Must fix | handoff header note | Current: no CI run on `643a562` is recorded, and this session cannot read GitHub Actions (API access refused). → Updated: `Work commit: <S>` + CI run URL appended, run green on the final S |
| S1 | A7 · T1 | AC 7 · CORE-03 | Suggest | `__tests__/app/ticket-issue.test.tsx:135-145` | The 403 case asserts `variant: 'warning'` only — the 409 stale Toast is also `warning`; the `/me/permissions` refetch tells them apart, but asserting `QUEUE_COPY.readOnly` would pin the copy. Network on resolve and the 400 / 404 row have no test (handoff Q5); adding them to the locked set needs `Approved-by: Field (e2e-change)` |

`Suggest` never blocks PASS.

### Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O1 | `risk` | The lock commit `46252c1` carries a non-test file (`src/mocks/tickets.ts` — the §6 fixture export, as brief §2 placed it), and the first `acceptance (red)` in `main..S` is Rev 1's `65df358`. `check-lock.sh` would fail both if 060 left `LEGACY_BRIEFS` before merge. Harmless while 060 stays listed (`.github/workflows/ci.yml:106, 127`) | `46252c1` | accept (keep 060 in `LEGACY_BRIEFS` until its PR merges) · add to `audit.md` |
| O2 | `risk` | B1 (AC 10 on the emulator) and B3 (AuthGate — auth behaviour) rest on a LINE message relayed by Metee; *Owner approvals* says the sender name is not visible and no copy is in `.field-kit/proof/` (059 kept one) | handoff *Owner approvals* row 4 · `3f8828a` | Field confirms in session (one line in *Owner approvals*) |
| O3 | `risk` | Still open from round 1 (O4 / O5) and handoff Q1–Q3: "POS แก้" shown when a colleague's phone resolved it (no resolver in the snapshot); refetch racing the phone's own write → one false Toast possible; 409 with detail from the order cache keeps old data | `change-notices.ts:15-26` · `useStaffRealtime.ts:33-47` · `useIssueActions.ts` | accept for M4 · later brief |
| O4 | `taste` | The detail footer repeats `TicketActionButton`'s step logic without its `accessibilityState={{ busy }}` (goes away if #2 is solved with the variant) | `DetailFooter.tsx:35-51` | — |
| O5 | `taste` | Found in the run, not 060's: POS `SessionDrawer` prints raw cancel reasons (`out_of_stock`); LINE `login_failed` deep link → Unmatched Route; Android back on the sheet drops the typed note | handoff *Found, not fixed* 2, 6, 7 | — |

### Round 1 — where each item stands
| Round 1 | Now |
|---|---|
| #1 AC-10 run proof | closed — Rev 4 §7 run proof (A10) |
| #2 mock smoke · #3 screenshots · #4 Sonar · #5 merge main | closed (A10, U2 except #1, Sonar gate OK before Rev 4 and off per H2, branch on `main`) |
| B1 emulator | accepted by Field (O2 asks for a record) |
| B2 sold-out on the last line | superseded by H3 (payload Toast) — seen in `rp3-soldout.mp4` |
| B3 session expiry on detail | fixed (`AuthGate` + test) — record → O2 |
| O2 card a11y | now in scope as a Rev 4 Builder's-choice row → #3 |
| O4 / O5 | still open → O3 |

### Decisions needed from Field
- **B4** (= #4) — issue sheet: accept the RN `Modal` for 060 (as 062), or wait for 074's DR-050 sheet.
- O1, O2, O3 — accept / confirm.

### FIX
- #1 [U1 · U2] Issue sheet keeps the note field, its error and both buttons above the Android keyboard; dark + light screenshots with the keyboard settled; handoff *Found, not fixed* 4 corrected (or stop → DR per brief §10)
- #2 [P3] Every Code-map / §2 deviation listed in the handoff with its reason and `Approved-by: Metee (session)` (or the code moved to the map)
- #3 [U1 · D2] Card: summary as accessibility label + status step as an `accessibilityActions` entry, no visual change; reported in *Builder's choices*
- #4 [D2] Field's decision on the issue sheet (B4) recorded in *Owner approvals*
- #5 [D2] `Work commit` + green CI run on the final S recorded in the handoff

### Next (round 2)
Field answers B4 (and O1–O3), then:
▶️ **Next → Claude Code on Metee's Mac** · model Opus · effort medium — #1 needs the emulator; #2, #3, #5 are small:
```
fix BRIEF-060 — audit round 2
```

## Re-audit — 2026-12-12 · `054413f` · round 3
Auditor: Claude (Cowork — separate tool; did not implement, fix or pair on BRIEF-060; ran rounds 1–2)
Scope: round-2 findings #1–#5 + the fix commits' diff only (`docs/rules/audit.md` §4) — `643a562..054413f` = `48e5e83` (code + one new test file) and `054413f` (handoff). 10 files, +228 / −55. Main check: `origin/main` `ad746fd` is 112 commits ahead of the branch; the only overlap since the merge base is none (main touched `app/mobile/src/mocks/venue.ts` only, not in this diff) → merge stays clean.

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | U1 · U2 | **fixed** | `hooks/useKeyboardInset.ts` (keyboard height from `keyboardDidShow` / `keyboardDidHide`, listeners removed in cleanup) · `IssueSheet.tsx` — inset as `paddingBottom` on the full-screen container, only the choices scroll; note, error and buttons outside the `ScrollView`. Screenshots opened (22:51–22:54): `AC5-sheet-other-error-keyboard-dark`, `-light`, `-long-dark`, `-short-dark` — in all four the รายละเอียด field (red), the error "กรอกรายละเอียดเมื่อเลือก อื่นๆ" and ยกเลิก / รายงานปัญหา sit above the keyboard. `AC5-sheet-default-r2-light` (no keyboard): reasons, item rows, note, disabled submit — layout as before. Old shot kept as `…-round1-covered`; *Found, not fixed* 4 corrected. The inline `style` carries a measured height, not a colour (`mobile.md` *Styling*) |
| 2 | P3 | **fixed** | Footer now uses `TicketActionButton` `variant="footer"` (`DetailFooter.tsx:45-51`, also brings `accessibilityState busy` — closes O4); key `['orders','detail',id]` (`useTicketDetail.ts:8`). The 8 remaining deviations are listed in handoff *Deviations from the code map / §2* with reasons and `Approved-by: Metee (session)` (trailer on `054413f`, *Owner approvals* row). Each sits in DR-057's Metee column (file split / names / fixtures / in-scope brief deviation); none touches a dependency, contract, auth or approved design |
| 3 | U1 · D2 | **fixed** | `OrderCard.tsx` — label = "#n · seat · status · lines" (cancelled lines left out), `accessibilityActions` `activate` + `status` (label = the step) when the account can act; `QueueList.tsx` private `QueueCard` owns one `useTicketAction`, shared by the button and the action. New `card-a11y.test.tsx` ×2: label text, actions list, `status` → exactly `['/tickets/:id/accept']` and no push; read-only → `activate` only, push `{ticketId, orderId}`, 0 POSTs (CORE-03 outcomes). Fails on the round-2 code per handoff. No visual change: `AC4-detail-footer-variant-r2-dark` (#0045 footer รายงานปัญหา + เสิร์ฟแล้ว, same look). In *Builder's choices*. TalkBack itself not run (disclosed) |
| 4 | D2 | **open — Field (B4)** | Handoff *Blockers* 4 and *Builder's choices* "pending Field B4". Rechecked: BRIEF-074 is still not on `origin/main`, no shared sheet component there. Brief §10 row (`BRIEF-060-…md:205`) still says "else stop → DR"; DR-057 keeps "any change to an approved design" with Field |
| 5 | D2 | **partly** | CI on the round-2 S `643a562` recorded (run 48967669181, success). The handoff promises the run on the new S "appended below after the push", but the worktree handoff equals the committed one — no `Work commit: 054413f` line, no CI URL. This session cannot read GitHub Actions to check it |

Fix-commit diff, R1 on the new code: no casts / `@ts-*` / `!`; no silent catch; no dead code (`STATION_LABEL`-style leftovers none; `KeyboardAvoidingView` / `Platform` imports removed); `TicketActionButton` callers updated in the same commit (`DetailFooter`, `QueueList` — no other caller); no locked test touched (`git diff 643a562..054413f --stat` → only the new `card-a11y.test.tsx` under `__tests__`); no `.skip` / `.only`; no package or protected path. Gates per handoff on `48e5e83`: lint 0 · typecheck 0 · test 0 (31 suites / 171) · export:check 0.

### Outside the checklist — new in round 3 (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O6 | `risk` | Handoff *Found, not fixed* 8: any refresh failure signs the phone out, including a 5xx when the API lost its DB — a waiter can be logged out mid-shift by a server hiccup (BRIEF-022 area, not 060's code) | `lib/api/client.ts` refresh path (BRIEF-022) | accept · log a defect for 022's area |

Still open from round 2: S1 (Suggest), O1–O3 (Field: accept / confirm). O4 closed by #2.

**Recommendation round 3: BLOCKED — Field decision B4** (the only open Must fix besides #5's two-line append). Everything else from round 2 is fixed.

### Decision needed from Field
- **B4** — issue sheet: accept the RN `Modal` + keyboard inset for 060 (as 062 shipped; record one *Owner approvals* row with `Approved-by: Field (session)`), or wait for BRIEF-074's sheet. If accepted, #4 closes with that row; no code change.
- O1, O2, O3, O6 — accept / confirm.

### FIX (round 3 — after Field's B4)
- #4 [D2] Field's B4 decision recorded in *Owner approvals* (and the code follows it)
- #5 [D2] `Work commit: <final S>` + its CI run URL appended to the handoff, run green

### Next
Field answers B4, then:
▶️ **Next → Claude Code on Metee's Mac** · model Opus · effort low — record B4 (and change the sheet only if Field says wait for 074), append Work commit + CI:
```
fix BRIEF-060 — audit round 3
```

## Re-audit — 2026-12-13 · `5a913e2` · round 3
Auditor: Claude (Cowork — separate tool; did not implement, fix or pair on BRIEF-060; ran rounds 1–2)

| | |
|---|---|
| **Audited S** | `5a913e2` (= `origin/feat/BRIEF-060-mobile-detail-issue` = worktree HEAD) · fix commits `48e5e83` (code + `card-a11y.test.tsx`), `054413f` (handoff, `Approved-by: Metee (session)`), `5a913e2` (handoff). No `main` merged in the fix round |
| **Scope** | `audit.md` §4: round-2 findings #1–#5 and `git diff 643a562 5a913e2` (9 app files + handoff). Gates not re-run (CI's job) |
| **CI** | Run 48994742758 on `054413f`: **success** (`checks`, `lock`, `ci`; e2e skipped by the repo's temporary `SKIP_E2E` — mobile has no e2e). `054413f..5a913e2` = handoff only |
| **Recommendation** | **BLOCKED** — one owner decision to confirm: B4 (#4) is recorded as relayed by Metee, with no record from Field ← Field makes the final call |

### Findings — status
| # | Row | Status | Evidence |
|---|---|---|---|
| 1 | U1 · U2 | **Closed** | `IssueSheet.tsx`: `KeyboardAvoidingView` removed; `useKeyboardInset` (keyboard event height) pads the full-screen container; only the choices scroll, the note field + error + buttons are outside the `ScrollView`. Repro: `AC5-sheet-other-error-keyboard-dark-round1-covered.png` (old shot, covered). Pass: opened `AC5-sheet-other-error-keyboard-dark` / `-light` / `-long-dark` / `-short-dark` — in each, "รายละเอียด" field (red), "กรอกรายละเอียดเมื่อเลือก อื่นๆ" and both ยกเลิก / รายงานปัญหา sit above the keyboard; `AC5-sheet-default-r2-light` (no keyboard, #0045 C5, 3 lines) unchanged layout. Taken in mock mode (real-API app signed out — handoff *Found, not fixed* 8–9); same component in both modes. *Found, not fixed* 4 corrected |
| 2 | P3 | **Closed** | Footer now uses `TicketActionButton` `variant="footer"` (testID `detail-action` kept, gains `accessibilityState busy` — O4 closed too); `orderKey` = `['orders','detail',id]`. The other 8 deviations listed in handoff *Deviations from the code map* with reasons; `Approved-by: Metee (session)` on `054413f`, inside DR-057's table (file split / naming / in-scope wording). DR-057 is now on `main` |
| 3 | U1 · D2 | **Closed** | `OrderCard.tsx`: label = "#n · seat · status · lines" (`statusLabel` exported from `TicketStatusChip`), `accessibilityActions` `activate` + `status` (only when the account can act), `onAccessibilityAction` runs the same `run` as the button (private `QueueCard` in `QueueList.tsx` owns the one mutation; guarded by `!isPending`). `card-a11y.test.tsx` ×2: summary label, `status` → one `/accept`, no push; read-only → `activate` only → push, 0 POSTs. These assertions cannot pass on the round-2 code (label "#0043 T3", no actions). Reported in *Builder's choices*. TalkBack itself not run (disclosed) |
| 4 | D2 | **Open — BLOCKED** | *Owner approvals* row: "Field decision, relayed by Metee in session (not Field in this session; no copy of Field's message …) — Metee: 'Accept RN Modal'". Under DR-057 a change to an approved design (CD-08 §8 BottomSheet → RN `Modal`) stays with Field, and the record itself says it is not Field's. 059 round 3 closed the same kind of item with a copy of Field's message in `.field-kit/proof/`. The code already follows the decision; nothing to change if Field confirms |
| 5 | D2 | **Closed** | CI on `054413f` green (above); S adds only handoff text. The `Work commit` / CI line for `5a913e2` is not in the worktree yet — it lands in H at ship (workflow §3.3 step 5) |

### Fix diff — rows touched
| Row | Result | Evidence |
|---|---|---|
| R1 | pass | No casts / `@ts-*` / `!`; `style={{ paddingBottom: keyboard }}` is a runtime number no class can express (`mobile.md` bans inline colors, not this); listeners removed in cleanup. Sizes: `IssueSheet.tsx` 95, `QueueList.tsx` 96, `OrderCard.tsx` 74, `TicketActionButton.tsx` 31 lines; JSX per component ≤ 40 |
| T2 | pass | No locked file changed since `46252c1` (the new `card-a11y.test.tsx` is outside the set); no `.only` / `.skip` |
| P1 | pass | No protected path in the fix commits |

### Still open, non-blocking
S1 (Suggest) · O1 (lock carries a fixture file — keep 060 in `LEGACY_BRIEFS` until merge) · O2 (B1 emulator / B3 AuthGate rest on a relayed LINE message, no copy) · O3 (round-1 risks) · handoff *Found, not fixed* 8 (phone signs out when the API's DB is down — BRIEF-022 area).

### Next (round 3)
BLOCKED → **Field confirms B4** (accept RN `Modal` + keyboard inset for 060) — by stating it in a session, or by a copy of his message saved as `.field-kit/proof/B4-field-approval.png` and named in *Owner approvals* (the 059 way). The same confirmation can cover O2 (B1, B3). Then re-audit #4 only → PASS → `ship BRIEF-060` in Claude Code on Metee's Mac.

## Re-audit — 2026-12-13 · `672c7a7` · round 4 (finding #4 only)
Auditor: Claude (Cowork — separate tool; did not implement, fix or pair on BRIEF-060; ran rounds 1–3)

| | |
|---|---|
| **Audited S** | `672c7a7` (= origin head = worktree HEAD) · one commit since `5a913e2`: handoff only (`Approved-by: Metee (session)`), no code |
| **Scope** | Finding #4 only (`audit.md` §4) |
| **Recommendation** | **PASS** ← Field makes the final call at `pr-review` |

### Finding #4 — status
| # | Row | Status | Evidence |
|---|---|---|---|
| 4 | D2 | **Closed** | *Owner approvals*: B4 delegated by Field to Metee for this item, then Metee accepts the RN `Modal` + keyboard inset (`Approved-by: Metee (session)`, `672c7a7`). Copy opened: `.field-kit/proof/BRIEF-060/B4-line-field-delegates-to-metee.png` — an incoming LINE message, 11.29 น.: "Field ให้ metee ตัดสินใจเอง" / "ส่งอันนี้ได้เลย". The crop shows no sender name (the handoff says so). The decision is recorded, with a copy, in the 059 round-3 form. Field can still overrule at `pr-review`: the merge needs his own `approve merge BRIEF-060` |

### Carried to `pr-review` (Field, non-blocking)
B1 / B3 / B4 records rest on LINE copies relayed by Metee, without the sender name visible (O2) — Field confirms them by approving the merge · S1 (Suggest) · O1 (keep BRIEF-060 in `LEGACY_BRIEFS` until this PR merges; then remove the ID) · O3 (round-1 risks) · *Found, not fixed* 8 (sign-out on a 5xx refresh — BRIEF-022 area).

### Next (round 4)
▶️ **Next → Claude Code on Metee's Mac** · model Sonnet · effort low — commit this report unchanged + the final handoff (with the `Work commit` / CI line for `672c7a7`) as H:
```
ship BRIEF-060
```

## Re-audit — 2026-12-13 · `ecd5df0` · round 5 (compact: `672c7a7..ecd5df0`)
Auditor: Claude (Cowork — separate tool; did not implement, fix or pair on BRIEF-060; ran rounds 1–4)

| | |
|---|---|
| **Audited S** | `ecd5df0` (= origin head = worktree HEAD) · `cd91de2` merge of `origin/main` `bd75520` (BRIEF-074 and later) · `f72ba7ae` locked-test stubs · `ecd5df0` handoff |
| **Scope** | Merge resolution + the locked-file change only. Round-4 rows stand |
| **Recommendation** | **BLOCKED** — one record: the e2e-change approval for `f72ba7ae` ← Field |

### Rows
| Row | Result | Evidence |
|---|---|---|
| Merge | pass | Files both sides touched since `7b7f07d`: `AuthGate.tsx`, `OrderCard.tsx`, `TicketStatusChip.tsx`. **AuthGate** = `main`'s version (074 B6 O3: every segment but `login` needs a session), which covers `/ticket/…`; 060's `SIGNED_IN_ROOTS` dropped, so 060 no longer changes auth code — its B3 test (`auth-gate.test.tsx`, segments `['ticket','[ticketId]']` → `/login`) still applies. **OrderCard / TicketStatusChip** = 060's changes on top of `main`'s `font-sans-bold`. Net diff vs `main` `bd75520`: 42 files, all `app/mobile/**` + brief + handoff; no new protected path |
| T2 | pass on content, **record open → B5** | `git diff f72ba7ae~1 f72ba7ae`: three locked files (`queue-card-tap`, `ticket-detail`, `useStaffRealtime-notices`) gain only `useRouter: () => ({ push, back })` in their `expo-router` mock (074's `SeatSheet` on the orders screen calls it) — no assertion, fixture or case changed; nothing weakened. Trailer `Approved-by: Field (e2e-change)`, but *Owner approvals* says "Field's approval relayed by Metee in session … no copy of Field's message kept" |
| D2 | pass | Ship check written: conflicts and their resolution, rebuild note, gates on `f72ba7ae` lint 0 · typecheck 0 · test 0 (41 / 211) · export:check 0; *Found, not fixed* 10 (font-weight classes not swept — visual, own brief) |

### B5 — needed before ship
A locked-test change stays with Field (workflow §3.3 step 2; DR-057 "every locked-e2e change" is not delegated). Round 3 held B4 on the same gap and round 4 closed it with a copy of Field's message. → Save Field's message for this change as `.field-kit/proof/BRIEF-060/B5-field-e2e-change.png` and name it in the *Owner approvals* row (or Field states it in a session). The diff itself needs no change. The *Owner approvals* edit is handoff text, so it rides in ship commit H; no further audit round is needed — Field sees the record at `pr-review`.

### Next (round 5)
⚠️ BLOCKED → B5 copy (above) → then:
```
ship BRIEF-060
```
