// VisibilityController (report 3.2.1.2, UC-11, 3.3.8): read and change who may see a published post.
const Joi = require('joi');
const { handle } = require('./respond');
const visibilityService = require('../services/visibilityService');
const s = require('../services/socialService');

const audienceSchema = Joi.object({
    visibility: Joi.string().valid('public', 'group').required(),
    groupId: Joi.when('visibility', { is: 'group', then: Joi.string().uuid().required(), otherwise: Joi.valid(null) }),
});

exports.getVisibility = handle(req => visibilityService.getOptions(req.currentUser.id, req.params.postId));
exports.updateVisibility = handle(req => {
    const { visibility, groupId } = s.parse(audienceSchema, req.body);
    return visibilityService.update(req.currentUser.id, req.params.postId, visibility, groupId);
});
