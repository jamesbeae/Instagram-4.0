// Report 3.5.2.9: behavior_events uses event_id, actor_id, event_type, occurred_at and content_id.
// Rows, keys, indexes and foreign keys stay; only the column names change.
const COLUMNS = [
    ['id', 'event_id'],
    ['user_id', 'actor_id'],
    ['type', 'event_type'],
    ['created_at', 'occurred_at'],
    ['post_id', 'content_id'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE behavior_events RENAME COLUMN ${from} TO ${to};`).join('\n');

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
