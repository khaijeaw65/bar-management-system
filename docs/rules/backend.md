# Backend — NestJS + Hexagonal Architecture

> Scoped to `app/backend/**`. Workspace-wide rules in `docs/rules/core.md` also apply.
> Pack: field-kit `backend-nestjs` (proven, with Field's house coding style) + project-specific architecture (DR-001..DR-025).
> Rule format: `ID · rule · [lint: <rule>], [ci: <check>] or [review] · Must / Suggest` + ❌ / ✅. `/review` and `/audit` cite IDs; `Suggest` never blocks. `[lint]` names the rule to enable — verify support in the project's linter at scaffold (oxlint has no `no-restricted-syntax`; those stay `[review]`).
> Project rules keep the kit's ID slots where the kit has a rule on the same topic (NEST-01…71) and take the free slots next to them otherwise (NEST-07, 21, 33, 34, 47, 48, 56–58, 80–84, 90–96). Where the project enforced a rule harder than the kit default, the project level stays.

---

## Stack
- Node.js 22 LTS, TypeScript 6 strict + `noUncheckedIndexedAccess`, **ESM** (`"type": "module"`, NodeNext resolution)
- NestJS 12 — modular monolith (REST + WebSocket + webhooks in one process)
- PostgreSQL via TypeORM — `synchronize: false` always
- Redis (ElastiCache) — ACL cache + BullMQ + socket.io adapter
- `@nestjs/bullmq` — async job processing (`payments`, `notification-push`)
- `@nestjs/cls` + `@nestjs-cls/transactional` — CLS request context + `@Transactional()` decorator
- Zod 4 (`@bar/contracts` + domain config schemas) — no `class-validator` / `class-transformer`
- LINE SSO + JWT access token (15m, HttpOnly cookie on web, `Bearer` on mobile — DR-005) + refresh token rotation
- PromptPay QR + EasySlip / webhook
- Vitest for unit (`*.spec.ts`) + e2e (`*.e2e-spec.ts`)

### ESM imports
See NEST-06.

---

## src/ Directory Structure

Files marked *(planned)* do not exist yet — the brief that needs them creates them. **Never create empty stubs from this tree.**

```
src/
├── bootstrap/
│   └── configure-app.ts              ← global prefix `api`, filter, interceptor, shutdown hooks — used by main.ts AND tests
│
├── common/                           ← cross-cutting kernel (no business logic)
│   │                                   unit with ≥ 3 files (impl + types + spec) → own folder; otherwise flat
│   ├── base/base.entity.ts
│   ├── constants/sql-column.constant.ts
│   ├── decorators/                   ← current-user (+ .types), public, require-permissions, any-staff
│   ├── filters/http-exception/       ← error envelope: .filter + .types + .spec (see API Response)
│   ├── guards/                       ← jwt-auth, permissions
│   ├── interceptors/
│   │   ├── cls-user.interceptor.ts
│   │   └── transform-response/       ← success envelope: .interceptor + .types + .spec
│   ├── http/http-input.ts            ← requireUuid, staffAccess, blankToNull
│   ├── idempotency/                  ← IdempotencyService
│   ├── openapi/                      ← Zod → OpenAPI helper, envelope decorators
│   ├── persistence/row-values.ts     ← raw-row readers
│   ├── clock.ts + system-clock.ts    ← Clock port + SystemClock; each module registers useClass
│   ├── money.ts · time-label.ts      ← NUMERIC(10,2) format · TIME labels / clockSeconds
│   ├── storage/                      ← StorageService — the only S3 caller (DR-020): presigned POST / GET, head, copy, delete
│   └── domain-exception.ts
│
├── providers/                        ← infra wiring only — no domain logic, no controllers
│   ├── config/                       ← one folder per config domain, same 3 files each
│   │   ├── app/                      ← NODE_ENV, PORT — AppConfigService
│   │   ├── database/                 ← PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE — DatabaseConfigService
│   │   ├── jwt/                      ← JWT secrets & TTLs
│   │   ├── line/                     ← LINE OAuth channel config
│   │   ├── openapi/                  ← OPENAPI_ENABLED
│   │   ├── redis/                    ← Redis connection config
│   │   ├── storage/                  ← AWS_REGION, S3_BUCKET (+ local-only access keys) — StorageConfigService
│   │   └── expo/                     ← EXPO_ACCESS_TOKEN (optional) — ExpoConfigService
│   ├── database/
│   │   ├── database.module.ts        ← TypeOrmModule.forRootAsync (via DatabaseConfigService) + CLS transactional plugin
│   │   ├── data-source.ts            ← standalone DataSource for the TypeORM CLI
│   │   ├── migrations.ts             ← THE single migrations array (database.module + data-source)
│   │   ├── migrations/               ← <timestamp>-<Name>.ts
│   │   ├── snake-naming.strategy.ts
│   │   └── subscribers/
│   │       └── audit.subscriber.ts
│   ├── queue/                        ← BullMQ connection module
│   ├── redis/                        ← RedisService
│   └── infrastructures/              ← vendor adapters that implement a module's port
│
├── modules/                          ← domain modules (hexagonal per module)
│   ├── health/                       ← infra-only (controller + service, no domain/ports)
│   ├── auth/  iam/  venue/  customer/  menu/  order/  payment/  reports/  notifications/
│   └── inventory/  bottle-keep/      (planned)
│
├── app.module.ts
└── main.ts
```

## Layer Responsibilities

| Folder | Owns | Never contains |
|---|---|---|
| `bootstrap/` | App-level setup shared by `main.ts` and tests | Business logic |
| `common/` | Decorators, guards, filters, interceptors, base entity, constants, clock, storage, technical helpers (HTTP input, money format, time, row readers) | Business logic, domain imports |
| `providers/` | Config (per domain), database (TypeORM, migrations), Redis/BullMQ connections, vendor adapters | Domain logic, controllers, services with business rules |
| `modules/` | All domain features (hexagonal) + `health` (infra-only) | Direct infra imports across modules |

---

## Hexagonal Architecture & Ports (per module)

Three layers per module — strict, never import upward or across:

1. `domain/ports/` → **`export abstract class I<Name>`** with `public abstract` methods + **`I`-prefixed domain interfaces** (`IStaffUser`, `IPaymentRecord`). No NestJS, no TypeORM, no ORM entities, **no `Symbol()` boilerplate**.
2. `application/` → `@Injectable()` services. Import `abstract class` ports and domain interfaces, never `infrastructure/`.
3. `infrastructure/` → adapters (`http/` controllers + `.openapi.ts` + DTOs, `persistence/` TypeORM entities + repositories, `queue/` processors, vendor adapters).
4. `common/` → shared kernel (NEST-07).

**Cardinal rule:** `application/` NEVER imports from `infrastructure/` (NEST-01). The `*.module.ts` is the ONLY place that binds a concrete adapter to an abstract port (NEST-03): `{ provide: IStaffUserRepository, useClass: StaffUserTypeOrmRepository }`.

### Module Structure
```
{module}/
├── domain/
│   ├── ports/{entity}.repository.port.ts   ← abstract class I<Name> + I-interfaces
│   └── {subject}.types.ts                  ← domain types (optional, framework-free)
├── application/
│   ├── {service}/
│   │   ├── {service}.service.ts            ← business logic, @Transactional where needed
│   │   └── {service}.types.ts              ← only if the service needs types
│   └── shared/                             ← types/helpers used by 2+ services
├── infrastructure/
│   ├── http/{subject}/
│   │   ├── {subject}.controller.ts         ← REST endpoints
│   │   ├── {subject}.openapi.ts            ← Swagger decorator factories
│   │   └── dto/                            ← Zod schemas + inferred types + mappers
│   ├── persistence/
│   │   ├── {entity}.entity.ts              ← TypeORM entity
│   │   └── {entity}.typeorm-repository.ts  ← implements I<Entity>Repository
│   └── queue/                              ← BullMQ processor (where needed)
└── {module}.module.ts
```

**Folder per service (or flat when 1–2 files):** a service and its `.types.ts` live together; no types → no `.types.ts`. Same for a controller and its `.openapi.ts`.

### Port pattern (`abstract class` — no `Symbol()`, NEST-02)
```typescript
// domain/ports/staff-user.repository.port.ts
export interface IStaffUser {
  id: string;
  displayName: string;
  isActive: boolean;
}

export abstract class IStaffUserRepository {
  public abstract findById(id: string): Promise<IStaffUser | null>;
  public abstract save(user: IStaffUser): Promise<IStaffUser>;
}

// iam.module.ts
providers: [
  { provide: IStaffUserRepository, useClass: StaffUserTypeOrmRepository },
  StaffUserService,
]

// application/staff-user.service.ts — no @Inject() token needed
export class StaffUserService {
  public constructor(private readonly staffUserRepository: IStaffUserRepository) {}
}
```

---

## Canonical service (reference for NEST-10 … NEST-21)

```typescript
@Injectable()
export class StaffAuthService {
  public constructor(
    private readonly lineClient: ILineClient,
    private readonly staffUserService: StaffUserService,
    private readonly tokenService: TokenService,
  ) {}

  public async loginWithLineCode(code: string, nonce: string): Promise<LoginSession> {
    try {
      const tokenSet = await this.lineClient.exchangeCode(code);
      const profile = await this.lineClient.verifyIdToken(tokenSet.idToken, nonce);
      const staff = await this.validateActiveStaff(profile);
      return await this.tokenService.issueSession(staff.id);
    } catch (error) {
      if (error instanceof LineOAuthError) {
        throw new DomainException('UNAUTHORIZED', 'เข้าสู่ระบบด้วย LINE ไม่สำเร็จ', 401);
      }
      throw error;
    }
  }

  private async validateActiveStaff(profile: ILineProfile): Promise<IStaffUser> {
    const staff = await this.staffUserService.findByLineSub(profile.sub);
    if (!staff) {
      throw new DomainException('FORBIDDEN', 'ยังไม่ได้รับสิทธิ์ใช้งานระบบ', 403);
    }
    if (!staff.isActive) {
      throw new DomainException('FORBIDDEN', 'บัญชีถูกระงับการใช้งาน', 403);
    }
    return staff;
  }
}
```

---

## providers/ Rules

### config/<domain>/
- **Three files per domain, always the same names:** `configuration.ts` (`export default registerAs('<domain>', () => …)`), `config.service.ts` (`<Domain>ConfigService`), `config.module.ts` (`<Domain>ConfigModule`, `imports: [ConfigModule.forFeature(configuration)]`, `providers/exports: [<Domain>ConfigService]`).
- `configuration.ts` reads `process.env`, parses with a **Zod schema local to that domain**, and throws `Validate <domain> config error: …` (`z.prettifyError`) — the app fails at boot and the message names the variable (NEST-30, NEST-31).
- `config.service.ts` exposes **typed getters only** (`public get host(): string`) reading `this.configService.getOrThrow('<domain>.<key>')` — optional values use `get`. String keys live only here.
- A feature module imports **only the config modules it needs**. `AppModule` calls `ConfigModule.forRoot({ isGlobal: true })` once (loads `.env` locally); no global schema — each domain validates itself.
- The TypeORM CLI (`database/data-source.ts`) gets its values by calling the factory directly: `databaseConfiguration()` — no second copy of env parsing.
- Adding a domain = adding its folder with all three files in the brief that first needs it. Env var names are part of the brief contract.

### database/
- `database.module.ts` owns `TypeOrmModule.forRootAsync` (injects `DatabaseConfigService`), `ClsModule` + transactional plugin, and provides `AuditSubscriber` (NEST-57) — imported once in `AppModule`.
- `synchronize: false`, `autoLoadEntities: true` — **no hand-written `entities: [...]` list**. SSL decided from `AppConfigService.nodeEnv`, never `process.env` here.
- One `migrations.ts` list, imported by `database.module.ts` and `data-source.ts`.

### infrastructures/<domain>/
- One file per vendor adapter: `<vendor>-<purpose>.service.ts` (e.g. `easyslip-slip-verifier.service.ts`), `@Injectable()`, **implements the `abstract class I<Port>`** from the owning module (`modules/<m>/domain/ports/…`), injects its `<Domain>ConfigService`.
- Translate between the port and the SDK only (NEST-32), throwing custom `Error` classes (`{adapter}.errors.ts`) on vendor failures (NEST-14). Cloud credentials: NEST-33. Object storage: NEST-34.

---

## API Response & OpenAPI (DR-004 Amendment 1)

Every HTTP response uses one envelope. Decided by Field 2026-09-24.

```typescript
// success — TransformResponseInterceptor wraps whatever the controller returns
{ status: number; code: ''; message: 'success'; data: T }   // status = response.statusCode, code always ''

// error — HttpExceptionFilter
{ status: number; code: string; message: string | string[]; data: null }   // code: UPPER_SNAKE, never '' (D1)
```
- **Standard envelope — the same four keys on every response:** `status`, `code`, `message`, `data`. `code` is `''` on success and a non-empty UPPER_SNAKE code on error. Clients read `response.code` / `response.data` directly — never optional chaining or non-null assertions on envelope fields (`response.data?.code`, `response.data!.code` are review findings).
- The filter derives a generic `code` from the status (`VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL_ERROR`); domain errors throw `DomainException(code, message, status)` with a code from `ErrorCodeSchema` in `@bar/contracts`.
- Browser redirect endpoints (`/auth/callback`) use `res.redirect(302, ...)`. Webhook endpoints: NEST-47.
- Payload conventions (money, dates, paging, idempotency, state-change routes): NEST-42 … NEST-46.
- Conventions (naming, errors, paging, money/date, WS events): `docs/api/README.md`.

---

## Entities & BaseEntity (`common/base/base.entity.ts`)
All mutable domain entities extend `BaseEntity` (NEST-56):
- `id` — UUID PK
- `createdBy` / `updatedBy` — UUID nullable, auto-set by `AuditSubscriber` (never set manually)
- `createdAt` / `updatedAt` — timestamptz
- `audit_log` and append/ephemeral tables (`notification`, `staff_push_token`, `guest_session`) do NOT extend `BaseEntity`
- `ml_*` tables (written by the Python ML job; staff only mark an alert seen via `seen_by` / `seen_at`) do NOT extend `BaseEntity` — DR-045. Their migrations are still TypeORM migrations in the backend; the ML job never runs DDL
- Soft-delete entities add their OWN `deletedAt` + `deletedBy` (not in `BaseEntity`)

```typescript
import { COL } from '../../../common/constants/sql-column.constant.js';

@Column(COL.VARCHAR)   // COL.UUID | COL.DECIMAL | COL.JSONB | etc. (NEST-58)
name!: string;
```

---

## Tests: e2e never shares state with the dev server
`.e2e-spec.ts` runs while `start:dev` may be up (NEST-60):

| Thing | Dev | e2e |
|---|---|---|
| Database | `bar` | `bar_test` |
| Redis | DB 0 | DB 1 or key prefix `test:` (tracked in BRIEF-013 S2) |
| HTTP port | `3011` | `app.listen(0)` (OS picks a free port) |

Set in the e2e setup / `.env.test`; queue workers in e2e use the test Redis. Without it, dev workers steal test jobs and e2e cleanup signs out dev sessions. The Dry Run (e2e isolation, per build step) checks it before Ready.

---

## Rules

### Architecture

**NEST-01 · `application/` never imports `infrastructure/` (nor another module's infrastructure)** · `[lint: no-restricted-imports]` (pattern `**/infrastructure/**` in `application/`) + `[review]` · **Must**
```ts
// ❌
import { UserRepository } from '../../infrastructure/persistence/user.repository.js';
// ✅
import { IUserRepository } from '../../domain/ports/user.repository.port.js';
```

**NEST-02 · Ports are `export abstract class I<Port>` with `public abstract` methods; never a new `Symbol()` token** · `[review]` · **Must**
```ts
// ❌
export const USER_REPO = Symbol('USER_REPO');
@Inject(USER_REPO) private readonly repo: UserRepository
// ✅
export abstract class IUserRepository { public abstract findByOid(oid: string): Promise<IUser | null>; }
constructor(private readonly userRepository: IUserRepository) {}
```
Pre-Rev 22 modules still hold `Symbol()` ports; cleanup briefs migrate them to `abstract class`. Ports in code that lack the `I` prefix are renamed by the port-naming cleanup brief; until then every new port is `I<Name>` — say so in each backend brief.

**NEST-03 · Only `*.module.ts` binds an adapter to a port** · `[review]` · **Must**
```ts
// ❌
// user.service.ts
private readonly userRepository = new UserRepository(dataSource);
// ✅
// user.module.ts
providers: [{ provide: IUserRepository, useClass: UserRepository }]
```

**NEST-04 · Repositories return `I<Entity>` domain shapes, never ORM entities** · `[review]` · **Must**
```ts
// ❌
public async findByOid(oid: string): Promise<UserEntity | null> { return await this.repo.findOneBy({ oid }); }
// ✅
public async findByOid(oid: string): Promise<IUser | null> {
  const row = await this.repo.findOneBy({ oid });
  return row ? this.toUser(row) : null;
}
```

**NEST-05 · Modules export their service only; no circular dependencies** · `[review]` (`forwardRef()` needs an Approved DR) · **Must**
```ts
// ❌
exports: [OrderService, OrderRepository]
imports: [forwardRef(() => PaymentModule)]
// ✅
exports: [OrderService]
// shared logic → its own provider/module, or decouple with a sink / event
```

**NEST-06 · ESM imports: relative paths end in `.js`; built-ins as `node:`; no barrel `index.ts`** · `[review]` · **Must**
```ts
// ❌
import { Foo } from './foo.service';
import crypto from 'crypto';
export * from './order.service.js';   // index.ts
// ✅
import { Foo } from './foo.service.js';
import { randomUUID } from 'node:crypto';
```
Backend only (NodeNext); the web app uses `bundler` resolution without `.js`.

**NEST-07 · `common/` is a business-logic-free kernel: no domain-module imports** · `[review]` · **Must**
```ts
// ❌ common/guards/permissions.guard.ts
import { OrderService } from '../../modules/order/application/order/order.service.js';
// ✅ common/ holds decorators, guards, filters, base entity, clock, storage, technical helpers only
```

### Service and class style (house style)

**NEST-10 · Explicit `public` / `private` on every method; public methods declare their return type** · `[lint: explicit-member-accessibility, explicit-module-boundary-types]` · **Must**
```ts
// ❌
async createOrder(input: ICreateOrderInput) { … }
// ✅
public async createOrder(input: ICreateOrderInput): Promise<IOrder> { … }
```
Abstract port methods are `public abstract`.

**NEST-11 · A `public` service method is a 3–6 step pipeline of named calls: no inline `if`, no inline object construction** · `[review]` · **Must**
```ts
// ❌
public async closeVisit(id: string) {
  const visit = await this.visitRepository.findById(id);
  if (!visit) throw new NotFoundException();
  if (visit.status !== 'open') throw new ConflictException();
  return await this.visitRepository.save({ ...visit, status: 'closed', closedAt: new Date() });
}
// ✅
public async closeVisit(id: string) {
  const visit = await this.getOpenVisit(id);
  const closed = this.toClosedVisit(visit);
  return await this.visitRepository.save(closed);
}
```
Extract every check, loop and payload builder into a `private validate*` / `verify*` / `build*` / `generate*` helper below the public method, in call order (stepdown).

**NEST-12 · Entity services stay atomic CRUD; flow rules live in the orchestrating service's `private validate*`** · `[review]` · **Must**
```ts
// ❌
// StaffUserService
public async loginUpsert(profile) { /* create-if-missing, throw-if-inactive, update */ }
// ✅
// StaffUserService: findByLineSub · create · update (thin, delegate to IStaffUserRepository)
// StaffAuthService: private async validateActiveStaff(profile) { … }
```

**NEST-13 · Controllers own HTTP; services take pure inputs and return pure data** · `[review]` · **Must**
```ts
// ❌
public async callback(req: Request, res: Response) { return await this.authService.login(req, res); }
// ✅
// controller: private verifyState(), read cookie, then
const token = await this.authService.authorize(code, verifier);
res.cookie('access_token', token, cookieOptions);
```
Cookies, query/CSRF `state`, status codes and redirects belong to the controller (`infrastructure/http/`); never pass `Request`, `Response` or cookies into `application/`.

**NEST-14 · Three-tier errors: adapter throws custom errors · service translates to `DomainException` · filter maps to the envelope** · `[review]` · **Must**
```ts
// ❌
// adapter
throw new Error('invalid_grant');
// service
catch (e) { return null; }
// ✅
// adapter ({adapter}.errors.ts):
export class InvalidGrantError extends Error { public constructor(message = 'Invalid grant') { super(message); } }
// service: private validate* throw DomainException(code, thaiMessage, status); the public method's catch translates
catch (error) {
  if (error instanceof InvalidGrantError) throw new DomainException('UNAUTHORIZED', 'เข้าสู่ระบบไม่สำเร็จ', 401);
  throw error;
}
```
`code` comes from `ErrorCodeSchema` in `@bar/contracts`. Vendor adapters: `ILineClient`, `IPushSender`, `ISlipVerifier`.

**NEST-15 · Negative early exit, no `else`, nesting depth ≤ 2** · `[lint: max-depth]` + `[review]` · **Must**
```ts
// ❌
if (user) { if (user.active) { return user; } else { throw new UnauthorizedError(); } } else { … }
// ✅
if (!user) return await this.userService.createUser(profile);
if (!user.active) throw new UnauthorizedError('Account is disabled');
return await this.userService.updateUser(user.id, profile);
```

**NEST-16 · Explicit field mapping across domain/persistence boundaries — no object spread** · `[review]` · **Must**
```ts
// ❌
return this.repo.create({ ...input, isActive: true });
// ✅
return this.repo.create({ label: input.label, kind: input.kind, sortOrder: input.sortOrder, isActive: true });
```

**NEST-17 · `return await` on async tail calls inside `try`** · `[review]` (eslint `@typescript-eslint/return-await: in-try-catch` can automate it; oxlint: not verified) · **Must**
```ts
// ❌
try { return this.repo.save(entity); } catch (error) { … }
// ✅
try { return await this.repo.save(entity); } catch (error) { … }
```

**NEST-18 · One class per file, and the file holds only that class** · `[lint: check-class-files]` · **Must**
```ts
// ❌
// order.service.ts
export interface IOrderInput { … }
export function toTotal() { … }
export class OrderService { private static round() { … } }
// ✅
// order.service.ts → only OrderService; helpers are private instance methods (never static)
// order.types.ts → IOrderInput · order.errors.ts → error classes · order.openapi.ts → ApiCreatedOrder()
```
A class file holds imports, plain constants and the class — no second class, no module-level functions or arrow-function consts, no `type` / `interface` (inline object types in signatures are named in `.types.ts`). Domain types: `domain/<subject>.types.ts`; HTTP shapes: `dto/`; port interfaces: `*.port.ts`; several small error classes per `{subject}.errors.ts` is fine. Function-only files (mappers, parsers, domain calculations, config factories, CLI scripts) are fine; never mix a class with module-level functions.

**NEST-19 · At most 3 parameters; no boolean flag parameters** · `[lint: max-params 3]` + `[review]` for flags · **Must**
```ts
// ❌
public recordRequest(provider, externalId, displayName, avatarUrl) { … }
public voidTicket(ticket, now, autoVoided: boolean) { … }
// ✅
public recordRequest(input: IAccessRequestInput) { … }
public voidTicket(ticket) { … }  public autoVoidTicket(ticket) { … }
```
4 or more → one named input type in `.types.ts`. Exempt: constructor injection and Nest-decorated handler parameters (`@Param`, `@Query`, `@Body`, `@Req`, `@Res`, `@CurrentUser`).

**NEST-20 · Names say what and in which unit; dependencies named by role** · `[review]` · **Must**
```ts
// ❌
private readonly tokens: TokenService;  const ttl = 900;  const active = true;  const mkSess = …
// ✅
private readonly tokenService: TokenService;  const refreshTtlSeconds = 900;  const isActive = true;  createStaffLoginSession(…)
```
No abbreviations except standard terms (`id`, `url`, `dto`, `jwt`, `qr`, OAuth `state` / `nonce` / `sub`). Functions: verb + object (`findStaffByIdentity`). Booleans: `is` / `has` / `can`. Classes and types: nouns.

**NEST-21 · Comments explain WHY, never WHAT** · `[review]` · **Suggest**
```ts
// ❌ // loop over items and add price
// ✅ // snapshot the price now: the menu price may change before the bill closes
```

### Config and adapters

**NEST-30 · `process.env` is read only in `providers/config/*/configuration.ts`** · `[review]` (eslint: `no-restricted-properties`) · **Must**
```ts
// ❌
// payment.service.ts
const key = process.env.GBP_SECRET_KEY;
// ✅
constructor(private readonly paymentConfig: PaymentConfigService) {}
const key = this.paymentConfig.secretKey;
```
`database/data-source.ts` calls the factory (`databaseConfiguration()`), not `process.env`.

**NEST-31 · Config is Zod-parsed at boot and exposed through typed getters** · `[review]` · **Must**
```ts
// ❌
export default registerAs('jwt', () => ({ ttl: process.env.JWT_TTL }));
// ✅
export default registerAs('jwt', () => {
  const parsed = JwtConfigSchema.safeParse(process.env);
  if (!parsed.success) throw new Error(`Validate jwt config error: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
});
```

**NEST-32 · Vendor adapters translate only — no business logic** · `[review]` · **Must**
```ts
// ❌
// easyslip-slip-verifier.service.ts
if (slip.amount < order.total) await this.orderService.markUnderpaid(order.id);
// ✅
// adapter: return the parsed slip or throw SlipNotFoundError
// application service decides what an underpayment means
```

**NEST-33 · Cloud credentials: pass access keys only when both are set (local dev); otherwise the default chain (ECS task role)** · `[review]` · **Must**
```ts
// ❌
new S3Client({ credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } });   // undefined in ECS
// ✅
const credentials = cfg.accessKeyId && cfg.secretAccessKey ? { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } : undefined;
new S3Client({ region: cfg.region, credentials });
```

**NEST-34 · Object storage goes through `common/storage/StorageService` only — one shared technical service, no module port, no adapter (DR-020)** · `[review]` · **Must**
```ts
// ❌
import { PutObjectCommand } from '@aws-sdk/client-s3';   // in a menu service
// ✅
constructor(private readonly storageService: StorageService) {}   // presigned POST / GET, head, copy, delete
```

### API contract

**NEST-40 · Controllers return plain DTOs; the interceptor and filter build the envelope; every error carries a code** · `[review]` · **Must**
```ts
// ❌
return { status: 200, message: 'success', data: orders };
res.status(409).json({ error: 'duplicate' });
// ✅
return orders;   // → { status, code: '', message: 'success', data }
throw new DomainException('CONFLICT', 'ชื่อซ้ำ', 409);   // → HttpExceptionFilter → { status, code, message, data: null }
```
Non-2xx always goes through `HttpExceptionFilter` (throw `DomainException` or `HttpException`; never set `res.status()` and return a body). Envelope detail: *API Response & OpenAPI*.

**NEST-41 · OpenAPI is generated from Zod and checked in CI; every endpoint is fully described** · `[ci: openapi:check]` + `[review]` for coverage · **Must**
```ts
// ❌
@ApiProperty() name: string;   // hand-written class for docs only
// ✅
@ApiOkResponse({ schema: zodToOpenapiResponse(OrderListSchema) })   // in {subject}.openapi.ts
```
`@nestjs/swagger` builds the document; schemas come from `@bar/contracts` via `z.toJSONSchema(schema, { target: 'openapi-3.0' })` in `common/openapi/`. Coverage (Must fix if missing): tag (module name), summary, request body / params / query, success response **wrapped in the envelope**, error responses (envelope with `data: null`) for the status codes it can return, and its auth requirement (access cookie or `Bearer`) + required permission in the description. Gate: `pnpm --filter @bar/backend openapi:export` writes `docs/api/openapi.json` (stable key order, committed); `openapi:check` = export + `git diff --exit-code`, run in CI and G1 whenever an endpoint or contract changes. Swagger UI `GET /api/docs`, JSON `GET /api/docs-json`, only when `OPENAPI_ENABLED=true` (`providers/config/openapi/`) — **`false` in production**.

**NEST-42 · Money is a 2-decimal string** · `[review]` · **Must**
```text
❌ { "price": 120 }          (JSON numbers lose precision)
✅ { "price": "120.00" }
```

**NEST-43 · Dates are UTC ISO-8601** · `[review]` · **Must**
```text
❌ { "createdAt": "05/11/2026 20:45" }
✅ { "createdAt": "2026-11-05T13:45:00Z" }
```

**NEST-44 · Lists page with a cursor by default; every list query has a limit** · `[review]` · **Must**
```ts
// ❌
return await this.repo.find({ where: { visitId } });
// ✅
const rows = await this.repo.find({ where, order: { createdAt: 'DESC', id: 'DESC' }, take: limit + 1 });
return this.toPage(rows, limit);   // { items, nextCursor }  — nextCursor: null = end
```
Stable sort with an `id` tie-break, opaque/UUID cursor, fetch `limit + 1`.

**NEST-45 · Actions that must not happen twice take an `Idempotency-Key`** · `[review]` · **Must**
```ts
// ❌
@Post('payments') create(@Body() body) { … }   // retry → second payment
// ✅
@Post('payments') create(@Headers('Idempotency-Key') key, @Body() body) { … }   // same key → stored result; same key + other body → 422
```
Payment, order, close bill. The client makes a new UUID per intended action and reuses it on retry; the server stores key → result ~24 h. Not for `GET` or plain set-value edits.

**NEST-46 · A state change has its own sub-route and check** · `[review]` · **Must**
```ts
// ❌
@Patch('orders/:id') update(@Body() { status }) { … }
// ✅
@Post('orders/:id/accept') @RequirePermissions('order:accept') accept(@Param('id') id) { … }
```
One permission + rule check per route (`POST /tickets/:id/accept`, not `PATCH {status}`).

**NEST-47 · Webhook endpoints may answer in the format the gateway requires — document the exception in that brief** · `[review]` · **Suggest**
```ts
// ❌ a webhook that answers in a custom shape with no note in the brief
// ✅ the webhook answers in the gateway's required shape, and the brief records the exception
```

**NEST-48 · DTOs are plain `z.infer` types, never classes with decorators; the controller shapes the response, never a raw TypeORM entity** · `[review]` · **Must**
```ts
// ❌
export class CreateOrderDto { @IsString() note: string; }
return await this.orderRepository.findOneBy({ id });   // raw entity
// ✅
export type CreateOrderBody = z.infer<typeof CreateOrderBodySchema>;   // schema in @bar/contracts (DR-004)
return this.toOrderResponse(order);
```
Shared request/response schemas live in `@bar/contracts`; controller-local parsing helpers in `infrastructure/http/dto/` or `common/http/`.

### Persistence and transactions

**NEST-50 · No `eager`; `save()` not `update()` on audited entities; soft delete only (filter `IS NULL` on `deletedAt`)** · `[review]` · **Must**
```ts
// ❌
@ManyToOne(() => Venue, { eager: true })
await this.repo.update(id, { status: 'closed' });
await this.repo.delete(id);
// ✅
const row = await this.repo.findOneByOrFail({ id }); row.status = 'closed'; await this.repo.save(row);
row.deletedAt = now; row.deletedBy = userId; await this.repo.save(row);   // every active-record query: deletedAt IS NULL
```
`AuditSubscriber` needs `databaseEntity`, which `update()` does not provide.

**NEST-51 · Batch updates on audited rows: one `find(In)`, one `save`; count mismatch throws** · `[review]` · **Must**
```ts
// ❌
for (const id of ids) { const r = await this.repo.findOneBy({ id }); if (r) { r.sortOrder = i; await this.repo.save(r); } }
await this.repo.update({ id: In(ids) }, { sortOrder });   // bypasses subscribers, empty audit log (#60)
// ✅
const rows = await this.repo.findBy({ id: In(ids) });
if (rows.length !== ids.length) throw new SeatNotFoundError(ids);
rows.forEach((r) => { r.sortOrder = order.get(r.id); });
await this.repo.save(rows);
```

**NEST-52 · A unique index's `23505` becomes a typed conflict (HTTP 409) naming the field; pre-checks are only for friendly messages** · `[review]` · **Must**
```ts
// ❌
if (await this.repo.existsBy({ label })) throw new ConflictException();
await this.repo.save(seat);   // double-click → raw 23505 → 500 (#59)
// ✅
try { return await this.repo.save(seat); }
catch (error) {
  if (this.isUniqueViolation(error, 'uq_table_seat_label_active')) throw new DuplicateSeatLabelError(seat.label);
  throw error;
}
```
Catch Postgres code `23505` in persistence/repository methods.

**NEST-53 · No queries in loops; no unbounded reads** · `[review]` · **Must**
```ts
// ❌
const items = await Promise.all(orderIds.map((id) => this.repo.findBy({ orderId: id })));
// ✅
const items = await this.repo.findBy({ orderId: In(orderIds) });
```
Batch with `In(...)` or a join; every list query has pagination or an explicit limit.

**NEST-54 · Migrations: additive, working `down`, tested up → down → up, never edited after merge; `synchronize` never** · `[review]` · **Must**
```ts
// ❌
public async down(): Promise<void> {}
// editing 1730000000000-AddSeats.ts after it reached main
// ✅
public async down(q: QueryRunner) { await q.query('DROP INDEX uq_seat_label'); }
// a new migration for the follow-up change; migration:run → migration:revert → migration:run before handoff
```
`synchronize: false` — no exceptions, ever.

**NEST-55 · No external HTTP/SDK call and no WebSocket/BullMQ emit inside `@Transactional()`; never keep using a transaction after catching a constraint error** · `[review]` · **Must**
```ts
// ❌
@Transactional() public async pay(id) { const slip = await this.easySlip.verify(img); await this.repo.save(...); this.notificationsService.emit(...); }
@Transactional() … catch (e) { if (isUnique(e)) return await this.repo.findOne(...); }   // PG tx already aborted
// ✅
public async pay(id) { const slip = await this.easySlip.verify(img); return await this.recordPayment(id, slip); }
@Transactional() private async recordPayment(id, slip) { … }   // ON CONFLICT or a savepoint for expected conflicts; emit after commit
```
Use `@Transactional()` from `@nestjs-cls/transactional` on service methods that span repositories; never pass `EntityManager` to repository methods. The Payment `FAILED` status update runs OUTSIDE the transaction so it persists on rollback. Moved a transaction boundary → re-run the callers' e2e suites and list them in the handoff.

**NEST-56 · Mutable entities extend `BaseEntity`; `updated_at` belongs to the database (DR-023)** · `[review]` · **Must**
```ts
// ❌
row.updatedAt = new Date();                                  // app code writes updated_at
// migration: CREATE TABLE seat (… updated_at timestamptz …) — no trigger
// ✅
// migration that creates a table with updated_at also attaches trg_<table>_updated_at → set_updated_at()
// return the stored value (re-read in the same transaction), not the in-memory copy
```
`createdBy` / `updatedBy` are set only by `AuditSubscriber`. Exceptions: `audit_log` and append/ephemeral tables (`notification`, `staff_push_token`, `guest_session`) do not extend `BaseEntity`; soft-delete entities add their own `deletedAt` + `deletedBy`. Never set `updated_at` in app code or raw SQL.

**NEST-57 · `AuditSubscriber` is a Nest provider that pushes itself onto the `DataSource`** · `[review]` · **Must**
```ts
// ❌
@EventSubscriber() export class AuditSubscriber { … }   // double registration
TypeOrmModule.forRootAsync({ subscribers: [AuditSubscriber] })
// ✅
// provided once in database.module.ts; the constructor does dataSource.subscribers.push(this)
```

**NEST-58 · Column types from `COL.*`; `@JoinColumn({ name: 'snake_case_fk' })` on the owning side** · `[review]` · **Must**
```ts
// ❌
@Column({ type: 'varchar', length: 255 }) name!: string;
@ManyToOne(() => Venue) venue!: VenueEntity;   // no @JoinColumn name
// ✅
@Column(COL.VARCHAR) name!: string;
@ManyToOne(() => VenueEntity) @JoinColumn({ name: 'venue_id' }) venue!: VenueEntity;   // both sides declared where bidirectional
```

### IAM, auth, queues, realtime

**NEST-80 · Permissions are `'resource:action'`, checked only by `PermissionsGuard` — never inline** · `[review]` · **Must**
```ts
// ❌
if (!user.permissions.includes('orders:create')) throw new ForbiddenException();   // in a controller or service
// ✅
@RequirePermissions('orders:create')   // or @AnyStaff()
```
`PermissionsGuard` resolves effective permissions (active group memberships within `[valid_from, valid_until)` + direct user policies, most-permissive-wins), cached in Redis and invalidated on any IAM mutation.

**NEST-81 · Auth: LINE SSO + JWT (DR-005) — HttpOnly cookies on web, `Bearer` on mobile; `JwtAuthGuard` is global, `@Public()` whitelists** · `[review]` · **Must**
```ts
// ❌
@Post('mobile/token') exchange() { … }   // missing @Public() → 401 on the login call
// ✅
// Web: LINE callback → exchange code → upsert staff_user_identity → HttpOnly access_token (15m) + refresh_token cookies, rotated on every use
// Mobile (DR-005): PKCE + one-time code → POST /api/auth/mobile/token → Authorization: Bearer <access> + mobile refresh rotation
```
JWT extractors, in order: cookie `access_token`, then `Authorization: Bearer` — same secret, payload and `PermissionsGuard`. `@CurrentUser()` extracts the JWT payload.

**NEST-82 · BullMQ: queues `payments` and `notification-push`; completed jobs expire, failed jobs are kept, retries back off exponentially** · `[review]` · **Must**
```ts
// ❌
await this.queue.add('send', payload);   // default options keep every completed job forever
// ✅
await this.queue.add('send', payload, { removeOnComplete: { age: 86_400 }, attempts, backoff: { type: 'exponential', delay: backoffMs } });
```
`payments` = payment expiry / webhook processing; `notification-push` = `send` + delayed `receipts` jobs (DR-003 Am. 2). Keep failed jobs for inspection.

**NEST-83 · Domain modules inject `NotificationsService`, never `NotificationsGateway`** · `[review]` · **Must**
```ts
// ❌
constructor(private readonly gateway: NotificationsGateway) {}   // in OrderService
// ✅
constructor(private readonly notificationsService: NotificationsService) {}
```
`NotificationsModule` is registered globally in `AppModule`.

**NEST-84 · WebSocket: socket.io adapter with fixed rooms** · `[review]` · **Must**
```ts
// ❌
this.server.emit('order.created', payload);              // everyone
// ✅
this.server.to('kitchen').emit('order.created', payload); // rooms: 'pos' | 'bar' | 'kitchen' | 'user:{staffId}'
```

### Domain invariants

**NEST-90 · `order_item` price and name snapshots are frozen at order time (DR-022)** · `[review]` · **Must**
```ts
// ❌
item.unitPriceSnapshot = menuItem.price;   // on update
// ✅
// set once when the order line is created: unit_price_snapshot, item_name_snapshot, variant_name_snapshot, order_item_modifier.option_name_snapshot
```

**NEST-91 · Check `gateway_tx_id` uniqueness before processing any payment webhook** · `[review]` · **Must**
```ts
// ❌
await this.paymentService.markPaid(event.orderId);
// ✅
if (await this.paymentRepository.existsByGatewayTxId(event.txId)) return;   // idempotency key, UNIQUE
await this.paymentService.markPaid(event.orderId, event.txId);
```

**NEST-92 · Visit state machine `open → closed | abandoned`; a closed visit is never reopened; `VisitService` owns every transition** · `[review]` · **Must**
```ts
// ❌
visit.status = 'open';   // reopening from OrderService
// ✅
await this.visitService.close(visitId);
```

**NEST-93 · Bottle-keep ≠ inventory: already sold to the customer, no inventory deduction on pour** · `[review]` · **Must**
```ts
// ❌ pourBottleKeep() → inventoryService.deduct(...)
// ✅ pourBottleKeep() updates the customer's remaining volume only
```

**NEST-94 · `menu_variant_ingredient` lives in `MenuModule`; `InventoryModule` never reads menu tables** · `[review]` · **Must**
```ts
// ❌ InventoryModule queries menu_variant_ingredient directly
// ✅ InventoryModule calls MenuService (the only reader)
```

**NEST-95 · PDPA: `visit.customer_id` is nullable — link only with explicit consent; guest notes never appear in staff push / feed bodies (DR-003)** · `[review]` · **Must**
```ts
// ❌
body: `${table} — ${guest.notes}`;       // guest notes in a push body
visit.customerId = customer.id;          // linked on QR scan with no consent
// ✅
body: `${table} — ${itemCount} รายการ`;
// customerId set only after the consent step
```

**NEST-96 · `kitchen_display_enabled` lives in the `venue` table, not an env var** · `[review]` · **Must**
```ts
// ❌ process.env.KITCHEN_DISPLAY_ENABLED
// ✅ venue.kitchenDisplayEnabled (admin toggles at runtime)
```

### Tests

**NEST-60 · e2e never shares a database, Redis DB or port with the dev server** · `[review]` · **Must**
```ts
// ❌
DATABASE_URL=postgres://…/bar   # same DB as start:dev
app.listen(3011)
// ✅
DATABASE_URL=postgres://…/bar_test   REDIS_URL=redis://…/1
app.listen(0)
```

### Size limits (do not apply to `test/**`, `*.spec.ts`, `src/providers/database/migrations/**`)

**NEST-70 · File ≤ 300 lines · function ≤ 40 lines · nesting depth ≤ 2** · `[lint: max-lines, max-lines-per-function, max-depth]` · **Must**
```ts
// ❌
// table-seat.repository.ts — 298 lines by packing ifs onto one line (CORE-06)
// ✅
// split by responsibility: table-seat.repository.ts + table-seat-admin.repository.ts
```

**NEST-71 · `public` service `try` body ≤ 6 statements · controller method ≤ 15 lines · ≤ 5 constructor injections** · `[review]` · **Must**
```ts
// ❌
constructor(a, b, c, d, e, f, g) {}   // 7 dependencies
// ✅
// split the service by responsibility; each ≤ 5 injections
// controller: verify HTTP input → call service → return / redirect
```

---

## DR index
DR-003 → NEST-82, 95 · DR-004 → NEST-41, 48 and *API Response & OpenAPI* · DR-005 → NEST-81 · DR-020 → NEST-34 · DR-022 → NEST-90 · DR-023 → NEST-56. The other DRs in DR-001..DR-025 set no backend coding rule beyond the above; `docs/decisions/` holds the full text.
