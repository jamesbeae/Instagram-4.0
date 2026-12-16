// VisibilityService (report 3.2.1.2, UC-11, 3.3.8): who may see a post. A group audience must be a
// relation list owned by the author; a public audience carries no list.
const groupDAO = require('../dao/relationshipGroupDAO');
const postDAO = require('../dao/postDAO');
const s = require('./socialService');

exports.resolve = async (authorId, visibility, groupId, transaction) => {
    if (visibility !== 'group') return { visibility, groupId: null };
    const selected = s.id(groupId);
    const group = await groupDAO.findById(selected, transaction);
    if (!group || group.ownerId !== authorId) throw s.error(403, 'You may only share to your own relation lists');
    return { visibility, groupId: selected };
};

// The post as its author may manage it: it must exist, not be deleted, and belong to the user.
// Inside a transaction the row is locked until the change is saved.
const ownPost = async (userId, postId, transaction) => {
    const post = transaction ? await postDAO.lockById(s.id(postId), transaction) : await postDAO.findById(s.id(postId));
    if (!post || post.status === 'deleted') throw s.error(404, 'Post not found');
    if (post.userId !== userId) throw s.error(403, 'Only the author can change who sees this post');
    return post;
};
const audienceOf = post => ({ visibility: post.visibility, groupId: post.groupId || null });

// 3.3.8 step 1: the current audience of the author's post and the groups it may be limited to.
exports.getOptions = async (userId, postId) => {
    const post = await ownPost(userId, postId);
    const groups = await groupDAO.listByOwner(userId);
    return { status: 200, ...audienceOf(post), options: ['public', 'group'], groups: groups.map(group => ({ id: group.id, name: group.name })) };
};
// 3.3.8 step 2: the post is read again under a lock, the chosen group is checked to exist and belong to the
// author, and the new audience is saved.
exports.update = async (userId, postId, visibility, groupId) => {
    const post = await postDAO.transaction(async transaction => {
        const current = await ownPost(userId, postId, transaction);
        await current.update(await exports.resolve(userId, visibility, groupId, transaction), { transaction });
        return current;
    });
    return { status: 200, ...audienceOf(post) };
};
