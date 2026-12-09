// SearchController (report 3.2.1.2, UC-04): accounts and posts the user may see.
const Joi = require('joi');
const { handle } = require('./respond');
const searchService = require('../services/searchService');
const s = require('../services/socialService');

const searchSchema = Joi.object({
    q: Joi.string().trim().min(1).max(120).required(), scope: Joi.string().valid('users', 'posts').default('users'),
    page: Joi.number().integer().min(1).max(10000).default(1), limit: Joi.number().integer().min(1).max(20).default(10),
});

exports.search = handle(req => searchService.search(req.currentUser?.id, s.parse(searchSchema, req.query)));
