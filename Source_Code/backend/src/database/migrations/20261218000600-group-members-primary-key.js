// Report 3.5.2.13: group_members is keyed by (group_id, user_id) and has no id or updated_at column.
// The pair was already unique, so no membership is removed.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE group_members DROP CONSTRAINT group_members_pkey;
            ALTER TABLE group_members DROP CONSTRAINT group_members_group_id_user_id_key;
            ALTER TABLE group_members DROP COLUMN id, DROP COLUMN updated_at;
            ALTER TABLE group_members ADD CONSTRAINT group_members_pkey PRIMARY KEY (group_id, user_id);
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE group_members DROP CONSTRAINT group_members_pkey;
            ALTER TABLE group_members ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid(),
                ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
            UPDATE group_members SET updated_at = joined_at;
            ALTER TABLE group_members ADD CONSTRAINT group_members_pkey PRIMARY KEY (id),
                ADD CONSTRAINT group_members_group_id_user_id_key UNIQUE (group_id, user_id);
        `, { transaction }));
    },
};
