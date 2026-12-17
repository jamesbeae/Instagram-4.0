// ModerationService (report 3.2.1.2, UC-28): administrators review content and record each decision.
const Joi = require('joi');
const { Op } = require('sequelize');
const postDAO = require('../dao/postDAO');
const auditDAO = require('../dao/adminAuditDAO');
const s = require('./socialService');
const notifications = require('./notificationService');
const { CONTENT_STATUS } = require('../helpers/statusHelper');

// Content its author deleted (status 'deleted') is no longer moderated.
exports.listContent = async ({ q, kind, status, page, limit }) => {
    const where = { ...postDAO.notDeleted };
    if (kind !== 'all') where.kind = kind;
    if (status === 'visible') where.status = CONTENT_STATUS.ACTIVE;
    if (status === 'hidden') where.status = CONTENT_STATUS.RESTRICTED;
    if (q) where[Op.or] = [{ content: { [Op.iLike]: `%${q.replace(/[\\%_]/g, '\\$&')}%` } }, ...(Joi.string().uuid().validate(q).error ? [] : [{ id: q }])];
    const { count, rows } = await postDAO.page(where, { page, limit, order: [['createdAt', 'DESC']] });
    return { postsList: rows.map(post => ({ ...s.postJSON(post), hidden: post.hidden })), pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) } };
};

// UC-28 3.1: "keep" on visible content records the conclusion and reason without changing the display
// state; "keep" on restricted content concludes it is not a violation and shows it again.
exports.moderate = async (adminId, postId, action, resolution) => {
    let notice;
    const changed = await postDAO.transaction(async transaction => {
        const post = await postDAO.lockById(s.id(postId), transaction);
        if (!post || post.status === CONTENT_STATUS.DELETED) throw s.error(404, 'Content not found');
        const hide = action === 'hide';
        if (hide && post.hidden) throw s.error(409, 'Content is already hidden');
        const previousStatus = post.status;
        const nextStatus = hide ? CONTENT_STATUS.RESTRICTED : CONTENT_STATUS.ACTIVE;
        const changed = previousStatus !== nextStatus;
        if (changed) await post.update({ status: nextStatus }, { transaction });
        await auditDAO.save({ adminId, targetUserId: post.userId, action: 'MODERATE_CONTENT', details: { decision: action, resolution, postId: post.id, kind: post.kind, previousStatus, status: nextStatus, changed },
            contentId: post.id, previousValue: previousStatus, newValue: nextStatus, reason: resolution }, transaction);
        // Tell the author when the decision hides or restores their content, as a report decision does.
        if (changed) {
            const excerpt = (post.content || '').trim().slice(0, 120);
            const subject = `Your ${post.kind === 'REEL' ? 'reel' : post.kind === 'STORY' ? 'story' : 'post'}${excerpt ? ` “${excerpt}”` : ''}`;
            notice = await notifications.notifySystem({
                senderId: adminId, receiverId: post.userId, type: 'CONTENT_MODERATED', postId: post.id,
                content: hide ? `${subject} was hidden after review: ${resolution}` : `${subject} is visible again after review: ${resolution}`,
            }, transaction);
        }
        return changed;
    });
    if (notice) notifications.emit(notice.receiverId, notice);
    return { status: 200, changed };
};
