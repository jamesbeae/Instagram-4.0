const { Op, QueryTypes } = require('sequelize');
const { sequelize, User, Post, Like, Comment, Save, MediaAttachment, Message, Conversation, ConversationMember, Notification, Interaction, Follow } = require('../../database/models');
const Joi = require('joi');
let realtime;
exports.setRealtime = io => { realtime = io; };
exports.disconnectUser = userId => realtime?.in("user:" + userId).disconnectSockets(true);
const error = exports.error = (status, message) => Object.assign(new Error(message), { status });
const id = exports.id = value => { if (Joi.string().uuid().required().validate(value).error)
    throw error(400, 'Invalid UUID'); return value; };
const safeUser = exports.safeUser = user => {
    const u = user.get ? user.get({ plain: true }) : user;
    return { id: u.id, _id: u.id, username: u.username, fullName: u.fullName, bio: u.bio, avatar: u.avatar };
};
const commentJSON = exports.commentJSON = c => {
    const data = c.get ? c.get({ plain: true }) : c;
    return { ...data, _id: data.id, userId: data.user ? safeUser(data.user) : data.userId, parentCommentId: data.parentCommentId || null,
        likes: (data.likes || []).map(like => ({ _id: like.id, userId: like.userId })) };
};
const includes = exports.includes = [
    { model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar', 'bio'] },
    { model: Like, as: 'likes' },
    { model: Comment, as: 'comments', include: [{ model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar', 'bio'] }] },
    { model: Save, as: 'saves' },
    { model: MediaAttachment, as: 'attachments', attributes: ['id', 'url', 'mediaType', 'sortOrder'] }
];
// 3.5.2.11: attachments in display order, exposed with the existing photoVideo shape.
const photoVideo = attachments => [...(attachments || [])]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(a => ({ _id: a.id, url: a.url, type: a.mediaType }));
exports.photoVideo = photoVideo;
exports.postJSON = (post, currentUserId) => {
    const p = post.get ? post.get({ plain: true }) : post;
    const { saves, attachments, ...data } = p;
    return { ...data, _id: p.id, caption: p.content, userId: p.user ? safeUser(p.user) : p.userId,
        photoVideo: photoVideo(attachments),
        likes: (p.likes || []).map(l => ({ ...l, _id: l.id })), comments: (p.comments || []).map(commentJSON), isSaved: !!currentUserId && (saves || []).some(s => s.userId === currentUserId) };
};
const findPost = exports.findPost = async (postId, currentUserId) => {
    const post = await Post.findByPk(id(postId), { include: includes });
    if (!post)
        throw error(404, 'Post not found');
    await require('./accessService').assertView(post, currentUserId);
    return post;
};
// requestId is optional: server-generated events get a fresh request_id from the column default.
exports.record = async (userId, type, postId, targetUserId, transaction, requestId) => Interaction.create({ userId, type, postId, targetUserId, ...(requestId && { requestId }) }, { transaction });
exports.notify = async (senderId, receiverId, type, postId, transaction, actionText) => {
    if (senderId === receiverId)
        return null;
    const sender = await User.findByPk(senderId, { transaction });
    const content = sender.username + (actionText || ({ LIKE: ' liked your post', COMMENT: ' commented on your post', FOLLOW: ' started following you' }[type] || ' interacted with you'));
    const n = await Notification.create({ senderId, receiverId, type, postId, content }, { transaction });
    return { ...n.get({ plain: true }), _id: n.id, sender: safeUser(sender) };
};
exports.emitNotification = (receiverId, data) => {
    if (!data)
        return;
    try {
        realtime?.to('user:' + receiverId).emit('receiveNotification', data);
    }
    catch (error) {
        console.error('Realtime notification delivery failed', error);
    }
};
exports.setNotificationRead = async (receiverId, notificationId, read) => {
    await sequelize.transaction(async transaction => {
        const target = await Notification.findOne({ where: { id: id(notificationId), receiverId }, attributes: ['id', 'deduplicationKey'], transaction });
        if (!target) throw error(404, 'Notification not found');
        await require('../helpers/notificationLock').lockUnreadSlot(receiverId, target.deduplicationKey, transaction);
        const notification = await Notification.findOne({ where: { id: id(notificationId), receiverId }, transaction, lock: transaction.LOCK.UPDATE });
        if (!notification) throw error(404, 'Notification not found');
        // At most one unread notice per deduplication key (3.5.2.16): marking this one unread
        // marks the other unread notice of the same conversation as read.
        if (!read && notification.read && notification.deduplicationKey) {
            await Notification.update({ read: true }, {
                where: { receiverId, deduplicationKey: notification.deduplicationKey, read: false, id: { [Op.ne]: notification.id } }, transaction,
            });
        }
        await notification.update({ read }, { transaction });
    });
    realtime?.to('user:' + receiverId).emit('notificationInboxChanged');
    return { status: 200, read };
};
exports.markAllNotificationsRead = async (receiverId) => {
    const [updated] = await Notification.update({ read: true }, { where: { receiverId, read: false } });
    if (updated) realtime?.to('user:' + receiverId).emit('notificationInboxChanged');
    return { status: 200, updated };
};
exports.dismissNotification = async (receiverId, notificationId) => {
    const removed = await Notification.destroy({ where: { id: id(notificationId), receiverId } });
    if (removed) realtime?.to('user:' + receiverId).emit('notificationInboxChanged');
    return { status: 200 };
};
exports.like = async (userId, postId) => {
    const post = await findPost(postId, userId);
    const [like, created, notification] = await sequelize.transaction(async (transaction) => {
        const result = await Like.findOrCreate({ where: { userId, postId }, transaction });
        if (result[1])
            await exports.record(userId, 'LIKE', postId, null, transaction);
        const notification = result[1] ? await exports.notify(userId, post.userId, 'LIKE', postId, transaction) : null;
        return [...result, notification];
    });
    if (created)
        exports.emitNotification(post.userId, notification);
    return { status: created ? 201 : 200, like: { ...like.get({ plain: true }), _id: like.id } };
};
exports.unlike = async (userId, postId) => {
    await findPost(postId, userId);
    await sequelize.transaction(async transaction => {
        const removed = await Like.destroy({ where: { userId, postId }, transaction });
        if (removed) await exports.record(userId, 'UNLIKE', postId, null, transaction);
    });
    return { status: 200, message: 'Like removed' };
};
exports.comment = async (userId, postId, content, parentCommentId, requestId) => {
    const post = await findPost(postId, userId);
    // Same author and request_id: the earlier submission was stored, return it instead of a copy.
    const retried = async () => {
        const stored = await Comment.findOne({ where: { userId, requestId }, include: [{ model: User, as: 'user' }] });
        return stored && { status: 200, duplicate: true, comment: commentJSON(stored) };
    };
    if (requestId) {
        id(requestId);
        const stored = await retried();
        if (stored) return stored;
    }
    if (typeof content !== 'string' || !content.trim() || content.length > 2200)
        throw error(400, 'Comment must contain 1–2200 characters');
    let parent = null;
    if (parentCommentId) {
        parent = await Comment.findByPk(id(parentCommentId));
        if (!parent || parent.postId !== post.id) throw error(400, 'Reply target is not part of this post');
    }
    let saved;
    try {
        saved = await sequelize.transaction(async (transaction) => {
            const c = await Comment.create({ userId, postId, parentCommentId: parent?.id || null, content: content.trim(), requestId }, { transaction });
            await exports.record(userId, parent ? 'COMMENT_REPLY' : 'COMMENT', postId, parent?.userId || null, transaction, requestId);
            const receiverId = parent ? parent.userId : post.userId;
            const notification = await exports.notify(userId, receiverId, parent ? 'COMMENT_REPLY' : 'COMMENT', postId, transaction, parent ? ' replied to your comment' : undefined);
            const comment = await Comment.findByPk(c.id, { include: [{ model: User, as: 'user' }], transaction });
            return { comment, notification };
        });
    }
    catch (e) {
        // A concurrent retry stored the same request first: its transaction won, return that comment.
        const stored = requestId && e.name === 'SequelizeUniqueConstraintError' && await retried();
        if (stored) return stored;
        throw e;
    }
    const { comment: c, notification } = saved;
    exports.emitNotification(parent ? parent.userId : post.userId, notification);
    return { status: 201, comment: commentJSON(c) };
};
exports.comments = async (postId, currentUserId) => { await findPost(postId, currentUserId); return { status: 200, comments: (await Comment.findAll({ where: { postId }, include: [{ model: User, as: 'user' }, { model: Like, as: 'likes', attributes: ['id', 'userId'] }], order: [['createdAt', 'DESC']] })).map(commentJSON) }; };
exports.updateComment = async (userId, commentId, content) => {
    const comment = await Comment.findByPk(id(commentId));
    if (!comment) throw error(404, 'Comment not found');
    await findPost(comment.postId, userId);
    if (comment.userId !== userId) throw error(403, 'Only the comment author can edit this comment');
    if (typeof content !== 'string' || !content.trim() || content.length > 2200)
        throw error(400, 'Comment must contain 1–2200 characters');
    await comment.update({ content: content.trim() });
    const updated = await Comment.findByPk(comment.id, { include: [{ model: User, as: 'user' }, { model: Like, as: 'likes', attributes: ['id', 'userId'] }] });
    return { status: 200, comment: commentJSON(updated) };
};
exports.deleteComment = async (userId, commentId) => {
    const comment = await Comment.findByPk(id(commentId));
    if (!comment) throw error(404, 'Comment not found');
    const post = await findPost(comment.postId, userId);
    if (comment.userId !== userId && post.userId !== userId) throw error(403, 'Only the comment author or post author can delete this comment');
    await sequelize.transaction(async transaction => {
        // Reply rows reference their parent with ON DELETE CASCADE.
        await comment.destroy({ transaction });
    });
    return { status: 200, commentId: comment.id };
};
exports.likeComment = async (userId, commentId) => {
    const comment = await Comment.findByPk(id(commentId));
    if (!comment) throw error(404, 'Comment not found');
    const post = await findPost(comment.postId, userId);
    const { like, created, notification } = await sequelize.transaction(async transaction => {
        const [like, created] = await Like.findOrCreate({ where: { userId, commentId: comment.id }, defaults: { postId: null }, transaction });
        if (created) await exports.record(userId, 'COMMENT_LIKE', post.id, comment.userId, transaction);
        const notification = created ? await exports.notify(userId, comment.userId, 'COMMENT_LIKE', post.id, transaction, ' liked your comment') : null;
        return { like, created, notification };
    });
    if (created) exports.emitNotification(comment.userId, notification);
    return { status: created ? 201 : 200, like: { _id: like.id, userId, commentId: comment.id } };
};
exports.unlikeComment = async (userId, commentId) => {
    const comment = await Comment.findByPk(id(commentId));
    if (!comment) throw error(404, 'Comment not found');
    const post = await findPost(comment.postId, userId);
    await sequelize.transaction(async transaction => {
        const removed = await Like.destroy({ where: { userId, commentId: comment.id }, transaction });
        if (removed) await exports.record(userId, 'COMMENT_UNLIKE', post.id, comment.userId, transaction);
    });
    return { status: 200, message: 'Comment like removed' };
};
exports.save = async (userId, postId, saving) => {
    await findPost(postId, userId);
    if (saving)
        await sequelize.transaction(async (transaction) => {
            const [, created] = await Save.findOrCreate({ where: { userId, postId }, transaction });
            if (created)
                await exports.record(userId, 'SAVE', postId, null, transaction);
        });
    else
        await sequelize.transaction(async transaction => {
            const removed = await Save.destroy({ where: { userId, postId }, transaction });
            if (removed) await exports.record(userId, 'UNSAVE', postId, null, transaction);
        });
    return { status: 200, isSaved: saving };
};
const findMessageRecipient = exports.findMessageRecipient = async (userId, peerId, transaction) => {
    if (Joi.string().uuid().required().validate(peerId).error || userId === peerId.toLowerCase()) return null;
    const peer = await User.findOne({
        where: { id: peerId, status: 'HOAT_DONG' },
        attributes: ['id', 'username', 'fullName', 'bio', 'avatar'],
        ...(transaction && { transaction, lock: transaction.LOCK.SHARE }),
    });
    if (!peer) return null;
    if (!await exports.canMessage(userId, peerId, transaction)) return null;
    return peer;
};
exports.canMessage = async (userId, peerId, transaction) => {
    if (!peerId || userId === peerId) return false;
    const [outgoing, incoming] = await Promise.all([
        Follow.findOne({ where: { followerId: userId, followingId: peerId }, ...(transaction && { transaction, lock: transaction.LOCK.SHARE }) }),
        Follow.findOne({ where: { followerId: peerId, followingId: userId }, ...(transaction && { transaction, lock: transaction.LOCK.SHARE }) }),
    ]);
    return Boolean(outgoing && incoming);
};
// 3.5.2.3 / 3.5.2.12: the direct conversation of two accounts, or null when they never exchanged a message.
const findConversationId = exports.findConversationId = async (userId, peerId, transaction) => {
    const [row] = await sequelize.query(`
        SELECT a.conversation_id AS id
          FROM conversation_members a
          JOIN conversation_members b ON b.conversation_id = a.conversation_id AND b.user_id = $peerId
         WHERE a.user_id = $userId
         LIMIT 1
    `, { bind: { userId, peerId }, type: QueryTypes.SELECT, transaction });
    return row?.id || null;
};
exports.messageInbox = async userId => {
    const peers = await sequelize.query(`
        SELECT u.id, u.username, u.full_name AS "fullName", u.bio, u.avatar,
            (EXISTS (SELECT 1 FROM follows f1 WHERE f1.follower_id=$userId AND f1.following_id=u.id)
                AND EXISTS (SELECT 1 FROM follows f2 WHERE f2.follower_id=u.id AND f2.following_id=$userId)
                AND u.status='HOAT_DONG') AS "canMessage",
            (SELECT COUNT(*)::int FROM messages m
                WHERE m.conversation_id = mine.conversation_id AND m.sender_id = u.id AND m.read_at IS NULL
            ) AS "unreadCount",
            last_message.contents AS "lastMessageContents",
            last_message.sender_id AS "lastMessageSenderId",
            last_message.created_at AS "lastMessageCreatedAt"
        FROM conversation_members mine
        JOIN conversation_members other ON other.conversation_id = mine.conversation_id AND other.user_id <> mine.user_id
        JOIN users u ON u.id = other.user_id
        JOIN LATERAL (
            SELECT m.contents, m.sender_id, m.created_at
            FROM messages m
            WHERE m.conversation_id = mine.conversation_id
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 1
        ) last_message ON true
        WHERE mine.user_id = $userId
        ORDER BY last_message.created_at DESC, u.username
    `, { bind: { userId }, type: QueryTypes.SELECT });
    const toInboxUser = peer => ({
        ...safeUser(peer),
        canMessage: peer.canMessage,
        lastMessage: peer.lastMessageContents == null ? null : {
            contents: peer.lastMessageContents,
            senderId: peer.lastMessageSenderId,
            createdAt: peer.lastMessageCreatedAt,
        },
    });
    return {
        contacts: peers.map(toInboxUser),
        unread: peers.filter(peer => peer.unreadCount > 0).map(peer => peer.id),
        unreadCount: peers.reduce((total, peer) => total + peer.unreadCount, 0),
    };
};
exports.markMessagesRead = async (readerId, messageId) => {
    // The reader must be the other member of the message's conversation, not its sender.
    const message = await Message.findOne({
        where: { id: id(messageId), senderId: { [Op.ne]: readerId } },
        include: [{ model: Conversation, as: 'conversation', required: true, attributes: ['id'],
            include: [{ model: ConversationMember, as: 'members', required: true, where: { userId: readerId }, attributes: [] }] }],
    });
    if (!message) throw error(404, 'Message not found');
    const [updated] = await Message.update({ readAt: new Date(), deliveryStatus: 'DA_XEM' }, {
        where: { conversationId: message.conversationId, senderId: { [Op.ne]: readerId }, readAt: null, createdAt: { [Op.lte]: message.createdAt } },
    });
    if (updated) realtime?.to('user:' + readerId).emit('messageInboxChanged');
};
exports.createMessage = async (senderId, receiverId, contents, messageId) => {
    id(receiverId);
    receiverId = receiverId.toLowerCase();
    if (senderId === receiverId) throw error(400, 'You cannot message yourself');
    if (messageId !== undefined)
        messageId = id(messageId);
    if (typeof contents !== 'string' || !contents.trim() || contents.length > 4000)
        throw error(400, 'Message must contain 1–4000 characters');
    const text = contents.trim();
    const { message, created, notification } = await sequelize.transaction(async transaction => {
        if (!await findMessageRecipient(senderId, receiverId, transaction))
            throw error(404, 'Recipient not found');
        if (messageId) {
            const existing = await Message.findByPk(messageId, { transaction });
            if (existing)
                return { message: existing, created: false };
        }
        // Serialise the first message of a pair so two concurrent sends cannot open two conversations.
        const [low, high] = [senderId, receiverId].sort();
        await sequelize.query('SELECT pg_advisory_xact_lock(hashtext($1))', { bind: ['conversation:' + low + ':' + high], transaction });
        let conversationId = await findConversationId(senderId, receiverId, transaction);
        if (!conversationId) {
            // UC-18 2.1.2: the conversation, its two members and the first message are saved together.
            const conversation = await Conversation.create({}, { transaction });
            await ConversationMember.bulkCreate([
                { conversationId: conversation.id, userId: senderId },
                { conversationId: conversation.id, userId: receiverId },
            ], { transaction });
            conversationId = conversation.id;
        }
        const values = { conversationId, senderId, contents: text };
        const [message, created] = messageId
            ? await Message.findOrCreate({
                // The client message id doubles as the request_id of this send (3.5.2.17).
                where: { id: messageId }, defaults: { ...values, requestId: messageId }, transaction,
            })
            : [await Message.create(values, { transaction }), true];
        // UC-18 step 4 / 3.3.4: the recipient gets a notification in the same transaction as the message.
        const notification = created ? await exports.notifyMessage(senderId, receiverId, conversationId, text, transaction) : null;
        return { message, created, notification };
    });
    if (message.senderId !== senderId || message.contents !== text
        || message.conversationId !== await findConversationId(senderId, receiverId))
        throw error(409, 'Message ID already used');
    const data = exports.messageJSON(message, receiverId);
    if (created) {
        realtime?.to('user:' + receiverId).emit('receiveMessage', data);
        realtime?.to(['user:' + senderId, 'user:' + receiverId]).emit('messageInboxChanged');
        exports.emitNotification(receiverId, notification);
    }
    return data;
};
// One unread MESSAGE notification per conversation (deduplication_key, 3.5.2.16): a newer message
// replaces the unread notice so the list shows the latest message instead of one row per message.
exports.notifyMessage = async (senderId, receiverId, conversationId, text, transaction) => {
    const sender = await User.findByPk(senderId, { transaction });
    const deduplicationKey = 'message:' + conversationId;
    await require('../helpers/notificationLock').lockUnreadSlot(receiverId, deduplicationKey, transaction);
    await Notification.destroy({ where: { receiverId, deduplicationKey, read: false }, transaction });
    const excerpt = text.length > 80 ? text.slice(0, 79) + '…' : text;
    const n = await Notification.create({
        senderId, receiverId, conversationId, deduplicationKey, type: 'MESSAGE',
        content: `${sender.username} sent you a message: ${excerpt}`,
    }, { transaction });
    return { ...n.get({ plain: true }), _id: n.id, sender: safeUser(sender) };
};
// receiverId is the other member of the conversation; the API keeps exposing it as receiver_id.
exports.messageJSON = (message, receiverId) => {
    const m = message.get ? message.get({ plain: true }) : message;
    return { ...m, _id: m.id, sender_id: m.senderId, receiverId, receiver_id: receiverId };
};
exports.getMessages = async (userId, peerId, { page = 1, limit = 50, before = null } = {}) => {
    id(peerId);
    peerId = peerId.toLowerCase();
    if (!await User.findByPk(peerId))
        throw error(404, 'Recipient not found');
    // Members keep read access to their existing history after an unfollow; sending still requires mutual follows.
    const conversationId = await findConversationId(userId, peerId);
    if (!conversationId) return [];
    const messages = await sequelize.query(`
        SELECT * FROM messages
        WHERE conversation_id = $conversationId
          AND ($before::uuid IS NULL OR (created_at, id) < (
              SELECT created_at, id FROM messages WHERE id = $before AND conversation_id = $conversationId
          ))
        ORDER BY created_at DESC, id DESC
        LIMIT $limit OFFSET $offset
    `, {
        bind: { conversationId, before, limit, offset: before ? 0 : (page - 1) * limit },
        model: Message, mapToModel: true, type: QueryTypes.SELECT,
    });
    return messages.reverse().map(message => exports.messageJSON(message, message.senderId === userId ? peerId : userId));
};
exports.notifications = async (receiverId) => ({ status: 200, notifications: (await Notification.findAll({ where: { receiverId }, include: [{ model: User, as: 'sender', attributes: ['id', 'username', 'fullName', 'avatar'] }], order: [['createdAt', 'DESC']], limit: 100 })).map(n => ({ ...n.get({ plain: true }), _id: n.id, sender: n.sender ? safeUser(n.sender) : null })) });
// FR-16 / UC-22: suggest active accounts the user does not follow yet, ranked by shared interest:
// posts both accounts liked, the candidate's posts the user liked, accounts the user follows that
// follow the candidate, and whether the candidate already follows the user. Without any signal the
// newest accounts come first.
const SUGGESTION_LIMIT = 50;
exports.suggestedUsers = async (userId) => {
    const users = await sequelize.query(`
        SELECT u.id, u.username, u.full_name AS "fullName", u.bio, u.avatar,
            2 * (SELECT count(*) FROM likes mine JOIN likes theirs ON theirs.post_id = mine.post_id
                  WHERE mine.user_id = $userId AND theirs.user_id = u.id AND mine.post_id IS NOT NULL)
          + 3 * (SELECT count(*) FROM likes l JOIN posts p ON p.id = l.post_id
                  WHERE l.user_id = $userId AND p.user_id = u.id AND p.status = 'HOAT_DONG')
          +     (SELECT count(*) FROM follows mine JOIN follows theirs ON theirs.follower_id = mine.following_id
                  WHERE mine.follower_id = $userId AND theirs.following_id = u.id)
          + 2 * (EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = u.id AND f.following_id = $userId))::int
            AS score
          FROM users u
         WHERE u.id <> $userId AND u.status = 'HOAT_DONG'
           AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $userId AND f.following_id = u.id)
         ORDER BY score DESC, u.created_at DESC, u.id
         LIMIT $limit
    `, { bind: { userId, limit: SUGGESTION_LIMIT }, type: QueryTypes.SELECT });
    return { status: 200, users: users.map(user => ({ ...safeUser(user), score: Number(user.score) })) };
};
