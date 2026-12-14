// StatisticsController (report 3.2.1.2): creator analytics (UC-24) and system statistics (UC-30).
const Joi = require('joi');
const { handle } = require('./respond');
const statisticsService = require('../services/statisticsService');
const s = require('../services/socialService');

const day = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);
const creatorSchema = Joi.object({ from: day, to: day, postId: Joi.string().uuid(), kind: Joi.string().valid('POST', 'STORY', 'REEL') });
const systemSchema = Joi.object({ from: day, to: day, category: Joi.string().valid('all', 'accounts', 'content', 'interactions', 'reports').default('all') });

exports.creatorAnalytics = handle(req => statisticsService.creatorAnalytics(req.currentUser.id, s.parse(creatorSchema, req.query)));
exports.systemStats = handle(req => statisticsService.systemStats(s.parse(systemSchema, req.query)));
