// FollowDAO (report 3.2.3.2): follow relations between accounts.
const { QueryTypes } = require('sequelize');
const { Follow, sequelize } = require('../../database/models');

const lockOptions = transaction => (transaction ? { transaction, lock: transaction.LOCK.SHARE } : {});
exports.find = (followerId, followingId, transaction) => Follow.findOne({ where: { followerId, followingId }, ...lockOptions(transaction) });
exports.findForUpdate = (followerId, followingId, transaction) => Follow.findOne({ where: { followerId, followingId }, transaction, lock: transaction.LOCK.UPDATE });
exports.followersOf = userId => Follow.findAll({ where: { followingId: userId } });
exports.followingOf = userId => Follow.findAll({ where: { followerId: userId } });
exports.followingIds = async userId => (await Follow.findAll({ where: { followerId: userId }, attributes: ['followingId'] })).map(f => f.followingId);
exports.create = (followerId, followingId, transaction) => Follow.findOrCreate({ where: { followerId, followingId }, transaction });
exports.remove = (followerId, followingId, transaction) => Follow.destroy({ where: { followerId, followingId }, transaction });
exports.count = where => Follow.count({ where });
// Active accounts that follow userId and that userId follows back: the people userId may message (UC-18).
exports.mutualsOf = userId => sequelize.query(`
    SELECT u.user_id AS id, u.username, u.full_name AS "fullName", u.bio, u.avatar_url AS avatar
    FROM follows mine
    JOIN follows theirs ON theirs.follower_id = mine.followed_user_id AND theirs.followed_user_id = mine.follower_id
    JOIN users u ON u.user_id = mine.followed_user_id
    WHERE mine.follower_id = $userId AND u.status = 'active'
    ORDER BY u.username
`, { bind: { userId }, type: QueryTypes.SELECT });
