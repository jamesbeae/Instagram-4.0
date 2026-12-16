// New content can be public or shared with a group. Keep legacy follower
// audiences dynamic so following changes continue to affect access.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            CREATE FUNCTION keep_followers_visibility_legacy() RETURNS trigger AS $$
            BEGIN
                IF TG_OP = 'INSERT' THEN
                    RAISE EXCEPTION 'Followers visibility is only available on legacy content'
                        USING ERRCODE = 'check_violation';
                ELSIF OLD.visibility <> 'followers' OR OLD.author_id IS DISTINCT FROM NEW.author_id THEN
                    RAISE EXCEPTION 'Followers visibility is only available on legacy content'
                        USING ERRCODE = 'check_violation';
                END IF;
                RETURN NEW;
            END $$ LANGUAGE plpgsql;
            CREATE TRIGGER content_followers_visibility_legacy
                BEFORE INSERT OR UPDATE OF visibility, author_id ON content
                FOR EACH ROW WHEN (NEW.visibility = 'followers')
                EXECUTE FUNCTION keep_followers_visibility_legacy();
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DROP TRIGGER content_followers_visibility_legacy ON content;
            DROP FUNCTION keep_followers_visibility_legacy();
        `, { transaction }));
    },
};
