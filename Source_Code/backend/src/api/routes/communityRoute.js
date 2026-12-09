const { Router } = require('express'), Joi = require('joi'), { Op } = require('sequelize');
const { ROLES, ROLE_NAMES, roleName, roleFromName } = require('../helpers/roleHelper');
const { USER_STATUS, CONTENT_STATUS, REPORT_STATUS, REPORT_DECISIONS } = require('../helpers/statusHelper');
const { sequelize, MediaAttachment, Group, GroupMember, User, Post, Report, ReportResolution, Interaction, Follow, Like, Comment, Save, Notification, AdminAction } = require('../../database/models');
const { verifyJWT, optionalJWT, requireRole } = require('../middlewares/verifyJWT');
const s = require('../services/socialService'), access = require('../services/accessService');
// Posts shown under Reels: Reels plus regular posts that contain a video attachment.
const hasVideo = require('sequelize').literal(`EXISTS (SELECT 1 FROM media_attachments va WHERE va.post_id = "Post"."id" AND va.media_type = 'VIDEO')`);
const r = Router(), wrap = fn => async (req, res, next) => { try {
    const result = await fn(req);
    res.status(result.status || 200).json(result);
}
catch (e) {
    next(e);
} };
const parse = (schema, data) => { const { value, error } = schema.validate(data); if (error)
    throw s.error(400, error.message); return value; };
const ownedGroup = async (req) => { const group = await Group.findByPk(s.id(req.params.id)); if (!group || group.ownerId !== req.currentUser.id)
    throw s.error(404, 'List not found'); return group; };
