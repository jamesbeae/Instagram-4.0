// ConversationDAO (report 3.2.3.5): direct conversations and their two members.
const { QueryTypes } = require('sequelize');
const { sequelize, Conversation, ConversationMember } = require('../../database/models');

// The direct conversation of two accounts, or null when they never exchanged a message.
exports.findIdByMembers = async (userId, peerId, transaction) => {
    const [row] = await sequelize.query(`
        SELECT a.conversation_id AS id
          FROM conversation_members a
          JOIN conversation_members b ON b.conversation_id = a.conversation_id AND b.user_id = $peerId
         WHERE a.user_id = $userId
         LIMIT 1
    `, { bind: { userId, peerId }, type: QueryTypes.SELECT, transaction });
    return row?.id || null;
};
// Serialise the first message of a pair so two concurrent sends cannot open two conversations.
exports.lockPair = (userId, peerId, transaction) => {
    const [low, high] = [userId, peerId].sort();
    return sequelize.query('SELECT pg_advisory_xact_lock(hashtext($1))', { bind: ['conversation:' + low + ':' + high], transaction });
};
exports.createWithMembers = async (memberIds, transaction) => {
    const conversation = await Conversation.create({}, { transaction });
    await ConversationMember.bulkCreate(memberIds.map(userId => ({ conversationId: conversation.id, userId })), { transaction });
    return conversation.id;
};
// One row per conversation of the user: the other member, unread count and last message.
exports.inboxOf = userId => sequelize.query(`
    SELECT u.user_id AS id, u.username, u.full_name AS "fullName", u.bio, u.avatar_url AS avatar,
        (EXISTS (SELECT 1 FROM follows f1 WHERE f1.follower_id=$userId AND f1.followed_user_id=u.user_id)
            AND EXISTS (SELECT 1 FROM follows f2 WHERE f2.follower_id=u.user_id AND f2.followed_user_id=$userId)
            AND u.status='active') AS "canMessage",
        (SELECT COUNT(*)::int FROM messages m
            WHERE m.conversation_id = mine.conversation_id AND m.sender_id = u.user_id AND m.read_at IS NULL
        ) AS "unreadCount",
        last_message.contents AS "lastMessageContents",
        last_message.sender_id AS "lastMessageSenderId",
        last_message.created_at AS "lastMessageCreatedAt"
    FROM conversation_members mine
    JOIN conversation_members other ON other.conversation_id = mine.conversation_id AND other.user_id <> mine.user_id
    JOIN users u ON u.user_id = other.user_id
    JOIN LATERAL (
        SELECT m.text AS contents, m.sender_id, m.sent_at AS created_at
        FROM messages m
        WHERE m.conversation_id = mine.conversation_id
        ORDER BY m.sent_at DESC, m.message_id DESC
        LIMIT 1
    ) last_message ON true
    WHERE mine.user_id = $userId
    ORDER BY last_message.created_at DESC, u.username
`, { bind: { userId }, type: QueryTypes.SELECT });
