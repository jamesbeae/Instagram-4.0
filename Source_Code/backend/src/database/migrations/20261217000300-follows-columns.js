// Report 3.5.2.15: follows stores the followed account in followed_user_id and the start of the follow in followed_at.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['following_id', 'followed_user_id'],
    ['created_at', 'followed_at'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE follows RENAME COLUMN ${from} TO ${to};`).join('\n');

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
