// Password recovery links are signed with the account's current password hash, so no table is needed.
module.exports = {
    async up(queryInterface) {
        await queryInterface.dropTable('password_resets');
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(`
            CREATE TABLE password_resets (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash VARCHAR(64) NOT NULL UNIQUE,
                expires_at TIMESTAMPTZ NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        `);
    },
};
