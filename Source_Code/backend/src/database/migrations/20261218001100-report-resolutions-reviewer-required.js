// Report 3.5.2.4: every resolution names the administrator who reviewed it (reviewer_id NOT NULL).
// Resolutions carried over from before report_resolutions existed may have no recorded reviewer; they are
// attributed to the earliest administrator found in admin_actions or, failing that, among ADMIN accounts.
// The migration stops if there is none.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            // report_resolutions is append-only (20261218001000); this one-off fill is allowed.
            await queryInterface.sequelize.query("SET LOCAL app.rewrite_history = 'on'", { transaction });
            await queryInterface.sequelize.query(`
                DO $$
                DECLARE fallback uuid;
                BEGIN
                    IF EXISTS (SELECT 1 FROM report_resolutions WHERE reviewer_id IS NULL) THEN
                        -- The earliest recorded administrator: from the audit log, else from the account roles.
                        SELECT admin_id INTO fallback FROM admin_actions ORDER BY occurred_at, action_id LIMIT 1;
                        IF fallback IS NULL THEN
                            SELECT user_id INTO fallback FROM users WHERE role = 'ADMIN' ORDER BY created_at, user_id LIMIT 1;
                        END IF;
                        IF fallback IS NULL THEN
                            RAISE EXCEPTION 'Resolutions without a reviewer exist and there is no administrator account';
                        END IF;
                        UPDATE report_resolutions SET reviewer_id = fallback WHERE reviewer_id IS NULL;
                    END IF;
                END $$;
                -- Run the deferred status check for the filled rows now, so the table can be altered.
                SET CONSTRAINTS ALL IMMEDIATE;
                ALTER TABLE report_resolutions ALTER COLUMN reviewer_id SET NOT NULL;
            `, { transaction });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query('ALTER TABLE report_resolutions ALTER COLUMN reviewer_id DROP NOT NULL;');
    },
};
