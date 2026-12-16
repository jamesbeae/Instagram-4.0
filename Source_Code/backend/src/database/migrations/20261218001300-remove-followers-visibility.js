// Report UC-11 / 3.5.3: content is either public or limited to one of the author's groups; there is no
// "followers only" scope. So that no existing post becomes visible to more people, each author who still
// has followers-only content gets a group named "Người theo dõi" holding their current followers, and that
// content is limited to it. The down migration only allows the old value again; the content stays in the
// group.
const GROUP_NAME = 'Người theo dõi';

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            CREATE TEMP TABLE followers_groups ON COMMIT DROP AS
                SELECT author_id, gen_random_uuid() AS group_id
                  FROM content WHERE visibility = 'followers' GROUP BY author_id;
            INSERT INTO relationship_groups (group_id, owner_id, name)
                SELECT group_id, author_id, '${GROUP_NAME}' FROM followers_groups;
            INSERT INTO group_members (group_id, user_id)
                SELECT g.group_id, f.follower_id FROM followers_groups g JOIN follows f ON f.followed_user_id = g.author_id;
            UPDATE content c SET visibility = 'group', group_id = g.group_id
              FROM followers_groups g WHERE c.author_id = g.author_id AND c.visibility = 'followers';
            ALTER TABLE content DROP CONSTRAINT content_visibility_check,
                ADD CONSTRAINT content_visibility_check CHECK (visibility IN ('public', 'group'));
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(`
            ALTER TABLE content DROP CONSTRAINT content_visibility_check,
                ADD CONSTRAINT content_visibility_check CHECK (visibility IN ('public', 'followers', 'group'));
        `);
    },
};
