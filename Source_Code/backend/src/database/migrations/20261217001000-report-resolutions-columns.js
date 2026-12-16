// Report 3.5.2.4: report_resolutions is identified by resolution_id.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['id', 'resolution_id'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE report_resolutions RENAME COLUMN ${from} TO ${to};`).join('\n');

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
