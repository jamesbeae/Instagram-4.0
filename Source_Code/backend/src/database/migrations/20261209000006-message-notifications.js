// Report UC-18 step 4, 3.3.4 and 3.5.2.16: sending a message creates a notification for the recipient.
// A notification can point to a conversation, and deduplication_key keeps one unread notice per key
// (one per conversation for messages) so retries and bursts of messages do not flood the list.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(`
            ALTER TABLE notifications
                ADD COLUMN conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
                ADD COLUMN deduplication_key VARCHAR(160);
            CREATE UNIQUE INDEX notifications_unread_dedup
                ON notifications (receiver_id, deduplication_key) WHERE NOT read AND deduplication_key IS NOT NULL;
        `);
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(`
            DELETE FROM notifications WHERE type = 'MESSAGE';
            DROP INDEX IF EXISTS notifications_unread_dedup;
            ALTER TABLE notifications DROP COLUMN deduplication_key, DROP COLUMN conversation_id;
        `);
    },
};
