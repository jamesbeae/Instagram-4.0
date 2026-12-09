// Status values stored in users.status and posts.status (report 3.5.2.8, 3.5.2.10).
const USER_STATUS = Object.freeze({ ACTIVE: 'HOAT_DONG', LOCKED: 'BI_KHOA' });
const CONTENT_STATUS = Object.freeze({ ACTIVE: 'HOAT_DONG', RESTRICTED: 'HAN_CHE', DELETED: 'DA_XOA' });

module.exports = { USER_STATUS, CONTENT_STATUS };
