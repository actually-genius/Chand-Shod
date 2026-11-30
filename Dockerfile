FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
    PORT=1718 \
    DATA_DIR=/app/data

RUN apk add --no-cache su-exec

# Install production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source
COPY server.js ./
COPY services ./services
COPY public ./public
COPY data ./data
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# Ensure non-root node user owns application & data directories
RUN chmod +x /usr/local/bin/docker-entrypoint.sh && \
    chown -R node:node /app

EXPOSE 1718

VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 1718) + '/api/auth/status').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]
