# web image (Next.js standalone). Build from repo root:
#   docker build -f infra/docker/web.Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://api.example.com/api -t bar-web .
# NEXT_PUBLIC_* values are baked into the client bundle at build time.
FROM node:22-alpine AS build
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SCAN_BASE_URL
ARG NEXT_PUBLIC_DEMO_LOGIN
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
RUN test -n "$NEXT_PUBLIC_API_URL" || { echo "ERROR: build arg NEXT_PUBLIC_API_URL is required (--build-arg NEXT_PUBLIC_API_URL=...)" >&2; exit 1; }
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_SCAN_BASE_URL=$NEXT_PUBLIC_SCAN_BASE_URL \
    NEXT_PUBLIC_DEMO_LOGIN=$NEXT_PUBLIC_DEMO_LOGIN \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter "@bar/frontend..."
RUN pnpm --filter @bar/contracts build && pnpm --filter @bar/frontend build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=8080 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo
COPY --from=build --chown=node:node /repo/app/frontend/.next/standalone ./
COPY --from=build --chown=node:node /repo/app/frontend/.next/static app/frontend/.next/static
COPY --from=build --chown=node:node /repo/app/frontend/public app/frontend/public
USER node
EXPOSE 8080
CMD ["node", "app/frontend/server.js"]
