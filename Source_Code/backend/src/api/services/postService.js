const { Op } = require('sequelize');
const { Post, Follow, MediaAttachment, sequelize } = require('../../database/models');
const social = require('./socialService');
const { prepareMedia, removeMedia, attachmentRows, storedMedia } = require('./mediaService');
const { CONTENT_STATUS } = require('../helpers/statusHelper');
exports.createPost = async ({ content, mediaUrl, photoVideoList, userId, kind = "POST", visibility = "public", groupId, requestId }) => {
    // A retried submission (same author and request_id) returns the post that was already stored.
    if (requestId) {
        const existing = await Post.findOne({ where: { userId, requestId }, attributes: ['id'] });
        if (existing) return { status: 200, duplicate: true, post: social.postJSON(await social.findPost(existing.id, userId), userId) };
    }
    if (visibility === 'group') {
        const { Group } = require('../../database/models');
        const group = await Group.findByPk(social.id(groupId));
        if (!group || group.ownerId !== userId)
            throw social.error(403, 'You may only share to your own relation lists');
    }
    // A text-only post (UC-08) has no media; the database trigger still requires text or media.
    const items = photoVideoList || (mediaUrl ? [{ url: mediaUrl, type: /\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl) ? 'VIDEO' : 'PHOTO' }] : []);
    if (!items.length && (kind !== 'POST' || !content?.trim()))
        throw social.error(400, 'Write a caption or add a photo or video');
    const media = items.length ? await prepareMedia(items) : [];
    try {
        // The post and its media_attachments rows are stored together (3.5.2.11).
        const post = await sequelize.transaction(async transaction => {
            const created = await Post.create({ content: content ?? '', userId, kind, visibility, groupId: visibility === 'group' ? groupId : null, expiresAt: kind === 'STORY' ? new Date(Date.now() + 24 * 3600000) : null, requestId }, { transaction });
            if (media.length) await MediaAttachment.bulkCreate(attachmentRows(created.id, media), { transaction });
            return created;
        });
        return { status: 201, post: social.postJSON(await social.findPost(post.id, userId), userId) };
    }
    catch (e) {
        await removeMedia(media);
        if (e.name === 'SequelizeUniqueConstraintError' && requestId) {
            const existing = await Post.findOne({ where: { userId, requestId }, attributes: ['id'] });
            if (existing) return { status: 200, duplicate: true, post: social.postJSON(await social.findPost(existing.id, userId), userId) };
        }
        throw e;
    }
};
exports.getFeed = async ({ page, limit, currentUserId }) => {
    const { count, rows } = await Post.findAndCountAll({ where: { ...require("./accessService").visibleWhere(currentUserId), kind: "POST" }, include: social.includes, distinct: true, order: [['createdAt', 'DESC'], ['id', 'DESC']], limit, offset: (page - 1) * limit });
    return { status: 200, postsList: rows.map(p => social.postJSON(p, currentUserId)), pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) } };
};
exports.getFollowingFeed = async ({ page, limit, currentUserId }) => {
    const follows = await Follow.findAll({ where: { followerId: currentUserId }, attributes: ['followingId'] });
    const followingIds = follows.map(follow => follow.followingId);
    if (!followingIds.length) {
        return { status: 200, postsList: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    const { count, rows } = await Post.findAndCountAll({
        where: {
            ...require('./accessService').visibleWhere(currentUserId),
            kind: 'POST',
            userId: { [Op.in]: followingIds },
        },
        include: social.includes,
        distinct: true,
        order: [['createdAt', 'DESC'], ['id', 'DESC']],
        limit,
        offset: (page - 1) * limit,
    });
    return { status: 200, postsList: rows.map(post => social.postJSON(post, currentUserId)), pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) } };
};
exports.getPostDetail = async (postId, currentUserId) => ({ status: 200, post: social.postJSON(await social.findPost(postId, currentUserId), currentUserId) });
exports.deletePost = async ({ postId, userId }) => {
    const post = await Post.findByPk(social.id(postId));
    if (!post || post.status === CONTENT_STATUS.DELETED)
        throw social.error(404, "Post not found");
    if (post.userId !== userId)
        throw social.error(403, 'You can only delete your own posts');
    // 3.5.2.8: deletion is a status change. The row, its media and the likes, comments, reports and
    // behaviour events that reference it stay for history and moderation, but nobody can view it.
    await post.update({ status: CONTENT_STATUS.DELETED });
    return { status: 200, message: 'Post deleted' };
};

exports.updatePost = async ({ postId, userId, content, mediaUrl, visibility, groupId }) => {
    const oldMedia = await sequelize.transaction(async transaction => {
        const post = await Post.findByPk(social.id(postId), { transaction, lock: transaction.LOCK.UPDATE });
        if (!post) throw social.error(404, 'Post not found');
        if (post.userId !== userId) throw social.error(403, 'You may only edit your own posts');
        await require('./accessService').assertView(post, userId);
        const update = content === undefined ? {} : { content };
        if (visibility !== undefined) {
            update.visibility = visibility;
            if (visibility === 'group') {
                const { Group } = require('../../database/models');
                const selectedGroupId = social.id(groupId || post.groupId);
                const group = await Group.findByPk(selectedGroupId, { transaction });
                if (!group || group.ownerId !== userId) throw social.error(403, 'You may only share to your own relation lists');
                update.groupId = selectedGroupId;
            } else {
                update.groupId = null;
            }
        } else if (groupId !== undefined) {
            throw social.error(400, 'Choose group visibility before selecting a relation list');
        }
        await post.update(update, { transaction });
        const current = await MediaAttachment.findAll({ where: { postId: post.id }, order: [['sortOrder', 'ASC']], transaction });
        if (mediaUrl === undefined || (current.length === 1 && current[0].url === mediaUrl)) return [];
        // Replacing the media swaps the attachment rows; the old files are removed after commit.
        const media = await prepareMedia([{ url: mediaUrl, type: /\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl) ? 'VIDEO' : 'PHOTO' }]);
        await MediaAttachment.destroy({ where: { postId: post.id }, transaction });
        await MediaAttachment.bulkCreate(attachmentRows(post.id, media), { transaction });
        return storedMedia(current);
    });
    await removeMedia(oldMedia);
    return { status: 200, post: social.postJSON(await social.findPost(postId, userId), userId) };
};
