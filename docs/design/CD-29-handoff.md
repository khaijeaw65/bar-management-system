---
id: CD-29
title: Staff app — slip scan at the table (BRIEF-077)
revision: 1
status: approved
approved_by: Field
approved_on: 2026-12-11
canvas: https://claude.ai/artifact/TCRW4m8HZHz3cc2dt6ZFnp
canvas_version: 1796997282-3677
ds_version: 1791561405-c72e
source: docs/features/staff-order-entry/design-source/CD-29/
surfaces: [expo-staff]
sizes: [390x844, 360x780]
brief: BRIEF-077-mobile-slip-verify.md (rows in docs/features/staff-order-entry/ui.md → CD-29)
drs: [DR-009, DR-027]
depends_on: [CD-08, CD-03]
supersedes: BRIEF-077 §2 copy where the board differs (ui.md CD-29 Messages)
---

# CD-29 — Staff app: slip scan at the table

Behaviour, states, action table, copy and decisions live in **`docs/features/staff-order-entry/ui.md` → CD-29** (single source; this handoff does not repeat them). Built on The Loft Bar Design System (real DS components; theme tweak dark / light). **Do not port canvas markup** — build with HeroUI Native + Uniwind + tokens (`docs/rules/mobile.md`).

## 0. Review items
None open. Decided (Field, in session, 2026-12-11): F1 · F2 · DR-027 B (carried from BRIEF-077 §9) · U1 สแกนสลิป primary while pending · U2 photo mode + shutter · U3 back locked while checking · U4 sheet loads `GET /visits/:id` on open when `paymentPending` (chip amount). Approved: Field, in session, 2026-12-11 21:00 ("approve"), version `1796997282-3677`.

## 1. Overview
See ui.md *CD-29 — Overview*. Canvas board `CD-29/overview`.

## 2. Boards
| Board | Type | States |
|---|---|---|
| `CD-29/overview` | OVERVIEW | goal, pain point, user, outcome, entry/exit, journeys, out of scope, U1–U3 |
| `CD-29/journey-1` | JOURNEY | summary (pending) → scanner → checking → success (E1–E3) |
| `CD-29/journey-2` | JOURNEY | SLIP_INVALID → photo mode → checking (photo) → success (E1–E3) |
| `CD-29/entry` | STATES | 1 pending · 2 no `payments:create` · 3 part picker · 4 no pending part (Toast) |
| `CD-29/scanner` | STATES | 1 starting · 2 QR · 3 photo · 4 camera denied · 5 checking QR · 6 checking photo · 7 success · 8 split part · 9 split part confirmed |
| `CD-29/rejections` | STATES | 1 `SLIP_INVALID`/`VALIDATION_ERROR` · 2 `SLIP_PENDING` · 3 `SLIP_ALREADY_USED` · 4 `SLIP_WRONG_RECEIVER` · 5 `SLIP_AMOUNT_SHORT` · 6 `SLIP_RECEIVER_UNCLEAR` · 7 `SLIP_SERVICE_UNAVAILABLE` · 8 `409`/`404` · 9 `403` · 10 capture / resize failed · 11 network |
| `CD-29/edge · 360` | STATES | 1 360 long seat · 2 360 rejection · 3 large text · 4–5 light theme |
| `CD-29/flow` | FLOW MAP | summary → picker → scanner → `verify-slip` → success / rescan / POS |
| `Screen` | shared | the one screen component every board mounts (`renderVals()` = sample data and copy) |

## 3. State coverage · 4. Action table · 6. Strings · 9. Behaviour
→ `docs/features/staff-order-entry/ui.md` CD-29 sections. Exact copy = `Screen.dc.html` `renderVals()` (rescan alerts `AL`, result panels `PN`, Toast `T`).

## 5. e2e script
- **J1:** E1 sheet with `paymentPending` + `payments:create` → primary "สแกนสลิป", chip "รอโอน ฿1,240.00" → tap → scanner "สแกนสลิป — T3 · คุณเอ" · ฿1,240.00 · E2 QR read → exactly one `POST /payments/:id/verify-slip { payload }`, "อ่าน QR แล้ว" + "กำลังตรวจสลิป…", back disabled → `200` → "ยืนยันสลิปแล้ว · ฿1,240.00", strip "ชำระแล้ว" · E3 "กลับไปที่โต๊ะ" → tables.
- **J2:** E1 `422 SLIP_INVALID` → Alert "อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป" → "ถ่ายรูปแทน" → photo frame + "ถ่ายให้เห็นสลิปทั้งใบ" · E2 shutter → one `verify-slip { image }` (JPEG, long side ≤ 1280) → "ส่งรูปสลิปแล้ว" + checking → `200` → success · E3 "กลับไปที่โต๊ะ".

