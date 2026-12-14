# The Next.js app. It builds, signs and broadcasts covenant actions itself over
# Electrum WebSocket (our websockify proxy) — no unsigned-tx export from the server.
FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY packages/contracts/package.json packages/contracts/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter web...
COPY . .
WORKDIR /app/apps/web
CMD ["pnpm", "dev"]
