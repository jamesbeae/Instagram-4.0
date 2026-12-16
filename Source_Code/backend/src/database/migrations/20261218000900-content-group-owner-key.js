// Report 3.5.3: content limited to a group must use one of the author's own groups. The composite foreign key
// (group_id, author_id) -> relationship_groups (group_id, owner_id) replaces the plain group_id key. Deleting
// a group clears only content.group_id, as before. The migration stops if a post already uses another
// account's group.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DO $$
            DECLARE clash text;
            BEGIN
                SELECT string_agg(c.content_id::text, ', ') INTO clash
                  FROM content c JOIN relationship_groups g ON g.group_id = c.group_id
                 WHERE g.owner_id <> c.author_id;
                IF clash IS NOT NULL THEN
                    RAISE EXCEPTION 'Content uses a group its author does not own: %', clash;
                END IF;
            END $$;
            ALTER TABLE relationship_groups ADD CONSTRAINT relationship_groups_group_id_owner_id_key UNIQUE (group_id, owner_id);
            ALTER TABLE content DROP CONSTRAINT content_group_id_fkey;
            ALTER TABLE content ADD CONSTRAINT content_group_owner_fkey FOREIGN KEY (group_id, author_id)
                REFERENCES relationship_groups (group_id, owner_id) ON DELETE SET NULL (group_id);
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            ALTER TABLE content DROP CONSTRAINT content_group_owner_fkey;
            ALTER TABLE content ADD CONSTRAINT content_group_id_fkey FOREIGN KEY (group_id)
                REFERENCES relationship_groups (group_id) ON DELETE SET NULL;
            ALTER TABLE relationship_groups DROP CONSTRAINT relationship_groups_group_id_owner_id_key;
        `, { transaction }));
    },
};
