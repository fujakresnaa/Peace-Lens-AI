# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN mkdir -p /app/public \
  && npm run build \
  && npx esbuild src/db/migrate.ts --bundle --platform=node --target=node22 --format=cjs --outfile=.next/migrate.cjs \
  && npx esbuild scripts/seed.ts --bundle --platform=node --target=node22 --format=cjs --outfile=.next/seed.cjs

FROM base AS runner
LABEL org.opencontainers.image.title="Peace Lens AI"
LABEL org.opencontainers.image.description="Ruang kerja terpusat counter-narrative untuk koalisi 5 LSM Cirebon"

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs \
  && mkdir -p /var/lib/peacelens/context-docs \
  && chown -R nextjs:nodejs /var/lib/peacelens /app

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/ai ./ai
COPY --from=builder --chown=nextjs:nodejs /app/litellm ./litellm
COPY --from=builder --chown=nextjs:nodejs /app/litellm ./litellm-default
COPY --from=builder --chown=nextjs:nodejs /app/.next/migrate.cjs ./migrate.cjs
COPY --from=builder --chown=nextjs:nodejs /app/.next/seed.cjs ./seed.cjs
COPY --from=builder --chown=nextjs:nodejs --chmod=0755 /app/scripts/docker-entrypoint.sh ./docker-entrypoint.sh

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "server.js"]
