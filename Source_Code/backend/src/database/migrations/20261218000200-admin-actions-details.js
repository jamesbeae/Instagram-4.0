// Report 3.5.2.14: admin_actions records the affected content, the value before and after the change
// and the administrator's reason. Earlier entries are filled from their details where possible; an entry
// recorded before a reason was required gets a note saying so, so that reason can be required.
const UUID = "'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'";

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE admin_actions
                ADD COLUMN content_id UUID REFERENCES content(content_id) ON DELETE SET NULL,
                ADD COLUMN previous_value TEXT,
                ADD COLUMN new_value TEXT,
                ADD COLUMN reason TEXT;
            UPDATE admin_actions a SET content_id = (a.details->>'postId')::uuid
             WHERE a.details->>'postId' ~ ${UUID}
               AND EXISTS (SELECT 1 FROM content c WHERE c.content_id = (a.details->>'postId')::uuid);
            UPDATE admin_actions SET previous_value = details->>'previousStatus', new_value = details->>'status'
             WHERE action_type = 'MODERATE_CONTENT';
            UPDATE admin_actions SET reason = COALESCE(NULLIF(btrim(details->>'reason'), ''), NULLIF(btrim(details->>'resolution'), ''),
                'Recorded before a reason was required.');
            ALTER TABLE admin_actions ALTER COLUMN reason SET NOT NULL;
            CREATE INDEX admin_actions_content_id_idx ON admin_actions (content_id) WHERE content_id IS NOT NULL;
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DROP INDEX admin_actions_content_id_idx;
            ALTER TABLE admin_actions DROP COLUMN content_id, DROP COLUMN previous_value, DROP COLUMN new_value, DROP COLUMN reason;
        `, { transaction }));
    },
};
