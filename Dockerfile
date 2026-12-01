# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM node:24-alpine AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS backend
ARG TARGETOS=linux
ARG TARGETARCH
WORKDIR /build
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags="-s -w" -o /out/shelf ./cmd/shelf

FROM alpine:3.24 AS runtime
RUN apk add --no-cache ca-certificates && addgroup -g 10001 shelf && adduser -D -u 10001 -G shelf shelf && mkdir -p /data /app/web && chown shelf:shelf /data
WORKDIR /app
COPY --from=backend /out/shelf /usr/local/bin/shelf
COPY --from=frontend /build/dist /app/web
ENV SHELF_ADDR=:8080 SHELF_DATA_DIR=/data SHELF_WEB_DIR=/app/web
USER 10001:10001
EXPOSE 8080
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["/usr/local/bin/shelf", "healthcheck"]
ENTRYPOINT ["/usr/local/bin/shelf"]
CMD ["serve"]