r.get('/groups', verifyJWT, wrap(async (req) => ({ groups: await Group.findAll({ where: { ownerId: req.currentUser.id }, include: [{ model: GroupMember, as: 'members', include: [{ model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar'] }] }] }) })));
r.get('/groups/eligible-members', verifyJWT, wrap(async (req) => {
    const follows = await Follow.findAll({ where: { followerId: req.currentUser.id }, attributes: ['followingId'] });
    const ids = follows.map(follow => follow.followingId).filter(id => id !== req.currentUser.id);
    const users = await User.findAll({ where: { id: { [Op.in]: ids }, status: 'HOAT_DONG' }, attributes: ['id', 'username', 'fullName', 'avatar'], order: [['username', 'ASC']] });
    return { users: users.map(user => ({ ...user.get({ plain: true }), _id: user.id })) };
}));
r.post('/groups', verifyJWT, wrap(async (req) => { const data = parse(Joi.object({ name: Joi.string().trim().min(1).max(100).required() }), req.body); return { status: 201, group: await Group.create({ ...data, ownerId: req.currentUser.id }) }; }));
r.patch('/groups/:id', verifyJWT, wrap(async (req) => { const group = await ownedGroup(req); const { name } = parse(Joi.object({ name: Joi.string().trim().min(1).max(100).required() }), req.body); await group.update({ name }); return { status: 200, group }; }));
r.post('/groups/:id/members', verifyJWT, wrap(async (req) => {
    const group = await ownedGroup(req);
    const { userId } = parse(Joi.object({ userId: Joi.string().uuid().required() }), req.body);
    if (!await User.findOne({ where: { id: userId, status: 'HOAT_DONG' } })) throw s.error(404, 'User not found');
    if (userId === req.currentUser.id) throw s.error(400, 'You cannot add yourself to a relation list');
    await sequelize.transaction(async transaction => {
        const follow = await Follow.findOne({ where: { followerId: req.currentUser.id, followingId: userId }, transaction, lock: transaction.LOCK.UPDATE });
        if (!follow) throw s.error(400, 'Group members must be accounts you follow');
        await GroupMember.findOrCreate({ where: { groupId: group.id, userId }, transaction });
    });
    return { status: 200 };
}));
r.delete('/groups/:id/members/:userId', verifyJWT, wrap(async (req) => { await ownedGroup(req); await GroupMember.destroy({ where: { groupId: req.params.id, userId: s.id(req.params.userId) } }); return { status: 200 }; }));
r.delete('/groups/:id', verifyJWT, wrap(async (req) => { const group = await ownedGroup(req); const count = await Post.count({ where: { groupId: group.id, status: { [Op.ne]: CONTENT_STATUS.DELETED } } }); if (count)
    throw s.error(409, 'This list has shared posts. Delete or change those posts before removing the list.'); await group.destroy(); return { status: 200 }; }));
r.get('/post/stories', optionalJWT, wrap(async (req) => ({ postsList: (await Post.findAll({ where: { kind: 'STORY', ...access.visibleWhere(req.currentUser?.id) }, include: s.includes, order: [['createdAt', 'DESC']], limit: 100 })).map(p => s.postJSON(p, req.currentUser?.id)) })));
r.get('/post/explore', optionalJWT, wrap(async (req) => { const { page, limit } = parse(require('../validations/postValidation').feedQuerySchema, req.query); const { count, rows } = await Post.findAndCountAll({ where: { kind: 'POST', ...access.visibleWhere(req.currentUser?.id) }, include: s.includes, distinct: true, order: [['createdAt', 'DESC']], limit, offset: (page - 1) * limit }); return { postsList: rows.map(p => s.postJSON(p, req.currentUser?.id)), pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) } }; }));
r.get('/post/reels', optionalJWT, wrap(async (req) => { const { page, limit } = parse(require('../validations/postValidation').feedQuerySchema, req.query); const { count, rows } = await Post.findAndCountAll({ where: { [Op.and]: [{ [Op.or]: [{ kind: 'REEL' }, { [Op.and]: [{ kind: 'POST' }, hasVideo] }] }, access.visibleWhere(req.currentUser?.id)] }, include: s.includes, distinct: true, order: [['createdAt', 'DESC']], limit, offset: (page - 1) * limit }); return { postsList: rows.map(p => s.postJSON(p, req.currentUser?.id)), pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) } }; }));
r.post('/reports', verifyJWT, wrap(async (req) => { const data = parse(Joi.object({ postId: Joi.string().uuid(), targetUserId: Joi.string().uuid(), reason: Joi.string().trim().min(5).max(2000).required(), requestId: Joi.string().uuid() }).xor('postId', 'targetUserId'), req.body);
    if (data.requestId) {
        const retried = await Report.findOne({ where: { reporterId: req.currentUser.id, requestId: data.requestId } });
        if (retried) return { status: 200, duplicate: true, report: retried };
    }
    if (data.postId)
    await s.findPost(data.postId, req.currentUser.id);
else if (data.targetUserId === req.currentUser.id)
    throw s.error(400, 'You cannot report your own account'); else if (!await User.findByPk(data.targetUserId))
    throw s.error(404, 'User not found');
    const subject = data.postId ? { postId: data.postId } : { targetUserId: data.targetUserId };
    const existing = await Report.findOne({ where: { reporterId: req.currentUser.id, status: REPORT_STATUS.PENDING, ...subject } });
    if (existing) return { status: 200, duplicate: true, report: existing };
    try {
        const result = await sequelize.transaction(async transaction => {
            const report = await Report.create({ ...data, reporterId: req.currentUser.id }, { transaction });
            const savedNotification = await Notification.create({
                senderId: req.currentUser.id,
                receiverId: req.currentUser.id,
                type: 'REPORT_SUBMITTED',
                postId: data.postId || null,
                content: 'Your report was submitted and is awaiting review.',
            }, { transaction });
            return {
                report,
                notification: { ...savedNotification.get({ plain: true }), _id: savedNotification.id, sender: null },
            };
        });
        s.emitNotification(req.currentUser.id, result.notification);
        return { status: 201, report: result.report };
    }
    catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            const duplicate = await Report.findOne({ where: { reporterId: req.currentUser.id, status: REPORT_STATUS.PENDING, ...subject } });
            if (duplicate) return { status: 200, duplicate: true, report: duplicate };
        }
        throw error;
    }
}));
r.get('/creator/analytics', verifyJWT, requireRole('creator', 'admin'), wrap(async (req) => {
    const query = parse(Joi.object({ from: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/), to: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/), postId: Joi.string().uuid(), kind: Joi.string().valid('POST', 'STORY', 'REEL') }), req.query);
    const validDate = value => !value || (!Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value);
    if (!validDate(query.from) || !validDate(query.to) || (query.from && query.to && query.from > query.to)) throw s.error(400, 'Choose a valid date range');
    const notDeleted = { status: { [Op.ne]: CONTENT_STATUS.DELETED } };
    const allPosts = await Post.findAll({ where: { userId: req.currentUser.id, kind: { [Op.in]: ['POST', 'STORY', 'REEL'] }, ...notDeleted }, attributes: ['id', 'content', 'kind', 'createdAt'], order: [['createdAt', 'DESC']] });
    const availablePosts = allPosts.map(p => ({ id: p.id, caption: p.content, kind: p.kind, createdAt: p.createdAt }));
    const postWhere = { userId: req.currentUser.id, kind: { [Op.in]: ['POST', 'STORY', 'REEL'] }, ...notDeleted };
    if (query.postId) postWhere.id = query.postId;
    if (query.kind) postWhere.kind = query.kind;
    if (query.from || query.to) postWhere.createdAt = { ...(query.from ? { [Op.gte]: new Date(`${query.from}T00:00:00.000Z`) } : {}), ...(query.to ? { [Op.lt]: new Date(new Date(`${query.to}T00:00:00.000Z`).getTime() + 86400000) } : {}) };
    const posts = await Post.findAll({ where: postWhere, attributes: ['id', 'content', 'kind', 'createdAt'], include: [{ model: MediaAttachment, as: 'attachments', attributes: ['id', 'url', 'mediaType', 'sortOrder'] }], order: [['createdAt', 'DESC']] });
    const ids = posts.map(p => p.id);
    const eventWhere = { postId: { [Op.in]: ids } };
    if (query.from || query.to) eventWhere.createdAt = { ...(query.from ? { [Op.gte]: new Date(`${query.from}T00:00:00.000Z`) } : {}), ...(query.to ? { [Op.lt]: new Date(new Date(`${query.to}T00:00:00.000Z`).getTime() + 86400000) } : {}) };
    const [events, likes, comments, saves] = await Promise.all([
        Interaction.findAll({ where: eventWhere, attributes: ['postId', 'type', 'createdAt'] }),
        Like.findAll({ where: { postId: { [Op.in]: ids }, ...(eventWhere.createdAt ? { createdAt: eventWhere.createdAt } : {}) }, attributes: ['postId', 'createdAt'] }),
        Comment.findAll({ where: { postId: { [Op.in]: ids }, ...(eventWhere.createdAt ? { createdAt: eventWhere.createdAt } : {}) }, attributes: ['postId', 'createdAt'] }),
        Save.findAll({ where: { postId: { [Op.in]: ids }, ...(eventWhere.createdAt ? { createdAt: eventWhere.createdAt } : {}) }, attributes: ['postId', 'createdAt'] })
    ]);
    const countFor = (items, postId) => items.filter(item => item.postId === postId).length;
    const daily = new Map();
    const addDaily = (item, metric) => {
        if (!item.createdAt) return;
        const date = new Date(item.createdAt).toISOString().slice(0, 10);
        const day = daily.get(date) || { date, views: 0, likes: 0, comments: 0, saves: 0, shares: 0 };
        day[metric] += 1;
        daily.set(date, day);
    };
    for (const event of events) {
        if (event.type === 'VIEW') addDaily(event, 'views');
        if (event.type === 'SHARE') addDaily(event, 'shares');
        if (event.type === 'LIKE' || event.type === 'COMMENT_LIKE') addDaily(event, 'likes');
        if (event.type === 'COMMENT' || event.type === 'COMMENT_REPLY') addDaily(event, 'comments');
        if (event.type === 'SAVE') addDaily(event, 'saves');
    }
    return {
        posts: posts.map(post => {
            const { id, caption, photoVideo } = s.postJSON(post);
            const firstMedia = photoVideo[0];
            return {
                id, caption, kind: post.kind, createdAt: post.createdAt,
                preview: firstMedia?.url ? { url: firstMedia.url, type: firstMedia.type } : null,
                likes: countFor(likes, id),
                comments: countFor(comments, id),
                saves: countFor(saves, id),
                views: events.filter(event => event.postId === id && event.type === 'VIEW').length,
                shares: events.filter(event => event.postId === id && event.type === 'SHARE').length,
            };
        }),
        availablePosts,
        dailyActivity: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
}));
r.post('/user/become-creator', verifyJWT, wrap(async (req) => { if (req.currentUser.role === 'admin')
    return { status: 200 }; await User.update({ role: ROLES.CREATOR }, { where: { id: req.currentUser.id } }); return { status: 200 }; }));
r.get('/admin/reports', verifyJWT, requireRole('admin'), wrap(async () => ({ reports: await Report.findAll({
    include: [{ model: ReportResolution, as: 'resolution', include: [{ model: User, as: 'reviewer', attributes: ['id', 'username'] }] }],
    order: [['createdAt', 'DESC']], limit: 200,
}) })));
r.get('/admin/content', verifyJWT, requireRole('admin'), wrap(async (req) => {
    const query = parse(Joi.object({ q: Joi.string().trim().max(120).allow(''), kind: Joi.string().valid('all', 'POST', 'STORY', 'REEL').default('all'), status: Joi.string().valid('all', 'visible', 'hidden').default('all'), page: Joi.number().integer().min(1).max(10000).default(1), limit: Joi.number().integer().min(1).max(100).default(50) }), req.query);
    // Content its author deleted (DA_XOA) is no longer moderated.
    const where = { status: { [Op.ne]: CONTENT_STATUS.DELETED } };
    if (query.kind !== 'all') where.kind = query.kind;
    if (query.status === 'visible') where.status = CONTENT_STATUS.ACTIVE;
    if (query.status === 'hidden') where.status = CONTENT_STATUS.RESTRICTED;
    if (query.q) where[Op.or] = [{ content: { [Op.iLike]: `%${query.q.replace(/[\\%_]/g, '\\$&')}%` } }, ...(Joi.string().uuid().validate(query.q).error ? [] : [{ id: query.q }])];
    const { count, rows } = await Post.findAndCountAll({ where, include: s.includes, distinct: true, order: [['createdAt', 'DESC']], limit: query.limit, offset: (query.page - 1) * query.limit });
    return { postsList: rows.map(post => ({ ...s.postJSON(post), hidden: post.hidden })), pagination: { page: query.page, limit: query.limit, total: count, totalPages: Math.ceil(count / query.limit) } };
}));
r.patch('/admin/content/:id/moderate', verifyJWT, requireRole('admin'), wrap(async (req) => {
    const { action, resolution } = parse(Joi.object({ action: Joi.string().valid('keep', 'hide').required(), resolution: Joi.string().trim().min(5).max(1000).required() }), req.body);
    const changed = await sequelize.transaction(async transaction => {
        const post = await Post.findByPk(s.id(req.params.id), { transaction, lock: transaction.LOCK.UPDATE });
        if (!post || post.status === CONTENT_STATUS.DELETED) throw s.error(404, 'Content not found');
        const hide = action === 'hide';
        if (hide && post.hidden) throw s.error(409, 'Content is already hidden');
        // UC-28 (3.1): "keep" on visible content records the conclusion and reason without changing
        // the display state. "keep" on restricted content concludes it is not a violation and shows it again.
        const previousStatus = post.status;
        const nextStatus = hide ? CONTENT_STATUS.RESTRICTED : CONTENT_STATUS.ACTIVE;
        const changed = previousStatus !== nextStatus;
        if (changed) await post.update({ status: nextStatus }, { transaction });
        await AdminAction.create({ adminId: req.currentUser.id, targetUserId: post.userId, action: 'MODERATE_CONTENT', details: { decision: action, resolution, postId: post.id, kind: post.kind, previousStatus, status: nextStatus, changed } }, { transaction });
        return changed;
    });
    return { status: 200, changed };
}));
r.get('/admin/users', verifyJWT, requireRole('admin'), wrap(async () => ({ users: (await User.findAll({ limit: 200 })).map(u => ({ ...s.safeUser(u), disabled: u.disabled, role: roleName(u.role) })) })));
r.get('/admin/stats', verifyJWT, requireRole('admin'), wrap(async (req) => {
    const query = parse(Joi.object({ from: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/), to: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/), category: Joi.string().valid('all', 'accounts', 'content', 'interactions', 'reports').default('all') }), req.query);
    const validDate = value => !value || (!Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value);
    if (!validDate(query.from) || !validDate(query.to) || (query.from && query.to && query.from > query.to)) throw s.error(400, 'Choose a valid date range');
    const createdAt = { ...(query.from ? { [Op.gte]: new Date(`${query.from}T00:00:00.000Z`) } : {}), ...(query.to ? { [Op.lt]: new Date(new Date(`${query.to}T00:00:00.000Z`).getTime() + 86400000) } : {}) };
    const range = query.from || query.to ? { createdAt } : {};
    const [users, activeUsers, disabledUsers, posts, stories, reels, openReports, resolvedReports, follows, likes, comments, saves, behaviorEvents] = await Promise.all([
        User.count({ where: range }), User.count({ where: { ...range, status: 'HOAT_DONG' } }), User.count({ where: { ...range, status: 'BI_KHOA' } }),
        Post.count({ where: { ...range, kind: 'POST', status: 'HOAT_DONG' } }), Post.count({ where: { ...range, kind: 'STORY', status: 'HOAT_DONG' } }), Post.count({ where: { ...range, status: 'HOAT_DONG', [Op.or]: [{ kind: 'REEL' }, { [Op.and]: [{ kind: 'POST' }, hasVideo] }] } }),
        Report.count({ where: { ...range, status: REPORT_STATUS.PENDING } }), Report.count({ where: { ...range, status: REPORT_STATUS.RESOLVED } }),
        Follow.count({ where: range }), Like.count({ where: range }), Comment.count({ where: range }), Save.count({ where: range }), Interaction.count({ where: range })
    ]);
    return { category: query.category, from: query.from || null, to: query.to || null, users, activeUsers, disabledUsers, posts, stories, reels, openReports, resolvedReports, follows, likes, comments, saves, behaviorEvents };
}));
r.get('/admin/actions', verifyJWT, requireRole('admin'), wrap(async () => ({ actions: await AdminAction.findAll({ include: [{ model: User, as: 'admin', attributes: ['id', 'username'] }, { model: User, as: 'targetUser', attributes: ['id', 'username'] }], order: [['createdAt', 'DESC']], limit: 100 }) })));
r.patch('/admin/users/:id', verifyJWT, requireRole('admin'), wrap(async (req) => {
    const data = parse(Joi.object({ disabled: Joi.boolean(), role: Joi.string().valid(...ROLE_NAMES) }).min(1), req.body);
    const user = await User.findByPk(s.id(req.params.id));
    if (!user)
        throw s.error(404, 'User not found');
    if (user.id === req.currentUser.id)
        throw s.error(400, 'Cannot alter your own administrator access');
    const update = { tokenVersion: user.tokenVersion + 1, refreshToken: null };
    if (data.disabled !== undefined)
        update.status = data.disabled ? USER_STATUS.LOCKED : USER_STATUS.ACTIVE;
    if (data.role)
        update.role = roleFromName(data.role);
    await sequelize.transaction(async transaction => {
        // 2.2.2: a change may not leave the system without an active administrator.
        const losesAdmin = user.role === ROLES.ADMIN && !user.disabled
            && ((update.role && update.role !== ROLES.ADMIN) || update.status === USER_STATUS.LOCKED);
        if (losesAdmin) {
            const admins = await User.findAll({ where: { role: ROLES.ADMIN, status: 'HOAT_DONG' }, attributes: ['id'], transaction, lock: transaction.LOCK.UPDATE });
            if (!admins.some(admin => admin.id !== user.id))
                throw s.error(409, 'At least one active administrator must remain');
        }
        await user.update(update, { transaction });
        await AdminAction.create({ adminId: req.currentUser.id, targetUserId: user.id, action: 'UPDATE_USER', details: data }, { transaction });
    });
    s.disconnectUser(user.id);
    return { status: 200 };
}));
r.patch('/admin/reports/:id', verifyJWT, requireRole('admin'), wrap(async (req) => {
    const { action, resolution } = parse(Joi.object({ action: Joi.string().valid(...Object.keys(REPORT_DECISIONS)).required(), resolution: Joi.string().trim().min(5).max(1000).required() }), req.body);
    let disconnectTargetUserId;
    const notifications = [];
    await sequelize.transaction(async (transaction) => {
        const report = await Report.findByPk(s.id(req.params.id), { transaction, lock: transaction.LOCK.UPDATE });
        if (!report) throw s.error(404, 'Report not found');
        if (report.status !== REPORT_STATUS.PENDING) throw s.error(409, 'This report has already been resolved');
        let affectedPostAuthorId;
        let affectedPostCaption = '';
        if (action === 'hide-post') {
            if (!report.postId)
                throw s.error(400, 'Report has no post');
            const post = await Post.findByPk(report.postId, { transaction, lock: transaction.LOCK.UPDATE });
            if (!post) throw s.error(404, 'Reported post not found');
            affectedPostAuthorId = post.userId;
            affectedPostCaption = post.content || '';
            // A post its author already deleted stays deleted; the report is still concluded.
            if (post.status !== CONTENT_STATUS.DELETED)
                await post.update({ status: CONTENT_STATUS.RESTRICTED }, { transaction });
        }
        if (action === 'disable-user') {
            if (!report.targetUserId || report.targetUserId === req.currentUser.id)
                throw s.error(400, 'Invalid target account');
            const user = await User.findByPk(report.targetUserId, { transaction });
            await user.update({ status: USER_STATUS.LOCKED, tokenVersion: user.tokenVersion + 1, refreshToken: null }, { transaction });
            disconnectTargetUserId = user.id;
        }
        // 3.5.2.4: the conclusion is its own record; the report only moves to DA_XU_LY.
        // "dismiss" (no violation) still stores the reason but leaves the reported object unchanged.
        await ReportResolution.create({ reportId: report.id, reviewerId: req.currentUser.id, ...REPORT_DECISIONS[action], resolutionReason: resolution }, { transaction });
        await report.update({ status: REPORT_STATUS.RESOLVED }, { transaction });
        await AdminAction.create({ adminId: req.currentUser.id, reportId: report.id, targetUserId: report.targetUserId, action: 'RESOLVE_REPORT', details: { decision: action, resolution, postId: report.postId } }, { transaction });
        const savedNotification = await Notification.create({ senderId: req.currentUser.id, receiverId: report.reporterId, type: 'REPORT_RESOLVED', postId: report.postId, content: `Your report was reviewed: ${resolution}` }, { transaction });
        notifications.push({ ...savedNotification.get({ plain: true }), _id: savedNotification.id, sender: s.safeUser(req.currentUser) });
        if (action === 'hide-post' && affectedPostAuthorId) {
            const contentExcerpt = affectedPostCaption.trim().slice(0, 120);
            const authorNotification = await Notification.create({
                senderId: req.currentUser.id,
                receiverId: affectedPostAuthorId,
                type: 'CONTENT_MODERATED',
                postId: report.postId,
                content: `Your post${contentExcerpt ? ` “${contentExcerpt}”` : ''} was hidden after review: ${resolution}`,
            }, { transaction });
            notifications.push({ ...authorNotification.get({ plain: true }), _id: authorNotification.id, sender: null });
        }
    });
    if (disconnectTargetUserId)
        s.disconnectUser(disconnectTargetUserId);
    notifications.forEach(notification => s.emitNotification(notification.receiverId, notification));
    return { status: 200 };
}));
module.exports = r;
