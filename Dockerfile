# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM node:24-alpine AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS backend
ARG TARGETOS=linux
ARG TARGETARCH
ARG SHELF_DOCKER_VERSION=
WORKDIR /build
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags="-s -w -X 'shelf/backend/internal/app.DockerVersion=${SHELF_DOCKER_VERSION}'" -o /out/shelf ./cmd/shelf

FROM alpine:3.24 AS runtime
RUN apk add --no-cache ca-certificates && mkdir -p /data /app/web
WORKDIR /app
COPY --from=backend /out/shelf /usr/local/bin/shelf
COPY --from=frontend /build/dist /app/web
COPY --chmod=0755 docker/entrypoint.sh /usr/local/bin/shelf-entrypoint
ENV SHELF_ADDR=:8080 SHELF_DATA_DIR=/data SHELF_WEB_DIR=/app/web
USER 0:0
EXPOSE 8080
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["/usr/local/bin/shelf", "healthcheck"]
ENTRYPOINT ["/usr/local/bin/shelf-entrypoint"]
CMD ["serve"]
