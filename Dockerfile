# syntax=docker/dockerfile:1

# Pinned to match .nvmrc. Debian-slim (glibc) is used rather than Alpine so the
# native module added in Milestone 2 (better-sqlite3) resolves prebuilt binaries.
ARG NODE_IMAGE=node:24.13.0-bookworm-slim

# --- Install dependencies (including dev deps, needed to build) ---
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# --- Build the standalone server ---
FROM ${NODE_IMAGE} AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# --- Runtime image ---
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
# Bind to all interfaces inside the container (required for the standalone server).
ENV HOSTNAME=0.0.0.0

RUN mkdir -p /app/data /app/backups && chown -R node:node /app/data /app/backups

# Run as the image's built-in unprivileged user (least privilege).
USER node

# Standalone output bundles a minimal node_modules + server.js.
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/node_modules/node-cron ./node_modules/node-cron
COPY --from=builder --chown=node:node /app/docker ./docker

EXPOSE 3000

# Container-level liveness check using Node's built-in fetch (no extra tooling).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "docker/entrypoint.mjs"]
