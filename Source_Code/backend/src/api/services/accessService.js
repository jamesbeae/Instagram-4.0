// Who may view a post (BR-04, BR-09, UC-05 / UC-11). visibleWhere filters lists in SQL; canView checks one post.
const { Op, literal } = require('sequelize');
const { sequelize } = require('../../database/models');
const userDAO = require('../dao/userDAO');
const followDAO = require('../dao/followDAO');
const groupDAO = require('../dao/relationshipGroupDAO');
const { error, id } = require('./socialService');

exports.visibleWhere = (userId) => {
    const scope = [{ visibility: 'public' }];
    const storyScope = userId
        ? literal('(\"Post\".content_type <> \'STORY\' OR \"Post\".author_id=' + sequelize.escape(id(userId)) + ' OR EXISTS (SELECT 1 FROM follows sf WHERE sf.followed_user_id=\"Post\".author_id AND sf.follower_id=' + sequelize.escape(id(userId)) + '))')
        : { kind: { [Op.ne]: 'STORY' } };
    if (userId) {
        const uid = sequelize.escape(id(userId));
        scope.push({ userId });
        // Existing follower-only posts still follow the current relationship.
        scope.push({ [Op.and]: [{ visibility: 'followers' }, literal('EXISTS (SELECT 1 FROM follows f WHERE f.followed_user_id="Post"."author_id" AND f.follower_id=' + uid + ')')] });
        scope.push({ [Op.and]: [{ visibility: 'group' }, literal('EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id="Post"."group_id" AND gm.user_id=' + uid + ')')] });
    }
    // Disabled accounts must not leak content through public feeds, search, or recommendations.
    const activeAuthor = literal('EXISTS (SELECT 1 FROM users u WHERE u.user_id="Post"."author_id" AND u.status=\'active\')');
    return { [Op.and]: [{ [Op.or]: scope }, storyScope, activeAuthor, { status: 'active' }, { [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } }] }] };
};
exports.canView = async (post, userId) => {
    if (post.hidden || post.expiresAt && post.expiresAt <= new Date())
        return false;
    if (!await userDAO.findActiveById(post.userId))
        return false;
    if (post.userId === userId)
        return true;
    if (post.kind === 'STORY') {
        if (!userId || !await followDAO.find(userId, post.userId)) return false;
        if (post.visibility === 'group') return !!await groupDAO.isMember(post.groupId, userId);
        return true;
    }
    if (post.visibility === 'public') return true;
    if (!userId)
        return false;
    if (post.visibility === 'followers')
        return !!await followDAO.find(userId, post.userId);
    return !!await groupDAO.isMember(post.groupId, userId);
};
exports.assertView = async (post, userId) => {
    if (!await exports.canView(post, userId))
        throw error(404, 'Post not found');
};