## 7. Layout & tokens
Stack screen, no tab bar · header 56 · amount strip 60 · bottom bar 120 (QR and photo — no shift) · shutter 72 · primary buttons 52 (`lg`), "สแกน QR แทน" `md` 44 · result icon circle 80 · sheet radius 20 top. Camera area = `--clay-1000` in both themes (camera feed stays dark); text over it `--clay-100`. Tokens only.

## 8. Components → platform
DS Button / IconButton / Badge / Alert / Toast / Spinner / Avatar → HeroUI Native equivalents · sheets = HeroUI Native BottomSheet · camera view = `expo-camera` `CameraView` (no DS equivalent) · scan frame corners + shutter = small custom views in the slip route (no new shared component).

## 10. Revisions
| Rev | Date | Change | Authority |
|---|---|---|---|
| 1 | 2026-12-11 | First build from ui.md CD-29 (F1 · F2 · DR-027 B · U1–U4); render review rounds 1–2 (F1 F2 F4 F5 F7 fixed) | Field, in session, 2026-12-11 |

## 11. Source snapshot
Approved version `1796997282-3677` (Field, 2026-12-11) — the version rendered and reviewed in round 2. Byte copy read through the artifact service at that version; every SHA-256 below re-checked against the service's `list_files` / `read_file` hashes (24/24 match). Blob copied byte-for-byte from the CD-14 snapshot (same SHA-256 as the canvas asset).

