# Builder runs on the build host's arch: dist/ is arch-independent, so no QEMU for node.
FROM --platform=$BUILDPLATFORM node:26.14.0-alpine3.24 AS build
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: workspace rule (esbuild's postinstall races under QEMU).
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.31.7-alpine3.24
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/snippets/ /etc/nginx/snippets/
COPY nginx/templates/ /etc/nginx/templates/
COPY --chmod=755 nginx/05-require-upstream.sh /docker-entrypoint.d/05-require-upstream.sh
# Rendered config goes to /tmp so the root filesystem can be read-only.
ENV NGINX_ENVSUBST_OUTPUT_DIR=/tmp
# Substitute only API_UPSTREAM, never an nginx variable that happens to match an env name.
ENV NGINX_ENVSUBST_FILTER="^API_UPSTREAM\$"
EXPOSE 8080
