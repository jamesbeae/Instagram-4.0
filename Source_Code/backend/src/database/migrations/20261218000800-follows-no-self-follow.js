// Report 3.5.3: an account cannot follow itself. Any self-follow left by older code is removed first.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DELETE FROM follows WHERE follower_id = followed_user_id;
            ALTER TABLE follows ADD CONSTRAINT follows_no_self_follow CHECK (follower_id <> followed_user_id);
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query('ALTER TABLE follows DROP CONSTRAINT follows_no_self_follow;');
    },
};
