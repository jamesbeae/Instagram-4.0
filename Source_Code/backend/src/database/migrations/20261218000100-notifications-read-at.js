// Report 3.5.2.16: notifications record when they were read in read_at (NULL while unread) instead of
// a read flag. Notifications already read get their last update time, the closest value stored so far.
// The one-unread-notice-per-key index is rebuilt on read_at.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE notifications ADD COLUMN read_at TIMESTAMPTZ;
            UPDATE notifications SET read_at = updated_at WHERE read;
            DROP INDEX notifications_unread_dedup;
            ALTER TABLE notifications DROP COLUMN read;
            CREATE UNIQUE INDEX notifications_unread_dedup
                ON notifications (recipient_id, deduplication_key) WHERE read_at IS NULL AND deduplication_key IS NOT NULL;
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE notifications ADD COLUMN read BOOLEAN NOT NULL DEFAULT false;
            UPDATE notifications SET read = true WHERE read_at IS NOT NULL;
            DROP INDEX notifications_unread_dedup;
            ALTER TABLE notifications DROP COLUMN read_at;
            CREATE UNIQUE INDEX notifications_unread_dedup
                ON notifications (recipient_id, deduplication_key) WHERE NOT read AND deduplication_key IS NOT NULL;
        `, { transaction }));
    },
};
