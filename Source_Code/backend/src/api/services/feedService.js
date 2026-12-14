// FeedService (report 3.2.1.2 / 3.3.5): lists of posts a user may view. The personalised For you
// feed is ranked by RecommendationService; the other feeds are chronological.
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
    const { count, rows } = await postDAO.page({ ...access.visibleWhere(currentUserId), kind: 'POST' }, { page, limit });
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
exports.getRecommended = (currentUserId, query) => require('./recommendationService').getRecommended(currentUserId, query);
