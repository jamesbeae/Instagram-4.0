// Report 3.5.2.11: media_attachments is identified by attachment_id and references its content in content_id.
// Rows, keys, indexes and foreign keys stay; only the column names change. The body check reads the
// attachment's content reference, so its function is defined again.
const COLUMNS = [
    ['id', 'attachment_id'],
    ['post_id', 'content_id'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE media_attachments RENAME COLUMN ${from} TO ${to};`).join('\n');
const bodyCheck = ref => `
    CREATE OR REPLACE FUNCTION check_post_has_body() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
        target UUID;
    BEGIN
        IF TG_TABLE_NAME = 'content' THEN target := NEW.content_id;
        ELSIF TG_OP = 'DELETE' THEN target := OLD.${ref};
        ELSE target := NEW.${ref}; END IF;
        IF EXISTS (SELECT 1 FROM content c WHERE c.content_id = target AND NULLIF(btrim(c.text), '') IS NULL)
           AND NOT EXISTS (SELECT 1 FROM media_attachments WHERE ${ref} = target) THEN
            RAISE EXCEPTION 'Post % needs text or at least one photo or video', target USING ERRCODE = 'check_violation';
        END IF;
        RETURN NULL;
    END;
    $$;
`;

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(rename(COLUMNS) + bodyCheck('content_id'), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(rename(COLUMNS.map(([from, to]) => [to, from])) + bodyCheck('post_id'), { transaction }));
    },
};
