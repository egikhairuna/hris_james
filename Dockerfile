# Multi-stage Dockerfile for Absensi HRIS
# Base stage: Node.js 22 Alpine with required libc compatibility
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Stage 1: Install dependencies
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# Stage 2: Build the application with Next.js standalone output
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma Client
ENV PRISMA_TELEMETRY_INFORMATION_DISABLED=1
RUN npx prisma generate

# Build Next.js application (NEXT_PHASE handled by Next.js)
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN npm run build

# Stage 2b: One-shot Prisma migrator & admin CLI image (used by compose `migrate` service)
FROM base AS migrator
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts/create-admin.ts ./scripts/create-admin.ts
CMD ["npx", "prisma", "migrate", "deploy"]

# Stage 3: Production runner (minimal, non-root)
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV UPLOADS_DIR="/data/uploads"

# Create dedicated non-root user and pre-create writable uploads volume directory
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs && \
    mkdir -p /data/uploads && \
    chown -R nextjs:nodejs /data/uploads

# Copy public assets and standalone output
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
