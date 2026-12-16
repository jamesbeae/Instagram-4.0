// Report 3.5.2: status columns store English values (active, pending, sent, violation, ...)
// instead of the Vietnamese codes used so far. Checks, defaults, partial indexes and the
// trigger functions that compare these values are rebuilt with the new names.
const MAPS = {
    users: { HOAT_DONG: 'active', BI_KHOA: 'locked' },
    posts: { HOAT_DONG: 'active', HAN_CHE: 'restricted', DA_XOA: 'deleted' },
    reports: { CHO_XU_LY: 'pending', DA_XU_LY: 'resolved', TRUNG_LAP: 'duplicate' },
    decision: { VI_PHAM: 'violation', KHONG_VI_PHAM: 'no_violation' },
    actionTaken: { KHONG: 'none', AN_NOI_DUNG: 'hide_content', KHOA_TAI_KHOAN: 'lock_account' },
    delivery: { DA_GUI: 'sent', DA_XEM: 'seen' },
};
const invert = map => Object.fromEntries(Object.entries(map).map(([a, b]) => [b, a]));
const caseOf = (column, map) => `CASE ${column} ${Object.entries(map).map(([from, to]) => `WHEN '${from}' THEN '${to}'`).join(' ')} ELSE ${column} END`;
const list = values => values.map(v => `'${v}'`).join(', ');

const schema = (m, user, post, report, t, r, c, rc) => `
    -- Fire the deferred triggers row by row: ALTER TABLE refuses to run while trigger events are pending.
    SET CONSTRAINTS ALL IMMEDIATE;
    ALTER TABLE users DROP CONSTRAINT users_status_check;
    ALTER TABLE ${t} DROP CONSTRAINT ${t}_status_check;
    ALTER TABLE ${t} DROP CONSTRAINT post_group_scope;
    ALTER TABLE ${r} DROP CONSTRAINT ${r}_status_check;
    ALTER TABLE report_resolutions DROP CONSTRAINT report_resolutions_check;
    ALTER TABLE report_resolutions DROP CONSTRAINT report_resolutions_decision_check;
    ALTER TABLE report_resolutions DROP CONSTRAINT report_resolutions_action_taken_check;
    ALTER TABLE messages DROP CONSTRAINT messages_delivery_status_check;
    DROP INDEX IF EXISTS users_active_admins;
    DROP INDEX IF EXISTS ${t}_status_feed;
    DROP INDEX IF EXISTS ${rc.openPost};
    DROP INDEX IF EXISTS ${rc.openUser};

    -- Replace the functions before the updates below fire their deferred triggers.
    CREATE OR REPLACE FUNCTION keep_last_active_admin() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        IF (TG_OP = 'DELETE' AND OLD.role = 'ADMIN' AND OLD.status = '${user.ACTIVE}')
            OR (TG_OP = 'UPDATE' AND OLD.role = 'ADMIN' AND OLD.status = '${user.ACTIVE}'
                AND (NEW.role <> 'ADMIN' OR NEW.status <> '${user.ACTIVE}')) THEN
            IF NOT EXISTS (SELECT 1 FROM users WHERE role = 'ADMIN' AND status = '${user.ACTIVE}') THEN
                RAISE EXCEPTION 'At least one active administrator must remain'
                    USING ERRCODE = 'check_violation';
            END IF;
        END IF;
        RETURN NULL;
    END;
    $$;
    CREATE OR REPLACE FUNCTION check_report_resolution() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
        target UUID;
        current_status VARCHAR(20);
        resolved BOOLEAN;
    BEGIN
        IF TG_TABLE_NAME = '${r}' THEN
            target := NEW.${rc.id};
        ELSIF TG_OP = 'DELETE' THEN
            target := OLD.report_id;
        ELSE
            target := NEW.report_id;
        END IF;
        SELECT status INTO current_status FROM ${r} WHERE ${rc.id} = target;
        IF NOT FOUND THEN RETURN NULL; END IF;
        resolved := EXISTS (SELECT 1 FROM report_resolutions WHERE report_id = target);
        IF (current_status = '${report.RESOLVED}') <> resolved THEN
            RAISE EXCEPTION 'Report % status % does not match its resolution', target, current_status
                USING ERRCODE = 'check_violation';
        END IF;
        RETURN NULL;
    END;
    $$;

    UPDATE users SET status = ${caseOf('status', m.users)};
    UPDATE ${t} SET status = ${caseOf('status', m.posts)};
    UPDATE ${r} SET status = ${caseOf('status', m.reports)};
    UPDATE report_resolutions SET decision = ${caseOf('decision', m.decision)}, action_taken = ${caseOf('action_taken', m.actionTaken)};
    UPDATE messages SET delivery_status = ${caseOf('delivery_status', m.delivery)};

    ALTER TABLE users ALTER COLUMN status SET DEFAULT '${user.ACTIVE}',
        ADD CONSTRAINT users_status_check CHECK (status IN (${list(Object.values(m.users))}));
    ALTER TABLE ${t} ALTER COLUMN status SET DEFAULT '${post.ACTIVE}',
        ADD CONSTRAINT ${t}_status_check CHECK (status IN (${list(Object.values(m.posts))})),
        ADD CONSTRAINT post_group_scope CHECK (
            (visibility = 'group' AND (group_id IS NOT NULL OR status = '${post.DELETED}'))
            OR (visibility <> 'group' AND group_id IS NULL));
    ALTER TABLE ${r} ALTER COLUMN status SET DEFAULT '${report.PENDING}',
        ADD CONSTRAINT ${r}_status_check CHECK (status IN (${list(Object.values(m.reports))}));
    ALTER TABLE report_resolutions
        ADD CONSTRAINT report_resolutions_decision_check CHECK (decision IN (${list(Object.values(m.decision))})),
        ADD CONSTRAINT report_resolutions_action_taken_check CHECK (action_taken IN (${list(Object.values(m.actionTaken))})),
        ADD CONSTRAINT report_resolutions_check CHECK ((decision = '${Object.values(m.decision)[1]}') = (action_taken = '${Object.values(m.actionTaken)[0]}'));
    ALTER TABLE messages ALTER COLUMN delivery_status SET DEFAULT '${Object.values(m.delivery)[0]}',
        ADD CONSTRAINT messages_delivery_status_check CHECK (delivery_status IN (${list(Object.values(m.delivery))}));

    CREATE INDEX users_active_admins ON users (role) WHERE role = 'ADMIN' AND status = '${user.ACTIVE}';
    CREATE INDEX ${t}_status_feed ON ${t} (${c.type}, ${c.published} DESC, ${c.id} DESC) WHERE status = '${post.ACTIVE}';
    CREATE UNIQUE INDEX ${rc.openPost}
        ON ${r} (reporter_id, ${rc.post}) WHERE status = '${report.PENDING}' AND ${rc.post} IS NOT NULL;
    CREATE UNIQUE INDEX ${rc.openUser}
        ON ${r} (reporter_id, ${rc.target}) WHERE status = '${report.PENDING}' AND ${rc.target} IS NOT NULL;
`;

