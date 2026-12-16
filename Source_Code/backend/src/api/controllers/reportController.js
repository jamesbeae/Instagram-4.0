// ReportController (report 3.2.1.2): submit reports (UC-23) and resolve them (UC-29).
const Joi = require('joi');
const { handle } = require('./respond');
const reportService = require('../services/reportService');
const s = require('../services/socialService');
const { REPORT_DECISIONS, REPORT_REASONS } = require('../helpers/statusHelper');

const createSchema = Joi.object({
    postId: Joi.string().uuid(), targetUserId: Joi.string().uuid(),
    reason: Joi.string().valid(...REPORT_REASONS).required(),
    description: Joi.string().trim().max(2000).allow('', null), requestId: Joi.string().uuid(),
}).xor('postId', 'targetUserId');
const resolveSchema = Joi.object({
    action: Joi.string().valid(...Object.keys(REPORT_DECISIONS)).required(),
    resolution: Joi.string().trim().min(5).max(1000).required(),
});

exports.createReport = handle(req => reportService.createReport(req.currentUser.id, s.parse(createSchema, req.body)));
exports.listReports = handle(() => reportService.listReports());
exports.resolveReport = handle(req => {
    const { action, resolution } = s.parse(resolveSchema, req.body);
    return reportService.resolveReport(req.currentUser, req.params.id, action, resolution);
});
