// FollowDAO (report 3.2.3.2): follow relations between accounts.
const { Follow } = require('../../database/models');

const lockOptions = transaction => (transaction ? { transaction, lock: transaction.LOCK.SHARE } : {});
exports.find = (followerId, followingId, transaction) => Follow.findOne({ where: { followerId, followingId }, ...lockOptions(transaction) });
exports.findForUpdate = (followerId, followingId, transaction) => Follow.findOne({ where: { followerId, followingId }, transaction, lock: transaction.LOCK.UPDATE });
exports.followersOf = userId => Follow.findAll({ where: { followingId: userId } });
exports.followingOf = userId => Follow.findAll({ where: { followerId: userId } });
exports.followingIds = async userId => (await Follow.findAll({ where: { followerId: userId }, attributes: ['followingId'] })).map(f => f.followingId);
exports.create = (followerId, followingId, transaction) => Follow.findOrCreate({ where: { followerId, followingId }, transaction });
exports.remove = (followerId, followingId, transaction) => Follow.destroy({ where: { followerId, followingId }, transaction });
exports.count = where => Follow.count({ where });
