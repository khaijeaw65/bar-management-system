# Frontend — Next.js 16 web app + Tailwind v4

> Scoped to `app/frontend/**`. Workspace-wide rules in `docs/rules/core.md` also apply.
> Rule format: `ID · rule · [lint: <rule>], [ci: <check>] or [review] · Must / Suggest` + ❌ / ✅. `/review` and `/audit` cite IDs; `Suggest` never blocks. `[lint]` tags name the rule to enable — verify support in the project's linter version at scaffold; unsupported → treat as `[review]`.
> Pack: field-kit `frontend-next` (proven) + project rules. Stack decisions: DR-002 (HeroUI, theming, no PWA), DR-004 (shared Zod), DR-007 (axios), DR-018 (QR from payload). Reference pattern: `/pos/menu` (BRIEF-005).
> Project rules keep the kit's ID slots where the kit has a rule on the same topic (FE-01…40) and take free slots otherwise (FE-09, 12–14, 26, 27, 41, 50, 51, 90, 91). Where the project enforced a rule harder than the kit default, the project level stays.
> Next.js changes fast: before writing code, read the guide in `node_modules/next/dist/docs/` for the installed version and heed deprecations.

---

## Stack
- Next.js 16 (App Router, Turbopack) — **web app, not a PWA** (FE-09)
- React 19, TypeScript strict
- Tailwind CSS v4 + **HeroUI v3** (`@heroui/react`, `@heroui/styles`) — React Aria underneath
- `next-themes` — dark (default) + light, per device
- TanStack Query v5 — server state · Zustand — UI state only (add when a screen needs it)
- **axios** — HTTP client (DR-007)
- Zod 4 (`4.6.5`, same pin as backend) — validate every API response
- `react-hook-form` + Zod resolver — forms (add with the first form)
- `lucide-react` — icons · `clsx` + `tailwind-merge` → `cn()`
- MSW 2 (dev + tests) · Vitest + Testing Library · Playwright
- `@bar/contracts` for shared enums / schemas

### Module resolution
`moduleResolution: "bundler"` — **no `.js` extensions** on relative imports (the `.js` rule is backend-only, NodeNext). Use the `@/*` alias for anything outside the current folder (FE-06).

---

## Surfaces

| Route | Device | Purpose |
|---|---|---|
| `/pos/*` | Desktop / tablet | POS: menu, sessions, payment, end-of-day |
| `/t/…` (planned) | Customer phone | QR ordering — path decided in the customer-QR brief |

Plain URL segments with their own `layout.tsx` — route groups only when two surfaces must share a layout without a URL segment. Staff on phones use the Expo app (DR-009), not a web surface. No offline mode — cut from scope.

---

## File Structure (App Router)
```
app/frontend/src/
├── app/
│   ├── layout.tsx              ← root: fonts, <html lang="th">, Providers
│   ├── providers.tsx           ← 'use client': ThemeProvider, QueryClientProvider, MSW start (dev)
│   ├── page.tsx                ← redirect → /pos/menu
│   └── pos/
│       ├── layout.tsx          ← POS shell
│       └── menu/
│           ├── page.tsx
│           └── _components/    ← private to this route
├── components/
│   ├── ui/                     ← wrappers for HeroUI components reused 2+ times with the same config
│   └── [domain]/               ← domain components shared by 2+ routes
├── hooks/                      ← custom + React Query hooks
├── lib/
│   ├── api/                    ← client.ts (the only HTTP entry point) + one file per domain
│   └── utils/                  ← cn(), formatTHB(), formatDate()
├── mocks/                      ← MSW handlers, browser.ts, node.ts (dev + tests only)
├── stores/                     ← Zustand slices (UI state only)
└── test/                       ← Vitest setup
```

Used only in one route → co-locate under `_components/` (`app/pos/menu/_components/MenuList.tsx`); reused across 2+ routes → `components/ui/` (primitives: Button, Badge, Input, Modal) or `components/<domain>/` (e.g. `components/order/`). `_components/` is private to that route — never import from outside its parent folder (FE-08).

