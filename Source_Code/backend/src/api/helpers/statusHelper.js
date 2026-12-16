// Status values stored in users.status and content.status (report 3.5.2.8, 3.5.2.10).
const USER_STATUS = Object.freeze({ ACTIVE: 'active', LOCKED: 'locked' });
const CONTENT_STATUS = Object.freeze({ ACTIVE: 'active', RESTRICTED: 'restricted', DELETED: 'deleted' });
// Report 3.5.2.17: messages.delivery_status.
const MESSAGE_STATUS = Object.freeze({ SENT: 'sent', SEEN: 'seen' });

// Report 3.5.2.1 / 3.5.2.4: report lifecycle and the conclusion stored in report_resolutions.
const REPORT_STATUS = Object.freeze({ PENDING: 'pending', RESOLVED: 'resolved', DUPLICATE: 'duplicate' });
// Report 3.6.18: the reasons a reporter can choose; details go in reports.description.
const REPORT_REASONS = Object.freeze(['SPAM', 'LUA_DAO', 'QUAY_ROI', 'THU_GHET', 'BAO_LUC', 'NHAY_CAM', 'MAO_DANH', 'KHAC']);
// API decision name -> stored decision and action_taken.
const REPORT_DECISIONS = Object.freeze({
    dismiss: { decision: 'no_violation', actionTaken: 'none' },
    'hide-post': { decision: 'violation', actionTaken: 'hide_content' },
    'disable-user': { decision: 'violation', actionTaken: 'lock_account' },
});

module.exports = { USER_STATUS, CONTENT_STATUS, MESSAGE_STATUS, REPORT_STATUS, REPORT_REASONS, REPORT_DECISIONS };
