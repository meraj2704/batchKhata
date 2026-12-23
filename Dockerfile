# syntax=docker/dockerfile:1
# Two images from one file: `--target api` and `--target web`.
FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm i -g pnpm@12.30.1
WORKDIR /repo

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# Downloads are kept between builds, so an update does not fetch everything again.
RUN --mount=type=cache,id=batchkhata-pnpm,target=/store pnpm install --frozen-lockfile --store-dir /store
COPY packages/shared packages/shared
RUN pnpm --filter @batchkhata/shared build

FROM deps AS api-build
COPY apps/api apps/api
RUN --mount=type=cache,id=batchkhata-pnpm,target=/store pnpm --filter @batchkhata/api build && pnpm --filter @batchkhata/api deploy --prod --legacy --store-dir /store /out

FROM base AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=api-build /out .
USER node
EXPOSE 4100
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:4100/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/main.js"]

FROM deps AS web-build
ARG NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_WHATSAPP NEXT_PUBLIC_PHONE NEXT_PUBLIC_BKASH NEXT_PUBLIC_SMS_LIVE=false
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/web apps/web
RUN pnpm --filter @batchkhata/web build

FROM node:24-bookworm-slim AS web
ENV NODE_ENV=production PORT=3100 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=web-build --chown=node /repo/apps/web/.next/standalone .
COPY --from=web-build --chown=node /repo/apps/web/.next/static apps/web/.next/static
COPY --from=web-build --chown=node /repo/apps/web/public apps/web/public
USER node
EXPOSE 3100
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3100/login').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
