// Report 3.5.2.2: comments are identified by comment_id and store their content and text in content_id and text.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['id', 'comment_id'],
    ['post_id', 'content_id'],
    ['content', 'text'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE comments RENAME COLUMN ${from} TO ${to};`).join('\n');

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
