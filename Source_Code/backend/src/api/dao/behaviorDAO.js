// BehaviorDAO (report 3.2.3.4): behaviour events (table interactions / behavior_events).
const { Op, literal } = require('sequelize');
const { sequelize, Interaction, Post } = require('../../database/models');

// requestId is optional: server-generated events get a fresh request_id from the column default.
exports.save = (event, transaction) => Interaction.create(
    { userId: event.userId, type: event.type, postId: event.postId, targetUserId: event.targetUserId, source: event.source, ...(event.requestId && { requestId: event.requestId }) },
    { transaction },
);
exports.findByRequest = (userId, requestId) => Interaction.findOne({ where: { userId, requestId } });
exports.findRecent = (userId, postId, type, since) => Interaction.findOne({ where: { userId, postId, type, createdAt: { [Op.gte]: since } } });
exports.historyOf = (userId, limit = 100) => Interaction.findAll({ where: { userId }, order: [['createdAt', 'DESC']], limit });
exports.forPosts = (postIds, createdAt) => Interaction.findAll({ where: { postId: { [Op.in]: postIds }, ...(createdAt ? { createdAt } : {}) }, attributes: ['postId', 'type', 'createdAt'] });
exports.count = where => Interaction.count({ where });

// Report 3.3.5 / 3.5.4: the personalised feed reads a user's like history from the LIKE events, so a post
// that was liked and later unliked still counts. Both helpers are SQL fragments for a query on content,
// where contentColumn names the content id of the outer row.
const likeEvents = (userId, contentColumn) =>
    `FROM behavior_events e WHERE e.content_id = ${contentColumn} AND e.actor_id = ${sequelize.escape(userId)} AND e.event_type = 'LIKE'`;
exports.likedSql = (userId, contentColumn) => `EXISTS (SELECT 1 ${likeEvents(userId, contentColumn)})`;
exports.lastLikedAtSql = (userId, contentColumn) => `(SELECT max(e.occurred_at) ${likeEvents(userId, contentColumn)})`;

const postId = '"Post"."content_id"';
exports.recentLikedPosts = (userId, visibleScope) => {
    return Post.findAll({
        where: { kind: 'POST', [Op.and]: [visibleScope, literal(exports.likedSql(userId, postId))] },
        attributes: ['id', 'content', 'createdAt', 'visibility'],
        order: [[literal(exports.lastLikedAtSql(userId, postId)), 'DESC'], ['id', 'DESC']],
        limit: 20,
        raw: true,
    });
};
