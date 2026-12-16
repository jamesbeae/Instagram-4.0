// Report 3.5.2.7: relationship_groups is identified by group_id.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['id', 'group_id'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE relationship_groups RENAME COLUMN ${from} TO ${to};`).join('\n');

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
