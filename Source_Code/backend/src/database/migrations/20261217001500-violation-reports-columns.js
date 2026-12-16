// Report 3.5.2.1: violation_reports uses report_id, content_id, reported_user_id and submitted_at.
// Rows, keys, indexes and foreign keys stay; only the column names change. The status check reads the
// report key, so its function is defined again.
const COLUMNS = [
    ['id', 'report_id'],
    ['post_id', 'content_id'],
    ['target_user_id', 'reported_user_id'],
    ['created_at', 'submitted_at'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE violation_reports RENAME COLUMN ${from} TO ${to};`).join('\n');
const statusCheck = key => `
    CREATE OR REPLACE FUNCTION check_report_resolution() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
        target UUID;
        current_status VARCHAR(20);
        resolved BOOLEAN;
    BEGIN
        IF TG_TABLE_NAME = 'violation_reports' THEN
            target := NEW.${key};
        ELSIF TG_OP = 'DELETE' THEN
            target := OLD.report_id;
        ELSE
            target := NEW.report_id;
        END IF;
        SELECT status INTO current_status FROM violation_reports WHERE ${key} = target;
        IF NOT FOUND THEN RETURN NULL; END IF;
        resolved := EXISTS (SELECT 1 FROM report_resolutions WHERE report_id = target);
        IF (current_status = 'resolved') <> resolved THEN
            RAISE EXCEPTION 'Report % status % does not match its resolution', target, current_status
                USING ERRCODE = 'check_violation';
        END IF;
        RETURN NULL;
    END;
    $$;
`;

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(rename(COLUMNS) + statusCheck('report_id'), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(rename(COLUMNS.map(([from, to]) => [to, from])) + statusCheck('id'), { transaction }));
    },
};
