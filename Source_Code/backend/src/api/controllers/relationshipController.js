// RelationshipController (report 3.2.1.2, UC-17): the user's relation lists.
const Joi = require('joi');
const { handle } = require('./respond');
const relationshipService = require('../services/relationshipService');
const s = require('../services/socialService');

const nameSchema = Joi.object({ name: Joi.string().trim().min(1).max(100).required() });
const memberSchema = Joi.object({ userId: Joi.string().uuid().required() });
const memberIds = Joi.array().items(Joi.string().uuid()).max(500);
// UC-17 / 3.6.10: a list is created, and edited, with its name and members in one form.
const createSchema = Joi.object({ name: nameSchema.extract('name'), memberIds: memberIds.default([]) });
const saveSchema = Joi.object({ name: nameSchema.extract('name'), memberIds: memberIds.required() });

exports.list = handle(req => relationshipService.list(req.currentUser.id));
exports.eligibleMembers = handle(req => relationshipService.eligibleMembers(req.currentUser.id));
exports.create = handle(req => {
    const { name, memberIds } = s.parse(createSchema, req.body);
    return relationshipService.create(req.currentUser.id, name, memberIds);
});
exports.save = handle(req => {
    const { name, memberIds } = s.parse(saveSchema, req.body);
    return relationshipService.save(req.currentUser.id, req.params.id, name, memberIds);
});
exports.rename = handle(async req => {
    await relationshipService.ownedGroup(req.currentUser.id, req.params.id);
    return relationshipService.rename(req.currentUser.id, req.params.id, s.parse(nameSchema, req.body).name);
});
exports.addMember = handle(async req => {
    await relationshipService.ownedGroup(req.currentUser.id, req.params.id);
    return relationshipService.addMember(req.currentUser.id, req.params.id, s.parse(memberSchema, req.body).userId);
});
exports.removeMember = handle(req => relationshipService.removeMember(req.currentUser.id, req.params.id, req.params.userId));
exports.remove = handle(req => relationshipService.remove(req.currentUser.id, req.params.id));
