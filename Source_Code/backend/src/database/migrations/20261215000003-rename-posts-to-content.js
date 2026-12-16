// Report 3.5.2.8: posts, stories and reels share one table named content.
// Constraints, indexes and the trigger keep the same definitions under the new name.
const renameTable = (from, to) => `
    ALTER TABLE ${from} RENAME TO ${to};
    ALTER TABLE ${to} RENAME CONSTRAINT ${from}_pkey TO ${to}_pkey;
    ALTER TABLE ${to} RENAME CONSTRAINT ${from}_user_id_fkey TO ${to}_user_id_fkey;
    ALTER TABLE ${to} RENAME CONSTRAINT ${from}_group_id_fkey TO ${to}_group_id_fkey;
    ALTER TABLE ${to} RENAME CONSTRAINT ${from}_visibility_check TO ${to}_visibility_check;
    ALTER TABLE ${to} RENAME CONSTRAINT ${from}_kind_check TO ${to}_kind_check;
    ALTER TABLE ${to} RENAME CONSTRAINT ${from}_status_check TO ${to}_status_check;
    ALTER INDEX ${from}_visibility RENAME TO ${to}_visibility;
    ALTER INDEX ${from}_status_feed RENAME TO ${to}_status_feed;
    ALTER INDEX ${from}_actor_request_unique RENAME TO ${to}_actor_request_unique;

    -- The body check names the table, so it is defined again for the new name.
    CREATE OR REPLACE FUNCTION check_post_has_body() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
        target UUID;
    BEGIN
        IF TG_TABLE_NAME = '${to}' THEN target := NEW.id;
        ELSIF TG_OP = 'DELETE' THEN target := OLD.post_id;
        ELSE target := NEW.post_id; END IF;
        IF EXISTS (SELECT 1 FROM ${to} c WHERE c.id = target AND NULLIF(btrim(c.content), '') IS NULL)
           AND NOT EXISTS (SELECT 1 FROM media_attachments WHERE post_id = target) THEN
            RAISE EXCEPTION 'Post % needs text or at least one photo or video', target USING ERRCODE = 'check_violation';
        END IF;
        RETURN NULL;
    END;
    $$;
    DROP TRIGGER ${from}_have_body ON ${to};
    CREATE CONSTRAINT TRIGGER ${to}_have_body AFTER INSERT OR UPDATE OF content ON ${to}
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_post_has_body();
`;

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(renameTable('posts', 'content'), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(renameTable('content', 'posts'), { transaction }));
    },
};
