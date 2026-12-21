// PostDAO (report 3.2.1.2): contents (posts, stories, reels) and their attachments.
const { Op, literal, QueryTypes } = require('sequelize');
const { sequelize, User, Post, Like, Comment, Save, MediaAttachment, Group } = require('../../database/models');
const { CONTENT_STATUS } = require('../helpers/statusHelper');

// Associations loaded whenever a post is returned to a client.
const includes = exports.includes = [
    { model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar', 'bio'] },
    { model: Like, as: 'likes' },
    { model: Comment, as: 'comments', include: [{ model: User, as: 'user', attributes: ['id', 'username', 'fullName', 'avatar', 'bio'] }] },
    { model: Save, as: 'saves' },
    { model: MediaAttachment, as: 'attachments', attributes: ['id', 'url', 'mediaType', 'sortOrder'] },
    { model: Group, as: 'group', attributes: ['id', 'name'] },
];
// Reels show Reels plus regular posts that contain a video attachment.
const hasVideo = exports.hasVideo = literal(`EXISTS (SELECT 1 FROM media_attachments va WHERE va.content_id = "Post"."content_id" AND va.media_type = 'VIDEO')`);
exports.reelScope = { [Op.or]: [{ kind: 'REEL' }, { [Op.and]: [{ kind: 'POST' }, hasVideo] }] };
exports.notDeleted = { status: { [Op.ne]: CONTENT_STATUS.DELETED } };

exports.findById = (id, options = {}) => Post.findByPk(id, options);
exports.findWithDetails = id => Post.findByPk(id, { include: includes });
exports.findByRequest = (userId, requestId) => Post.findOne({ where: { userId, requestId }, attributes: ['id'] });
exports.lockById = (id, transaction) => Post.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
exports.findAll = (where, options = {}) => Post.findAll({ where, include: includes, ...options });
exports.page = (where, { page, limit, order = [['createdAt', 'DESC'], ['id', 'DESC']] }) => Post.findAndCountAll({
    where, include: includes, distinct: true, order, limit, offset: (page - 1) * limit,
});
exports.count = where => Post.count({ where });
exports.create = (values, transaction) => Post.create(values, { transaction });
exports.findForAnalytics = where => Post.findAll({
    where, attributes: ['id', 'content', 'kind', 'createdAt'], order: [['createdAt', 'DESC']],
    include: [{ model: MediaAttachment, as: 'attachments', attributes: ['id', 'url', 'mediaType', 'sortOrder'] }],
});
exports.listOwnForAnalytics = where => Post.findAll({ where, attributes: ['id', 'content', 'kind', 'createdAt'], order: [['createdAt', 'DESC']] });

exports.attachments = (postId, transaction) => MediaAttachment.findAll({ where: { postId }, order: [['sortOrder', 'ASC']], transaction });
exports.addAttachments = (rows, transaction) => (rows.length ? MediaAttachment.bulkCreate(rows, { transaction }) : Promise.resolve([]));
exports.removeAttachments = (postId, transaction) => MediaAttachment.destroy({ where: { postId }, transaction });
exports.findAttachmentsByFile = filename => MediaAttachment.findAll({
    where: { [Op.or]: [{ localFile: filename }, { assetId: filename }] },
    include: [{ model: Post, as: 'post', required: true }],
});
exports.transaction = callback => sequelize.transaction(callback);
// Posts whose caption contains q (literal, case-insensitive) within the given visibility scope.
exports.searchByContent = (q, scope, { page, limit }) => Post.findAndCountAll({
    where: { kind: 'POST', [Op.and]: [scope, sequelize.where(sequelize.fn('strpos', sequelize.fn('lower', sequelize.col('Post.text')), q.toLowerCase()), { [Op.gt]: 0 })] },
    include: includes.map(item => item.as === 'user' ? { ...item, required: true, where: { status: 'active' } } : item),
    distinct: true, order: [['createdAt', 'DESC'], ['id', 'DESC']], limit, offset: (page - 1) * limit,
});

// Candidates and the final page use the same visibility rules at their respective query times.
const newestFirst = [['createdAt', 'DESC'], ['id', 'DESC']];
// Only current likes by this viewer affect placement. Historical LIKE events still inform ranking.
const viewerLiked = userId => literal(`EXISTS (
    SELECT 1 FROM content_likes l
    WHERE l.content_id = "Post"."content_id" AND l.user_id = ${sequelize.escape(userId)}
)`);

exports.likedPostIds = async userId => (await Like.findAll({
    where: { userId }, attributes: ['postId'], raw: true,
})).map(like => like.postId);

exports.publicForYouPage = async (where, likedIds, { page, limit }) => {
    const order = likedIds.length
        ? [[literal('"Post"."content_id" IN (' + likedIds.map(id => sequelize.escape(id)).join(',') + ')'), 'ASC'], ...newestFirst]
        : newestFirst;
    // Order before LIMIT, then load associations for just this page and recheck visibility.
    const { count, rows } = await Post.findAndCountAll({
        where, attributes: ['id'], raw: true, limit, offset: (page - 1) * limit,
        order,
    });
    if (!rows.length) return { count, rows };
    const posts = await exports.visibleByIds(where, rows.map(row => row.id));
    const byId = new Map(posts.map(post => [post.id, post]));
    return { count, rows: rows.map(row => byId.get(row.id)).filter(Boolean) };
};

exports.eligibleCandidates = async (where, info, userId) => {
    const rankingFields = ['id', 'userId', 'content', 'createdAt', 'visibility', [viewerLiked(userId), 'viewerLiked']];
    const limit = Math.min(1000, Math.max(10, Math.trunc(Number(info.candidate_limit)) || 1000));
    const anchors = info.als_ready && Array.isArray(info.anchor_ids)
        ? [...new Set(info.anchor_ids.slice(0, 1000).filter(id =>
            typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)))]
        : [];
    const recent = await Post.findAll({ where, attributes: rankingFields, order: newestFirst, limit, raw: true });
    if (!anchors.length || recent.length < limit) return recent;

    // Keep the newest 75%. Fill up to 25% from eligible anchors in popularity order.
    const slots = Math.floor(limit / 4);
    const selected = recent.slice(0, limit - slots);
    const used = new Set(selected.map(post => post.id));
    const anchorRows = await Post.findAll({
        where: { ...where, id: { [Op.in]: anchors.filter(id => !used.has(id)) } },
        attributes: rankingFields, raw: true,
        order: [[literal('array_position(ARRAY[' + anchors.map(id => sequelize.escape(id)).join(',') +
            ']::uuid[], "Post"."content_id")'), 'ASC']], limit: slots,
    });
    for (const post of [...anchorRows, ...recent.slice(limit - slots)]) {
        if (selected.length >= limit) break;
        if (!used.has(post.id)) selected.push(post);
        used.add(post.id);
    }
    return selected;
};

