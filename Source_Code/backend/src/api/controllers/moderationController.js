// ModerationController (report 3.2.1.2, UC-28): content review for administrators.
const Joi = require('joi');
const { handle } = require('./respond');
const moderationService = require('../services/moderationService');
const s = require('../services/socialService');

const listSchema = Joi.object({
    q: Joi.string().trim().max(120).allow(''), kind: Joi.string().valid('all', 'POST', 'STORY', 'REEL').default('all'),
    status: Joi.string().valid('all', 'visible', 'hidden').default('all'),
    page: Joi.number().integer().min(1).max(10000).default(1), limit: Joi.number().integer().min(1).max(100).default(50),
});
const moderateSchema = Joi.object({ action: Joi.string().valid('keep', 'hide').required(), resolution: Joi.string().trim().min(5).max(1000).required() });

exports.listContent = handle(req => moderationService.listContent(s.parse(listSchema, req.query)));
exports.moderate = handle(req => {
    const { action, resolution } = s.parse(moderateSchema, req.body);
    return moderationService.moderate(req.currentUser.id, req.params.id, action, resolution);
});
