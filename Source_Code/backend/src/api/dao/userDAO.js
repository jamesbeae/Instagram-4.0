// UserDAO (report 3.2.1.2): reads and writes accounts.
const { Op, QueryTypes } = require('sequelize');
const { sequelize, User } = require('../../database/models');
const { USER_STATUS } = require('../helpers/statusHelper');
const { ROLES } = require('../helpers/roleHelper');

const PUBLIC_FIELDS = ['id', 'username', 'fullName', 'bio', 'avatar'];
const active = { status: USER_STATUS.ACTIVE };

exports.findById = (id, options = {}) => User.findByPk(id, options);
exports.findOne = options => User.findOne(options);
exports.create = (values, options) => User.create(values, options);
exports.update = (values, options) => User.update(values, options);
exports.findActiveById = (id, options = {}) => User.findOne({ where: { id, ...active }, ...options });
// Report 3.5.3: email and username are unique without regard to case.
const sameLower = (field, value) => sequelize.where(sequelize.fn('lower', sequelize.col(field)), String(value).toLowerCase());
exports.findByLower = (field, value) => User.findOne({ where: sameLower(field, value) });
exports.findActiveByEmail = email => User.findOne({ where: { [Op.and]: [sameLower('email', email), active] } });
// The unique index a duplicate email or username was rejected by.
exports.duplicateField = error => error.name === 'SequelizeUniqueConstraintError'
    ? (/email/.test(error.parent?.constraint || error.errors?.[0]?.path || '') ? 'email' : 'username') : null;
exports.findActiveByIds = ids => (ids.length ? User.findAll({ where: { id: { [Op.in]: ids }, ...active } }) : Promise.resolve([]));
exports.findActivePublic = (id, transaction) => User.findOne({
    where: { id, ...active }, attributes: PUBLIC_FIELDS,
    ...(transaction && { transaction, lock: transaction.LOCK.SHARE }),
});
exports.listActive = ({ limit = 500 } = {}) => User.findAll({ where: active, attributes: PUBLIC_FIELDS, order: [['username', 'ASC']], limit });
exports.listForAdmin = ({ limit = 200 } = {}) => User.findAll({ limit });
exports.listActiveByIdsSorted = ids => User.findAll({ where: { id: { [Op.in]: ids }, ...active }, attributes: ['id', 'username', 'fullName', 'avatar'], order: [['username', 'ASC']] });
exports.findOtherByLower = (field, value, excludeId) => User.findOne({
    where: { [Op.and]: [sameLower(field, value), { id: { [Op.ne]: excludeId } }] },
});
exports.lockAdminAccessChanges = transaction =>
    sequelize.query("SELECT pg_advisory_xact_lock(hashtext('admin-access-changes'))", { transaction });
exports.lockActiveAdmins = transaction => User.findAll({ where: { role: ROLES.ADMIN, ...active }, attributes: ['id'], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
exports.count = where => User.count({ where });
// Accounts the user does not follow, scored by shared interest: posts both liked (x2), the candidate's
// posts the user liked (x3), accounts the user follows that follow the candidate (x1), and whether the
// candidate already follows the user (x2). Administrator accounts are never suggested.
exports.suggestionsFor = (userId, limit) => sequelize.query(`
    SELECT u.user_id AS id, u.username, u.full_name AS "fullName", u.bio, u.avatar_url AS avatar,
        2 * (SELECT count(*) FROM content_likes mine JOIN content_likes theirs ON theirs.content_id = mine.content_id
              WHERE mine.user_id = $userId AND theirs.user_id = u.user_id AND mine.content_id IS NOT NULL)
      + 3 * (SELECT count(*) FROM content_likes l JOIN content p ON p.content_id = l.content_id
              WHERE l.user_id = $userId AND p.author_id = u.user_id AND p.status = 'active')
      +     (SELECT count(*) FROM follows mine JOIN follows theirs ON theirs.follower_id = mine.followed_user_id
              WHERE mine.follower_id = $userId AND theirs.followed_user_id = u.user_id)
      + 2 * (EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = u.user_id AND f.followed_user_id = $userId))::int
        AS score
      FROM users u
     WHERE u.user_id <> $userId AND u.status = 'active'
       -- 2.1.1: administrators have a separate role and are not suggested as accounts to follow.
       AND u.role <> 'ADMIN'
       AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $userId AND f.followed_user_id = u.user_id)
     ORDER BY score DESC, u.created_at DESC, u.user_id
     LIMIT $limit
`, { bind: { userId, limit }, type: QueryTypes.SELECT });
// Case-insensitive literal match on username or full name (strpos treats the query literally).
exports.searchActive = (q, { page, limit }) => User.findAndCountAll({
    where: { ...active, [Op.or]: ['username', 'full_name'].map(field => sequelize.where(sequelize.fn('strpos', sequelize.fn('lower', sequelize.col(field)), q.toLowerCase()), { [Op.gt]: 0 })) },
    attributes: ['id', 'username', 'fullName', 'avatar', 'bio'],
    order: [['username', 'ASC'], ['id', 'ASC']], limit, offset: (page - 1) * limit,
});
