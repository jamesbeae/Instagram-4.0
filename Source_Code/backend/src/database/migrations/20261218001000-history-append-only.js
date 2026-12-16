// Report 3.5.3: behaviour history and report resolutions are append-only, like admin_actions. A row cannot be
// edited or deleted directly. Changes made by a foreign key action (pg_trigger_depth() > 1), such as the
// cascade when an account or a report is deleted, are still allowed. A data migration that rewrites stored
// values sets app.rewrite_history = 'on' for its own transaction (SET LOCAL).
const TABLES = ['behavior_events', 'report_resolutions'];

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            CREATE FUNCTION keep_history_append_only() RETURNS trigger AS $$
            BEGIN
                IF pg_trigger_depth() > 1 OR current_setting('app.rewrite_history', true) = 'on' THEN
                    RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
                END IF;
                RAISE EXCEPTION '% is append-only and cannot be %', TG_TABLE_NAME,
                    CASE TG_OP WHEN 'DELETE' THEN 'deleted' ELSE 'edited' END
                    USING ERRCODE = 'restrict_violation';
            END $$ LANGUAGE plpgsql;
            ${TABLES.map(table => `CREATE TRIGGER ${table}_append_only BEFORE UPDATE OR DELETE ON ${table}
                FOR EACH ROW EXECUTE FUNCTION keep_history_append_only();`).join('\n')}
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ${TABLES.map(table => `DROP TRIGGER ${table}_append_only ON ${table};`).join('\n')}
            DROP FUNCTION keep_history_append_only();
        `, { transaction }));
    },
};
