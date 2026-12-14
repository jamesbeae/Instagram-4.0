// MessageController (report 3.2.1.2): inbox, recipient check, history and read receipts.
// Sending happens over Socket.IO (SocketServer) and uses the same MessageService.
const Joi = require('joi');
const { handle } = require('./respond');
const messageService = require('../services/messageService');
const s = require('../services/socialService');

const historySchema = Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(50),
    before: Joi.string().uuid(),
});

exports.getInbox = handle(req => messageService.messageInbox(req.currentUser.id));
exports.getRecipient = handle(async req => {
    const peer = await messageService.findMessageRecipient(req.currentUser.id, s.id(req.query.receiver_id));
    if (!peer) throw s.error(404, 'Recipient not found');
    return { user: s.safeUser(peer) };
});
exports.markRead = handle(async req => {
    await messageService.markMessagesRead(req.currentUser.id, req.body?.messageId);
    return { ok: true };
});
exports.getMessages = handle(async req => {
    if (req.query.sender_id && req.query.sender_id !== req.currentUser.id)
        throw s.error(403, 'You may only read your own conversations');
    const query = s.parse(historySchema, { page: req.query.page, limit: req.query.limit, before: req.query.before });
    return messageService.getMessages(req.currentUser.id, req.query.receiver_id, query);
});
