// Report 3.5.2.6: content_likes references the liked content in content_id and records the time in liked_at.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['post_id', 'content_id'],
    ['created_at', 'liked_at'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE content_likes RENAME COLUMN ${from} TO ${to};`).join('\n');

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
