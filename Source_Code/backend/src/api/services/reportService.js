// ReportService (report 3.2.1.2, UC-23 / UC-29, sequences 3.3.6 and 3.3.7): users report a post or an
// account; administrators conclude each report with a stored resolution.
const reportDAO = require('../dao/reportDAO');
const postDAO = require('../dao/postDAO');
const userDAO = require('../dao/userDAO');
const auditDAO = require('../dao/adminAuditDAO');
const s = require('./socialService');
const notifications = require('./notificationService');
const { USER_STATUS, CONTENT_STATUS, REPORT_STATUS, REPORT_DECISIONS } = require('../helpers/statusHelper');

exports.createReport = async (reporterId, { postId, targetUserId, reason, description, requestId }) => {
    if (requestId) {
        const retried = await reportDAO.findByRequest(reporterId, requestId);
        if (retried) return { status: 200, duplicate: true, report: retried };
    }
    if (postId) await s.findPost(postId, reporterId);
    else if (targetUserId === reporterId) throw s.error(400, 'You cannot report your own account');
    else if (!await userDAO.findById(targetUserId)) throw s.error(404, 'User not found');
    // One pending report per reporter and object (UC-23 4.1).
    const subject = postId ? { postId } : { targetUserId };
    const existing = await reportDAO.findPending(reporterId, subject);
    if (existing) return { status: 200, duplicate: true, report: existing };
    try {
        const { report, notification } = await postDAO.transaction(async transaction => ({
            report: await reportDAO.create({ postId, targetUserId, reason, description: description || null, requestId, reporterId }, transaction),
            notification: await notifications.notifySystem({
                senderId: reporterId, receiverId: reporterId, type: 'REPORT_SUBMITTED', postId: postId || null,
                content: 'Your report was submitted and is awaiting review.',
            }, transaction),
        }));
        notifications.emit(reporterId, notification);
        return { status: 201, report };
    }
    catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            const duplicate = await reportDAO.findPending(reporterId, subject);
            if (duplicate) return { status: 200, duplicate: true, report: duplicate };
        }
        throw error;
    }
};

exports.listReports = async () => ({ reports: await reportDAO.listWithResolutions() });

// 3.5.2.4: the conclusion is its own record and the report moves to resolved. "dismiss" (no violation)
// stores the reason but leaves the reported post or account unchanged.
exports.resolveReport = async (admin, reportId, action, resolution) => {
    let disconnectTargetUserId;
    const sent = [];
    await postDAO.transaction(async transaction => {
        const report = await reportDAO.lockById(s.id(reportId), transaction);
        if (!report) throw s.error(404, 'Report not found');
        if (report.status !== REPORT_STATUS.PENDING) throw s.error(409, 'This report has already been resolved');
        let hiddenPost;
        // 3.5.2.14: the status of the content or account the decision changed, before and after.
        let previousValue = null, newValue = null;
        if (action === 'hide-post') {
            if (!report.postId) throw s.error(400, 'Report has no post');
            hiddenPost = await postDAO.lockById(report.postId, transaction);
            if (!hiddenPost) throw s.error(404, 'Reported post not found');
            // A post its author already deleted stays deleted; the report is still concluded.
            previousValue = newValue = hiddenPost.status;
            if (hiddenPost.status !== CONTENT_STATUS.DELETED) {
                await hiddenPost.update({ status: CONTENT_STATUS.RESTRICTED }, { transaction });
                newValue = CONTENT_STATUS.RESTRICTED;
            }
        }
        if (action === 'disable-user') {
            if (!report.targetUserId || report.targetUserId === admin.id) throw s.error(400, 'Invalid target account');
            const user = await userDAO.findById(report.targetUserId, { transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
            previousValue = user.status;
            newValue = USER_STATUS.LOCKED;
            await user.update({ status: USER_STATUS.LOCKED, tokenVersion: user.tokenVersion + 1, refreshToken: null }, { transaction });
            disconnectTargetUserId = user.id;
        }
        await reportDAO.saveResult({ reportId: report.id, reviewerId: admin.id, ...REPORT_DECISIONS[action], resolutionReason: resolution }, transaction);
        await reportDAO.updateStatus(report, REPORT_STATUS.RESOLVED, transaction);
        await auditDAO.save({ adminId: admin.id, reportId: report.id, targetUserId: report.targetUserId, action: 'RESOLVE_REPORT', details: { decision: action, resolution, postId: report.postId },
            contentId: report.postId, previousValue, newValue, reason: resolution }, transaction);
        sent.push(await notifications.notifySystem({ senderId: admin.id, receiverId: report.reporterId, type: 'REPORT_RESOLVED', postId: report.postId, content: `Your report was reviewed: ${resolution}` }, transaction, admin));
        if (hiddenPost) {
            const excerpt = (hiddenPost.content || '').trim().slice(0, 120);
            sent.push(await notifications.notifySystem({
                senderId: admin.id, receiverId: hiddenPost.userId, type: 'CONTENT_MODERATED', postId: report.postId,
                content: `Your post${excerpt ? ` “${excerpt}”` : ''} was hidden after review: ${resolution}`,
            }, transaction));
        }
    });
    if (disconnectTargetUserId) s.disconnectUser(disconnectTargetUserId);
    sent.forEach(notification => notifications.emit(notification.receiverId, notification));
    return { status: 200 };
};
