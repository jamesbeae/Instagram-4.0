// Report 3.5.2.1 / 3.6.18: a report has a reason chosen from a list and an optional description.
// Earlier reports only had free text: it moves to description and their reason becomes KHAC (other).
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                ALTER TABLE reports ADD COLUMN description TEXT;
                UPDATE reports SET description = reason, reason = 'KHAC';
                ALTER TABLE reports ALTER COLUMN reason TYPE VARCHAR(255);
            `, { transaction });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                ALTER TABLE reports ALTER COLUMN reason TYPE VARCHAR(2000);
                UPDATE reports SET reason = CASE
                    WHEN description IS NULL THEN reason
                    WHEN reason = 'KHAC' THEN LEFT(description, 2000)
                    ELSE LEFT(reason || ': ' || description, 2000) END;
                ALTER TABLE reports DROP COLUMN description;
            `, { transaction });
        });
    },
};
