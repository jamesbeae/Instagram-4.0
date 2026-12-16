// Report 3.5.2.5: saved_posts is keyed by (user_id, content_id) and has no id or updated_at column.
// The pair was already unique, so no row is removed.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE saved_posts DROP CONSTRAINT saved_posts_pkey;
            ALTER TABLE saved_posts DROP CONSTRAINT saved_posts_user_id_post_id_key;
            ALTER TABLE saved_posts DROP COLUMN id, DROP COLUMN updated_at;
            ALTER TABLE saved_posts ADD CONSTRAINT saved_posts_pkey PRIMARY KEY (user_id, content_id);
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE saved_posts DROP CONSTRAINT saved_posts_pkey;
            ALTER TABLE saved_posts ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid(),
                ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
            UPDATE saved_posts SET updated_at = saved_at;
            ALTER TABLE saved_posts ADD CONSTRAINT saved_posts_pkey PRIMARY KEY (id),
                ADD CONSTRAINT saved_posts_user_id_post_id_key UNIQUE (user_id, content_id);
        `, { transaction }));
    },
};
