const sequelize = require('../../config/database');

// Lock the unread slot before locking any notification rows. Both message creation and
// read/unread changes share this slot, including when no unread row currently exists.
exports.lockUnreadSlot = (receiverId, key, transaction) => key && sequelize.query(
    'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
    { bind: [`notification-unread:${receiverId}:${key}`], transaction },
);
