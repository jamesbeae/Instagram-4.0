// CommentService (report 3.2.1.2): comments and replies on posts the user may view.
const commentDAO = require('../dao/commentDAO');
const postDAO = require('../dao/postDAO');
const s = require('./socialService');
const behavior = require('./behaviorService');
const notifications = require('./notificationService');

const validText = content => typeof content === 'string' && content.trim() && content.length <= 2200;

exports.comment = async (userId, postId, content, parentCommentId, requestId, source) => {
    const post = await s.findInteractivePost(postId, userId);
    // Same author and request_id: the earlier submission was stored, return it instead of a copy.
    const retried = async () => {
        const stored = await commentDAO.findByRequest(userId, requestId);
        return stored && { status: 200, duplicate: true, comment: s.commentJSON(stored) };
    };
    if (requestId) {
        s.id(requestId);
        const stored = await retried();
        if (stored) return stored;
    }
    if (!validText(content))
        throw s.error(400, 'Comment must contain 1–2200 characters');
    let parent = null;
    if (parentCommentId) {
        parent = await commentDAO.findById(s.id(parentCommentId));
        if (!parent || parent.postId !== post.id) throw s.error(400, 'Reply target is not part of this post');
    }
    const receiverId = parent ? parent.userId : post.userId;
    let saved;
    try {
        saved = await postDAO.transaction(async transaction => {
            const created = await commentDAO.create({ userId, postId, parentCommentId: parent?.id || null, content: content.trim(), requestId }, transaction);
            await behavior.record(userId, parent ? 'COMMENT_REPLY' : 'COMMENT', postId, parent?.userId || null, transaction, requestId, source);
            const notification = await notifications.notify(userId, receiverId, parent ? 'COMMENT_REPLY' : 'COMMENT', postId, transaction, parent ? ' replied to your comment' : undefined);
            return { comment: await commentDAO.findWithAuthor(created.id, transaction), notification };
        });
    }
    catch (e) {
        // A concurrent retry stored the same request first: its transaction won, return that comment.
        const stored = requestId && e.name === 'SequelizeUniqueConstraintError' && await retried();
        if (stored) return stored;
        throw e;
    }
    const { comment, notification } = saved;
    notifications.emit(receiverId, notification);
    return { status: 201, comment: s.commentJSON(comment) };
};
exports.createComment = (postId, userId, content, parentCommentId, requestId, source) => exports.comment(userId, postId, content, parentCommentId, requestId, source);

exports.getComments = async (postId, currentUserId) => {
    await s.findPost(postId, currentUserId);
    return { status: 200, comments: (await commentDAO.listForPost(postId)).map(s.commentJSON) };
};
exports.updateComment = async (userId, commentId, content) => {
    const comment = await commentDAO.findById(s.id(commentId));
    if (!comment) throw s.error(404, 'Comment not found');
    await s.findPost(comment.postId, userId);
    if (comment.userId !== userId) throw s.error(403, 'Only the comment author can edit this comment');
    if (!validText(content))
        throw s.error(400, 'Comment must contain 1–2200 characters');
    await comment.update({ content: content.trim() });
    return { status: 200, comment: s.commentJSON(await commentDAO.findWithDetails(comment.id)) };
};
exports.deleteComment = async (userId, commentId) => {
    const comment = await commentDAO.findById(s.id(commentId));
    if (!comment) throw s.error(404, 'Comment not found');
    const post = await s.findPost(comment.postId, userId);
    if (comment.userId !== userId && post.userId !== userId) throw s.error(403, 'Only the comment author or post author can delete this comment');
    // Reply rows reference their parent with ON DELETE CASCADE.
    await postDAO.transaction(transaction => comment.destroy({ transaction }));
    return { status: 200, commentId: comment.id };
};
