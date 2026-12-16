// Report 3.5.2.14: admin_actions use action_id, action_type and occurred_at.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['id', 'action_id'],
    ['action', 'action_type'],
    ['created_at', 'occurred_at'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE admin_actions RENAME COLUMN ${from} TO ${to};`).join('\n');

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
