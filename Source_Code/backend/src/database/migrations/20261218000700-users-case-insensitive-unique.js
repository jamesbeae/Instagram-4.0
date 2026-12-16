// Report 3.5.3 / 3.5.4: email and username are unique without regard to case (uq_users_email,
// uq_users_username on lower(...)). Emails are stored in lower case. The migration stops if existing
// accounts already differ only by case, so they can be merged by hand first.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DO $$
            DECLARE clash text;
            BEGIN
                SELECT string_agg(value, ', ') INTO clash FROM (
                    SELECT lower(email) AS value FROM users GROUP BY lower(email) HAVING count(*) > 1
                    UNION ALL
                    SELECT lower(username) FROM users GROUP BY lower(username) HAVING count(*) > 1
                ) duplicates;
                IF clash IS NOT NULL THEN
                    RAISE EXCEPTION 'Accounts differ only by letter case: %', clash;
                END IF;
            END $$;
            UPDATE users SET email = lower(email) WHERE email <> lower(email);
            ALTER TABLE users DROP CONSTRAINT users_email_key, DROP CONSTRAINT users_username_key;
            CREATE UNIQUE INDEX uq_users_email ON users (lower(email));
            CREATE UNIQUE INDEX uq_users_username ON users (lower(username));
        `, { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(`
            DROP INDEX uq_users_email;
            DROP INDEX uq_users_username;
            ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email),
                ADD CONSTRAINT users_username_key UNIQUE (username);
        `, { transaction }));
    },
};
