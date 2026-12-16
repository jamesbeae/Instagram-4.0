// The ALS model is kept as files by the recommendation service and fitted again from likes when missing.
module.exports = {
    async up(queryInterface) {
        await queryInterface.dropTable('recommendation_als_checkpoints');
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(`
            CREATE TABLE recommendation_als_checkpoints (
                name text PRIMARY KEY,
                factors bytea NOT NULL,
                id_maps bytea NOT NULL,
                anchors bytea NOT NULL,
                created_at timestamptz NOT NULL DEFAULT now()
            )
        `);
    },
};
