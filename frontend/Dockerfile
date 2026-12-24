# Etap 1: build frontendu
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Klucz Mapy.com wpisywany do JS przy buildzie (build.args w docker-compose.yml,
# wartość z głównego .env na serwerze). Pusty → mapa zastępcza OpenTopoMap.
# Klucz i tak jest publiczny w JS; etap build nie trafia do obrazu końcowego.
ARG VITE_MAPY_API_KEY=""
RUN npm run build

# Etap 2: serwer — tylko gotowe pliki
FROM caddy:2-alpine
COPY --from=build /app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
EXPOSE 80
