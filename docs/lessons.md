# Lessons

> Process gaps found while working in this repo. Data for fixing the process — never blame: each row names the gap (missing check, ambiguous rule, tool friction). Log with `/lesson`.

| ID | Date | Where | What happened | Role | Caught by | Should have been caught at | Proposed change | Target | Status |
|---|---|---|---|---|---|---|---|---|---|
| L-001 | 2026-12-11 | BRIEF-088 · app/ml/calendar/fetch_holidays.py | python.org CPython 3.13 on macOS ships no CA certificates, so `fetch_holidays.py` fails with `CERTIFICATE_VERIFY_FAILED`. Workaround: run with `SSL_CERT_FILE=/etc/ssl/cert.pem`, or run `Install Certificates.command` once. | tooling | post-merge demo setup | Dry Run BR-n (brief §5 Setup / §7 Run proof) | ML briefs that fetch over HTTPS list the SSL_CERT_FILE / Install Certificates step in §5 Setup and §7 Run proof | project | open |

## Harvest log

| Date | Sources since | Rows added |
|---|---|---|
