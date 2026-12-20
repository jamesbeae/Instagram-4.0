// FeedController (report 3.2.1.2): chronological feeds, stories, explore, reels and For you.
const Joi = require('joi');
const { handle } = require('./respond');
const feedService = require('../services/feedService');
const { feedQuerySchema } = require('../validations/postValidation');
const s = require('../services/socialService');

const recommendationQuery = feedQuerySchema.keys({ feedId: Joi.string().uuid() });

exports.getFeed = handle(req => feedService.getFeed({ ...req.validatedQuery, currentUserId: req.currentUser?.id }));
exports.getPublicFeed = handle(req => feedService.getFeed({ ...req.validatedQuery, currentUserId: req.currentUser.id, publicOnly: true }));
exports.getFollowingFeed = handle(req => feedService.getFollowingFeed({ ...req.validatedQuery, currentUserId: req.currentUser.id }));
exports.getStories = handle(req => feedService.getStories(req.currentUser?.id));
exports.getExplore = handle(req => feedService.getExplore({ ...s.parse(feedQuerySchema, req.query), currentUserId: req.currentUser?.id }));
exports.getReels = handle(req => feedService.getReels({ ...s.parse(feedQuerySchema, req.query), currentUserId: req.currentUser?.id }));
exports.getRecommended = handle(req => feedService.getRecommended(req.currentUser.id, s.parse(recommendationQuery, req.query)));
