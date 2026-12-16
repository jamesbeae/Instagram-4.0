// Report 3.5.2.13: group_members records when an account was added in joined_at.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['created_at', 'joined_at'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE group_members RENAME COLUMN ${from} TO ${to};`).join('\n');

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
