FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY web/package.json web/package.json
COPY server/package.json server/package.json
COPY studio/package.json studio/package.json
COPY broadcaster/package.json broadcaster/package.json
COPY libs/contracts/package.json libs/contracts/package.json
COPY libs/live-protocol/package.json libs/live-protocol/package.json
COPY libs/notifications/package.json libs/notifications/package.json
RUN npm ci
COPY web web
COPY studio studio
COPY libs libs
COPY scripts scripts
COPY nx.json nx.json
RUN npm run build
FROM node:22-bookworm-slim
ENV NODE_ENV=production
ENV WEB_ORIGIN=https://radialla.ge
WORKDIR /app
COPY package*.json ./
COPY web/package.json web/package.json
COPY server/package.json server/package.json
COPY studio/package.json studio/package.json
COPY broadcaster/package.json broadcaster/package.json
COPY libs/contracts/package.json libs/contracts/package.json
COPY libs/live-protocol/package.json libs/live-protocol/package.json
COPY libs/notifications/package.json libs/notifications/package.json
RUN npm ci --omit=dev --workspace server && npm cache clean --force
COPY server server
COPY libs libs
COPY --from=build /app/web/dist/web/browser web/dist/web/browser
COPY --from=build /app/studio/dist/studio/browser studio/dist/studio/browser
COPY web/public/stations.json web/public/stations.json
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
CMD ["node", "server/index.mjs"]
