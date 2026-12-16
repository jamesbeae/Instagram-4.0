// Report 3.5.3: the admin audit log is append-only. Rows cannot be deleted or edited.
// The one change allowed is the ON DELETE SET NULL of content_id, report_id or target_user_id, so the
// referenced content, report or account can still be deleted while the record of the action stays.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            CREATE FUNCTION keep_admin_actions_append_only() RETURNS trigger AS $$
            DECLARE links text[] := ARRAY['content_id', 'report_id', 'target_user_id'];
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    RAISE EXCEPTION 'Admin actions are append-only and cannot be deleted' USING ERRCODE = 'restrict_violation';
                END IF;
                IF (to_jsonb(NEW) - links) IS DISTINCT FROM (to_jsonb(OLD) - links)
                   OR (NEW.content_id IS DISTINCT FROM OLD.content_id AND (
                       pg_trigger_depth() = 1 OR NEW.content_id IS NOT NULL
                       OR EXISTS (SELECT 1 FROM content WHERE content_id = OLD.content_id)))
                   OR (NEW.report_id IS DISTINCT FROM OLD.report_id AND (
                       pg_trigger_depth() = 1 OR NEW.report_id IS NOT NULL
                       OR EXISTS (SELECT 1 FROM violation_reports WHERE report_id = OLD.report_id)))
                   OR (NEW.target_user_id IS DISTINCT FROM OLD.target_user_id AND (
                       pg_trigger_depth() = 1 OR NEW.target_user_id IS NOT NULL
                       OR EXISTS (SELECT 1 FROM users WHERE user_id = OLD.target_user_id))) THEN
                    RAISE EXCEPTION 'Admin actions are append-only and cannot be edited' USING ERRCODE = 'restrict_violation';
                END IF;
                RETURN NEW;
            END $$ LANGUAGE plpgsql;
            CREATE TRIGGER admin_actions_append_only BEFORE UPDATE OR DELETE ON admin_actions
                FOR EACH ROW EXECUTE FUNCTION keep_admin_actions_append_only();
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DROP TRIGGER admin_actions_append_only ON admin_actions;
            DROP FUNCTION keep_admin_actions_append_only();
        `, { transaction }));
    },
};
