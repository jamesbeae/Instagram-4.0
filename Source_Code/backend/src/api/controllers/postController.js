// PostController (report 3.2.1.2): create, read, edit and delete posts, stories and reels.
const Joi = require('joi');
const { handle } = require('./respond');
const postService = require('../services/postService');
const s = require('../services/socialService');

const updateSchema = Joi.object({
    content: Joi.string().trim().min(1).max(2200), mediaUrl: Joi.string().trim().uri({ scheme: ['http', 'https'] }).max(2048),
    visibility: Joi.string().valid('public', 'followers', 'group'), groupId: Joi.string().uuid().allow(null),
}).min(1);

exports.createPost = handle(req => {
    const { mediaUrl, photoVideoList, kind, visibility, groupId, requestId } = req.body;
    return postService.createPost({
        content: req.body.content ?? req.body.caption, mediaUrl, photoVideoList, kind, visibility, groupId, requestId,
        userId: req.currentUser.id,
    });
});
exports.getPostDetail = handle(req => postService.getPostDetail(req.params.postId, req.currentUser?.id));
exports.deletePost = handle(req => postService.deletePost({ postId: req.params.postId, userId: req.currentUser.id }));
// Content, media and audience changes (UC-09 / UC-11); the audience is checked by VisibilityService.
exports.updatePost = handle(req => postService.updatePost({ postId: req.params.postId, userId: req.currentUser.id, ...s.parse(updateSchema, req.body) }));
