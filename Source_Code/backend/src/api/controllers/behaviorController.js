// BehaviorController (report 3.2.1.2): view/share events reported by the client and the activity history.
const Joi = require('joi');
const { handle } = require('./respond');
const behaviorService = require('../services/behaviorService');
const s = require('../services/socialService');

const eventSchema = Joi.object({ type: Joi.string().valid('VIEW', 'SHARE').required(), requestId: Joi.string().uuid() });

exports.recordPostEvent = handle(req => {
    const { type, requestId } = s.parse(eventSchema, req.body);
    return behaviorService.recordPostEvent(req.currentUser.id, req.params.postId, type, requestId);
});
exports.activity = handle(req => behaviorService.activity(req.currentUser.id));
