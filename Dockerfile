FROM node:22-alpine

WORKDIR /app
COPY . .
WORKDIR /app/server
RUN npm ci --omit=dev && npm test

ENV PORT=3000 BIND=0.0.0.0 SESSION_FILE=/data/sessions.json
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O - http://127.0.0.1:3000/health > /dev/null || exit 1
CMD ["node", "session-server.mjs"]
