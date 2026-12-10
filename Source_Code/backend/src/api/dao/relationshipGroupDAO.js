// RelationshipGroupDAO (report 3.2.3.2): relation lists and their members.
const { Group, GroupMember, User } = require('../../database/models');

exports.findById = (id, transaction) => Group.findByPk(id, { transaction });
exports.listByOwner = ownerId => Group.findAll({
    where: { ownerId },
    include: [{ model: GroupMember, as: 'members', include: [{ model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar'] }] }],
});
exports.create = values => Group.create(values);
exports.addMember = (groupId, userId, transaction) => GroupMember.findOrCreate({ where: { groupId, userId }, transaction });
exports.removeMember = (groupId, userId) => GroupMember.destroy({ where: { groupId, userId } });
exports.isMember = (groupId, userId) => GroupMember.findOne({ where: { groupId, userId } });
