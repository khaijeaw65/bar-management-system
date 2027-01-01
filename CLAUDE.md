# CLAUDE.md — AI-Powered Bar Management System

> Rendered from the same source as `AGENTS.md` — identical text, both tracked by `/sync-rules`. Inline on purpose: some Claude surfaces (e.g. Cowork) do not follow `@` imports.

> Always loaded by every agent and tool. Single source for project context, the Field Guard and hard rules.
> Process detail: `docs/rules/workflow.md` (read the section a command names). Docs map: `docs/README.md`.

## Project
Production-grade bar management system for small-to-medium counter bars in Thailand — senior capstone (2 semesters, DPU Computer Engineering).
Core flow: **QR guest ordering → kitchen/bar display → PromptPay payment → session close** — finish it end-to-end before adding breadth.
Differentiators: bar-specific shop management (stock + loss, purchasing, shift close, P&L, compliance lock, events — DR-031), own ML models (forecast, anomaly, guest recommendations — DR-032, no LLM), bottle-keep, PromptPay QR + slip verify, real-time kitchen/bar display.
Deadline: April 2027 · Advisor: อ.สนายุ จินตนาวรรณกุล · Full scope: `docs/FRD.md` · Schema: `docs/schema.sql` (81 tables, 18 domains — 65 built, 16 approved, 0 proposed; DR-041 · DR-044 · DR-045 · events sync 2026-12-11 · built tags 2026-12-13), ERD `docs/erd.html` (generated from the schema)
**Team:**
- KJ — ณัฐวัฒน์ จิรกุลประดิษฐ์ (66210096) — project lead / backend · decision owner (Field)
- Metee — เมธี สิริปาณสาร (630107030019) — frontend/web and mobile developer

AI split (Field, 2026-10-09 · DR-030): agents write 100% of app code for both developers; Field reviews, owns architecture, decisions, brief approval, audit review and merge. Humans own architecture, integration and edge cases.

## Stack (locked — change only through an Approved DR)
| Layer | Choice |
|---|---|
| Backend | NestJS modular monolith + TypeORM · PostgreSQL (RDS) |
| Frontend | Next.js 16 web app + HeroUI v3 + Tailwind v4 (DR-002) · axios + TanStack Query (DR-007) — no PWA |
| Mobile | Expo (React Native) — staff surface only, same backend API (DR-009) |
| Cache / queue / realtime | Redis (ElastiCache): ACL cache, session, BullMQ (`@nestjs/bullmq`), socket.io Redis adapter · NestJS WebSocket Gateway |
| Auth | LINE SSO + JWT + refresh rotation · Bearer for mobile (DR-005) |
| Payment | PromptPay QR (amount-locked) + slip verify (EasySlip) — gateway reserved (DR-047) |
| AI | Own ML: Python (pandas, scikit-learn, LightGBM) daily batch job → `ml_*` tables — **no LLM API** (DR-032) |
| Infra | AWS ECS: `web` + `api` services, one ALB (DR-033) — `worker` service + `ml` scheduled task planned · RDS · ElastiCache · S3 · ECR · Terraform for AWS (`infra/terraform/`, DR-001) · domain + DNS on Route 53 (DR-037) — `docs/infra.md` |
| CI / local | GitHub Actions · Docker Compose (Postgres + Redis) + ngrok · SonarQube Community (opt-in per brief) |

Repo: `app/backend` (NestJS) · `app/frontend` (Next.js) · `app/mobile` (Expo, `@bar/mobile`) · `app/packages/contracts` (`@bar/contracts`) · `app/ml/` (Python, DR-032 — created by its first brief) · `docs/` · `infra/`.

## Scoped rules — read before editing
| Path | Rule file |
|---|---|
| `app/backend/**` | `docs/rules/backend.md` (proven pack) |
| `app/frontend/**` | `docs/rules/frontend.md` (proven pack) |
| `app/mobile/**` | `docs/rules/mobile.md` (proven pack) |
Editing `<app>/**` → read its rule file first, even if your tool did not load it. Workspace bans: `docs/rules/core.md`.

## Architecture (locked)
- **One NestJS codebase, two ECS services** — `api` (REST + WebSocket Gateway + webhooks) and `worker` (same image, BullMQ processors only) — still a modular monolith (DR-033). Until the worker split, BullMQ processors run inside `api` (DR-033 fallback); `ml` is not deployed yet. **One Python ML batch job** — scheduled, writes `ml_*` tables, no API (DR-032). **One Next.js web app** — role surfaces by route (`/pos`, customer QR). **One Expo app** — staff mobile surface (login, tables/sessions, order taking + management, push, guest notes, bottle-keep check), no new endpoints. Modular monolith; extract services only if load demands it post-launch.
- **IAM:** AWS-style most-permissive-wins (union of group + direct user policies), time-bound group membership (`valid_from` / `valid_until`), resolution cached in Redis and invalidated on any IAM change. Always `PermissionsGuard` — never inline permission checks in controllers.
- **Identity:** provider-agnostic (`staff_user_identity`, `customer_identity` hold LINE credentials). Visit ≠ Customer: a visit is created on QR scan; `customer_id` is linked later only with PDPA consent.
- **Modules:** `IamModule` wraps `PermissionsGuard` + Redis cache · `NotificationsModule` is injected by Order / Payment to emit WebSocket events (never import the gateway) · `PaymentModule` enqueues BullMQ jobs; a separate processor consumes — the HTTP controller never couples to it · all entities extend `BaseEntity` (`app/backend/src/common/`).
- **Deployment:** web, api, worker and ml all on one AWS ECS cluster behind one ALB (`pos.` / `api.` host rules, DR-033); IaC Terraform for AWS, domain + DNS on Route 53 (DR-037). EKS is a stretch goal only after ECS is solid.

