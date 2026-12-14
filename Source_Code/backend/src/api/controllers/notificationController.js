// NotificationController (report 3.2.1.2, UC-20): list and update the user's notifications.
const Joi = require('joi');
const { handle } = require('./respond');
const notificationService = require('../services/notificationService');
const s = require('../services/socialService');

const readSchema = Joi.object({ read: Joi.boolean().strict().default(true) });

exports.getNotifications = handle(req => notificationService.getAllNotifications(req.currentUser.id));
exports.setRead = handle(req => notificationService.setRead(req.currentUser.id, req.params.id, s.parse(readSchema, req.body ?? {}).read));
exports.markAllRead = handle(req => notificationService.markAllRead(req.currentUser.id));
exports.dismiss = handle(req => notificationService.dismiss(req.currentUser.id, req.params.id));
