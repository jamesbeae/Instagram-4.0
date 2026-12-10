// RelationshipService (report 3.2.1.2, UC-17): relation lists used to share content with a group.
const groupDAO = require('../dao/relationshipGroupDAO');
const followDAO = require('../dao/followDAO');
const userDAO = require('../dao/userDAO');
const postDAO = require('../dao/postDAO');
const s = require('./socialService');

const ownedGroup = async (ownerId, groupId) => {
    const group = await groupDAO.findById(s.id(groupId));
    if (!group || group.ownerId !== ownerId) throw s.error(404, 'List not found');
    return group;
};
exports.ownedGroup = ownedGroup;

exports.list = async ownerId => ({ groups: await groupDAO.listByOwner(ownerId) });
// New members are chosen from the accounts the owner follows.
exports.eligibleMembers = async ownerId => {
    const ids = (await followDAO.followingIds(ownerId)).filter(id => id !== ownerId);
    const users = ids.length ? await userDAO.listActiveByIdsSorted(ids) : [];
    return { users: users.map(user => ({ ...user.get({ plain: true }), _id: user.id })) };
};
exports.create = async (ownerId, name) => ({ status: 201, group: await groupDAO.create({ name, ownerId }) });
exports.rename = async (ownerId, groupId, name) => {
    const group = await ownedGroup(ownerId, groupId);
    await group.update({ name });
    return { status: 200, group };
};
exports.addMember = async (ownerId, groupId, userId) => {
    const group = await ownedGroup(ownerId, groupId);
    if (!await userDAO.findActiveById(userId)) throw s.error(404, 'User not found');
    if (userId === ownerId) throw s.error(400, 'You cannot add yourself to a relation list');
    await postDAO.transaction(async transaction => {
        if (!await followDAO.findForUpdate(ownerId, userId, transaction)) throw s.error(400, 'Group members must be accounts you follow');
        await groupDAO.addMember(group.id, userId, transaction);
    });
    return { status: 200 };
};
// UC-17: removing a member is the owner's decision; unfollowing does not remove anyone.
exports.removeMember = async (ownerId, groupId, userId) => {
    const group = await ownedGroup(ownerId, groupId);
    await groupDAO.removeMember(group.id, s.id(userId));
    return { status: 200 };
};
// A list still used by live content cannot be removed.
exports.remove = async (ownerId, groupId) => {
    const group = await ownedGroup(ownerId, groupId);
    if (await postDAO.count({ groupId: group.id, ...postDAO.notDeleted }))
        throw s.error(409, 'This list has shared posts. Delete or change those posts before removing the list.');
    await group.destroy();
    return { status: 200 };
};
