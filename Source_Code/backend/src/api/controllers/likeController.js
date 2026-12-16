const likeService = require("../services/likeService");
const eventSource = require('../helpers/eventSource');

// Create Like:
exports.createLikePost = async (req, res, next) => {
    try {
        const currentUserId = req.currentUser.id;
        const { postId } = req.body;
        const result = await likeService.createLikePost(currentUserId, postId, eventSource.fromRequest(req));
        return res.status(result.status).json(result);
    } catch (error) {
        next(error);
    }
};

// Delete Like:
exports.deleteLikePost = async (req, res, next) => {
    try {
        const currentUserId = req.currentUser.id;
        const { postId } = req.body;
        const result = await likeService.deleteLikePost(currentUserId, postId, eventSource.fromRequest(req));
        return res.status(result.status).json(result);
    } catch (error) {
        next(error);
    }
};
