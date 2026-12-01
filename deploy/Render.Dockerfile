FROM node:22-alpine AS frontend
WORKDIR /frontend
COPY Source_Code/frontend/package*.json ./
# The optional Facebook login package declares a React 16 peer dependency.
RUN npm ci --legacy-peer-deps
COPY Source_Code/frontend/ ./
ENV VITE_REACT_API_URL=/v1/api VITE_SOCKET_URL=/
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY Source_Code/backend/package*.json ./
RUN npm ci
COPY Source_Code/backend/ ./
COPY --from=frontend /frontend/dist /app/public
ENV NODE_ENV=production FRONTEND_DIST=/app/public
CMD ["node", "scripts/render-start.cjs"]
