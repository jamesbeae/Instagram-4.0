// AdminAuditDAO (report 3.2.3.6): append-only log of administrator actions.
const { AdminAction, User } = require('../../database/models');

exports.save = (adminAction, transaction) => AdminAction.create(adminAction, { transaction });
exports.latest = (limit = 100) => AdminAction.findAll({
    include: [{ model: User, as: 'admin', attributes: ['id', 'username'] }, { model: User, as: 'targetUser', attributes: ['id', 'username'] }],
    order: [['createdAt', 'DESC']], limit,
});
