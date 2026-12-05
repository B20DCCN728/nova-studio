# Build context: ./apps (so the shared music-lab package is available)
FROM node:22-alpine AS build
WORKDIR /src
COPY music-lab ./music-lab
COPY dashboard/package.json dashboard/package-lock.json ./dashboard/
RUN cd dashboard && npm ci
COPY dashboard ./dashboard
RUN cd dashboard && npm run build

FROM nginx:1.27-alpine
COPY dashboard/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dashboard/dist /usr/share/nginx/html
EXPOSE 80
