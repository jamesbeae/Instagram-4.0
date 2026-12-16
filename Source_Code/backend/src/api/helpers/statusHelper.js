// Status values stored in users.status and content.status (report 3.5.2.8, 3.5.2.10).
const USER_STATUS = Object.freeze({ ACTIVE: 'HOAT_DONG', LOCKED: 'BI_KHOA' });
const CONTENT_STATUS = Object.freeze({ ACTIVE: 'HOAT_DONG', RESTRICTED: 'HAN_CHE', DELETED: 'DA_XOA' });

// Report 3.5.2.1 / 3.5.2.4: report lifecycle and the conclusion stored in report_resolutions.
const REPORT_STATUS = Object.freeze({ PENDING: 'CHO_XU_LY', RESOLVED: 'DA_XU_LY', DUPLICATE: 'TRUNG_LAP' });
// Report 3.6.18: the reasons a reporter can choose; details go in reports.description.
const REPORT_REASONS = Object.freeze(['SPAM', 'LUA_DAO', 'QUAY_ROI', 'THU_GHET', 'BAO_LUC', 'NHAY_CAM', 'MAO_DANH', 'KHAC']);
// API decision name -> stored decision and action_taken.
const REPORT_DECISIONS = Object.freeze({
    dismiss: { decision: 'KHONG_VI_PHAM', actionTaken: 'KHONG' },
    'hide-post': { decision: 'VI_PHAM', actionTaken: 'AN_NOI_DUNG' },
    'disable-user': { decision: 'VI_PHAM', actionTaken: 'KHOA_TAI_KHOAN' },
});

module.exports = { USER_STATUS, CONTENT_STATUS, REPORT_STATUS, REPORT_REASONS, REPORT_DECISIONS };
