# The image is built for x64 and 64-bit ARM (such as Raspberry Pi). Everything that runs while building runs on the
# building machine's own processor ($BUILDPLATFORM): the web page is the same for both, and npm is told which
# processor the packages are for. The last stage only copies files, so no emulation is needed.
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM --platform=$BUILDPLATFORM node:22-alpine AS deps
ARG TARGETARCH
WORKDIR /app
COPY package*.json ./
RUN case "$TARGETARCH" in amd64) cpu=x64 ;; *) cpu="$TARGETARCH" ;; esac \
  && npm ci --omit=dev --ignore-scripts --os=linux --libc=musl --cpu="$cpu" \
  && mkdir data

FROM node:22-alpine AS runner
ENV NODE_ENV=production
ENV PORT=3000
# Tells Guiderr it runs in a container (localhost is then the container itself).
ENV GUIDERR_IN_DOCKER=1

# Version info shown in the admin panel and /api/health (set by the GitHub workflow).
ARG APP_VERSION=""
ARG APP_COMMIT=""
ARG BUILD_DATE=""
ENV APP_VERSION=$APP_VERSION \
    APP_COMMIT=$APP_COMMIT \
    BUILD_DATE=$BUILD_DATE

# First, so that /app itself belongs to the user "node" too.
COPY --from=deps --chown=node:node /app /app
WORKDIR /app
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/server ./server
COPY --from=builder --chown=node:node /app/server.ts ./server.ts
# Shared code the server imports from src/ (types, e-mail templates, filters, versions). All of src/ is
# copied, so a new import from src/ cannot leave the image unable to start; it is only a few hundred kB.
COPY --from=builder --chown=node:node /app/src ./src

USER node

EXPOSE 3000
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["npm", "start"]
