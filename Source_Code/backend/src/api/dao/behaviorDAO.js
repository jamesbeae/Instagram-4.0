// BehaviorDAO (report 3.2.3.4): behaviour events (table interactions / behavior_events).
const { Op } = require('sequelize');
const { Interaction } = require('../../database/models');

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
