// LikeService (report 3.2.1.2): like and unlike posts and reels; each change is a behaviour event.
// Report 3.5.2.6: a like references content only, so comments cannot be liked.
const likeDAO = require('../dao/likeDAO');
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
    return { status: created ? 201 : 200, like: s.likeJSON(like) };
};
exports.deleteLikePost = async (userId, postId, source) => {
    await s.findPost(postId, userId);
    await postDAO.transaction(async transaction => {
        if (await likeDAO.unlikePost(userId, postId, transaction))
            await behavior.record(userId, 'UNLIKE', postId, null, transaction, undefined, source);
    });
    return { status: 200, message: 'Like removed' };
};
