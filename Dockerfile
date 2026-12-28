# Bauen: läuft immer auf der Plattform des Rechners, das Ergebnis sind nur statische Dateien
FROM --platform=$BUILDPLATFORM node:22-alpine AS bau
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Adresse des Quellcodes für den Link auf der Startseite, wichtig bei geänderten Versionen
ARG QUELLCODE_URL
RUN npm test && npm run build

# Ausliefern: nginx ohne Root-Rechte auf Port 8080
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=bau /app/dist /usr/share/nginx/html
COPY LICENSE /usr/share/nginx/html/LICENSE.txt
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO /dev/null http://127.0.0.1:8080/ || exit 1
