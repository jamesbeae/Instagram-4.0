// StatisticsService (report 3.2.1.2, UC-24 / UC-30): content statistics for creators (their own posts
// only, BR-08) and system statistics for administrators.
const { Op } = require('sequelize');
const userDAO = require('../dao/userDAO');
const postDAO = require('../dao/postDAO');
const followDAO = require('../dao/followDAO');
const likeDAO = require('../dao/likeDAO');
const commentDAO = require('../dao/commentDAO');
const saveDAO = require('../dao/saveDAO');
const behaviorDAO = require('../dao/behaviorDAO');
const reportDAO = require('../dao/reportDAO');
const s = require('./socialService');
const { USER_STATUS, CONTENT_STATUS, REPORT_STATUS } = require('../helpers/statusHelper');

const validDate = value => !value || (!Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value);
// Inclusive [from, to] calendar range as a createdAt condition, or undefined when no range is given.
const dateRange = ({ from, to }) => {
    if (!validDate(from) || !validDate(to) || (from && to && from > to)) throw s.error(400, 'Choose a valid date range');
    if (!from && !to) return undefined;
    return {
        ...(from ? { [Op.gte]: new Date(`${from}T00:00:00.000Z`) } : {}),
        ...(to ? { [Op.lt]: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + 86400000) } : {}),
    };
};
const DAILY_METRIC = { VIEW: 'views', SHARE: 'shares', LIKE: 'likes', COMMENT_LIKE: 'likes', COMMENT: 'comments', COMMENT_REPLY: 'comments', SAVE: 'saves' };

exports.creatorAnalytics = async (creatorId, query) => {
    const createdAt = dateRange(query);
    const own = { userId: creatorId, kind: { [Op.in]: ['POST', 'STORY', 'REEL'] }, ...postDAO.notDeleted };
    const availablePosts = (await postDAO.listOwnForAnalytics(own)).map(p => ({ id: p.id, caption: p.content, kind: p.kind, createdAt: p.createdAt }));
    const where = { ...own, ...(query.postId && { id: query.postId }), ...(query.kind && { kind: query.kind }), ...(createdAt && { createdAt }) };
    const posts = await postDAO.findForAnalytics(where);
    const ids = posts.map(p => p.id);
    const [events, likes, comments, saves] = await Promise.all([
        behaviorDAO.forPosts(ids, createdAt), likeDAO.forPosts(ids, createdAt), commentDAO.forPosts(ids, createdAt), saveDAO.forPosts(ids, createdAt),
    ]);
    const countFor = (items, postId) => items.filter(item => item.postId === postId).length;
    const daily = new Map();
    for (const event of events) {
        const metric = DAILY_METRIC[event.type];
        if (!metric || !event.createdAt) continue;
        const date = new Date(event.createdAt).toISOString().slice(0, 10);
        const day = daily.get(date) || { date, views: 0, likes: 0, comments: 0, saves: 0, shares: 0 };
        day[metric] += 1;
        daily.set(date, day);
    }
    return {
        posts: posts.map(post => {
            const { id, caption, photoVideo } = s.postJSON(post);
            const firstMedia = photoVideo[0];
            return {
                id, caption, kind: post.kind, createdAt: post.createdAt,
                preview: firstMedia?.url ? { url: firstMedia.url, type: firstMedia.type } : null,
                likes: countFor(likes, id), comments: countFor(comments, id), saves: countFor(saves, id),
                views: events.filter(event => event.postId === id && event.type === 'VIEW').length,
                shares: events.filter(event => event.postId === id && event.type === 'SHARE').length,
            };
        }),
        availablePosts,
        dailyActivity: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
};

exports.systemStats = async query => {
    const createdAt = dateRange(query);
    const range = createdAt ? { createdAt } : {};
    const visible = { ...range, status: CONTENT_STATUS.ACTIVE };
    const [users, activeUsers, disabledUsers, posts, stories, reels, openReports, resolvedReports, follows, likes, comments, saves, behaviorEvents] = await Promise.all([
        userDAO.count(range), userDAO.count({ ...range, status: USER_STATUS.ACTIVE }), userDAO.count({ ...range, status: USER_STATUS.LOCKED }),
        postDAO.count({ ...visible, kind: 'POST' }), postDAO.count({ ...visible, kind: 'STORY' }), postDAO.count({ ...visible, ...postDAO.reelScope }),
        reportDAO.count({ ...range, status: REPORT_STATUS.PENDING }), reportDAO.count({ ...range, status: REPORT_STATUS.RESOLVED }),
        followDAO.count(range), likeDAO.count(range), commentDAO.count(range), saveDAO.count(range), behaviorDAO.count(range),
    ]);
    return { category: query.category, from: query.from || null, to: query.to || null, users, activeUsers, disabledUsers, posts, stories, reels, openReports, resolvedReports, follows, likes, comments, saves, behaviorEvents };
};
