// PasswordResetDAO: single-use password recovery tokens (stored as SHA-256 hashes).
const { Op } = require('sequelize');
const { PasswordReset } = require('../../database/models');

exports.create = values => PasswordReset.create(values);
exports.lockValid = (tokenHash, transaction) => PasswordReset.findOne({ where: { tokenHash, expiresAt: { [Op.gt]: new Date() } }, transaction, lock: transaction.LOCK.UPDATE });
exports.removeForUser = (userId, transaction) => PasswordReset.destroy({ where: { userId }, transaction });
