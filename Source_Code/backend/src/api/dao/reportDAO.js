// ReportDAO (report 3.2.3.6): violation reports and their resolutions.
const { Post, Report, ReportResolution, User } = require('../../database/models');
const { REPORT_STATUS } = require('../helpers/statusHelper');

exports.findByRequest = (reporterId, requestId) => Report.findOne({ where: { reporterId, requestId } });
exports.findPending = (reporterId, subject) => Report.findOne({ where: { reporterId, status: REPORT_STATUS.PENDING, ...subject } });
exports.create = (values, transaction) => Report.create(values, { transaction });
exports.lockById = (id, transaction) => Report.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
const account = as => ({ model: User, as, attributes: ['id', 'username'] });
// 3.6.16: each report comes with its reporter and the reported post or account.
exports.listWithResolutions = (limit = 200) => Report.findAll({
    include: [
        { model: ReportResolution, as: 'resolution', include: [account('reviewer')] },
        account('reporter'), account('targetUser'),
        { model: Post, as: 'post', attributes: ['id', 'kind', 'content'], include: [account('user')] },
    ],
    order: [['createdAt', 'DESC']], limit,
});
exports.saveResult = (resolution, transaction) => ReportResolution.create(resolution, { transaction });
exports.updateStatus = (report, status, transaction) => report.update({ status }, { transaction });
exports.count = where => Report.count({ where });
