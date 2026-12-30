# =========================================================
# LUCAS UNIFIED — Single-Container Multi-Stage Dockerfile
# Stage 1: Build the integrated 3D Earth bundle (/earth/)
# Stage 2: Run ONE Node 24 server serving UI + AI + Earth + 30+ APIs
# =========================================================

FROM node:24-alpine AS earth-builder

WORKDIR /build/earth-engine
COPY earth-engine/package.json earth-engine/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY earth-engine/index.html earth-engine/style.css earth-engine/vite.config.js ./
COPY earth-engine/build ./build
COPY earth-engine/config ./config
COPY earth-engine/public ./public
COPY earth-engine/scripts ./scripts
COPY earth-engine/server ./server
COPY earth-engine/src ./src

RUN npx vite build --base=/earth/

# ---------------------------------------------------------
FROM node:24-alpine AS runtime

WORKDIR /app

# Copy production server & frontend UI
COPY --chown=node:node server.mjs package.json ./
COPY --chown=node:node frontend ./frontend

# Copy Earth production bundle + provider runtime + dependencies
COPY --chown=node:node --from=earth-builder /build/earth-engine/package.json ./earth-engine/package.json
COPY --chown=node:node --from=earth-builder /build/earth-engine/dist ./earth-engine/dist
COPY --chown=node:node --from=earth-builder /build/earth-engine/build ./earth-engine/build
COPY --chown=node:node --from=earth-builder /build/earth-engine/scripts ./earth-engine/scripts
COPY --chown=node:node --from=earth-builder /build/earth-engine/server ./earth-engine/server
COPY --chown=node:node --from=earth-builder /build/earth-engine/config ./earth-engine/config
COPY --chown=node:node --from=earth-builder /build/earth-engine/src ./earth-engine/src
COPY --chown=node:node --from=earth-builder /build/earth-engine/node_modules ./earth-engine/node_modules

RUN mkdir -p /app/earth-engine/.gev-cache /app/earth-engine/.gev-logs && chown -R node:node /app/earth-engine

USER node

ENV NODE_ENV=production
ENV LUCAS_HOST=0.0.0.0
ENV GEV_KEY_SETUP_TRUSTED_PEERS=none

EXPOSE 5173

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "const p=process.env.PORT||process.env.LUCAS_PORT||5173;fetch('http://127.0.0.1:'+p+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
