FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
# The optional Facebook login package declares a React 16 peer dependency.
RUN npm ci --legacy-peer-deps
COPY . .
ARG VITE_REACT_API_URL
ARG VITE_SOCKET_URL
RUN npm run build
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
