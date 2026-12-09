# api image (NestJS). Build from repo root:
#   docker build -f infra/docker/api.Dockerfile -t bar-api .
# Same image runs the migration (command override) and, later, the worker (DR-033).
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter "@bar/backend..."
RUN pnpm --filter @bar/contracts build && pnpm --filter @bar/backend build

# Manifests only: the final image carries no .ts source and no pnpm store.
FROM base AS runtime
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY app/backend/package.json app/backend/
COPY app/frontend/package.json app/frontend/
COPY app/mobile/package.json app/mobile/
COPY app/packages/contracts/package.json app/packages/contracts/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --prod --frozen-lockfile --filter "@bar/backend..."
COPY --from=build /repo/app/packages/contracts/dist app/packages/contracts/dist
COPY --from=build /repo/app/backend/dist app/backend/dist
ENV NODE_ENV=production PORT=8080
RUN chown -R node:node /repo
WORKDIR /repo/app/backend
USER node
EXPOSE 8080
CMD ["node", "dist/main"]
