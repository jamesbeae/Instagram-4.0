// Report 3.5.2.1: violation reports are stored in violation_reports.
// Rows are kept. Constraints, indexes and the status trigger named after the old table are renamed
// with it, and the trigger function that reads the table is defined again for the new name.
const renameTable = (from, to) => `
    ALTER TABLE ${from} RENAME TO ${to};
    DO $$
    DECLARE item record;
    BEGIN
        FOR item IN SELECT conname FROM pg_constraint
                     WHERE conrelid = '${to}'::regclass AND contype <> 't' AND conname LIKE '${from}\\_%' LOOP
            EXECUTE format('ALTER TABLE ${to} RENAME CONSTRAINT %I TO %I', item.conname, '${to}' || substr(item.conname, ${from.length + 1}));
        END LOOP;
        FOR item IN SELECT indexname FROM pg_indexes
                     WHERE schemaname = 'public' AND tablename = '${to}' AND indexname LIKE '${from}\\_%' LOOP
            EXECUTE format('ALTER INDEX %I RENAME TO %I', item.indexname, '${to}' || substr(item.indexname, ${from.length + 1}));
        END LOOP;
    END $$;

    CREATE OR REPLACE FUNCTION check_report_resolution() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
        target UUID;
        current_status VARCHAR(20);
        resolved BOOLEAN;
    BEGIN
        IF TG_TABLE_NAME = '${to}' THEN
            target := NEW.id;
        ELSIF TG_OP = 'DELETE' THEN
            target := OLD.report_id;
        ELSE
            target := NEW.report_id;
        END IF;
        SELECT status INTO current_status FROM ${to} WHERE id = target;
        IF NOT FOUND THEN RETURN NULL; END IF;
        resolved := EXISTS (SELECT 1 FROM report_resolutions WHERE report_id = target);
        IF (current_status = 'resolved') <> resolved THEN
            RAISE EXCEPTION 'Report % status % does not match its resolution', target, current_status
                USING ERRCODE = 'check_violation';
        END IF;
        RETURN NULL;
    END;
    $$;
    DROP TRIGGER ${from}_status_matches_resolution ON ${to};
    CREATE CONSTRAINT TRIGGER ${to}_status_matches_resolution AFTER INSERT OR UPDATE OF status ON ${to}
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_report_resolution();
`;

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(renameTable('reports', 'violation_reports'), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(renameTable('violation_reports', 'reports'), { transaction }));
    },
};