| Path (under `docs/features/staff-order-entry/design-source/CD-29/`) | Bytes | SHA-256 | What |
|---|---|---|---|
| `blobs/8e5a1c6daede7e8b311806fb89714ba2.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` | Lucide icon UMD (`/_blob/8e5a1c6d…`, all boards) — byte-identical to CD-14 `blobs/55621ac7….js` |
| `project/canvas.json` | 3428 | `330033e7adb345532cf6636a854023eb09821feef71dcc1dd965eb74fee125b6` | canvas index (boards, notes, DS record) |
| `project/Screen.dc.html` | 30406 | `3bbe58d39baa7e9b61cf7d807fe49ce19eb3c8c1f29155212a3b34e73250f62c` | shared screen component (`renderVals()` = sample data + copy) |
| `project/Overview.dc.html` | 9195 | `f407a21caaa0ed6aba40ccfba88c9863b3e8e7cf284aea71316840e2b24be712` | board |
| `project/Journey1.dc.html` | 5814 | `63f367088a5f6876915c7995f0d309c22d920aa9b06b5918c4375c766b674356` | board |
| `project/Journey2.dc.html` | 5783 | `7d1c4ce8d96d0bcc406ef86cf44fe4c7be433dd9c6d679a4075a7421a8e11633` | board |
| `project/Entry.dc.html` | 4056 | `3fd3786d7fc770c87adf7613be14e360a49ba3d4e1a22e29334e05b09b8271ec` | board |
| `project/Scanner.dc.html` | 6527 | `5e19068df9b5ad352cee70183db76a18fc2bb31f69384b00ae9d6d2fe9d16376` | board |
| `project/Rejections.dc.html` | 7547 | `b044ba4001dc8b374b0c7021e7a2ec87a191a3768fcddae79db03c79ebfb21d1` | board |
| `project/Edge.dc.html` | 4399 | `4152c41421ee2f2c2cd00a290c4b2e18f1808a555b1cca91dde1103068384a54` | board |
| `project/Flow.dc.html` | 8711 | `966296c59e286c749ae028622d40492c7e50d8eb865b71acf747aab38a8a6042` | board |
| `project/ds/theloftbardesignsystem_99bbff/_ds_bundle.js` | 334785 | `8dabe62f5f9313829b05ac90564785a94d08e508abbe7b33727de87ec5d83aad` | DS component bundle |
| `project/ds/theloftbardesignsystem_99bbff/styles.css` | 311 | `7866bbdf568cd66d45e96b2489b917076ee3e7ab42478f8ef7ef2d1b34f9bc1c` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Bold.ttf` | 47480 | `0be544f347b3ab6382bdc2b555a783727a4858a3dc140670406924670967d916` | font |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Regular.ttf` | 47484 | `9acb585d8662ca4ed1b1cf5889dfa1393f8555103b3986e1ea1e3af4faef70bd` | font |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-SemiBold.ttf` | 47552 | `2e0c06600ac07f9e22c9d360d3e3b37651af9aff9d2dd4b418ba9fd6856c51ea` | font |
| `project/ds/theloftbardesignsystem_99bbff/tokens/base.css` | 852 | `b0dca6d6222bca9864348d20f2d0522d9a428b6b9100d3bba4f434f5d2d917a6` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/colors.css` | 6613 | `99c03da4fee89686b67b4e1ea9a9895d1fa9ab5fdfff6ddb50eb1b4a484be8cf` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/elevation.css` | 1567 | `49d239c658fe4bec8642074191d22011eef872bcefd79f9e8df08120f0f1931e` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/fonts.css` | 691 | `8ab8369728a9af235c3998a3cad388d0c348d802f7e4a9a999cb95e48ce2b30d` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/heroui.css` | 1555 | `7a259174df15534fdab234363690592a165b829732d1724487cd1df4240989cb` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/motion.css` | 415 | `f722b6aff937e6950b8ba19ae2917327f202e3c1b9ebddfbbfde602c1d76b40e` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/radius.css` | 225 | `8a8fa95063c7b34da5520acae8c002430eb799e0b8c913c66a7af97bfb49ee85` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/spacing.css` | 445 | `636c636975a82e319862efceb54e5822da01937eabec0f0b5a1292169b002c52` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/typography.css` | 1727 | `9645fa74a5f12cbea4cfaa7613810ebe4f79db1c5a7b2d93eb5198eb52ec69e2` | DS tokens |

**Dependency closure:** every `src` / `href` in the boards is in the snapshot (`ds/…/styles.css` → `tokens/*`, fonts via `tokens/fonts.css`, `_ds_bundle.js`, the icon blob) except `./support.js` = editor runtime (not a file; boards are read as text, never opened as HTML). `dc-import name="Screen"` → `Screen.dc.html`.

**Repo drift (DS tokens vs `app/mobile/src/global.css`):** DS token files are byte-identical to CD-14 / CD-28 (`ds_version 1791561405-c72e`). Names the boards use that the mobile theme does not have yet:
| # | Drift | Fix |
|---|---|---|
| D1 | Feedback tokens `--success`, `--success-bg`, `--success-fg`, `--warning`, `--warning-bg`, `--warning-fg`, `--info-bg`, `--info-fg` absent (only `--danger*` present) | BRIEF-077 Pre-decided item at Ready: add them to `global.css` (dark + light) from this snapshot's `tokens/colors.css` — not inferred by the executor |
| D2 | `--scrim` and radius `--r-btn` / `--r-card` / `--r-card-lg` absent | same Pre-decided item (or map to the existing Uniwind radius scale — Field picks at Ready) |
| D3 | Camera primitives `--clay-1000` / `--clay-100` absent (theme-independent) | same item: two primitives, or literal constants in the slip route with a WHY comment |

## 13. Render check (2026-12-11, artifact emulator, fresh subagent)
| F# | Finding | State |
|---|---|---|
| F1 | Strip still "ยอดที่ต้องโอน" after success | fixed — "ชำระแล้ว", success colour |
| F2 | No split-part success; picker hint unclear | fixed — scanner·9, hint "แสดงเฉพาะยอดที่รอโอน" |
| F3 | Two footer wordings | accept — pending vs not pending (U1) |
| F4 | "สแกน QR แทน" unbounded | fixed — secondary `md`, 44 px |
| F5 | Camera edge moved between QR / photo | fixed — both bars 120 |
| F6 | Money rejections don't show slip amount / receiver | accept — not in the `422` contract (needs a DR) |
| F7 | Note line missing on rejections 6–8 | fixed |
| F8 | "ตรวจบัญชีรับไม่ชัด" wording | accept — same as web / POS |
| F9 | Three retry verbs | accept — scan · retake · resend are three actions |
| F10–F13 | 360 ellipsis OK · small labels pass AA · light theme OK · overview spare space | note |
| R2-1 | "สแกน QR แทน" label tight once the icon renders | build note — keep ≥ 44 px, widen or drop the icon |
| R2-2 | Split body breaks inside "ส่วนที่ 2/2" | build note — non-breaking space |
Icons blank in the viewer (icon blob 404 there) — viewer limit, not judged.
