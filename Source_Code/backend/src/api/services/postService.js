// PostService (report 3.2.1.2): create, read, edit and delete posts, stories and reels.
const postDAO = require('../dao/postDAO');
const s = require('./socialService');
const visibilityService = require('./visibilityService');
const { prepareMedia, removeMedia, attachmentRows, storedMedia } = require('./mediaService');
const { CONTENT_STATUS } = require('../helpers/statusHelper');

const mediaFromUrl = url => [{ url, type: /\.(mp4|webm|mov)(\?|$)/i.test(url) ? 'VIDEO' : 'PHOTO' }];
const postResult = async (status, postId, userId, extra = {}) => ({ status, ...extra, post: s.postJSON(await s.findPost(postId, userId), userId) });

exports.createPost = async ({ content, mediaUrl, photoVideoList, userId, kind = "POST", visibility = "public", groupId, requestId }) => {
    // A retried submission (same author and request_id) returns the post that was already stored.
    if (requestId) {
        const existing = await postDAO.findByRequest(userId, requestId);
        if (existing) return postResult(200, existing.id, userId, { duplicate: true });
    }
    const audience = await visibilityService.resolve(userId, visibility, groupId);
    // A text-only post (UC-08) has no media; the database trigger still requires text or media.
    const items = photoVideoList || (mediaUrl ? mediaFromUrl(mediaUrl) : []);
    if (!items.length && (kind !== 'POST' || !content?.trim()))
        throw s.error(400, 'Write a caption or add a photo or video');
    const media = items.length ? await prepareMedia(items) : [];
    try {
        // The post and its media_attachments rows are stored together (3.5.2.11).
        const post = await postDAO.transaction(async transaction => {
            const created = await postDAO.create({ content: content ?? '', userId, kind, ...audience, expiresAt: kind === 'STORY' ? new Date(Date.now() + 24 * 3600000) : null, requestId }, transaction);
            await postDAO.addAttachments(attachmentRows(created.id, media), transaction);
            return created;
        });
        return postResult(201, post.id, userId);
    }
    catch (e) {
        await removeMedia(media);
        if (e.name === 'SequelizeUniqueConstraintError' && requestId) {
            const existing = await postDAO.findByRequest(userId, requestId);
            if (existing) return postResult(200, existing.id, userId, { duplicate: true });
        }
        throw e;
    }
};
exports.getPostDetail = async (postId, currentUserId) => postResult(200, postId, currentUserId);
exports.deletePost = async ({ postId, userId }) => {
    const post = await postDAO.findById(s.id(postId));
    if (!post || post.status === CONTENT_STATUS.DELETED)
        throw s.error(404, "Post not found");
    if (post.userId !== userId)
        throw s.error(403, 'You can only delete your own posts');
    // 3.5.2.8: deletion is a status change. The row, its media and the likes, comments, reports and
    // behaviour events that reference it stay for history and moderation, but nobody can view it.
    await post.update({ status: CONTENT_STATUS.DELETED });
    return { status: 200, message: 'Post deleted' };
};
exports.updatePost = async ({ postId, userId, content, mediaUrl, visibility, groupId }) => {
    const oldMedia = await postDAO.transaction(async transaction => {
        const post = await postDAO.lockById(s.id(postId), transaction);
        if (!post) throw s.error(404, 'Post not found');
        if (post.userId !== userId) throw s.error(403, 'You may only edit your own posts');
        await require('./accessService').assertView(post, userId);
        const update = content === undefined ? {} : { content };
        if (visibility !== undefined)
            Object.assign(update, await visibilityService.resolve(userId, visibility, groupId || post.groupId, transaction));
        else if (groupId !== undefined)
            throw s.error(400, 'Choose group visibility before selecting a relation list');
        await post.update(update, { transaction });
        const current = await postDAO.attachments(post.id, transaction);
        if (mediaUrl === undefined || (current.length === 1 && current[0].url === mediaUrl)) return [];
        // Replacing the media swaps the attachment rows; the old files are removed after commit.
        const media = await prepareMedia(mediaFromUrl(mediaUrl));
        await postDAO.removeAttachments(post.id, transaction);
        await postDAO.addAttachments(attachmentRows(post.id, media), transaction);
        return storedMedia(current);
    });
    await removeMedia(oldMedia);
    return postResult(200, postId, userId);
};
