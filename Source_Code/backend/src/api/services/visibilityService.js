// VisibilityService (report 3.2.1.2, UC-11): who may see a post. A group audience must be a
// relation list owned by the author; public and followers audiences carry no list.
const groupDAO = require('../dao/relationshipGroupDAO');
const s = require('./socialService');

exports.resolve = async (authorId, visibility, groupId, transaction) => {
    if (visibility !== 'group') return { visibility, groupId: null };
    const selected = s.id(groupId);
    const group = await groupDAO.findById(selected, transaction);
    if (!group || group.ownerId !== authorId) throw s.error(403, 'You may only share to your own relation lists');
    return { visibility, groupId: selected };
};
