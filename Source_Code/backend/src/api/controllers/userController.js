// UserController (report 3.2.1.2): profiles, follows and the creator role.
const Joi = require('joi');
const eventSource = require('../helpers/eventSource');
const { handle } = require('./respond');
const userService = require('../services/userService');
const s = require('../services/socialService');

const noStore = res => res.set({ "Cache-Control": "no-store, no-cache, must-revalidate, private", Pragma: "no-cache", Expires: "0" });
const meSchema = Joi.object({
    username: Joi.string().trim().min(3).max(30).pattern(/^[a-zA-Z0-9._]+$/), email: Joi.string().trim().email().max(254),
    fullName: Joi.string().trim().min(1).max(120), bio: Joi.string().max(2000).allow(''),
    avatar: Joi.string().uri({ scheme: ['http', 'https'] }).allow(null, ''),
    avatarData: Joi.string().pattern(/^data:image\/(png|jpeg|webp);base64,/).max(7000000).allow(null),
}).oxor('avatar', 'avatarData').min(1);

exports.getAllUsers = handle(() => userService.getAllUsers());
exports.getUserProfile = handle((req, res) => {
    noStore(res);
    return userService.getUserProfile(req.query._id, req.currentUser?.id);
});
exports.createFollow = handle(req => userService.createFollow(req.currentUser.id, req.body.userId, eventSource.fromRequest(req)));
exports.deleteFollow = handle(req => userService.deleteFollow(req.currentUser.id, req.body.userId, eventSource.fromRequest(req)));
// PATCH /user/profile (body validated by the route) and PATCH /user/me.
exports.updateProfile = handle((req, res) => {
    noStore(res);
    return userService.updateProfile(req.currentUser.id, req.body);
});
exports.updateMe = handle(req => userService.updateProfile(req.currentUser.id, s.parse(meSchema, req.body)));
exports.becomeCreator = handle(req => userService.becomeCreator(req.currentUser));
