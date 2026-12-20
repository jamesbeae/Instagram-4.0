const inferenceTimeout = Number(process.env.RECOMMENDATION_RANK_TIMEOUT_MS) || 20000;

async function modelRequest(path, body) {
    const base = (process.env.RECOMMENDATION_SERVICE_URL || 'http://127.0.0.1:8010').replace(/\/$/, '');
    const headers = {};
    if (process.env.RECOMMENDATION_SERVICE_TOKEN) headers.Authorization = 'Bearer ' + process.env.RECOMMENDATION_SERVICE_TOKEN;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers,
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(body ? inferenceTimeout : 1500),
    });
    if (!response.ok) throw new Error(`Recommendation model returned HTTP ${response.status}`);
    return response.json();
}

exports.info = () => modelRequest('/health');
exports.health = async () => {
    try {
        const info = await modelRequest('/health');
        return {
            status: 'ready', als_ready: info.als_ready, model_version: info.model_version,
            als_weight: info.als_weight, embedding_weight: info.embedding_weight,
            candidate_limit: info.candidate_limit,
        };
    } catch {
        return { status: 'unavailable' };
    }
};

// Only accept finite scores for IDs the backend sent, once per candidate.
exports.rankPosts = async payload => {
    const result = await modelRequest('/rank', payload);
    if (result?.source !== 'hybrid' || !Array.isArray(result.recommendations)) return null;
    const eligible = new Set(payload.candidates.map(post => post.id));
    const ranking = [];
    for (const record of result.recommendations) {
        if (record && Number.isFinite(record.score) && eligible.delete(record.post_id)) ranking.push(record);
    }
    return ranking.length ? { ranking, modelVersion: result.model_version } : null;
};
