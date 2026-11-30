FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
    PORT=1718

# Install production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source
COPY server.js ./
COPY services ./services
COPY public ./public
COPY data ./data

# Ensure non-root node user owns application & data directories
RUN chown -R node:node /app

USER node

EXPOSE 1718

VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 1718) + '/api/auth/status').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
