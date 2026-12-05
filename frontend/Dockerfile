FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG VITE_API_URL=http://localhost:8000
ARG VITE_OIDC_AUTHORITY=http://localhost:8080/realms/arkham
ENV VITE_API_URL=$VITE_API_URL VITE_OIDC_AUTHORITY=$VITE_OIDC_AUTHORITY
RUN pnpm build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
