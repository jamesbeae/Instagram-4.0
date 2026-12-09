// ReportDAO (report 3.2.3.6): violation reports and their resolutions.
const { Report, ReportResolution, User } = require('../../database/models');
const { REPORT_STATUS } = require('../helpers/statusHelper');

exports.findByRequest = (reporterId, requestId) => Report.findOne({ where: { reporterId, requestId } });
exports.findPending = (reporterId, subject) => Report.findOne({ where: { reporterId, status: REPORT_STATUS.PENDING, ...subject } });
exports.create = (values, transaction) => Report.create(values, { transaction });
exports.lockById = (id, transaction) => Report.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
exports.listWithResolutions = (limit = 200) => Report.findAll({
    include: [{ model: ReportResolution, as: 'resolution', include: [{ model: User, as: 'reviewer', attributes: ['id', 'username'] }] }],
    order: [['createdAt', 'DESC']], limit,
});
exports.saveResult = (resolution, transaction) => ReportResolution.create(resolution, { transaction });
exports.updateStatus = (report, status, transaction) => report.update({ status }, { transaction });
exports.count = where => Report.count({ where });
