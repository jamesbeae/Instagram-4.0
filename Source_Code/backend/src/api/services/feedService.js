// FeedService (report 3.2.1.2 / 3.3.5): lists of posts a user may view. The personalised For you
// feed is ranked by RecommendationService; the other feeds are chronological.
const { randomUUID } = require('node:crypto');
const behaviorDAO = require('../dao/behaviorDAO');
const recommendation = require('./recommendationService');
const { Op } = require('sequelize');
const postDAO = require('../dao/postDAO');
const followDAO = require('../dao/followDAO');
const access = require('./accessService');
const s = require('./socialService');

const pageResult = (rows, count, page, limit, currentUserId) => ({
    status: 200,
    postsList: rows.map(post => s.postJSON(post, currentUserId)),
    pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
});

exports.getFeed = async ({ page, limit, currentUserId }) => {
    const { count, rows } = await postDAO.page(forYouScope(currentUserId), { page, limit });
    return pageResult(rows, count, page, limit, currentUserId);
};
exports.getFollowingFeed = async ({ page, limit, currentUserId }) => {
    const followingIds = await followDAO.followingIds(currentUserId);
    if (!followingIds.length) return { status: 200, postsList: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    const { count, rows } = await postDAO.page({ ...access.visibleWhere(currentUserId), kind: 'POST', userId: { [Op.in]: followingIds } }, { page, limit });
    return pageResult(rows, count, page, limit, currentUserId);
};
exports.getStories = async currentUserId => ({
    postsList: (await postDAO.findAll({ kind: 'STORY', ...access.visibleWhere(currentUserId) }, { order: [['createdAt', 'DESC']], limit: 100 }))
        .map(post => s.postJSON(post, currentUserId)),
});
exports.getExplore = async ({ page, limit, currentUserId }) => {
    const { count, rows } = await postDAO.page({ kind: 'POST', ...access.visibleWhere(currentUserId) }, { page, limit, order: [['createdAt', 'DESC']] });
    const { status, ...result } = pageResult(rows, count, page, limit, currentUserId);
    return result;
};
exports.getReels = async ({ page, limit, currentUserId }) => {
    const { count, rows } = await postDAO.page({ [Op.and]: [postDAO.reelScope, access.visibleWhere(currentUserId)] }, { page, limit, order: [['createdAt', 'DESC']] });
    const { status, ...result } = pageResult(rows, count, page, limit, currentUserId);
    return result;
};

const snapshots = new Map();
const snapshotLifetime = 15 * 60 * 1000;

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

function forYouScope(userId) {
    return { ...access.visibleWhere(userId), kind: 'POST' };
}

// Freeze both groups before pagination. Preserve the model order within each group.
function orderForViewer(ranking, candidates, userId) {
    const liked = new Set(candidates.filter(post => post.viewerLiked).map(post => post.id));
    const scored = new Set(ranking.map(item => item.post_id));
    const regular = [], alreadyLiked = [];
    for (const item of ranking) {
        (liked.has(item.post_id) ? alreadyLiked : regular).push(item);
    }
    // A photo without a caption or usable ALS signal may have no model score.
    for (const post of candidates) {
        if (scored.has(post.id)) continue;
        if (post.viewerLiked) alreadyLiked.push({ post_id: post.id });
        else if (post.userId === userId) regular.push({ post_id: post.id });
    }
    return regular.concat(alreadyLiked);
}

async function makeSnapshot(userId) {
    const asOf = new Date();
    const history = await behaviorDAO.recentLikedPosts(userId, access.visibleWhere(userId));
    if (history.length < 3) return { asOf };
    const info = await recommendation.info().catch(() => null);
    if (!info) return { asOf, fallback: true };
    const candidates = await postDAO.eligibleCandidates(forYouScope(userId), info, userId);
    if (!candidates.length) return { asOf };
    const payload = await postDAO.forRanking(history, candidates, info.als_ready);
    const result = await recommendation.rankPosts(payload).catch(() => null);
    if (!result) return { asOf, fallback: true };
    return { ...result, ranking: orderForViewer(result.ranking, candidates, userId) };
}

function response(snapshot, page, limit, total, postsList) {
    return {
        status: 200, postsList,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit), feedId: snapshot.feedId },
        algorithm: snapshot.ranking ? snapshot.modelVersion : 'newest-public',
        ...(snapshot.fallback && { fallback: true }),
    };
}

exports.getRecommended = async (userId, { page = 1, limit = 10, feedId }, publicOnly = false) => {
    let snapshot;
    if (page > 1 && feedId) {
        snapshot = snapshots.get(feedId);
        if (!snapshot || snapshot.expires <= Date.now() || snapshot.userId !== userId || snapshot.limit !== limit || snapshot.publicOnly !== publicOnly) {
            return { status: 409, code: 'FEED_EXPIRED', message: 'Refresh the feed to continue.' };
        }
    } else {
        const result = publicOnly ? { asOf: new Date() } : await makeSnapshot(userId);
        // A like removed between pages must keep its original placement until refresh.
        if (!result.ranking) result.likedIds = await postDAO.likedPostIds(userId);
        snapshot = remember(userId, limit, { ...result, publicOnly });
    }
    const offset = (page - 1) * limit;
    if (!snapshot.ranking) {
        const { count, rows } = await postDAO.publicForYouPage({
            ...forYouScope(), createdAt: { [Op.lte]: snapshot.asOf },
        }, snapshot.likedIds, { page, limit });
        return response(snapshot, page, limit, count, rows.map(row => s.postJSON(row, userId)));
    }

    const order = snapshot.ranking.slice(offset, offset + limit);
    const rows = order.length
        ? await postDAO.visibleByIds(forYouScope(userId), order.map(item => item.post_id))
        : [];
    const byId = new Map(rows.map(row => [row.id, row]));
    const postsList = order.filter(item => byId.has(item.post_id)).map(item => ({
        ...s.postJSON(byId.get(item.post_id), userId),
        ...(item.score !== undefined && {
            recommendation: { score: item.score, alsScore: item.als_score, alsAvailable: item.als_available },
        }),
    }));
    return response(snapshot, page, limit, snapshot.ranking.length, postsList);
};
