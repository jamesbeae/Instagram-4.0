// Report 3.5.2 / 3.5.3: accounts and content carry a status column instead of boolean flags,
// and every write the client may retry stores a request_id that is unique per actor.
const REQUEST_TABLES = [
    ['posts', 'user_id'],
    ['comments', 'user_id'],
    ['reports', 'reporter_id'],
    ['interactions', 'user_id'],
    ['messages', 'sender_id'],
];

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            const run = sql => queryInterface.sequelize.query(sql, { transaction });
            await run(`
                ALTER TABLE users ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'HOAT_DONG'
                    CONSTRAINT users_status_check CHECK (status IN ('HOAT_DONG', 'BI_KHOA'));
                UPDATE users SET status = 'BI_KHOA' WHERE disabled;

                ALTER TABLE posts ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'HOAT_DONG'
                    CONSTRAINT posts_status_check CHECK (status IN ('HOAT_DONG', 'HAN_CHE'));
                UPDATE posts SET status = 'HAN_CHE' WHERE hidden;

                -- The last-admin guard from 20261209000000 now reads the status column.
                DROP TRIGGER users_keep_last_active_admin ON users;
                DROP INDEX IF EXISTS users_active_admins;
                ALTER TABLE users DROP COLUMN disabled;
                ALTER TABLE posts DROP COLUMN hidden;
                CREATE INDEX users_active_admins ON users (role) WHERE role = 'ADMIN' AND status = 'HOAT_DONG';
                CREATE INDEX posts_status_feed ON posts (kind, created_at DESC, id DESC) WHERE status = 'HOAT_DONG';

                CREATE OR REPLACE FUNCTION keep_last_active_admin() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    IF (TG_OP = 'DELETE' AND OLD.role = 'ADMIN' AND OLD.status = 'HOAT_DONG')
                        OR (TG_OP = 'UPDATE' AND OLD.role = 'ADMIN' AND OLD.status = 'HOAT_DONG'
                            AND (NEW.role <> 'ADMIN' OR NEW.status <> 'HOAT_DONG')) THEN
                        IF NOT EXISTS (SELECT 1 FROM users WHERE role = 'ADMIN' AND status = 'HOAT_DONG') THEN
                            RAISE EXCEPTION 'At least one active administrator must remain'
                                USING ERRCODE = 'check_violation';
                        END IF;
                    END IF;
                    RETURN NULL;
                END;
                $$;
                CREATE CONSTRAINT TRIGGER users_keep_last_active_admin
                    AFTER UPDATE OF role, status OR DELETE ON users
                    DEFERRABLE INITIALLY DEFERRED
                    FOR EACH ROW EXECUTE FUNCTION keep_last_active_admin();
            `);
            for (const [table, actor] of REQUEST_TABLES) {
                await run(`
                    ALTER TABLE ${table} ADD COLUMN request_id UUID NOT NULL DEFAULT gen_random_uuid();
                    CREATE UNIQUE INDEX ${table}_actor_request_unique ON ${table} (${actor}, request_id);
                `);
            }
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            const run = sql => queryInterface.sequelize.query(sql, { transaction });
            for (const [table] of REQUEST_TABLES) {
                await run(`ALTER TABLE ${table} DROP COLUMN request_id;`);
            }
            await run(`
                DROP TRIGGER users_keep_last_active_admin ON users;
                DROP INDEX IF EXISTS users_active_admins;
                DROP INDEX IF EXISTS posts_status_feed;
                ALTER TABLE users ADD COLUMN disabled BOOLEAN NOT NULL DEFAULT false;
                UPDATE users SET disabled = status <> 'HOAT_DONG';
                ALTER TABLE posts ADD COLUMN hidden BOOLEAN NOT NULL DEFAULT false;
                UPDATE posts SET hidden = status <> 'HOAT_DONG';
                ALTER TABLE users DROP COLUMN status;
                ALTER TABLE posts DROP COLUMN status;
                CREATE INDEX users_active_admins ON users (role) WHERE role = 'ADMIN' AND NOT disabled;
                CREATE OR REPLACE FUNCTION keep_last_active_admin() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    IF (TG_OP = 'DELETE' AND OLD.role = 'ADMIN' AND NOT OLD.disabled)
                        OR (TG_OP = 'UPDATE' AND OLD.role = 'ADMIN' AND NOT OLD.disabled
                            AND (NEW.role <> 'ADMIN' OR NEW.disabled)) THEN
                        IF NOT EXISTS (SELECT 1 FROM users WHERE role = 'ADMIN' AND NOT disabled) THEN
                            RAISE EXCEPTION 'At least one active administrator must remain'
                                USING ERRCODE = 'check_violation';
                        END IF;
                    END IF;
                    RETURN NULL;
                END;
                $$;
                CREATE CONSTRAINT TRIGGER users_keep_last_active_admin
                    AFTER UPDATE OF role, disabled OR DELETE ON users
                    DEFERRABLE INITIALLY DEFERRED
                    FOR EACH ROW EXECUTE FUNCTION keep_last_active_admin();
            `);
        });
    },
};
