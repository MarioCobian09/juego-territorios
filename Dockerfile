# Bastión en un solo proceso y un solo puerto: cliente compilado, API y WebSocket (SPEC-ARQ-004 §2.3).
FROM node:24-slim
WORKDIR /juego
RUN corepack enable && mkdir -p /datos && chown node:node /datos /juego
USER node

# Primero solo los manifiestos: si no cambian las dependencias, esta capa se reutiliza.
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY --chown=node:node apps/client/package.json apps/client/
COPY --chown=node:node apps/server/package.json apps/server/
COPY --chown=node:node packages/shared/package.json packages/shared/
RUN corepack pnpm install --frozen-lockfile

COPY --chown=node:node . .
RUN corepack pnpm --filter @territorios/client build

# `/datos` guarda las partidas: con un disco montado ahí sobreviven a los reinicios.
ENV NODE_ENV=production PORT=2567 DATA_DIR=/datos
EXPOSE 2567
WORKDIR /juego/apps/server
# Sin pnpm de por medio, para que la señal de apagado llegue al juego y guarde las partidas.
CMD ["node", "--import", "tsx", "src/index.ts"]