---

## Language
- **Thai-primary.** UI strings hardcoded in Thai, common English loanwords as-is (Menu, QR, Happy Hour…). No i18n library, locale files or language switcher (FE-50).
- One Thai term per concept, used everywhere. Code / DB / enums in English (FE-51).

## API client
Every backend response is the envelope `{ status, code, message, data }` (`backend.md` → API Response).

```typescript
// lib/api/menu.ts — domain wrapper: schema + one function per endpoint
export function getMenuItems(): Promise<MenuList> {
  return apiFetch('/menu/items', menuListSchema);   // returns `data`, validated
}
```
- `lib/api/client.ts` is the **only** place that talks HTTP (FE-20): base URL from `NEXT_PUBLIC_API_URL`, cookies included, envelope unwrap, Zod validation of `data` (FE-21), non-2xx → `ApiError(status, body, message)`.
- Transport = **axios** (DR-007): one instance, `withCredentials: true`, response interceptor for envelope + errors, 401 interceptor with one shared refresh promise.
- Schemas move to `@bar/contracts` when the backend endpoint exists (DR-004); `lib/api/` keeps only local, provisional ones.

## Real-time & Auth
- socket.io client singleton in `lib/socket/socket.ts`, `useSocket()` hook, rooms `'pos'` | `'bar-display'` | `'kitchen-display'`; events invalidate React Query keys; listeners removed on cleanup (FE-24).
- LINE login → backend sets HttpOnly cookies; the frontend never reads tokens (FE-25). Current user: `useQuery(['auth', 'me'])` → `/api/auth/me`.
- Route guard and refresh: FE-26.

## Mocks (until the backend endpoint exists) — MSW
- **Two places:** `lib/api/` = real code only — each endpoint function written once, no `if (mock)` branches (FE-23). `mocks/` = MSW handlers returning the full envelope + fixtures typed from the contracts (a test runs the contract Zod schema on every fixture, so a drifting mock fails).
- **MSW (Mock Service Worker)** intercepts the network *under* `lib/api/client.ts`, so envelope unwrap, `ApiError` and the 401 refresh run in mock mode too. Web: `mocks/browser.ts`; tests: `mocks/node.ts` reuse the same handlers.
- **Error scenarios:** one handler variant per contract error code so error states from `ui.md` get built with the happy path; ~300 ms delay so loading states are real.
- **Retire:** the brief that wires the real endpoint deletes that area's handlers + fixtures, with run proof against the real API.

## Testing
- Vitest + Testing Library (jsdom) + MSW node server for component/unit tests — co-located `*.test.ts(x)`. Assert what the user sees (role, text), not internals (CORE-03).
- Playwright for e2e (`e2e/`), local now; CI runs it for order → pay → close later (workflow G2). Acceptance tests follow the brief's test plan and are locked at Step 0.
- `typecheck` = `next typegen && tsc --noEmit` (works on a clean checkout).

## Rules

### Structure & components

**FE-01 · App Router only; route guard file is `proxy.ts`, never `middleware.ts`** · `[review]` · **Must**
```text
❌ src/pages/orders.tsx · middleware.ts
✅ src/app/pos/orders/page.tsx · proxy.ts if a Next route-guard file is ever needed (today the guard is the /pos layout — FE-26)
```

**FE-02 · One component library (HeroUI), one HTTP client (axios)** · `[review]` (a second one is a Guard trigger) · **Must**
```ts
// ❌
import { Button } from '@mui/material';   // MUI / Ant / shadcn — HeroUI only
import ky from 'ky';                      // second HTTP client
// ✅
import { Button } from '@heroui/react';
import { getOrders } from '@/lib/api/orders';
```

**FE-03 · Functional components; one component per file, named export, PascalCase filename; props interface inline above the component** · `[review]` · **Suggest**
```tsx
// ❌ components/orders.tsx
export default function orderList() { … }  export function OrderRow() { … }
// ✅ components/orders/OrderList.tsx
interface OrderListProps { tableId: string }
export function OrderList({ tableId }: OrderListProps) { … }   // page.tsx / layout.tsx keep their default export (Next requirement)
```

