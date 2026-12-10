// SuggestionService (report 3.2.1.2, FR-16 / UC-22): suggest active accounts the user does not follow,
// ranked by shared interest (see UserDAO.suggestionsFor). Without any signal the newest accounts come first.
const userDAO = require('../dao/userDAO');
const s = require('./socialService');

const SUGGESTION_LIMIT = 50;
exports.suggestedUsers = async userId => {
    const users = await userDAO.suggestionsFor(userId, SUGGESTION_LIMIT);
    return { status: 200, users: users.map(user => ({ ...s.safeUser(user), score: Number(user.score) })) };
};
