// Report 3.5.2.16: notifications use notification_id, recipient_id, related_user_id, content_id, notification_type and text.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['id', 'notification_id'],
    ['sender_id', 'related_user_id'],
    ['receiver_id', 'recipient_id'],
    ['post_id', 'content_id'],
    ['type', 'notification_type'],
    ['content', 'text'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE notifications RENAME COLUMN ${from} TO ${to};`).join('\n');

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(rename(COLUMNS), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(rename(COLUMNS.map(([from, to]) => [to, from])), { transaction }));
    },
};
