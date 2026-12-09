const commentService = require("../services/commentService");
// Create Comment:
exports.createComment = async (req, res, next) => {
    try {
        const currentUserId = req.currentUser.id;
        const { postId, parentCommentId, content, requestId } = req.body;
        const result = await commentService.createComment(postId, currentUserId, content, parentCommentId, requestId);
        return res.status(result.status).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.likeComment = async (req, res, next) => {
    try { const result = await commentService.likeComment(req.currentUser.id, req.params.commentId); return res.status(result.status).json(result); }
    catch (error) { next(error); }
};
exports.unlikeComment = async (req, res, next) => {
    try { const result = await commentService.unlikeComment(req.currentUser.id, req.params.commentId); return res.status(result.status).json(result); }
    catch (error) { next(error); }
};
exports.deleteComment = async (req, res, next) => {
    try { const result = await commentService.deleteComment(req.currentUser.id, req.params.commentId); return res.status(result.status).json(result); }
    catch (error) { next(error); }
};
exports.updateComment = async (req, res, next) => {
    try { const result = await commentService.updateComment(req.currentUser.id, req.params.commentId, req.body.content); return res.status(result.status).json(result); }
    catch (error) { next(error); }
};
exports.getComments = async (req, res, next) => {
    try {
        const { postId } = req.query;
        const result = await commentService.getComments(postId, req.currentUser?.id);
        return res.status(result.status).json(result);
    }
    catch (error) {
        next(error);
    }
};
