module.exports = {
    async up(queryInterface) {
        // posts.hidden became posts.status in 20261209000001; this data migration may be re-run after it.
        // 20261215000003 renamed posts to content.
        const contentTable = await queryInterface.tableExists('content') ? 'content' : 'posts';
        const postColumns = await queryInterface.describeTable(contentTable);
        // 20261216000000 changed the status values to English; accept both spellings.
        // 20261217000100 renamed content.id, user_id and content to content_id, author_id and text.
        const postKey = postColumns.content_id ? 'content_id' : 'id';
        const postAuthor = postColumns.author_id ? 'author_id' : 'user_id';
        const postText = postColumns.text ? 'text' : 'content';
        const hiddenPost = postColumns.status ? "post.status NOT IN ('HOAT_DONG', 'active')" : 'post.hidden = true';
        // 20261216000500 renamed reports to violation_reports.
        const reportTable = await queryInterface.tableExists('violation_reports') ? 'violation_reports' : 'reports';
        // 20261217001500 renamed violation_reports.id, post_id and created_at.
        const r = (await queryInterface.describeTable(reportTable)).report_id
            ? { id: 'report_id', post: 'content_id' }
            : { id: 'id', post: 'post_id' };
        // 20261209000003 moved report conclusions into report_resolutions.
        const [[{ resolutions }]] = await queryInterface.sequelize.query("SELECT to_regclass('public.report_resolutions') IS NOT NULL AS resolutions");
        const hidePostReport = resolutions
            ? `EXISTS (SELECT 1 FROM report_resolutions rr WHERE rr.report_id = ${reportTable}.${r.id} AND rr.action_taken IN ('AN_NOI_DUNG', 'hide_content'))`
            : "status = 'hide-post'";
        // 20261217000600 renamed the notifications columns.
        const notificationColumns = await queryInterface.describeTable('notifications');
        // 20261218000100 replaced the read flag with read_at, which stays NULL for a new notice.
        const n = notificationColumns.notification_id
            ? { id: 'notification_id', sender: 'related_user_id', receiver: 'recipient_id', post: 'content_id', type: 'notification_type', content: 'text' }
            : { id: 'id', sender: 'sender_id', receiver: 'receiver_id', post: 'post_id', type: 'type', content: 'content' };
        n.read = Boolean(notificationColumns.read);
        // 20261217000900 renamed admin_actions.id, action and created_at.
        const a = (await queryInterface.describeTable('admin_actions')).action_id
            ? { id: 'action_id', action: 'action_type', at: 'occurred_at' }
            : { id: 'id', action: 'action', at: 'created_at' };
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                INSERT INTO notifications (
                    ${n.id}, ${n.sender}, ${n.receiver}, ${n.post}, ${n.type}, ${n.content}, ${n.read ? 'read, ' : ''}created_at, updated_at
                )
                SELECT
                    gen_random_uuid(),
                    COALESCE(review.admin_id, post.${postAuthor}),
                    post.${postAuthor},
                    post.${postKey},
                    'CONTENT_MODERATED',
                    'Your post'
                        || CASE WHEN NULLIF(BTRIM(post.${postText}), '') IS NULL THEN ''
                                ELSE ' “' || LEFT(BTRIM(post.${postText}), 120) || '”' END
                        || ' was hidden after review'
                        || CASE WHEN NULLIF(review.details->>'resolution', '') IS NULL THEN '.'
                                ELSE ': ' || (review.details->>'resolution') END,
                    ${n.read ? 'false,' : ''}
                    COALESCE(review.created_at, report.updated_at, NOW()),
                    NOW()
                FROM (
                    -- NOT EXISTS cannot deduplicate rows produced by the same INSERT.
                    -- Use the most recently resolved hide-post report for each post.
                    SELECT DISTINCT ON (${r.post}) ${r.id} AS id, ${r.post} AS post_id, updated_at
                    FROM ${reportTable}
                    WHERE ${hidePostReport} AND ${r.post} IS NOT NULL
                    ORDER BY ${r.post}, updated_at DESC, ${r.id} DESC
                ) AS report
                JOIN ${contentTable} AS post ON post.${postKey} = report.post_id
                LEFT JOIN LATERAL (
                    SELECT admin_id, details, ${a.at} AS created_at
                    FROM admin_actions
                    WHERE report_id = report.id AND ${a.action} = 'RESOLVE_REPORT'
                    ORDER BY ${a.at} DESC, ${a.id} DESC
                    LIMIT 1
                ) AS review ON true
                WHERE ${hiddenPost}
                    AND NOT EXISTS (
                        SELECT 1 FROM notifications AS existing
                        WHERE existing.${n.receiver} = post.${postAuthor}
                            AND existing.${n.post} = post.${postKey}
                            AND existing.${n.type} = 'CONTENT_MODERATED'
                    )
            `, { transaction });
        });
    },
    async down() {
        // Keep delivered notifications if this data-only migration is rolled back.
    },
};
