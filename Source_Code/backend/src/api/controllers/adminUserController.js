// AdminUserController (report 3.2.1.2, UC-27): account status and role management.
const Joi = require('joi');
const { handle } = require('./respond');
const adminUserService = require('../services/adminUserService');
const s = require('../services/socialService');
const { ROLE_NAMES } = require('../helpers/roleHelper');

// 3.6.14: a role or status change always carries the administrator's reason.
const updateSchema = Joi.object({
    disabled: Joi.boolean(), role: Joi.string().valid(...ROLE_NAMES),
    reason: Joi.string().trim().min(5).max(1000).required(),
}).or('disabled', 'role');

exports.listUsers = handle(req => adminUserService.listUsers(req.query.id));
exports.listActions = handle(() => adminUserService.listActions());
exports.updateUser = handle(req => adminUserService.updateUser(req.currentUser.id, req.params.id, s.parse(updateSchema, req.body)));