**FE-04 · Server Components by default; `'use client'` only for browser APIs, event handlers or hooks** · `[review]` · **Suggest**
```tsx
// ❌ 'use client' on a page that only renders data
'use client';
export default function Page() { return <OrderTable /> }
// ✅ 'use client' only in the leaf that needs state, handlers or browser APIs
export default function Page() { return <OrderTable /> }   // OrderTable.tsx: 'use client'
```

**FE-05 · Pages and layouts declare props only when they use them; never `void params`** · `[lint: @typescript-eslint/no-unused-vars]` · **Must**
```tsx
// ❌
export default function Page({ params }: Props) { void params; return <Menu /> }
// ✅
export default function Page() { return <Menu /> }
// reading params → export default async function Page({ params }: PageProps<'/route/[id]'>) { … }   // LayoutProps<'/route'> for layouts
```

**FE-06 · Imports: no `.js` on relative paths; `@/*` outside the current folder** · `[review]` · **Suggest**
```ts
// ❌
import { cn } from '../../../lib/utils/cn.js';
// ✅
import { cn } from '@/lib/utils/cn';
```

**FE-07 · Import `@heroui/react` directly; wrap a component only when the same component with the same config repeats 2+ times (DR-002 #5)** · `[review]` · **Suggest**
```tsx
// ❌ components/ui/AppButton.tsx used once, passes props straight through
// ✅ use the HeroUI Button directly; add components/ui/PrimaryAction.tsx once the same variant + size + icon repeat
```

**FE-08 · Route-only components stay in `_components/`** · `[review]` · **Suggest**
```ts
// ❌ app/pos/menu/page.tsx
import { ItemCard } from '../orders/_components/ItemCard';
// ✅ used by 2+ routes → move to components/menu/ItemCard.tsx
```

**FE-09 · A web app, not a PWA (DR-002 #1)** · `[review]` · **Must**
```text
❌ next-pwa · manifest.webmanifest · a custom service worker
✅ plain Next.js app; the only service worker is MSW's dev worker
```

### Styling & theming

**FE-10 · Design tokens only — no hex, no `dark:` colors, no arbitrary values** · `[lint: project arbitrary-value rule in eslint.config.mjs]` + `[review]` · **Must**
```tsx
// ❌
<div className="bg-[#1f2937] text-[13px] w-[88px] dark:text-white" />
// ✅
<div className="bg-surface text-label w-22 text-text-primary" />
```
Colors only from design-system tokens (`bg-bg`, `bg-surface`, `text-text-primary`, `text-accent-text`, …; `docs/design-system.md` → Theming). Type, radius, tracking and motion only from design-system utilities (`text-label`, `rounded-card`, `tracking-caps`, `ease-ds-out`, `duration-(--dur-fast)`, …); spacing and sizes from Tailwind's numeric scale. Mapping: `globals.css`.

**FE-11 · No inline `style`, no `@apply`; `cn()` for conditionals** · `[lint: react/forbid-dom-props (style)]` + `[review]` · **Must**
```tsx
// ❌
<span style={{ color: active ? 'red' : 'gray' }} />
// ✅
<span className={cn('text-text-muted', active && 'text-danger')} />
```

**FE-12 · Tailwind utilities only; custom CSS lives only in `globals.css`** · `[review]` · **Must**
```css
/* ❌ components/orders/order-row.css */
/* ✅ globals.css only: tokens, @theme, HeroUI variable mapping, @layer base */
```

**FE-13 · Dark (default) + light via `next-themes`, per device; no wrong-theme flash** · `[review]` · **Must**
```tsx
// ❌ theme class applied in useEffect → flashes the wrong theme on first paint
// ✅ <ThemeProvider attribute="class" defaultTheme="dark" enableSystem> — class on <html> before first paint, in every mode (incl. MSW dev mode)
```

**FE-14 · Layout targets the surface's device: `/pos` is desktop-first** · `[review]` · **Suggest**
```tsx
// ❌ /pos screen laid out for a phone width first
// ✅ /pos designed for desktop / tablet first, then narrowed
```

### Data & API

**FE-20 · Only `lib/api/client.ts` talks HTTP; components use React Query hooks over domain wrappers** · `[lint: no-restricted-imports (axios outside lib/api), no-restricted-globals (fetch)]` + `[review]` · **Must**
```tsx
// ❌ in a component
const res = await fetch('/api/orders');
// ✅
const { data } = useOrders();          // hooks/useOrders.ts → lib/api/orders.ts → client.ts
```

**FE-21 · Validate every response with Zod at the client; shared schemas come from `@bar/contracts` (DR-004)** · `[review]` · **Must**
```ts
// ❌
return res.data as Order[];
// ✅
return OrderListSchema.parse(res.data);
```
Read `response.code` / `response.data` directly — no optional chaining or `!` on envelope fields.

**FE-22 · Server state in TanStack Query with keys `['domain','entity',id?]`; UI state in Zustand; never server state in Zustand / Context; no Redux** · `[review]` · **Must**
```ts
// ❌
useOrderStore.setState({ orders: await getOrders() });
useQuery({ queryKey: ['getOrdersForTable' + id], … });
// ✅
useQuery({ queryKey: ['orders', 'byTable', id], queryFn: () => getOrdersByTable(id) });
```
Local state: `useState` / `useReducer`. Zustand (`stores/`) is for cross-component UI state only.

**FE-23 · No mock branches in real code; mocks load only in dev and tests** · `[review]` · **Must**
```ts
// ❌ lib/api/orders.ts
if (process.env.NEXT_PUBLIC_USE_MOCKS) return fixtures.orders;
// ✅ lib/api/orders.ts calls client.ts only; MSW handlers in mocks/ intercept underneath
```

**FE-24 · Socket listeners removed on cleanup** · `[review]` · **Must**
```tsx
// ❌
useEffect(() => { socket.on('order.created', refetch); }, []);
// ✅
useEffect(() => { socket.on('order.created', refetch); return () => { socket.off('order.created', refetch); }; }, [socket, refetch]);
```

**FE-25 · The frontend never reads tokens** · `[review]` · **Must**
```ts
// ❌
localStorage.setItem('accessToken', token);
// ✅ backend sets HttpOnly cookies; current user = useQuery(['auth','me'])
```

**FE-26 · Route guard = the `/pos` layout session gate; refresh on 401 through the axios interceptor** · `[review]` · **Must**
```tsx
// ❌ proxy.ts reading the access cookie (expires every 15 min; API cookies are invisible to the web host in production — BRIEF-028 Q1)
// ✅ /pos layout: GET /auth/me → 401 → one refresh (DR-007 interceptor) → still 401 → /login on first load, session-expired modal mid-use
```

**FE-27 · Forms: `react-hook-form` + Zod resolver; errors inline under each field; submit calls a React Query mutation** · `[review]` · **Suggest**
```tsx
// ❌ useState per field + manual validation + fetch in onSubmit
// ✅ const form = useForm({ resolver: zodResolver(Schema) }); onSubmit → mutation.mutate(values)
```

### Size limits

**FE-30 · Component file ≤ 150 lines · page file ≤ 100 lines (pages compose, they don't render)** · `[lint: max-lines]` (override for `page.tsx`) · **Must**
```text
❌ app/pos/orders/page.tsx — 210 lines rendering the whole board
✅ page.tsx composes <OrdersHeader/> <OrdersBoard/> (≤ 100); sections live in _components/
```

**FE-31 · JSX returned by one component ≤ 40 lines — before adding more, extract** · `[review]` (no reliable lint rule) · **Must**
```tsx
// ❌ return ( …55 lines of cart, totals and actions… );
// ✅ return (<><CartLines/><CartTotals/><CartActions/></>);   // extract before line 41
```

**FE-32 · At most 3 `useState` per component; state / effect logic > 20 lines → custom hook — before a 4th `useState`, extract** · `[review]` · **Must**
```tsx
// ❌ 5 useState + a 30-line useEffect in CheckoutPanel
// ✅ const checkout = useCheckout(tableId);   // hooks/useCheckout.ts owns state + effects
```

**FE-33 · Split by visual boundary, not by line count alone** · `[review]` · **Suggest**
```text
❌ extracting 3–5 single-use lines into their own component, or splitting so that prop-drilling grows
✅ extract when a section has its own visual boundary (card, row, modal, empty state), appears 2+ times, has its own loading / error state, or makes the parent hard to scan
```

### Performance

**FE-40 · `next/image` for content images, `next/font` in the root layout only, `dynamic()` for heavy parts, no barrel re-exports** · `[review]` · **Suggest**
```ts
// ❌
export * from './OrderList'; export * from './OrderRow';   // components/orders/index.ts
<img src={item.photo} />
// ✅
import { OrderList } from '@/components/orders/OrderList';
<Image src={item.photo} alt={item.name} width={96} height={96} />
```

**FE-41 · PromptPay QR is rendered from `Payment.qrPayload` (EMVCo string) as SVG with `qrcode.react`, colours from `qr-bg` / `qr-ink` tokens (DR-018, supersedes DR-002 #12)** · `[review]` · **Must**
```tsx
// ❌ <img src={qrImageUrlFromServer} />
// ✅ <QRCodeSVG value={payment.qrPayload} … />   // colours from the qr-bg / qr-ink tokens
```

### Language

**FE-50 · UI strings are hardcoded Thai; no i18n library, locale files or language switcher** · `[review]` · **Must**
```tsx
// ❌ import { useTranslation } from 'react-i18next'; t('menu.title')
// ✅ <h1>เมนู</h1>   // English loanwords as-is: Menu, QR, Happy Hour
```

**FE-51 · One Thai term per concept, used everywhere; code, DB and enums in English** · `[review]` · **Suggest**
```tsx
// ❌ "โต๊ะ" on one screen, "เคาน์เตอร์" for the same thing on another
// ✅ one term per concept, kept in step with docs/design-system.md wording
```

**FE-52 · e2e locators that survive the real screen** · `[review]` · **Must** — the acceptance e2e is written before the screen exists and locked; a guessed locator costs an `e2e-change` later.
```ts
// ❌
page.getByRole('tab', { name: 'Stock' })                 // also matches "Stock count" — Playwright matches substrings
page.getByRole('checkbox').press('Space')                // UI-library inputs are hidden; the visible part is the label / track
await nav.click(); await page.getByRole('heading')...    // next step races the navigation
expect(await docWidth(page)).toBeLessThanOrEqual(390)    // shared chrome sets the document width
await expect(rail.getByRole('link')).toHaveCount(7)      // breaks when any other brief adds a link
// ✅
page.getByRole('tab', { name: 'Stock', exact: true })
await page.getByLabel('Out of stock').check(); await expect(page.getByLabel('Out of stock')).toBeChecked()
await nav.click(); await expect(page).toHaveURL(/\/pos\/stock/)
expect(await widthOf(page.locator('main'))).toBeLessThanOrEqual(390)
await expect(rail.getByRole('link', { name: 'Bookings', exact: true })).toBeVisible()   // assert this brief's own item
```

### Scope

**FE-90 · Cut features are not built: offline mode, member QR, staff performance analytics** · `[review]` · **Must**
```text
❌ a service worker for offline orders · a member-QR screen · a staff leaderboard
✅ none of these without a deliberate decision (Approved DR)
```

**FE-91 · No kitchen display UI in Semester 1** · `[review]` · **Must**
```text
❌ a /pos/kitchen or bar-display screen built now
✅ deferred; the WebSocket rooms and backend events may exist, the screen does not
```
