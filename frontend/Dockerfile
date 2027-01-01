# =============================================================
# Stage 1: Build Angular application
# =============================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files first for better caching
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts

# Copy source and build
COPY frontend/ .
RUN npm run build -- --configuration production

# The bundle must call the public API, never the developer's machine.
# grep exits with 1 when nothing matches; any other status fails the build.
RUN grep -rq "/projects/city-mapper/api" dist/frontend/browser
RUN grep -rlE "localhost:[0-9]+" dist/frontend/browser; test $? -eq 1

# =============================================================
# Stage 2: Serve with nginx
# =============================================================
FROM nginx:stable-alpine AS runtime

# Remove default nginx page
RUN rm -rf /usr/share/nginx/html/*

# Copy built Angular app
COPY --from=builder /app/dist/frontend/browser /usr/share/nginx/html

# Custom nginx config for SPA routing
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Non-root user for security
RUN addgroup -g 1001 -S angular && \
    adduser -u 1001 -S angular -G angular && \
    chown -R angular:angular /var/cache/nginx && \
    chown -R angular:angular /var/log/nginx && \
    chown -R angular:angular /etc/nginx/conf.d && \
    touch /var/run/nginx.pid && \
    chown -R angular:angular /var/run/nginx.pid

USER angular

EXPOSE 80

# 127.0.0.1 and not localhost: it resolves to ::1 first, and nginx only listens on IPv4.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
