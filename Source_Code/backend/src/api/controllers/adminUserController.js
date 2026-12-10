// AdminUserController (report 3.2.1.2, UC-27): account status and role management.
const Joi = require('joi');
const { handle } = require('./respond');
const adminUserService = require('../services/adminUserService');
const s = require('../services/socialService');
const { ROLE_NAMES } = require('../helpers/roleHelper');

const updateSchema = Joi.object({ disabled: Joi.boolean(), role: Joi.string().valid(...ROLE_NAMES) }).min(1);

exports.listUsers = handle(() => adminUserService.listUsers());
exports.listActions = handle(() => adminUserService.listActions());
exports.updateUser = handle(req => adminUserService.updateUser(req.currentUser.id, req.params.id, s.parse(updateSchema, req.body)));
