// PostDAO (report 3.2.1.2): contents (posts, stories, reels) and their attachments.
const { Op, literal } = require('sequelize');
const { sequelize, User, Post, Like, Comment, Save, MediaAttachment, Group } = require('../../database/models');
const { CONTENT_STATUS } = require('../helpers/statusHelper');

// Associations loaded whenever a post is returned to a client.
const includes = exports.includes = [
    { model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar', 'bio'] },
    { model: Like, as: 'likes' },
    { model: Comment, as: 'comments', include: [{ model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar', 'bio'] }] },
    { model: Save, as: 'saves' },
    { model: MediaAttachment, as: 'attachments', attributes: ['id', 'url', 'mediaType', 'sortOrder'] },
    { model: Group, as: 'group', attributes: ['id', 'name'] },
];
// Reels show Reels plus regular posts that contain a video attachment.
const hasVideo = exports.hasVideo = literal(`EXISTS (SELECT 1 FROM media_attachments va WHERE va.content_id = "Post"."content_id" AND va.media_type = 'VIDEO')`);
exports.reelScope = { [Op.or]: [{ kind: 'REEL' }, { [Op.and]: [{ kind: 'POST' }, hasVideo] }] };
exports.notDeleted = { status: { [Op.ne]: CONTENT_STATUS.DELETED } };

exports.findById = (id, options = {}) => Post.findByPk(id, options);
exports.findWithDetails = id => Post.findByPk(id, { include: includes });
exports.findByRequest = (userId, requestId) => Post.findOne({ where: { userId, requestId }, attributes: ['id'] });
exports.lockById = (id, transaction) => Post.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
exports.findAll = (where, options = {}) => Post.findAll({ where, include: includes, ...options });
exports.page = (where, { page, limit, order = [['createdAt', 'DESC'], ['id', 'DESC']] }) => Post.findAndCountAll({
    where, include: includes, distinct: true, order, limit, offset: (page - 1) * limit,
});
exports.count = where => Post.count({ where });
exports.create = (values, transaction) => Post.create(values, { transaction });
exports.findForAnalytics = where => Post.findAll({
    where, attributes: ['id', 'content', 'kind', 'createdAt'], order: [['createdAt', 'DESC']],
    include: [{ model: MediaAttachment, as: 'attachments', attributes: ['id', 'url', 'mediaType', 'sortOrder'] }],
});
exports.listOwnForAnalytics = where => Post.findAll({ where, attributes: ['id', 'content', 'kind', 'createdAt'], order: [['createdAt', 'DESC']] });

exports.attachments = (postId, transaction) => MediaAttachment.findAll({ where: { postId }, order: [['sortOrder', 'ASC']], transaction });
exports.addAttachments = (rows, transaction) => (rows.length ? MediaAttachment.bulkCreate(rows, { transaction }) : Promise.resolve([]));
exports.removeAttachments = (postId, transaction) => MediaAttachment.destroy({ where: { postId }, transaction });
exports.findAttachmentsByFile = filename => MediaAttachment.findAll({
    where: { [Op.or]: [{ localFile: filename }, { assetId: filename }] },
    include: [{ model: Post, as: 'post', required: true }],
});
exports.transaction = callback => sequelize.transaction(callback);
// Posts whose caption contains q (literal, case-insensitive) within the given visibility scope.
exports.searchByContent = (q, scope, { page, limit }) => Post.findAndCountAll({
    where: { kind: 'POST', [Op.and]: [scope, sequelize.where(sequelize.fn('strpos', sequelize.fn('lower', sequelize.col('Post.text')), q.toLowerCase()), { [Op.gt]: 0 })] },
    include: includes.map(item => item.as === 'user' ? { ...item, required: true, where: { status: 'active' } } : item),
    distinct: true, order: [['createdAt', 'DESC'], ['id', 'DESC']], limit, offset: (page - 1) * limit,
});
