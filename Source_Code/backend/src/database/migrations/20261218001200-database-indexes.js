// Report 3.5.4, Table 3.23: the 34 indexes of the physical model, under the report's names.
// Indexes that already cover the same columns are renamed; ones whose columns differ are replaced.
// Indexes the report does not list but the code relies on (request-id uniqueness, unread messages,
// notification de-duplication, the active-admin and status feed indexes, media lookups) are kept.
const RENAMED = [
    ['content_likes_post', 'ix_content_likes_content'],
    ['conversation_members_user', 'conversation_members_user_id_conversation_id_idx'],
    ['violation_reports_one_open_post_report_per_reporter', 'uq_pending_content_report'],
    ['violation_reports_one_open_user_report_per_reporter', 'uq_pending_user_report'],
];
// [old name, old definition, new name, new definition]
const REPLACED = [
    ['comments_post', 'comments (content_id, created_at)', 'ix_comments_content', 'comments (content_id, created_at, comment_id)'],
    ['behavior_events_user', 'behavior_events (actor_id, occurred_at)', 'ix_behavior_events_actor', 'behavior_events (actor_id, occurred_at, event_id)'],
    ['messages_conversation_history', 'messages (conversation_id, sent_at DESC, message_id DESC)', 'ix_messages_conversation', 'messages (conversation_id, sent_at, message_id)'],
    ['notifications_receiver', 'notifications (recipient_id, created_at)', 'ix_notifications_recipient', 'notifications (recipient_id, created_at, notification_id)'],
    ['admin_actions_created_at', 'admin_actions (occurred_at DESC)', 'admin_actions_admin_id_occurred_at_idx', 'admin_actions (admin_id, occurred_at)'],
    ['report_resolutions_reviewer', 'report_resolutions (reviewer_id, resolved_at DESC)', 'report_resolutions_reviewer_id_idx', 'report_resolutions (reviewer_id)'],
];
const CREATED = [
    ['users_role_status_idx', 'users (role, status)'],
    ['follows_followed_user_id_follower_id_idx', 'follows (followed_user_id, follower_id)'],
    ['relationship_groups_owner_id_idx', 'relationship_groups (owner_id)'],
    ['group_members_user_id_group_id_idx', 'group_members (user_id, group_id)'],
    ['ix_content_author', 'content (author_id, published_at, content_id)'],
    ['ix_public_feed', "content (published_at, content_id) WHERE content_type = 'POST' AND status = 'active' AND visibility = 'public'"],
    ['content_group_id_idx', 'content (group_id) WHERE group_id IS NOT NULL'],
    ['ix_content_search', "content USING gin (to_tsvector('simple', coalesce(text, '')))"],
    ['comments_user_id_idx', 'comments (user_id)'],
    ['ix_saved_posts_content', 'saved_posts (content_id)'],
    ['ix_behavior_events_content', 'behavior_events (content_id, event_type, occurred_at) WHERE content_id IS NOT NULL'],
    ['behavior_events_target_user_id_idx', 'behavior_events (target_user_id) WHERE target_user_id IS NOT NULL'],
    ['messages_sender_id_idx', 'messages (sender_id)'],
    ['ix_notifications_unread', 'notifications (recipient_id, created_at) WHERE read_at IS NULL'],
    ['notifications_content_id_idx', 'notifications (content_id) WHERE content_id IS NOT NULL'],
    ['notifications_related_user_id_idx', 'notifications (related_user_id) WHERE related_user_id IS NOT NULL'],
    ['notifications_conversation_id_idx', 'notifications (conversation_id) WHERE conversation_id IS NOT NULL'],
    ['ix_pending_reports', "violation_reports (submitted_at, report_id) WHERE status = 'pending'"],
    ['violation_reports_content_id_idx', 'violation_reports (content_id) WHERE content_id IS NOT NULL'],
    ['violation_reports_reported_user_id_idx', 'violation_reports (reported_user_id) WHERE reported_user_id IS NOT NULL'],
    ['admin_actions_target_user_id_idx', 'admin_actions (target_user_id) WHERE target_user_id IS NOT NULL'],
];
const create = (name, definition) => `CREATE INDEX ${name} ON ${definition};`;

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query([
            ...RENAMED.map(([from, to]) => `ALTER INDEX ${from} RENAME TO ${to};`),
            ...REPLACED.flatMap(([from, , to, definition]) => [`DROP INDEX ${from};`, create(to, definition)]),
            ...CREATED.map(([name, definition]) => create(name, definition)),
        ].join('\n'), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query([
            ...CREATED.map(([name]) => `DROP INDEX ${name};`),
            ...REPLACED.flatMap(([from, definition, to]) => [`DROP INDEX ${to};`, create(from, definition)]),
            ...RENAMED.map(([from, to]) => `ALTER INDEX ${to} RENAME TO ${from};`),
        ].join('\n'), { transaction }));
    },
};
