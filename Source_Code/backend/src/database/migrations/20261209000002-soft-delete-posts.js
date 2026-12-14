// Report 3.5.2.8 / 3.5.3: deleting content moves it to DA_XOA instead of removing the row,
// so likes, comments, reports and behaviour history that reference it are kept.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(`
            ALTER TABLE posts DROP CONSTRAINT posts_status_check;
            ALTER TABLE posts ADD CONSTRAINT posts_status_check CHECK (status IN ('HOAT_DONG', 'HAN_CHE', 'DA_XOA'));

            -- A relation list that only deleted posts still reference may be removed: those posts lose
            -- the reference. A list used by live content cannot be removed (the check rejects SET NULL).
            ALTER TABLE posts DROP CONSTRAINT post_group_scope;
            ALTER TABLE posts ADD CONSTRAINT post_group_scope CHECK (
                (visibility = 'group' AND (group_id IS NOT NULL OR status = 'DA_XOA'))
                OR (visibility <> 'group' AND group_id IS NULL)
            );
            ALTER TABLE posts DROP CONSTRAINT posts_group_id_fkey;
            ALTER TABLE posts ADD CONSTRAINT posts_group_id_fkey
                FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE SET NULL;
        `);
    },

    async down(queryInterface) {
        // Rolling back cannot resurrect history for rows that were already soft-deleted; restore the hard-delete schema.
        await queryInterface.sequelize.query(`
            DELETE FROM posts WHERE status = 'DA_XOA';
            ALTER TABLE posts DROP CONSTRAINT posts_group_id_fkey;
            ALTER TABLE posts ADD CONSTRAINT posts_group_id_fkey
                FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE;
            ALTER TABLE posts DROP CONSTRAINT post_group_scope;
            ALTER TABLE posts ADD CONSTRAINT post_group_scope CHECK (
                (visibility = 'group' AND group_id IS NOT NULL) OR (visibility <> 'group' AND group_id IS NULL)
            );
            ALTER TABLE posts DROP CONSTRAINT posts_status_check;
            ALTER TABLE posts ADD CONSTRAINT posts_status_check CHECK (status IN ('HOAT_DONG', 'HAN_CHE'));
        `);
    },
};
