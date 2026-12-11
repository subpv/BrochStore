# BrochStore server: Node 22, no dependencies.
FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/server.mjs ./
COPY server/src ./src
COPY server/web ./web
ENV PORT=8080 DATA_DIR=/data NODE_ENV=production
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "server.mjs"]
