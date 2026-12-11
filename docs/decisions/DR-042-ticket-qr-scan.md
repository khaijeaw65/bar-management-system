# DR-042 — Scan the ticket QR at the door (camera library)

| Field | Value |
|---|---|
| Status | Approved — B (+ POS door page kept as fallback) |
| Raised by | Cowork · 2026-12-10 |
| Linked | `docs/features/ticketing/design.md` (T4) · `requirements.md` R4 · CD-23 |
| Category | Dependency |

## Context
T4 (2026-12-09) put door check-in on the POS by typing the 6-character code, with a staff-app scan later (CD-28). On 2026-12-10 Field asked for scanning now, to close ticketing in one go. Scanning needs a camera QR reader, which is a new package (Guard: dependency). Typing the code and the name / phone search stay as the fallback in every option.

QR content in every option: **the same 6-character code** (`K7Q2MD`). The check-in endpoint stays `POST /tickets/check-in { code }` — no contract change. A QR does not make the ticket harder to copy than the code; the one-use rule on the server (I-1, `checked_in_at IS NULL`) is what stops copies.

## Options

### A — Scan on the web door page with `qr-scanner` (npm, MIT, v1.4.2) — recommended
The door page `/pos/events/door` gets a "สแกน" button that opens the phone / tablet camera; a read fills the code and submits it.
Under the hood:
1. Staff opens `/pos/events/door` in a phone browser (390) → taps สแกน → browser asks for camera permission (HTTPS only; ngrok locally).
2. `qr-scanner` decodes in a web worker (uses the browser BarcodeDetector where it exists, its own decoder elsewhere, so iOS Safari works).
3. On a read → same handler as typing → `POST /tickets/check-in { code }` → result card.
- Transaction boundary: unchanged — the check-in UPDATE is the only write.
- Failure & cleanup: camera denied / no camera / bad light → a message and the code input stays; nothing to clean up. Same code read twice → the second call returns `TICKET_USED` (I-1), so a double read is harmless; the page pauses scanning ~2 s after each read.
Trade-off: one frontend package, last released 2022 (stable, widely used). If it ever breaks, typing still works.

### B — Scan in the staff app with `expo-camera` (CD-28)
Same flow inside the Expo staff app; `expo-camera` is already proposed for attendance check-in (staff-schedule W2, BRIEF-077 Draft).
Under the hood: as A, with the camera view in the app; same endpoint.
Trade-off: one package covers both scans, but it is a mobile build (Metee's surface, device run proof needed) and lands after the 14 Dec demo.

### C — Typing only (familiar baseline, the current T4)
No package. The e-ticket shows only the code.

## Recommendation
**A.** It stays on the web surface KJ builds, works on any phone at the door, and adds no work to the mobile queue. The typed code remains the fallback, so the package is an accelerator, not a single point of failure. B can still reuse the same QR later if the staff app ever needs it.

## If Approved — Locks
- `ticketing/design.md` T4: "Door check-in = staff app scan of the e-ticket QR (`expo-camera`, DR-042) — primary; the web POS door page (type the 6-char code · name / phone search) stays as the fallback. QR content = the 6-char code; one endpoint `POST /tickets/check-in { code }` for both."
- `app/mobile/package.json`: add `expo-camera` (Expo SDK-matched version, pinned in the brief's Pre-decided list). The same package serves attendance check-in (staff-schedule W2).

## Decision
**Approved — Option B, with the POS door page kept as a fallback.** Field, in session, 2026-12-10: "ใส่แสกนของ metee ได้เลยเดี๋ยว manage งานเอง tablet pos ไม่น่าจะออกจาก counter" · "หรือทำไว้สองทางไว้ก็ได้เป็น fallback". Reason: the POS tablet stays at the counter, so the door uses a phone with the staff app; the typed code / search on the POS covers a camera or app failure. Recorded by Cowork on Field's explicit statement.
