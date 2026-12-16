// 20261123000001 kept a copy of the list members it removed, only for its own rollback.
// Nothing in the application reads that copy, so the table is dropped.
module.exports = {
    async up(queryInterface) {
        await queryInterface.dropTable('group_members_follow_cleanup_backup');
    },

    // Recreates the empty table so that 20261123000001 can still be rolled back; the copied rows are not restored.
    async down(queryInterface) {
        await queryInterface.sequelize.query(`
            CREATE TABLE group_members_follow_cleanup_backup (
                group_id UUID NOT NULL,
                user_id UUID NOT NULL,
                PRIMARY KEY (group_id, user_id)
            )
        `);
    },
};
