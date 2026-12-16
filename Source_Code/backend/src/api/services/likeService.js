// LikeService (report 3.2.1.2): like and unlike posts and comments; each change is a behaviour event.
const likeDAO = require('../dao/likeDAO');
const commentDAO = require('../dao/commentDAO');
const postDAO = require('../dao/postDAO');
const s = require('./socialService');
const behavior = require('./behaviorService');
const notifications = require('./notificationService');

exports.createLikePost = async (userId, postId, source) => {
    const post = await s.findInteractivePost(postId, userId);
    const { like, created, notification } = await postDAO.transaction(async transaction => {
        const [like, created] = await likeDAO.likePost(userId, postId, transaction);
        if (created) await behavior.record(userId, 'LIKE', postId, null, transaction, undefined, source);
        const notification = created ? await notifications.notify(userId, post.userId, 'LIKE', postId, transaction) : null;
        return { like, created, notification };
    });
    if (created) notifications.emit(post.userId, notification);
    return { status: created ? 201 : 200, like: { ...like.get({ plain: true }), _id: like.id } };
};
exports.deleteLikePost = async (userId, postId, source) => {
    await s.findPost(postId, userId);
    await postDAO.transaction(async transaction => {
        if (await likeDAO.unlikePost(userId, postId, transaction))
            await behavior.record(userId, 'UNLIKE', postId, null, transaction, undefined, source);
    });
    return { status: 200, message: 'Like removed' };
};
const findComment = async (userId, commentId) => {
    const comment = await commentDAO.findById(s.id(commentId));
    if (!comment) throw s.error(404, 'Comment not found');
    return { comment, post: await s.findPost(comment.postId, userId) };
};
exports.likeComment = async (userId, commentId) => {
    const { comment, post } = await findComment(userId, commentId);
    const { like, created, notification } = await postDAO.transaction(async transaction => {
        const [like, created] = await likeDAO.likeComment(userId, comment.id, transaction);
        if (created) await behavior.record(userId, 'COMMENT_LIKE', post.id, comment.userId, transaction);
        const notification = created ? await notifications.notify(userId, comment.userId, 'COMMENT_LIKE', post.id, transaction, ' liked your comment') : null;
        return { like, created, notification };
    });
    if (created) notifications.emit(comment.userId, notification);
    return { status: created ? 201 : 200, like: { _id: like.id, userId, commentId: comment.id } };
};
exports.unlikeComment = async (userId, commentId) => {
    const { comment, post } = await findComment(userId, commentId);
    await postDAO.transaction(async transaction => {
        if (await likeDAO.unlikeComment(userId, comment.id, transaction))
            await behavior.record(userId, 'COMMENT_UNLIKE', post.id, comment.userId, transaction);
    });
    return { status: 200, message: 'Comment like removed' };
};