const english = { user: { ACTIVE: 'active' }, post: { ACTIVE: 'active', DELETED: 'deleted' }, report: { PENDING: 'pending', RESOLVED: 'resolved' } };
const vietnamese = { user: { ACTIVE: 'HOAT_DONG' }, post: { ACTIVE: 'HOAT_DONG', DELETED: 'DA_XOA' }, report: { PENDING: 'CHO_XU_LY', RESOLVED: 'DA_XU_LY' } };
const back = Object.fromEntries(Object.entries(MAPS).map(([k, v]) => [k, invert(v)]));

// The content table is named posts until the rename-posts-to-content migration has run,
// and the report table is named reports until the rename-reports-to-violation-reports migration has run.
const run = (queryInterface, m, names) => queryInterface.sequelize.transaction(async transaction => {
    const [[{ renamed, reportsRenamed }]] = await queryInterface.sequelize.query(
        "SELECT to_regclass('public.content') IS NOT NULL AS renamed, to_regclass('public.violation_reports') IS NOT NULL AS \"reportsRenamed\"", { transaction });
    const t = renamed ? 'content' : 'posts';
    // 20261217000100 renamed the content columns that the feed index covers.
    const columns = await queryInterface.describeTable(t, { transaction });
    const c = columns.content_id
        ? { id: 'content_id', type: 'content_type', published: 'published_at' }
        : { id: 'id', type: 'kind', published: 'created_at' };
    const r = reportsRenamed ? 'violation_reports' : 'reports';
    // 20261217001500 renamed the report key and target columns.
    const rc = (await queryInterface.describeTable(r, { transaction })).report_id
        ? { id: 'report_id', post: 'content_id', target: 'reported_user_id' }
        : { id: 'id', post: 'post_id', target: 'target_user_id' };
    // 20261218001200 renamed the open-report indexes to uq_pending_content_report and uq_pending_user_report.
    const [[{ indexesRenamed }]] = await queryInterface.sequelize.query(
        "SELECT to_regclass('public.uq_pending_content_report') IS NOT NULL AS \"indexesRenamed\"", { transaction });
    Object.assign(rc, indexesRenamed
        ? { openPost: 'uq_pending_content_report', openUser: 'uq_pending_user_report' }
        : { openPost: r + '_one_open_post_report_per_reporter', openUser: r + '_one_open_user_report_per_reporter' });
    // Report resolutions are append-only once 20261218001000 has run; this rewrite of stored values is allowed.
    await queryInterface.sequelize.query("SET LOCAL app.rewrite_history = 'on'", { transaction });
    await queryInterface.sequelize.query(schema(m, names.user, names.post, names.report, t, r, c, rc), { transaction });
});

module.exports = {
    up: queryInterface => run(queryInterface, MAPS, english),
    down: queryInterface => run(queryInterface, back, vietnamese),
};
