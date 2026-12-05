# syntax=docker/dockerfile:1
# Build context: frontend/

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . ./
ENV NEXT_TELEMETRY_DISABLED=1
# Baked in at build time: Next.js inlines NEXT_PUBLIC_* into the client bundle, so
# the browser's view of the API URL is fixed by this argument.
ARG NEXT_PUBLIC_API_ENDPOINT=http://localhost:3000/api/v1
ENV NEXT_PUBLIC_API_ENDPOINT=$NEXT_PUBLIC_API_ENDPOINT
# Optional: proxy /api/v1 to this origin instead (D43). Also read at build time,
# because rewrites are compiled into the routes manifest.
ARG API_PROXY_TARGET=
ENV API_PROXY_TARGET=$API_PROXY_TARGET
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]