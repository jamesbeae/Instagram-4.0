// RelationshipService (report 3.2.1.2, UC-17): relation lists used to share content with a group.
const groupDAO = require('../dao/relationshipGroupDAO');
const followDAO = require('../dao/followDAO');
const userDAO = require('../dao/userDAO');
const postDAO = require('../dao/postDAO');
const s = require('./socialService');

const ownedGroup = async (ownerId, groupId, transaction) => {
    const id = s.id(groupId);
    const group = transaction ? await groupDAO.lockById(id, transaction) : await groupDAO.findById(id);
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
// A new member must be an active account the owner follows (UC-17 2, 2.1.1).
const addNewMember = async (ownerId, groupId, userId, transaction) => {
    if (userId === ownerId) throw s.error(400, 'You cannot add yourself to a relation list');
    if (!await userDAO.findActiveById(userId, { transaction })) throw s.error(404, 'User not found');
    if (!await followDAO.findForUpdate(ownerId, userId, transaction)) throw s.error(400, 'Group members must be accounts you follow');
    await groupDAO.addMember(groupId, userId, transaction);
};
const unique = ids => [...new Set(ids)];

// UC-17 / 3.6.10: a list is created with its name and the members chosen from the accounts the owner
// follows, in one step; nothing is saved if any member is not allowed.
exports.create = async (ownerId, name, memberIds = []) => {
    const id = await postDAO.transaction(async transaction => {
        const group = await groupDAO.create({ name, ownerId }, transaction);
        for (const userId of unique(memberIds)) await addNewMember(ownerId, group.id, userId, transaction);
        return group.id;
    });
    return { status: 201, group: await groupDAO.findWithMembers(id) };
};
// UC-17 2.1 / 3.6.10 "Lưu thay đổi": the name and the full member list are saved together. Members kept in
// the list stay even if the owner no longer follows them; only members added now must be followed.
exports.save = async (ownerId, groupId, name, memberIds) => {
    const saved = await postDAO.transaction(async transaction => {
        // Lock even when the name is unchanged and Sequelize skips its UPDATE.
        const group = await ownedGroup(ownerId, groupId, transaction);
        await group.update({ name }, { transaction });
        const current = new Set(await groupDAO.memberIds(group.id, transaction));
        const wanted = new Set(unique(memberIds));
        for (const userId of current) if (!wanted.has(userId)) await groupDAO.removeMember(group.id, userId, transaction);
        for (const userId of [...wanted].sort()) if (!current.has(userId)) await addNewMember(ownerId, group.id, userId, transaction);
        return groupDAO.findWithMembers(group.id, transaction);
    });
    return { status: 200, group: saved };
};
exports.rename = async (ownerId, groupId, name) => {
    const group = await ownedGroup(ownerId, groupId);
    await group.update({ name });
    return { status: 200, group };
};
exports.addMember = async (ownerId, groupId, userId) => {
    await postDAO.transaction(async transaction => {
        const group = await ownedGroup(ownerId, groupId, transaction);
        await addNewMember(ownerId, group.id, userId, transaction);
    });
    return { status: 200 };
};
// UC-17: removing a member is the owner's decision; unfollowing does not remove anyone.
exports.removeMember = async (ownerId, groupId, userId) => {
    await postDAO.transaction(async transaction => {
        const group = await ownedGroup(ownerId, groupId, transaction);
        await groupDAO.removeMember(group.id, s.id(userId), transaction);
    });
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
