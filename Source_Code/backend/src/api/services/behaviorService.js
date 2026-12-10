// BehaviorService (report 3.2.1.2): records behaviour events and returns an account's activity.
const behaviorDAO = require('../dao/behaviorDAO');
const s = require('./socialService');

const VIEW_WINDOW_MS = 10 * 60 * 1000;

exports.record = (userId, type, postId, targetUserId, transaction, requestId) =>
    behaviorDAO.save({ userId, type, postId, targetUserId, requestId }, transaction);

// VIEW and SHARE reported by the client. A retried request (same actor and request_id) is recorded
// once (3.5.3), and reloads or scrolling do not inflate views within ten minutes.
exports.recordPostEvent = async (userId, postId, type, requestId) => {
    await s.findPost(postId, userId);
    if (requestId && await behaviorDAO.findByRequest(userId, requestId))
        return { status: 200, duplicate: true };
    if (type !== 'VIEW' || !await behaviorDAO.findRecent(userId, postId, type, new Date(Date.now() - VIEW_WINDOW_MS))) {
        try {
            await exports.record(userId, type, postId, null, undefined, requestId);
        }
        catch (e) {
            // A concurrent retry with the same request_id was recorded first.
            if (requestId && e.name === 'SequelizeUniqueConstraintError') return { status: 200, duplicate: true };
            throw e;
        }
    }
    return { status: 201 };
};

exports.activity = async userId => ({ status: 200, activity: await behaviorDAO.historyOf(userId) });
