// SearchService (report 3.2.1.2, UC-04): accounts, or posts the searcher may view (BR-04).
const userDAO = require('../dao/userDAO');
const postDAO = require('../dao/postDAO');
const social = require('./socialService');
const access = require('./accessService');

exports.search = async (userId, { q, scope, page, limit }) => {
    let users = [], posts = [], total = 0;
    if (scope === 'users') {
        const result = await userDAO.searchActive(q, { page, limit });
        users = result.rows.map(social.safeUser); total = result.count;
    } else {
        const result = await postDAO.searchByContent(q, access.visibleWhere(userId), { page, limit });
        posts = result.rows.map(post => social.postJSON(post, userId)); total = result.count;
    }
    return { status: 200, users, postsList: posts, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};
