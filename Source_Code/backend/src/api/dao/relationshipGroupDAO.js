// RelationshipGroupDAO (report 3.2.3.2): relation lists and their members.
const { Group, GroupMember, User } = require('../../database/models');

exports.findById = (id, transaction) => Group.findByPk(id, { transaction });
exports.lockById = (id, transaction) => Group.findByPk(id, { transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
const withMembers = [{ model: GroupMember, as: 'members', include: [{ model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar'] }] }];
exports.listByOwner = ownerId => Group.findAll({ where: { ownerId }, include: withMembers });
exports.findWithMembers = (id, transaction) => Group.findByPk(id, { include: withMembers, transaction });
exports.create = (values, transaction) => Group.create(values, { transaction });
exports.memberIds = async (groupId, transaction) =>
    (await GroupMember.findAll({ where: { groupId }, attributes: ['userId'], transaction })).map(member => member.userId);
exports.addMember = (groupId, userId, transaction) => GroupMember.findOrCreate({ where: { groupId, userId }, transaction });
exports.removeMember = (groupId, userId, transaction) => GroupMember.destroy({ where: { groupId, userId }, transaction });
exports.isMember = (groupId, userId) => GroupMember.findOne({ where: { groupId, userId } });
