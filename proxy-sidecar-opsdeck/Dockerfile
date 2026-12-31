# =============================================================================
# OpsDeck AU — 23Pass Zero-Code Proxy Sidecar Demo (authd.try23pass.com.au)
# Standalone multi-stage Node.js 22 container running:
#   1. NGINX reverse proxy (0.0.0.0:8080, non-root USER node, auth_request)
#   2. Published @23pass/authd sidecar (127.0.0.1:2323, isolated in /sidecar)
#   3. Unmodified zero-SDK DevOps Suite upstream (127.0.0.1:8081, zero @23pass/*)
# =============================================================================

FROM node:22-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.json tsconfig.build.json ./
RUN npm ci --ignore-scripts

COPY src ./src
RUN npm run build

FROM node:22-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS prod-deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:22-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS sidecar-deps
WORKDIR /sidecar

COPY sidecar/package.json sidecar/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:22-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS runtime
WORKDIR /app

# Install NGINX with http_auth_request_module (runs non-root as USER node on port 8080)
RUN apt-get update \
 && apt-get install -y --no-install-recommends nginx \
 && rm -rf /var/lib/apt/lists/* \
 && rm -f /etc/nginx/sites-enabled/default

ENV NODE_ENV=production
ENV PORT=8080
ENV UPSTREAM_PORT=8081
ENV SIDECAR_PORT=2323

# Strip unused build-time package managers (npm/npx/corepack/yarn) from the runtime image
# to minimise attack surface and eliminate bundled npm dependency CVEs.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg

COPY --from=prod-deps --chown=node:node /app/package.json ./package.json
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=sidecar-deps --chown=node:node /sidecar/node_modules /sidecar/node_modules
COPY --chown=node:node nginx ./nginx
COPY --chown=node:node entrypoint.sh ./entrypoint.sh
RUN chmod 0755 ./entrypoint.sh

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["./entrypoint.sh"]
