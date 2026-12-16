// Report 3.5.2.17: messages are identified by message_id and store their text and send time in text and sent_at.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['id', 'message_id'],
    ['contents', 'text'],
    ['created_at', 'sent_at'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE messages RENAME COLUMN ${from} TO ${to};`).join('\n');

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
