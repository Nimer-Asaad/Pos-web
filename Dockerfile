# The program's pages
FROM node:24-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV EXPO_PUBLIC_API=/api EXPO_NO_TELEMETRY=1
RUN npm run build

# The server that gives them out and keeps the data
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production WEB_FOLDER=/app/dist IMAGE_FOLDER=/app/images
COPY server/package.json server/package-lock.json ./server/
RUN npm ci --prefix server --omit=dev --no-audit --no-fund
COPY server/*.ts server/*.sql ./server/
COPY --from=web /app/dist ./dist
# Pictures of the supplier's products; a volume, so they stay when the program is updated.
RUN mkdir images && chown node images
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --start-period=20s CMD ["node", "-e", "fetch('http://localhost:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server/index.ts"]
