// MessageDAO (report 3.2.3.5): messages of a conversation.
const { Op, QueryTypes } = require('sequelize');
const { sequelize, Message, Conversation, ConversationMember } = require('../../database/models');

exports.findById = (id, transaction) => Message.findByPk(id, { transaction });
exports.create = (values, transaction) => Message.create(values, { transaction });
// The client message id doubles as the request_id of the send (3.5.2.17).
exports.createWithClientId = (id, values, transaction) => Message.findOrCreate({ where: { id }, defaults: { ...values, requestId: id }, transaction });
// A message the reader received: the reader is a member of its conversation and not the sender.
exports.findReceived = (id, readerId) => Message.findOne({
    where: { id, senderId: { [Op.ne]: readerId } },
    include: [{ model: Conversation, as: 'conversation', required: true, attributes: ['id'],
        include: [{ model: ConversationMember, as: 'members', required: true, where: { userId: readerId }, attributes: [] }] }],
});
exports.markReadUpTo = (conversationId, readerId, createdAt) => Message.update({ readAt: new Date(), deliveryStatus: 'seen' }, {
    where: { conversationId, senderId: { [Op.ne]: readerId }, readAt: null, createdAt: { [Op.lte]: createdAt } },
});
exports.history = (conversationId, { page = 1, limit = 50, before = null }) => sequelize.query(`
    SELECT * FROM messages
    WHERE conversation_id = $conversationId
      AND ($before::uuid IS NULL OR (sent_at, message_id) < (
          SELECT sent_at, message_id FROM messages WHERE message_id = $before AND conversation_id = $conversationId
      ))
    ORDER BY sent_at DESC, message_id DESC
    LIMIT $limit OFFSET $offset
`, {
    bind: { conversationId, before, limit, offset: before ? 0 : (page - 1) * limit },
    model: Message, mapToModel: true, type: QueryTypes.SELECT,
});
