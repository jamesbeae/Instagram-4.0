// Design 2.2.2 / 3.5.2.10: the role is an attribute of the account (users.role),
// not a separate catalogue table. Allowed values follow the report: USER, CREATOR, ADMIN.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                ALTER TABLE users ADD COLUMN role VARCHAR(20);
                UPDATE users u SET role = upper(r.name) FROM roles r WHERE r.id = u.role_id;
                UPDATE users SET role = 'USER' WHERE role IS NULL OR role NOT IN ('USER', 'CREATOR', 'ADMIN');
                ALTER TABLE users
                    ALTER COLUMN role SET DEFAULT 'USER',
                    ALTER COLUMN role SET NOT NULL,
                    ADD CONSTRAINT users_role_check CHECK (role IN ('USER', 'CREATOR', 'ADMIN'));
                ALTER TABLE users DROP COLUMN role_id;
                DROP TABLE roles;
                CREATE INDEX users_active_admins ON users (role) WHERE role = 'ADMIN' AND NOT disabled;

                -- 3.5.3: keep at least one active administrator. The check runs at the end of the
                -- transaction so an admin can be replaced by another one inside the same change.
                CREATE FUNCTION keep_last_active_admin() RETURNS trigger LANGUAGE plpgsql AS $$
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
            `, { transaction });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                DROP TRIGGER users_keep_last_active_admin ON users;
                DROP FUNCTION keep_last_active_admin();
                DROP INDEX IF EXISTS users_active_admins;
                CREATE TABLE roles (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    name VARCHAR(30) NOT NULL UNIQUE,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
                );
                INSERT INTO roles (name) VALUES ('user'), ('creator'), ('admin');
                ALTER TABLE users ADD COLUMN role_id UUID REFERENCES roles(id) ON UPDATE CASCADE ON DELETE SET NULL;
                UPDATE users u SET role_id = r.id FROM roles r WHERE r.name = lower(u.role);
                ALTER TABLE users DROP CONSTRAINT users_role_check, DROP COLUMN role;
            `, { transaction });
        });
    },
};
