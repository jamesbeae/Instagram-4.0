// Report 3.5.2.8: content is identified by content_id and stores its author in author_id, its type in
// content_type, its caption in text and its publication time in published_at.
// Rows, keys, indexes and foreign keys stay; only the column names change. The body check reads the
// renamed columns, so its function is defined again.
const COLUMNS = [
    ['id', 'content_id'],
    ['user_id', 'author_id'],
    ['kind', 'content_type'],
    ['content', 'text'],
    ['created_at', 'published_at'],
];
const rename = pairs => pairs.map(([from, to]) => `ALTER TABLE content RENAME COLUMN ${from} TO ${to};`).join('\n');
const bodyCheck = (id, text) => `
    CREATE OR REPLACE FUNCTION check_post_has_body() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
        target UUID;
    BEGIN
        IF TG_TABLE_NAME = 'content' THEN target := NEW.${id};
        ELSIF TG_OP = 'DELETE' THEN target := OLD.post_id;
        ELSE target := NEW.post_id; END IF;
        IF EXISTS (SELECT 1 FROM content c WHERE c.${id} = target AND NULLIF(btrim(c.${text}), '') IS NULL)
           AND NOT EXISTS (SELECT 1 FROM media_attachments WHERE post_id = target) THEN
            RAISE EXCEPTION 'Post % needs text or at least one photo or video', target USING ERRCODE = 'check_violation';
        END IF;
        RETURN NULL;
    END;
    $$;
`;

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(rename(COLUMNS) + bodyCheck('content_id', 'text'), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(rename(COLUMNS.map(([from, to]) => [to, from])) + bodyCheck('id', 'content'), { transaction }));
    },
};
