# The txserver (NestJS API + watcher + autonomous actions).
FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY packages/contracts/package.json packages/contracts/
COPY apps/txserver/package.json apps/txserver/
RUN pnpm install --frozen-lockfile --filter txserver... 
COPY . .
WORKDIR /app/apps/txserver
CMD ["pnpm", "dev"]
