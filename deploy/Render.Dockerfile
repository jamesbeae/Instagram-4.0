FROM node:22-alpine AS frontend
WORKDIR /frontend
COPY Source_Code/frontend/package*.json ./
# The optional Facebook login package declares a React 16 peer dependency.
RUN npm ci --legacy-peer-deps
COPY Source_Code/frontend/ ./
ENV VITE_REACT_API_URL=/v1/api VITE_SOCKET_URL=/
RUN npm run build

FROM node:22-bookworm-slim AS recommendation-runtime
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates python3 python3-venv libgomp1 \
    && rm -rf /var/lib/apt/lists/*
COPY Source_Code/recommendation_model/requirements.txt /opt/recommendation-model/requirements.txt
RUN python3 -m venv /opt/recommendation-venv \
    && /opt/recommendation-venv/bin/pip install --no-cache-dir -r /opt/recommendation-model/requirements.txt
COPY Source_Code/recommendation_model/hybrid/ /opt/recommendation-model/hybrid/
COPY Source_Code/recommendation_model/manifest.json /tmp/recommendation-source-manifest.json
COPY deploy/prepare-recommendation-model.py /tmp/prepare-recommendation-model.py
RUN /opt/recommendation-venv/bin/python -B /tmp/prepare-recommendation-model.py /opt/recommendation-model /tmp/recommendation-source-manifest.json

FROM recommendation-runtime
COPY Source_Code/backend/package*.json ./
RUN npm ci
COPY Source_Code/backend/ ./
COPY --from=frontend /frontend/dist /app/public
COPY Source_Code/recommendation/serve_recommendation.py /opt/recommendation/serve_recommendation.py
ENV NODE_ENV=production FRONTEND_DIST=/app/public \
    RECOMMENDATION_MANAGED=true \
    RECOMMENDATION_MODEL_DIR=/opt/recommendation-model \
    RECOMMENDATION_ALS_DIR=/tmp/instagram-project-als \
    RECOMMENDATION_PYTHON=/opt/recommendation-venv/bin/python \
    RECOMMENDATION_PYTHON_SCRIPT=/opt/recommendation/serve_recommendation.py \
    RECOMMENDATION_CANDIDATE_LIMIT=60 \
    RECOMMENDATION_LOW_MEMORY=true \
    RECOMMENDATION_RANK_TIMEOUT_MS=45000
CMD ["node", "scripts/render-start.cjs"]
