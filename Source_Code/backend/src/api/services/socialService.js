// Shared building blocks for the services: errors, id validation, response mapping, the post access
// check and the realtime gateway. Business logic lives in the services named in report 3.2.1.2.
const Joi = require('joi');
const postDAO = require('../dao/postDAO');

let realtime;
exports.setRealtime = io => { realtime = io; };
exports.realtime = () => realtime;
exports.disconnectUser = userId => realtime?.in("user:" + userId).disconnectSockets(true);
exports.emitTo = (rooms, event, data) => realtime?.to(rooms).emit(event, data);

const error = exports.error = (status, message) => Object.assign(new Error(message), { status });
exports.id = value => {
    if (Joi.string().uuid().required().validate(value).error)
        throw error(400, 'Invalid UUID');
    return value;
};
exports.parse = (schema, data) => {
    const { value, error: invalid } = schema.validate(data);
    if (invalid) throw error(400, invalid.message);
    return value;
};
const safeUser = exports.safeUser = user => {
    const u = user.get ? user.get({ plain: true }) : user;
    return { id: u.id, _id: u.id, username: u.username, fullName: u.fullName, bio: u.bio, avatar: u.avatar };
};
const commentJSON = exports.commentJSON = c => {
    const data = c.get ? c.get({ plain: true }) : c;
    return { ...data, _id: data.id, userId: data.user ? safeUser(data.user) : data.userId, parentCommentId: data.parentCommentId || null };
};
exports.includes = postDAO.includes;
// 3.5.2.11: attachments in display order, exposed with the existing photoVideo shape.
const photoVideo = exports.photoVideo = attachments => [...(attachments || [])]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(a => ({ _id: a.id, url: a.url, type: a.mediaType }));
// content_likes has no id column; the pair (content, user) identifies a like.
const likeJSON = exports.likeJSON = like => {
    const data = like.get ? like.get({ plain: true }) : like;
    return { ...data, _id: data.postId + ':' + data.userId };
};
exports.postJSON = (post, currentUserId) => {
    const p = post.get ? post.get({ plain: true }) : post;
    const { saves, attachments, group, ...data } = p;
    // Only the author sees which of their relation lists a group post goes to.
    const groupName = data.visibility === 'group' && currentUserId && currentUserId === p.userId ? group?.name : undefined;
    return { ...data, ...(groupName ? { groupName } : {}), _id: p.id, caption: p.content, userId: p.user ? safeUser(p.user) : p.userId,
        photoVideo: photoVideo(attachments),
        likes: (p.likes || []).map(likeJSON), comments: (p.comments || []).map(commentJSON), isSaved: !!currentUserId && (saves || []).some(s => s.userId === currentUserId) };
};
// A post the current user may view (BR-04), with its details loaded.
exports.findPost = async (postId, currentUserId) => {
    const post = await postDAO.findWithDetails(exports.id(postId));
    if (!post)
        throw error(404, 'Post not found');
    await require('./accessService').assertView(post, currentUserId);
    return post;
};
// Likes, saves and comments apply to posts and reels only (report 3.5.3, Table 2.16).
exports.findInteractivePost = async (postId, currentUserId) => {
    const post = await exports.findPost(postId, currentUserId);
    if (post.kind === 'STORY')
        throw error(400, 'Stories cannot be liked, saved or commented on');
    return post;
};

// Compatibility for callers written before the services were split out.
const moved = {
    record: ['behaviorService', 'record'], notify: ['notificationService', 'notify'], emitNotification: ['notificationService', 'emit'],
    notifyMessage: ['notificationService', 'notifyMessage'], notifications: ['notificationService', 'getAllNotifications'],
    setNotificationRead: ['notificationService', 'setRead'], markAllNotificationsRead: ['notificationService', 'markAllRead'],
    dismissNotification: ['notificationService', 'dismiss'], like: ['likeService', 'createLikePost'], unlike: ['likeService', 'deleteLikePost'],
    comment: ['commentService', 'comment'],
    comments: ['commentService', 'getComments'], updateComment: ['commentService', 'updateComment'], deleteComment: ['commentService', 'deleteComment'],
    save: ['saveService', 'save'], canMessage: ['messageService', 'canMessage'], findMessageRecipient: ['messageService', 'findMessageRecipient'],
    findConversationId: ['messageService', 'findConversationId'], messageInbox: ['messageService', 'messageInbox'],
    markMessagesRead: ['messageService', 'markMessagesRead'], createMessage: ['messageService', 'createMessage'],
    messageJSON: ['messageService', 'messageJSON'], getMessages: ['messageService', 'getMessages'], suggestedUsers: ['suggestionService', 'suggestedUsers'],
};
for (const [name, [service, member]] of Object.entries(moved))
    Object.defineProperty(exports, name, { enumerable: true, get: () => require('./' + service)[member] });
