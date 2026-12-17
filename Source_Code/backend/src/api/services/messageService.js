// MessageService (report 3.2.1.2 / 3.3.4): direct messages between accounts that follow each other.
const Joi = require('joi');
const userDAO = require('../dao/userDAO');
const followDAO = require('../dao/followDAO');
const conversationDAO = require('../dao/conversationDAO');
const messageDAO = require('../dao/messageDAO');
const postDAO = require('../dao/postDAO');
const s = require('./socialService');
const notifications = require('./notificationService');

exports.canMessage = async (userId, peerId, transaction) => {
    if (!peerId || userId === peerId) return false;
    const [outgoing, incoming] = await Promise.all([
        followDAO.find(userId, peerId, transaction),
        followDAO.find(peerId, userId, transaction),
    ]);
    return Boolean(outgoing && incoming);
};
// The recipient must be an active account that follows the sender back (UC-18).
exports.findMessageRecipient = async (userId, peerId, transaction) => {
    if (Joi.string().uuid().required().validate(peerId).error || userId === peerId.toLowerCase()) return null;
    const peer = await userDAO.findActivePublic(peerId, transaction);
    if (!peer || !await exports.canMessage(userId, peerId, transaction)) return null;
    return peer;
};
exports.findConversationId = (userId, peerId, transaction) => conversationDAO.findIdByMembers(userId, peerId, transaction);

exports.messageInbox = async userId => {
    const [conversations, mutuals] = await Promise.all([conversationDAO.inboxOf(userId), followDAO.mutualsOf(userId)]);
    // Conversations first, newest on top, then mutual followers with no conversation yet, who can be messaged right away.
    const talkedTo = new Set(conversations.map(peer => peer.id));
    const peers = [...conversations, ...mutuals.filter(peer => !talkedTo.has(peer.id))
        .map(peer => ({ ...peer, canMessage: true, unreadCount: 0, lastMessageContents: null }))];
    const toInboxUser = peer => ({
        ...s.safeUser(peer),
        canMessage: peer.canMessage,
        lastMessage: peer.lastMessageContents == null ? null : {
            contents: peer.lastMessageContents, senderId: peer.lastMessageSenderId, createdAt: peer.lastMessageCreatedAt,
        },
    });
    return {
        contacts: peers.map(toInboxUser),
        unread: peers.filter(peer => peer.unreadCount > 0).map(peer => peer.id),
        unreadCount: peers.reduce((total, peer) => total + peer.unreadCount, 0),
    };
};
exports.markMessagesRead = async (readerId, messageId) => {
    const message = await messageDAO.findReceived(s.id(messageId), readerId);
    if (!message) throw s.error(404, 'Message not found');
    const [updated] = await messageDAO.markReadUpTo(message.conversationId, readerId, message.createdAt);
    if (updated) s.emitTo('user:' + readerId, 'messageInboxChanged');
};
exports.createMessage = async (senderId, receiverId, contents, messageId) => {
    s.id(receiverId);
    receiverId = receiverId.toLowerCase();
    if (senderId === receiverId) throw s.error(400, 'You cannot message yourself');
    if (messageId !== undefined)
        messageId = s.id(messageId);
    if (typeof contents !== 'string' || !contents.trim() || contents.length > 4000)
        throw s.error(400, 'Message must contain 1–4000 characters');
    const text = contents.trim();
    const { message, created, notification } = await postDAO.transaction(async transaction => {
        if (!await exports.findMessageRecipient(senderId, receiverId, transaction))
            throw s.error(404, 'Recipient not found');
        if (messageId) {
            const existing = await messageDAO.findById(messageId, transaction);
            if (existing) return { message: existing, created: false };
        }
        await conversationDAO.lockPair(senderId, receiverId, transaction);
        // UC-18 2.1.2: the conversation, its two members and the first message are saved together.
        const conversationId = await conversationDAO.findIdByMembers(senderId, receiverId, transaction)
            || await conversationDAO.createWithMembers([senderId, receiverId], transaction);
        const values = { conversationId, senderId, contents: text };
        const [message, created] = messageId
            ? await messageDAO.createWithClientId(messageId, values, transaction)
            : [await messageDAO.create(values, transaction), true];
        // UC-18 step 4 / 3.3.4: the recipient gets a notification in the same transaction as the message.
        const notification = created ? await notifications.notifyMessage(senderId, receiverId, conversationId, text, transaction) : null;
        return { message, created, notification };
    });
    if (message.senderId !== senderId || message.contents !== text
        || message.conversationId !== await conversationDAO.findIdByMembers(senderId, receiverId))
        throw s.error(409, 'Message ID already used');
    const data = exports.messageJSON(message, receiverId);
    if (created) {
        s.emitTo('user:' + receiverId, 'receiveMessage', data);
        s.emitTo(['user:' + senderId, 'user:' + receiverId], 'messageInboxChanged');
        notifications.emit(receiverId, notification);
    }
    return data;
};
// receiverId is the other member of the conversation; the API keeps exposing it as receiver_id.
exports.messageJSON = (message, receiverId) => {
    const m = message.get ? message.get({ plain: true }) : message;
    return { ...m, _id: m.id, sender_id: m.senderId, receiverId, receiver_id: receiverId };
};
exports.getMessages = async (userId, peerId, query = {}) => {
    s.id(peerId);
    peerId = peerId.toLowerCase();
    if (!await userDAO.findById(peerId))
        throw s.error(404, 'Recipient not found');
    // Members keep read access to their existing history after an unfollow; sending still requires mutual follows.
    const conversationId = await conversationDAO.findIdByMembers(userId, peerId);
    if (!conversationId) return [];
    const messages = await messageDAO.history(conversationId, query);
    return messages.reverse().map(message => exports.messageJSON(message, message.senderId === userId ? peerId : userId));
};
