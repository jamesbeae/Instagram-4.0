// Require a reviewer on new resolutions. Preserve unknown or ambiguous legacy attribution.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query("SET LOCAL app.rewrite_history = 'on'", { transaction });
            await queryInterface.sequelize.query(`
                WITH recorded_reviewers AS (
                    SELECT report_id, (array_agg(DISTINCT admin_id))[1] AS reviewer_id
                    FROM admin_actions
                    WHERE action_type = 'RESOLVE_REPORT' AND report_id IS NOT NULL
                    GROUP BY report_id
                    HAVING count(DISTINCT admin_id) = 1
                )
                UPDATE report_resolutions AS resolution
                SET reviewer_id = recorded_reviewers.reviewer_id
                FROM recorded_reviewers
                WHERE resolution.report_id = recorded_reviewers.report_id
                    AND resolution.reviewer_id IS NULL;

                SET CONSTRAINTS ALL IMMEDIATE;
                CREATE FUNCTION require_resolution_reviewer() RETURNS trigger AS $$
                BEGIN
                    IF NEW.reviewer_id IS NULL THEN
                        RAISE EXCEPTION 'New report resolutions require a reviewer' USING ERRCODE = 'not_null_violation';
                    END IF;
                    RETURN NEW;
                END $$ LANGUAGE plpgsql;
                CREATE TRIGGER report_resolutions_require_reviewer
                    BEFORE INSERT OR UPDATE OF reviewer_id ON report_resolutions
                    FOR EACH ROW EXECUTE FUNCTION require_resolution_reviewer();
            `, { transaction });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DROP TRIGGER report_resolutions_require_reviewer ON report_resolutions;
            DROP FUNCTION require_resolution_reviewer();
        `, { transaction }));
    },
};
