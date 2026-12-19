# DEFECT-023 — The POS top bar is 522 px wide, so every POS page scrolls sideways or zooms out on a 390 px phone

| | |
|---|---|
| **Status** | Logged |
| **Fixed by** | none |
| **Surface** | web POS shell — `PosTopBar` (all `/pos/**` pages at 390) · **Severity** Low (S3 — layout; the purchasing phone screens the board draws at 390 are affected) |
| **Found** | 2026-12-12 · BRIEF-127 QA pass (Claude Code) · audit · finding F-2 (also mentioned in passing by DEFECT-019) |
| **Should have been caught at** | e2e — BRIEF-107 / 112 / 113 changed their 390 checks from the whole document to `<main>` because "the shared top bar overflows", with Field's e2e-change OK, and nobody logged the cause as a defect |

## 1. Summary
At 390 × 844 every POS page is 610–668 px wide. The `<header>` alone is 522 px (venue name, sound, bell, user chip, and the three-button theme switch "ธีมมืด ธีมสว่าง ตามระบบ"), plus the 88 px rail. On a phone the page is laid out at 610 px and scaled down (text at about 64 %), or scrolls sideways. The content column itself is 302 px and laid out correctly.

## 2. Steps to reproduce
1. Open `/pos/stock/purchasing/reorder` (or any `/pos/**` page) at a 390 × 844 viewport.
2. `document.documentElement.scrollWidth` → 610.

## 3. Evidence
QA-BRIEF-127 F-2: `REPRO-F2-receive-390-desktop.png`, `REPRO-F2-receive-390-phone.png`, `C13-reorder-390.png` (image 610 × 844: header with venue name, theme switch spilling past the phone width).

## 4. Root cause
`app/frontend/src/app/pos/_components/PosTopBar.tsx` has no narrow layout; `app/frontend/src/components/ThemeToggle.tsx` renders three labelled buttons inside it; the `/pos` shell (`app/frontend/src/app/pos/layout.tsx`) keeps the 88 px rail at every width. The locked 390 checks were narrowed to `<main>` (BRIEF-107 `13fdbb9`, BRIEF-113 `8500298`) instead of fixing the shell.

## 5. Fix options
- **A (recommended):** below `md`, the top bar keeps logo + bell + user chip; venue name hidden, theme switch becomes one icon button (menu), sound toggle moves into that menu. Small, contained to two files; then restore the whole-document 390 checks in the purchasing specs (e2e-change).
- **B:** below `md`, also collapse the 88 px rail into a bottom bar. Bigger change to the shell; better phone use, more screens to re-check.
- **C:** accept — the POS is desktop-first (FE-14); only the purchasing phone screens and owner screens suffer. Keep the narrowed checks.
