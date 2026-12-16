// SaveService (report 3.2.1.2): save and unsave posts; each change is a behaviour event.
const saveDAO = require('../dao/saveDAO');
const postDAO = require('../dao/postDAO');
const s = require('./socialService');
const behavior = require('./behaviorService');

exports.save = async (userId, postId, saving, source) => {
    // Unsaving stays allowed so a story saved before this rule can still be removed.
    if (saving) await s.findInteractivePost(postId, userId);
    else await s.findPost(postId, userId);
    await postDAO.transaction(async transaction => {
        if (saving) {
            const [, created] = await saveDAO.save(userId, postId, transaction);
            if (created) await behavior.record(userId, 'SAVE', postId, null, transaction, undefined, source);
        } else if (await saveDAO.unsave(userId, postId, transaction)) {
            await behavior.record(userId, 'UNSAVE', postId, null, transaction, undefined, source);
        }
    });
    return { status: 200, isSaved: saving };
};
