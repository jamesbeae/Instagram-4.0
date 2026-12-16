// SaveController (report 3.2.1.2, UC-14): save and unsave posts.
const { handle } = require('./respond');
const eventSource = require('../helpers/eventSource');
const saveService = require('../services/saveService');

exports.save = handle(req => saveService.save(req.currentUser.id, req.params.postId, true, eventSource.fromRequest(req)));
exports.unsave = handle(req => saveService.save(req.currentUser.id, req.params.postId, false, eventSource.fromRequest(req)));
