// Report 3.5.2.9: behavior_events records where each event happened in source (for example FOR_YOU).
// Events recorded before this column existed get OTHER; the application supplies the value from now on.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE behavior_events ADD COLUMN source VARCHAR(50) NOT NULL DEFAULT 'OTHER';
            ALTER TABLE behavior_events ALTER COLUMN source DROP DEFAULT;
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query('ALTER TABLE behavior_events DROP COLUMN source;');
    },
};