## Database rules
- Mutable tables carry `created_by` / `updated_by` (FK → `staff_user`, set by the global `AuditSubscriber` via `@nestjs/cls`, registered once in `AppModule`) and `created_at` / `updated_at`. `updated_at` is set by the DB trigger `trg_<table>_updated_at` (DR-023) — app code never writes it; a migration that creates a table with `updated_at` attaches the trigger.
- Services use `save()`, never `update()`, on audited entities. `audit_log` is append-only — never UPDATE or DELETE.
- `order_item.unit_price_snapshot` and name snapshots (`item_name_snapshot`, `variant_name_snapshot`, `order_item_modifier.option_name_snapshot`) are frozen at order time (DR-022).
- `gateway_tx_id` UNIQUE = payment idempotency key, reserved for a future gateway (DR-047) — check it before processing any webhook.

## Session start
1. Identity: `.agent-local.json` in the main checkout. Read your local state `.field-kit/state/<id>-<kind>.md` (`<kind>` = `planning` or `BRIEF-###`; from a worktree: `../../.field-kit/state/`) and only the files it lists.
2. Open with: where work stands · branch / worktree · next action. Then do the next action.
3. Before rotating out of a long session: `/checkpoint`.

## Field Guard — decisions go through Field
Field is the only decision authority. Agents recommend or execute an explicit decision.

| Trigger (must flag — never decide alone) | Examples |
|---|---|
| Dependencies | any new / removed / upgraded package in package.json |
| Brief / e2e deviation | contract or DTO differs, an AC can't be met as written, a **locked e2e needs a change**, any work outside the brief's scope |
| Flow / architecture | new module, cross-module import, endpoint or event not in the brief / `design.md`, bypassing a locked rule, changing the core flow |
| Data | schema change, migration not implied by the brief, shared contract / enum change |
| Sensitive | auth, payment, personal-data behaviour |

**Not triggers (just do it):** private helpers, naming, refactors inside the brief's own files, unit-test structure, WHY comments.

**Metee owns his briefs (DR-064, replaces DR-057 · merges DR-070):** Field writes the first design (CD board / `ui.md`), which Metee may change during implementation, recording the change in the brief / `ui.md` (design source snapshots stay untouched). For his frontend web and mobile work, Metee writes his own briefs from a Confirmed feature spec (a Draft spec goes back to Field) and marks them Ready without Field review, after running the Dry Run. Blockers that go to Field: a change to `app/backend/**`, `app/packages/contracts/**` or `docs/schema.sql`; a dependency with a version or peer conflict or an effect outside his app (a `pnpm-lock.yaml` change from a non-conflicting package in his app is not one); server-side auth / payment / personal data; architecture; FRD scope (DR-071). From Ready on, Metee decides every trigger in the table above that stays inside `app/mobile/**` and `app/frontend/**` — dependencies there that have no conflict and no effect outside his app, design changes, scope or AC changes within the brief, brief edits, locked-e2e changes — and records each with `Approved-by: Metee (session)` / `(e2e-change)` / `(decision)` plus an *Owner approvals* row. Field still decides anything touching `app/backend/**`, `app/packages/contracts/**`, `docs/schema.sql`, server-side auth / payment / personal-data behaviour, architecture (modules, services, cross-surface flow), features added to or cut from `docs/FRD.md`, and every merge to `main` except Metee's own briefs under DR-070 (audit PASS · `ci` green on H · diff only inside `app/mobile/**`, `app/frontend/**` and that brief's own docs — then Metee gives `approve merge`; GitHub still needs Field's approval click (`main-review` ruleset) — Field approves on the `pr-review` verdict without re-reviewing the code). The independent audit still runs on every brief and checks each Metee trailer against this boundary.

**Approved** = exactly one of: (a) an exact item in the current Ready brief — its *Pre-decided* list, or the Contracts / Code map of its linked `design.md`, or its `ui.md` — traced to Field by a *Source* row (a Ready brief written by Metee counts for decisions inside his boundary; anything outside it still traces to Field — DR-071); (b) an `Approved` DR; or (c) a decision Metee records under DR-064 within its boundary. Anything beyond the exact wording is a deviation → new DR. A DR never unlocks a protected file.

