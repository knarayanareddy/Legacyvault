FROM node:22-alpine AS build
RUN apk add --no-cache python3 make g++ && corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM node:22-alpine AS runtime
RUN apk add --no-cache python3 make g++ && corepack enable && corepack prepare pnpm@9.0.0 --activate \
  && addgroup -S app && adduser -S app -G app
WORKDIR /app
COPY --from=build --chown=app:app /app /app
USER app
EXPOSE 8789
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8789/health >/dev/null || exit 1
CMD ["pnpm", "--filter", "notifier", "start"]
