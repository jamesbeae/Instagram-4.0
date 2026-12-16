// CommentController (report 3.2.1.2): comments and replies.
const { handle } = require('./respond');
const eventSource = require('../helpers/eventSource');
const commentService = require('../services/commentService');

exports.createComment = handle(req => {
    const { postId, parentCommentId, content, requestId } = req.body;
    return commentService.createComment(postId, req.currentUser.id, content, parentCommentId, requestId, eventSource.fromRequest(req));
});
exports.getComments = handle(req => commentService.getComments(req.query.postId, req.currentUser?.id));
exports.updateComment = handle(req => commentService.updateComment(req.currentUser.id, req.params.commentId, req.body.content));
exports.deleteComment = handle(req => commentService.deleteComment(req.currentUser.id, req.params.commentId));
