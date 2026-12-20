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

COPY Source_Code/backend/package*.json ./
RUN npm ci --omit=dev
COPY Source_Code/backend/ ./
COPY Source_Code/recommendation/serve_recommendation.py Source_Code/recommendation/web-ranking.json /opt/recommendation/
ENV NODE_ENV=production \
    RECOMMENDATION_MODEL_DIR=/opt/recommendation-model \
    RECOMMENDATION_ALS_DIR=/tmp/instagram-project-als \
    RECOMMENDATION_FIT_ON_START=true \
    RECOMMENDATION_PYTHON=/opt/recommendation-venv/bin/python \
    RECOMMENDATION_PYTHON_SCRIPT=/opt/recommendation/serve_recommendation.py \
    RECOMMENDATION_CANDIDATE_LIMIT=60 \
    RECOMMENDATION_LOW_MEMORY=true \
    OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
CMD ["sh", "-ec", "node scripts/render-recommendation-checkpoint.cjs; exec \"$RECOMMENDATION_PYTHON\" -B \"$RECOMMENDATION_PYTHON_SCRIPT\" serve --bind 0.0.0.0 --port \"${PORT:-10000}\" --threads 1"]
