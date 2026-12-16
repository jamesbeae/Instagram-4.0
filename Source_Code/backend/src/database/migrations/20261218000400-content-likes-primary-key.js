// Report 3.5.2.6: content_likes is keyed by (user_id, content_id) and has no id, comment_id or updated_at
// column. Comments can no longer be liked, so their likes are removed; likes on posts and reels are kept.
// The pair (user_id, content_id) was already unique, so no like on content is lost.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DELETE FROM content_likes WHERE comment_id IS NOT NULL OR content_id IS NULL;
            ALTER TABLE content_likes DROP COLUMN comment_id;
            ALTER TABLE content_likes DROP CONSTRAINT content_likes_pkey;
            ALTER TABLE content_likes DROP CONSTRAINT content_likes_user_id_post_id_key;
            ALTER TABLE content_likes DROP COLUMN id, DROP COLUMN updated_at;
            ALTER TABLE content_likes ALTER COLUMN content_id SET NOT NULL;
            ALTER TABLE content_likes ADD CONSTRAINT content_likes_pkey PRIMARY KEY (user_id, content_id);
        `, { transaction }));
    },

    // Comment likes removed by up() cannot be restored.
    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE content_likes DROP CONSTRAINT content_likes_pkey;
            ALTER TABLE content_likes ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid(),
                ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                ADD COLUMN comment_id UUID REFERENCES comments(comment_id) ON DELETE CASCADE;
            UPDATE content_likes SET updated_at = liked_at;
            ALTER TABLE content_likes ALTER COLUMN content_id DROP NOT NULL;
            ALTER TABLE content_likes ADD CONSTRAINT content_likes_pkey PRIMARY KEY (id),
                ADD CONSTRAINT content_likes_user_id_post_id_key UNIQUE (user_id, content_id);
            CREATE UNIQUE INDEX content_likes_user_comment_unique ON content_likes(user_id, comment_id) WHERE comment_id IS NOT NULL;
        `, { transaction }));
    },
};
