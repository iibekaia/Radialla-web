# One Dockerfile for both Railway services, chosen by the RADIALLA_SERVICE variable:
#   api (default)  listener, Studio and HTTP API
#   broadcaster    Studio live broadcasting with ffmpeg
# Railway passes a service variable to the build when it is declared with ARG.
# Locally: docker build --build-arg RADIALLA_SERVICE=broadcaster .
ARG RADIALLA_SERVICE=api

# npm ci checks every workspace in the lock file, so every image needs all manifests.
FROM node:22-bookworm-slim AS manifests
WORKDIR /app
COPY package*.json ./
COPY web/package.json web/package.json
COPY server/package.json server/package.json
COPY studio/package.json studio/package.json
COPY broadcaster/package.json broadcaster/package.json
COPY libs/contracts/package.json libs/contracts/package.json
COPY libs/live-protocol/package.json libs/live-protocol/package.json
COPY libs/notifications/package.json libs/notifications/package.json

FROM manifests AS build
RUN npm ci
COPY web web
COPY studio studio
COPY libs libs
COPY scripts scripts
COPY nx.json nx.json
RUN npm run build

FROM manifests AS api
ENV NODE_ENV=production
ENV WEB_ORIGIN=https://radialla.ge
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

FROM node:22-bookworm-slim AS broadcaster
ENV NODE_ENV=production
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=manifests /app ./
RUN npm ci --omit=dev --workspace broadcaster && npm cache clean --force
COPY libs/live-protocol libs/live-protocol
COPY broadcaster broadcaster
USER node
EXPOSE 3100
CMD ["node", "broadcaster/index.mjs"]

FROM ${RADIALLA_SERVICE}
