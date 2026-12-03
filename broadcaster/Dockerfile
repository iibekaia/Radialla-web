# Live broadcaster service. Build from the repository root:
#   docker build -f broadcaster/Dockerfile .
FROM node:22-bookworm-slim
ENV NODE_ENV=production
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# npm ci checks every workspace in the lock file, so copy all their manifests.
COPY package*.json ./
COPY web/package.json web/package.json
COPY server/package.json server/package.json
COPY studio/package.json studio/package.json
COPY broadcaster/package.json broadcaster/package.json
COPY libs/contracts/package.json libs/contracts/package.json
COPY libs/live-protocol/package.json libs/live-protocol/package.json
COPY libs/notifications/package.json libs/notifications/package.json
RUN npm ci --omit=dev --workspace broadcaster && npm cache clean --force
COPY libs/live-protocol libs/live-protocol
COPY broadcaster broadcaster
USER node
EXPOSE 3100
CMD ["node", "broadcaster/index.mjs"]
