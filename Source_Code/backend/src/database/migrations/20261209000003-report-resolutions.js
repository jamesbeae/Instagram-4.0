// Report 3.5.2.1 / 3.5.2.4 / 3.5.3: a report is CHO_XU_LY until an administrator concludes it.
// The conclusion (reviewer, decision, action taken, reason, time) is stored in report_resolutions,
// and a deferred trigger keeps reports.status = DA_XU_LY exactly when a resolution exists.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                CREATE TABLE report_resolutions (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    report_id UUID NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,
                    -- NULL only for decisions made before this table existed whose reviewer was never recorded.
                    reviewer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
                    decision VARCHAR(50) NOT NULL CHECK (decision IN ('VI_PHAM', 'KHONG_VI_PHAM')),
                    action_taken VARCHAR(255) NOT NULL CHECK (action_taken IN ('KHONG', 'AN_NOI_DUNG', 'KHOA_TAI_KHOAN')),
                    resolution_reason TEXT NOT NULL,
                    resolved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    CHECK ((decision = 'KHONG_VI_PHAM') = (action_taken = 'KHONG'))
                );
                CREATE INDEX report_resolutions_reviewer ON report_resolutions (reviewer_id, resolved_at DESC);

                -- Carry existing conclusions over from reports.status and the RESOLVE_REPORT audit entries.
                INSERT INTO report_resolutions (report_id, reviewer_id, decision, action_taken, resolution_reason, resolved_at)
                SELECT r.id,
                       review.admin_id,
                       CASE WHEN r.status = 'dismiss' THEN 'KHONG_VI_PHAM' ELSE 'VI_PHAM' END,
                       CASE r.status WHEN 'dismiss' THEN 'KHONG' WHEN 'hide-post' THEN 'AN_NOI_DUNG' ELSE 'KHOA_TAI_KHOAN' END,
                       COALESCE(NULLIF(review.details->>'resolution', ''), 'Decision recorded before report_resolutions existed.'),
                       COALESCE(review.created_at, r.updated_at)
                  FROM reports r
                  LEFT JOIN LATERAL (
                      SELECT admin_id, details, created_at FROM admin_actions
                       WHERE report_id = r.id AND action = 'RESOLVE_REPORT'
                       ORDER BY created_at DESC, id DESC LIMIT 1
                  ) review ON true
                 WHERE r.status IN ('dismiss', 'hide-post', 'disable-user');

                DROP INDEX IF EXISTS reports_one_open_post_report_per_reporter;
                DROP INDEX IF EXISTS reports_one_open_user_report_per_reporter;
                UPDATE reports SET status = CASE status
                    WHEN 'open' THEN 'CHO_XU_LY'
                    WHEN 'duplicate' THEN 'TRUNG_LAP'
                    ELSE 'DA_XU_LY' END;
                ALTER TABLE reports
                    ALTER COLUMN status SET DEFAULT 'CHO_XU_LY',
                    ADD CONSTRAINT reports_status_check CHECK (status IN ('CHO_XU_LY', 'DA_XU_LY', 'TRUNG_LAP'));
                CREATE UNIQUE INDEX reports_one_open_post_report_per_reporter
                    ON reports (reporter_id, post_id) WHERE status = 'CHO_XU_LY' AND post_id IS NOT NULL;
                CREATE UNIQUE INDEX reports_one_open_user_report_per_reporter
                    ON reports (reporter_id, target_user_id) WHERE status = 'CHO_XU_LY' AND target_user_id IS NOT NULL;

                CREATE FUNCTION check_report_resolution() RETURNS trigger LANGUAGE plpgsql AS $$
                DECLARE
                    target UUID;
                    current_status VARCHAR(20);
                    resolved BOOLEAN;
                BEGIN
                    IF TG_TABLE_NAME = 'reports' THEN
                        target := NEW.id;
                    ELSIF TG_OP = 'DELETE' THEN
                        target := OLD.report_id;
                    ELSE
                        target := NEW.report_id;
                    END IF;
                    SELECT status INTO current_status FROM reports WHERE id = target;
                    IF NOT FOUND THEN RETURN NULL; END IF;
                    resolved := EXISTS (SELECT 1 FROM report_resolutions WHERE report_id = target);
                    IF (current_status = 'DA_XU_LY') <> resolved THEN
                        RAISE EXCEPTION 'Report % status % does not match its resolution', target, current_status
                            USING ERRCODE = 'check_violation';
                    END IF;
                    RETURN NULL;
                END;
                $$;
                CREATE CONSTRAINT TRIGGER reports_status_matches_resolution
                    AFTER INSERT OR UPDATE OF status ON reports
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_report_resolution();
                CREATE CONSTRAINT TRIGGER report_resolutions_match_status
                    AFTER INSERT OR UPDATE OR DELETE ON report_resolutions
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_report_resolution();
            `, { transaction });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                DROP TRIGGER report_resolutions_match_status ON report_resolutions;
                DROP TRIGGER reports_status_matches_resolution ON reports;
                DROP FUNCTION check_report_resolution();
                DROP INDEX IF EXISTS reports_one_open_post_report_per_reporter;
                DROP INDEX IF EXISTS reports_one_open_user_report_per_reporter;
                ALTER TABLE reports DROP CONSTRAINT reports_status_check, ALTER COLUMN status SET DEFAULT 'open';
                UPDATE reports r SET status = CASE
                    WHEN r.status = 'CHO_XU_LY' THEN 'open'
                    WHEN r.status = 'TRUNG_LAP' THEN 'duplicate'
                    ELSE COALESCE((SELECT CASE rr.action_taken WHEN 'KHONG' THEN 'dismiss' WHEN 'AN_NOI_DUNG' THEN 'hide-post' ELSE 'disable-user' END
                                     FROM report_resolutions rr WHERE rr.report_id = r.id), 'dismiss') END;
                CREATE UNIQUE INDEX reports_one_open_post_report_per_reporter
                    ON reports (reporter_id, post_id) WHERE status = 'open' AND post_id IS NOT NULL;
                CREATE UNIQUE INDEX reports_one_open_user_report_per_reporter
                    ON reports (reporter_id, target_user_id) WHERE status = 'open' AND target_user_id IS NOT NULL;
                DROP TABLE report_resolutions;
            `, { transaction });
        });
    },
};
