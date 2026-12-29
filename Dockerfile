FROM oven/bun:1-alpine AS web-builder
WORKDIR /app
COPY package.json bun.lock vite.config.ts tsconfig.json ./
RUN bun install --frozen-lockfile
COPY web ./web
RUN bun run build:web

FROM oven/bun:1-alpine AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:1-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=1718 \
    DATA_DIR=/app/data \
    STORAGE_DRIVER=auto

COPY --from=deps /app/node_modules ./node_modules
COPY --from=web-builder /app/public ./public
COPY package.json bun.lock tsconfig.json ./
COPY src ./src

RUN mkdir -p /app/data && chown -R bun:bun /app

USER bun
EXPOSE 1718
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:' + (process.env.PORT || 1718) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["bun", "run", "src/server.ts"]
