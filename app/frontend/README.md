# @bar/frontend

Next.js 16 web app (POS + guest QR ordering). Stack and rules: [`CLAUDE.md`](../../CLAUDE.md) · [`docs/rules/frontend.md`](../../docs/rules/frontend.md).

## Local development

```bash
pnpm --filter @bar/frontend dev      # http://localhost:3010 — API at NEXT_PUBLIC_API_URL (app/frontend/.env.local)
```

## Production image and deploy

Built as a Next.js `standalone` image (`infra/docker/web.Dockerfile`, BRIEF-078) and run on AWS ECS behind the ALB at `https://pos.<domain>` — not Vercel (DR-033). `NEXT_PUBLIC_*` values are baked in at build: see `infra/terraform/scripts/push-web.sh` and [`infra/terraform/README.md`](../../infra/terraform/README.md).
