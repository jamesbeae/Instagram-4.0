// NotificationDAO (report 3.2.3.5): notifications of an account.
const { Notification, User } = require('../../database/models');

exports.create = (values, transaction) => Notification.create(values, { transaction });
exports.findByReceiver = (receiverId, limit = 100) => Notification.findAll({
    where: { receiverId }, include: [{ model: User, as: 'sender', attributes: ['id', 'username', 'fullName', 'avatar'] }],
    order: [['createdAt', 'DESC']], limit,
});
exports.setRead = (receiverId, id, read) => Notification.update({ read }, { where: { id, receiverId } });
exports.markAllRead = receiverId => Notification.update({ read: true }, { where: { receiverId, read: false } });
exports.remove = (receiverId, id) => Notification.destroy({ where: { id, receiverId } });
exports.removeUnreadByKey = (receiverId, deduplicationKey, transaction) => Notification.destroy({ where: { receiverId, deduplicationKey, read: false }, transaction });
