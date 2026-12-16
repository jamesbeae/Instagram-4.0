const { randomUUID } = require('node:crypto');
const { Op, QueryTypes, literal } = require('sequelize');
const { sequelize, Post, Like, User } = require('../../database/models');
const access = require('./accessService');
const social = require('./socialService');
const behaviorDAO = require('../dao/behaviorDAO');

const newest = [['createdAt', 'DESC'], ['id', 'DESC']];
const postFields = ['id', 'content', 'createdAt', 'visibility'];
const snapshots = new Map();
const snapshotLifetime = 15 * 60 * 1000;
const inferenceTimeout = Number(process.env.RECOMMENDATION_RANK_TIMEOUT_MS) || 20000;

function remember(userId, limit, snapshot) {
    const now = Date.now();
    for (const [key, entry] of snapshots) {
        if (entry.expires <= now) snapshots.delete(key);
    }
    if (snapshots.size >= 500) snapshots.delete(snapshots.keys().next().value);
    const feedId = randomUUID();
    const entry = { ...snapshot, feedId, userId, limit, expires: now + snapshotLifetime };
    snapshots.set(feedId, entry);
    return entry;
}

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

exports.health = async () => {
    try {
        const info = await modelRequest('/health');
        return { status: 'ready', als: info.als_ready ? 'ready' : 'waiting_for_checkpoint' };
    } catch {
        return { status: 'unavailable' };
    }
};

// Report 3.3.5 / 3.5.4: the history is every post with a LIKE event from the viewer, through BehaviorDAO,
// including posts unliked later. Those posts are also left out of the candidates.
const postId = '"Post"."content_id"';
function viewerLikePredicate(userId) {
    return behaviorDAO.likedSql(userId, postId);
}

async function viewerLikes(userId) {
    return Post.findAll({
        where: { kind: 'POST', [Op.and]: [access.visibleWhere(userId), literal(viewerLikePredicate(userId))] },
        attributes: postFields,
        order: [[literal(behaviorDAO.lastLikedAtSql(userId, postId)), 'DESC'], ['id', 'DESC']],
        limit: 20,
        raw: true,
    });
}

async function modelInput(userId, history, info) {
    const limit = Math.min(1000, Math.max(10, Number(info.candidate_limit) || 1000));
    const anchorIds = Array.isArray(info.anchor_ids) ? info.anchor_ids.slice(0, Math.floor(limit / 2)).filter(id => typeof id === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) : [];
    const where = { kind: 'POST', userId: { [Op.ne]: userId }, [Op.and]: [access.visibleWhere(userId), literal('NOT ' + viewerLikePredicate(userId))] };
    const candidates = await Post.findAll({ where, attributes: postFields, order: newest, limit: limit - anchorIds.length, raw: true });
    const seen = new Set(candidates.map(post => post.id));
    const missingAnchors = anchorIds.filter(id => !seen.has(id));
    if (missingAnchors.length) {
        candidates.push(...await Post.findAll({
            where: { ...where, id: { [Op.in]: missingAnchors } }, attributes: postFields, raw: true,
        }));
    }
    const remaining = limit - candidates.length;
    if (remaining && anchorIds.length) {
        candidates.push(...await Post.findAll({
            where: { ...where, id: { [Op.notIn]: candidates.map(post => post.id) } },
            attributes: postFields, order: newest, limit: remaining, raw: true,
        }));
    }
    const likes = new Map();
    const histories = Object.create(null);
    if (info.als_ready && candidates.length) {
        const rows = await Like.findAll({
            where: { postId: { [Op.in]: [...candidates, ...history].map(post => post.id) } },
            include: [{ model: User, as: 'user', attributes: [], required: true, where: { status: 'active' } }],
            attributes: ['userId', 'postId'],
            raw: true,
        });
        const likers = new Set();
        for (const { userId: liker, postId } of rows) {
            if (!likes.has(postId)) likes.set(postId, []);
            likes.get(postId).push(liker);
            likers.add(liker);
        }
        if (likers.size) {
            const rows = await sequelize.query(`
                SELECT user_id AS "userId", post_id AS "postId"
                FROM (
                    SELECT l.user_id, l.content_id AS post_id,
                           row_number() OVER (PARTITION BY l.user_id ORDER BY l.liked_at DESC, l.content_id DESC) AS position
                    FROM content_likes l JOIN content p ON p.content_id=l.content_id JOIN users author ON author.user_id=p.author_id
                    WHERE l.user_id = ANY($likers::uuid[]) AND p.content_type='POST' AND p.visibility='public'
                      AND p.status='active' AND author.status='active' AND (p.expires_at IS NULL OR p.expires_at > now())
                ) history WHERE position <= 20
            `, { bind: { likers: [...likers] }, type: QueryTypes.SELECT });
            for (const { userId: liker, postId } of rows) (histories[liker] ??= []).push(postId);
        }
    }
    const serialize = post => ({
        id: post.id, text: post.content ?? '', published_minute: Math.floor(new Date(post.createdAt).getTime() / 60000),
        visibility: post.visibility, liker_ids: likes.get(post.id) ?? [],
    });
    return { liked_posts: history.map(serialize), candidates: candidates.map(serialize), liker_histories: histories };
}

