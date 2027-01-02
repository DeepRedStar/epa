# Bauen: läuft immer auf der Plattform des Rechners, das Ergebnis ist reines JavaScript
FROM --platform=$BUILDPLATFORM node:22-alpine AS bau
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Adresse des Quellcodes für den Link auf der Startseite, wichtig bei geänderten Versionen
ARG QUELLCODE_URL
RUN npm test && npm run build

# Ausliefern: ein Node.js-Prozess ohne Root-Rechte auf Port 8080
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY --from=bau /app/dist ./dist
COPY --from=bau /app/dist-server ./dist-server
COPY LICENSE ./dist/LICENSE.txt
# Ein neues Volume übernimmt den Besitzer dieses Ordners
RUN mkdir /sicherung && chown node:node /sicherung
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s CMD wget -qO /dev/null http://127.0.0.1:8080/api/status || exit 1
CMD ["node", "dist-server/index.js"]
