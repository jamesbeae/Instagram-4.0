// NotificationDAO (report 3.2.3.5): notifications of an account.
const { Op } = require('sequelize');
const { Notification, User } = require('../../database/models');

exports.create = (values, transaction) => Notification.create(values, { transaction });
exports.findByReceiver = (receiverId, limit = 100) => Notification.findAll({
    where: { receiverId }, include: [{ model: User, as: 'sender', attributes: ['id', 'username', 'fullName', 'avatar'] }],
    order: [['createdAt', 'DESC']], limit,
});
exports.lockById = (receiverId, id, transaction) => Notification.findOne({ where: { id, receiverId }, transaction, lock: transaction.LOCK.UPDATE });
exports.findSlotById = (receiverId, id, transaction) => Notification.findOne({ where: { id, receiverId }, attributes: ['id', 'deduplicationKey'], transaction });
exports.lockUnreadSlot = require('../helpers/notificationLock').lockUnreadSlot;
exports.markOthersReadByKey = (receiverId, deduplicationKey, exceptId, transaction) => Notification.update({ readAt: new Date() }, {
    where: { receiverId, deduplicationKey, readAt: null, id: { [Op.ne]: exceptId } }, transaction,
});
exports.markAllRead = receiverId => Notification.update({ readAt: new Date() }, { where: { receiverId, readAt: null } });
exports.remove = (receiverId, id) => Notification.destroy({ where: { id, receiverId } });
exports.removeUnreadByKey = (receiverId, deduplicationKey, transaction) => Notification.destroy({ where: { receiverId, deduplicationKey, readAt: null }, transaction });