async function makeSnapshot(userId) {
    const asOf = new Date();
    const history = await viewerLikes(userId);
    if (history.length < 3) return { asOf };
    let info;
    try {
        info = await modelRequest('/health');
    } catch {
        return { asOf, fallback: true };
    }
    const payload = await modelInput(userId, history, info);
    if (!payload.candidates.length) return { asOf };
    let result;
    try {
        result = await modelRequest('/rank', payload);
    } catch {
        return { asOf, fallback: true };
    }
    if (result.source !== 'hybrid' || !Array.isArray(result.recommendations)) return { asOf, fallback: true };
    const eligible = new Set(payload.candidates.map(post => post.id));
    const ranking = [];
    for (const record of result.recommendations) {
        if (record && Number.isFinite(record.score) && eligible.delete(record.post_id)) ranking.push(record);
    }
    return ranking.length ? { ranking, modelVersion: result.model_version } : { asOf, fallback: true };
}

function response(snapshot, page, limit, total, postsList) {
    return {
        status: 200, postsList,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit), feedId: snapshot.feedId },
        algorithm: snapshot.ranking ? snapshot.modelVersion : 'newest-public',
        ...(snapshot.fallback && { fallback: true }),
    };
}

exports.getRecommended = async (userId, { page = 1, limit = 10, feedId }) => {
    let snapshot;
    if (page > 1 && feedId) {
        snapshot = snapshots.get(feedId);
        if (!snapshot || snapshot.expires <= Date.now() || snapshot.userId !== userId || snapshot.limit !== limit) {
            return { status: 409, code: 'FEED_EXPIRED', message: 'Refresh the feed to continue.' };
        }
    } else {
        snapshot = remember(userId, limit, await makeSnapshot(userId));
    }
    const offset = (page - 1) * limit;
    if (!snapshot.ranking) {
        const { count, rows } = await Post.findAndCountAll({
            where: { ...access.visibleWhere(), kind: 'POST', visibility: 'public', createdAt: { [Op.lte]: snapshot.asOf } },
            include: social.includes, distinct: true, order: newest, limit, offset,
        });
        return response(snapshot, page, limit, count, rows.map(row => social.postJSON(row, userId)));
    }

    const order = snapshot.ranking.slice(offset, offset + limit);
    const rows = order.length ? await Post.findAll({
        where: { ...access.visibleWhere(userId), kind: 'POST', id: { [Op.in]: order.map(item => item.post_id) } },
        include: social.includes,
    }) : [];
    const byId = new Map(rows.map(row => [row.id, row]));
    const postsList = order.filter(item => byId.has(item.post_id)).map(item => ({
        ...social.postJSON(byId.get(item.post_id), userId),
        recommendation: { score: item.score, alsScore: item.als_score, alsAvailable: item.als_available },
    }));
    return response(snapshot, page, limit, snapshot.ranking.length, postsList);
};
