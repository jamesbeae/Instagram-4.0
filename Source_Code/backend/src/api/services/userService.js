// UserService (report 3.2.1.2): profiles, follows and the creator role.
const userDAO = require('../dao/userDAO');
const followDAO = require('../dao/followDAO');
const postDAO = require('../dao/postDAO');
const saveDAO = require('../dao/saveDAO');
const s = require('./socialService');
const access = require('./accessService');
const behavior = require('./behaviorService');
const notifications = require('./notificationService');
const { roleView } = require('../helpers/roleHelper');

exports.getAllUsers = async () => ({ status: 200, users: (await userDAO.listActive()).map(s.safeUser) });
exports.getSuggestedUsers = userId => require('./suggestionService').suggestedUsers(userId);

const refreshMessageInboxes = (userId, peerId) =>
    s.emitTo(['user:' + userId, 'user:' + peerId], 'messageInboxChanged');

exports.getUserProfile = async (profileId, currentUserId) => {
    const user = await userDAO.findById(s.id(profileId));
    if (!user || user.disabled)
        throw s.error(404, 'User not found');
    const visible = access.visibleWhere(currentUserId);
    // 3.6.7: posts, stories and reels the viewer may see (stories only for followers, until they expire).
    const [followers, following, posts, stories, reels, saved] = await Promise.all([
        followDAO.followersOf(profileId), followDAO.followingOf(profileId),
        postDAO.findAll({ userId: profileId, kind: 'POST', ...visible }, { order: [['createdAt', 'DESC']] }),
        postDAO.findAll({ userId: profileId, kind: 'STORY', ...visible }, { order: [['createdAt', 'DESC']] }),
        postDAO.findAll({ userId: profileId, kind: 'REEL', ...visible }, { order: [['createdAt', 'DESC']] }),
        profileId === currentUserId ? saveDAO.listForUser(profileId, postDAO.includes) : [],
    ]);
    const users = async ids => (await userDAO.findActiveByIds(ids)).map(s.safeUser);
    const visibleSaved = await Promise.all(saved.filter(x => x.post).map(async x => (await access.canView(x.post, currentUserId)) ? s.postJSON(x.post, currentUserId) : null));
    return { status: 200, profile: {
        ...s.safeUser(user), ...(profileId === currentUserId ? { email: user.email } : {}),
        followers: await users(followers.map(f => f.followerId)), followings: await users(following.map(f => f.followingId)),
        posts: posts.map(p => s.postJSON(p, currentUserId)), stories: stories.map(p => s.postJSON(p, currentUserId)),
        reels: reels.map(p => s.postJSON(p, currentUserId)),
        saved: visibleSaved.filter(Boolean),
    } };
};

exports.createFollow = async (userId, followingId, source) => {
    s.id(followingId);
    if (userId === followingId)
        throw s.error(400, 'You cannot follow yourself');
    if (!await userDAO.findActiveById(followingId))
        throw s.error(404, 'User not found');
    const { created, notification } = await postDAO.transaction(async transaction => {
        const [, created] = await followDAO.create(userId, followingId, transaction);
        if (created) await behavior.record(userId, 'FOLLOW', null, followingId, transaction, undefined, source);
        const notification = created ? await notifications.notify(userId, followingId, 'FOLLOW', null, transaction) : null;
        return { created, notification };
    });
    if (created) {
        notifications.emit(followingId, notification);
        refreshMessageInboxes(userId, followingId);
    }
    return { status: 200, following: true };
};
exports.deleteFollow = async (userId, followingId, source) => {
    s.id(followingId);
    if (!await userDAO.findActiveById(followingId))
        throw s.error(404, 'User not found');
    const removed = await postDAO.transaction(async transaction => {
        // UC-17 / 2.2.2: unfollowing does not change relation lists. The account stays a member
        // until the list owner removes it; only new members must be accounts the owner follows.
        if (!await followDAO.remove(userId, followingId, transaction)) return false;
        await behavior.record(userId, 'UNFOLLOW', null, followingId, transaction, undefined, source);
        return true;
    });
    if (removed) refreshMessageInboxes(userId, followingId);
    return { status: 200, following: false };
};

exports.updateProfile = async (userId, { avatarData, ...input }) => {
    const allowed = ['username', 'email', 'fullName', 'bio', 'avatar'];
    const update = Object.fromEntries(allowed.filter(key => input[key] !== undefined).map(key => [key, input[key]]));
    const user = await userDAO.findById(userId);
    if (!user) throw s.error(404, 'User not found');
    if (update.username !== undefined && await userDAO.findOtherByLower('username', update.username, userId)) throw s.error(409, 'username');
    if (update.email !== undefined) {
        update.email = update.email.trim().toLowerCase();
        if (await userDAO.findOtherByLower('email', update.email, userId)) throw s.error(409, 'email');
    }
    if (avatarData !== undefined) update.avatar = avatarData === null ? null : await require('./mediaService').prepareAvatar(avatarData);
    try { await user.update(update); }
    catch (error) {
        const field = userDAO.duplicateField(error);
        if (field) throw s.error(409, field);
        throw error;
    }
    return { status: 200, userInfo: { ...s.safeUser(user), email: user.email, role: roleView(user.role) } };
};