**Procedure:** stop that path only (continue unblocked work) → `/new-dr` → note it under Blockers in the brief / handoff → start your reply with `FIELD REVIEW NEEDED: DR-### — <one line>`. Only Field — or Metee within DR-064 — writes a Decision; Cowork may record one only when Field states it explicitly in the session. Silence or "looks good" is never approval.

## Protected paths (full rules: `docs/rules/agent-boundaries.md`)
Never edit without an exact brief unlock (brief §9 *Guard — unlocks*) or Field's OK on the exact diff in this session (`Approved-by: Field (session)` trailer):
`CLAUDE.md` · `AGENTS.md` (root and nested `app/*/`) · `docs/rules/**` · `app/*/.cursor/rules/**` · `.cursor/rules/**` · `.agents/rules/**` · `.github/**` · `infra/**` · kit enforcement `.githooks/**`, `ops/gates/**`, `scripts/field-kit/**` (never brief-unlockable) · root config (package.json and friends) · `docs/schema.sql` · `docs/erd.html` · design source snapshots (`docs/design/source/**`, `docs/features/*/design-source/**`) · `docs/handoff.md` (frozen) · `docs/features/**`, `docs/briefs/**`, `docs/decisions/**` (ownership rules) · **e2e files and e2e runner config after their lock commit** (change only with `Approved-by: Field (e2e-change)`, or `Approved-by: Metee (e2e-change)` on his own briefs — DR-064).

## Hard rules
1. **Never decide alone** — Guard triggers go through a DR.
2. **Never audit work you implemented, fixed or paired on** — audits run from the main checkout (never the brief's worktree or branch) on the unmerged brief branch, read by ref, in a clean context: Cowork, or a subagent / fresh session when only the builder tool is available (`/audit` §1). CI blocks the merge when a builder tool audits without saying so.
3. **Not run is never pass** — a required gate or run proof not run → status `BLOCKED`, never `Implemented`. Report exact commands, exits, limits.
4. **2-attempt stop** — a step still red after 2 fix attempts → stop and report.
5. **Bans (`docs/rules/core.md`):** no type cheats (`as any`, `as unknown as`, `@ts-ignore`), no silent catch or invented `?? ''` fallbacks, no fake tests, no dead code / shims. CI fails on a new line matching `docs/rules/bans.md`; code listed there under *Known violations* is never a precedent to copy.
6. **Do not reintroduce cut features:** offline mode, member QR, staff performance analytics.
7. **Every brief runs in its own worktree** `.worktrees/BRIEF-###`; the main checkout stays on `main`. Never `git worktree prune` / `remove` from a VM session.
8. **Never push to `main`**; merge only on the owner's explicit `approve merge BRIEF-###` (the `pr-review` merge phase), merge commit only. `.env*` files are never committed.
9. **No services beyond DR-033's `web` / `api` / `worker` / `ml`, no Kubernetes/EKS** before ECS is stable and shipping. **No LLM / OpenAI dependency anywhere** (DR-032).
10. **Architecture and database rules above are locked** — `PermissionsGuard` only, `save()` not `update()` on audited entities, `audit_log` append-only, snapshots immutable, `gateway_tx_id` checked first.
11. **Simple before complex** — no premature abstractions; inside → out steps, 1 step = 1 commit; explain WHY a solution is chosen.
12. **Briefs and specs are planning work** — written only in a planning session (the Claude app, or Codex / Antigravity as the planner on the main checkout), never in Claude Code, a worktree or a brief branch. An executor edits the current brief only with Field's OK (on Metee's briefs, Metee's — DR-064) during its brief check, and logs new work with `/lesson`.

**Approval policy:** routine brief-scoped work and task-branch Git (commit / push / PR) proceed without repeated questions; critical decisions, destructive actions, main merges and releases need Field's explicit authority (`docs/rules/workflow.md` Section 4).

## Commands (detail: `docs/rules/workflow.md` Section 4 — work that moves to another tool or session ends with a copyable hand-off block naming tool, model and effort; a next step in the same session is just done; only a decision the owner must make is asked, as one plain question; git steps are never asked)
`onboard kj|methee` (first session) · `/new-brief` (default entry) · `/new-feature` · `/new-defect` · `/new-dr` · `/lesson` (also written at the moment a gap shows — see the lesson skill) · `revise BRIEF-###` (planner, a sent-back brief) · `execute BRIEF-###` (`ทำ`) · `fix BRIEF-### — audit round <n>` · `ship BRIEF-###` · `audit BRIEF-###` (`ตรวจ`) · `/review` · `pr-review` (`approve merge BRIEF-###` · `อนุมัติ merge`) · `/checkpoint` · `resume` · `/autopilot` · `status BRIEF-###` (`สถานะ`) · `handoff`.
Tools without these skills: find the command in `docs/rules/workflow.md` Section 4 and read the section its row names before acting.


## Claude-only
- Claude Code loads `<app>/CLAUDE.md` when you work inside an app folder; it points to that app's rule file.
- Skills (`/new-brief`, `/execute`, `/audit`, …) read the workflow sections they need — do not load all of `docs/rules/workflow.md` up front.