exports.forRanking = async (history, candidates, alsReady) => {
    const likes = new Map();
    const histories = Object.create(null);
    if (alsReady && candidates.length) {
        const rows = await Like.findAll({
            where: { postId: { [Op.in]: [...candidates, ...history].map(post => post.id) } },
            include: [{ model: User, as: 'user', attributes: [], required: true, where: { status: 'active' } }],
            attributes: ['userId', 'postId'],
            raw: true,
        });
        const likers = new Set();
        for (const { userId: liker, postId } of rows) {
            if (!likes.has(postId)) likes.set(postId, []);
            likes.get(postId).push(liker);
            likers.add(liker);
        }
        if (likers.size) {
            const rows = await sequelize.query(`
                SELECT user_id AS "userId", post_id AS "postId"
                FROM (
                    SELECT l.user_id, l.content_id AS post_id,
                           row_number() OVER (PARTITION BY l.user_id ORDER BY l.liked_at DESC, l.content_id DESC) AS position
                    FROM content_likes l JOIN content p ON p.content_id=l.content_id JOIN users author ON author.user_id=p.author_id
                    WHERE l.user_id = ANY($likers::uuid[]) AND p.content_type='POST' AND p.visibility='public'
                      AND p.status='active' AND author.status='active' AND (p.expires_at IS NULL OR p.expires_at > now())
                ) history WHERE position <= 20
            `, { bind: { likers: [...likers] }, type: QueryTypes.SELECT });
            for (const { userId: liker, postId } of rows) (histories[liker] ??= []).push(postId);
        }
    }
    const serialize = post => ({
        id: post.id, text: post.content ?? '', published_minute: Math.floor(new Date(post.createdAt).getTime() / 60000),
        visibility: post.visibility, liker_ids: likes.get(post.id) ?? [],
    });
    return { liked_posts: history.map(serialize), candidates: candidates.map(serialize), liker_histories: histories };
};

exports.visibleByIds = (scope, ids) => Post.findAll({
    where: { ...scope, id: { [Op.in]: ids } }, include: includes,
});
