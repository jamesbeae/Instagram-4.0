// NotificationService (report 3.2.1.2): creates, lists and updates notifications and pushes them in realtime.
const notificationDAO = require('../dao/notificationDAO');
const userDAO = require('../dao/userDAO');
const s = require('./socialService');

const ACTIONS = { LIKE: ' liked your post', COMMENT: ' commented on your post', FOLLOW: ' started following you' };
const toJSON = (notification, sender) => ({ ...notification.get({ plain: true }), _id: notification.id, sender: sender ? s.safeUser(sender) : null });

exports.notify = async (senderId, receiverId, type, postId, transaction, actionText) => {
    if (senderId === receiverId)
        return null;
    const sender = await userDAO.findById(senderId, { transaction });
    const content = sender.username + (actionText || ACTIONS[type] || ' interacted with you');
    return toJSON(await notificationDAO.create({ senderId, receiverId, type, postId, content }, transaction), sender);
};
// System notices (report results, moderation) shown without a sender profile unless one is given.
exports.notifySystem = async (values, transaction, sender = null) => toJSON(await notificationDAO.create(values, transaction), sender);

// One unread MESSAGE notification per conversation (deduplication_key, 3.5.2.16): a newer message
// replaces the unread notice so the list shows the latest message instead of one row per message.
exports.notifyMessage = async (senderId, receiverId, conversationId, text, transaction) => {
    const sender = await userDAO.findById(senderId, { transaction });
    const deduplicationKey = 'message:' + conversationId;
    await notificationDAO.lockUnreadSlot(receiverId, deduplicationKey, transaction);
    await notificationDAO.removeUnreadByKey(receiverId, deduplicationKey, transaction);
    const excerpt = text.length > 80 ? text.slice(0, 79) + '…' : text;
    const notification = await notificationDAO.create({
        senderId, receiverId, conversationId, deduplicationKey, type: 'MESSAGE',
        content: `${sender.username} sent you a message: ${excerpt}`,
    }, transaction);
    return toJSON(notification, sender);
};

exports.emit = (receiverId, data) => {
    if (!data)
        return;
    try {
        s.emitTo('user:' + receiverId, 'receiveNotification', data);
    }
    catch (error) {
        console.error('Realtime notification delivery failed', error);
    }
};

exports.getAllNotifications = async receiverId => ({
    status: 200,
    notifications: (await notificationDAO.findByReceiver(receiverId)).map(n => toJSON(n, n.sender)),
});
const inboxChanged = receiverId => s.emitTo('user:' + receiverId, 'notificationInboxChanged');
exports.setRead = async (receiverId, notificationId, read) => {
    await require('../dao/postDAO').transaction(async transaction => {
        const target = await notificationDAO.findSlotById(receiverId, s.id(notificationId), transaction);
        if (!target) throw s.error(404, 'Notification not found');
        await notificationDAO.lockUnreadSlot(receiverId, target.deduplicationKey, transaction);
        const notification = await notificationDAO.lockById(receiverId, s.id(notificationId), transaction);
        if (!notification) throw s.error(404, 'Notification not found');
        // At most one unread notice per deduplication key (3.5.2.16): marking this one unread
        // marks the other unread notice of the same conversation as read.
        if (!read && notification.read && notification.deduplicationKey)
            await notificationDAO.markOthersReadByKey(receiverId, notification.deduplicationKey, notification.id, transaction);
        // 3.5.2.16: read_at holds the time it was read and stays NULL while unread.
        await notification.update({ readAt: read ? notification.readAt || new Date() : null }, { transaction });
    });
    inboxChanged(receiverId);
    return { status: 200, read };
};
exports.markAllRead = async receiverId => {
    const [updated] = await notificationDAO.markAllRead(receiverId);
    if (updated) inboxChanged(receiverId);
    return { status: 200, updated };
};
exports.dismiss = async (receiverId, notificationId) => {
    if (await notificationDAO.remove(receiverId, s.id(notificationId))) inboxChanged(receiverId);
    return { status: 200 };
};
