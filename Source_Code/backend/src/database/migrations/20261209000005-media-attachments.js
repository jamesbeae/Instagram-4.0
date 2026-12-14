// Report 2.2.2, 3.5.2.11 and 3.5.3: photos and videos of a post are MediaAttachment rows with a
// display order that is unique within the post. The files live on Cloudinary (or local storage in
// development); the row keeps the URL plus the storage keys needed to serve and delete the file.
// A deferred trigger requires every post to have text or at least one attachment.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                CREATE TABLE media_attachments (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
                    url VARCHAR(2048) NOT NULL,
                    media_type VARCHAR(10) NOT NULL CHECK (media_type IN ('PHOTO', 'VIDEO')),
                    sort_order SMALLINT NOT NULL CHECK (sort_order >= 0),
                    local_file VARCHAR(120),
                    asset_id VARCHAR(120),
                    public_id VARCHAR(255),
                    delivery_type VARCHAR(20),
                    UNIQUE (post_id, sort_order)
                );
                CREATE INDEX media_attachments_local_file ON media_attachments (local_file) WHERE local_file IS NOT NULL;
                CREATE INDEX media_attachments_asset_id ON media_attachments (asset_id) WHERE asset_id IS NOT NULL;
                CREATE INDEX media_attachments_videos ON media_attachments (post_id) WHERE media_type = 'VIDEO';

                -- posts.media (JSONB list) or, for the oldest rows, posts.media_url.
                INSERT INTO media_attachments (post_id, url, media_type, sort_order, local_file, asset_id, public_id, delivery_type)
                SELECT p.id, item.value->>'url',
                       CASE WHEN item.value->>'type' = 'VIDEO' THEN 'VIDEO' ELSE 'PHOTO' END,
                       item.ordinality - 1,
                       item.value->>'localFile', item.value->>'assetId', item.value->>'publicId', item.value->>'deliveryType'
                  FROM posts p
                 CROSS JOIN LATERAL jsonb_array_elements(p.media) WITH ORDINALITY AS item(value, ordinality)
                 WHERE jsonb_array_length(p.media) > 0 AND item.value->>'url' IS NOT NULL;
                INSERT INTO media_attachments (post_id, url, media_type, sort_order)
                SELECT p.id, p.media_url,
                       CASE WHEN p.media_url ~* '\\.(mp4|webm|mov)(\\?|$)' THEN 'VIDEO' ELSE 'PHOTO' END, 0
                  FROM posts p
                 WHERE jsonb_array_length(p.media) = 0 AND NULLIF(p.media_url, '') IS NOT NULL;

                ALTER TABLE posts DROP COLUMN media, DROP COLUMN media_url;
                ALTER TABLE posts ALTER COLUMN content SET DEFAULT '';

                CREATE FUNCTION check_post_has_body() RETURNS trigger LANGUAGE plpgsql AS $$
                DECLARE
                    target UUID;
                BEGIN
                    IF TG_TABLE_NAME = 'posts' THEN target := NEW.id;
                    ELSIF TG_OP = 'DELETE' THEN target := OLD.post_id;
                    ELSE target := NEW.post_id; END IF;
                    IF EXISTS (SELECT 1 FROM posts WHERE id = target AND NULLIF(btrim(content), '') IS NULL)
                       AND NOT EXISTS (SELECT 1 FROM media_attachments WHERE post_id = target) THEN
                        RAISE EXCEPTION 'Post % needs text or at least one photo or video', target USING ERRCODE = 'check_violation';
                    END IF;
                    RETURN NULL;
                END;
                $$;
                CREATE CONSTRAINT TRIGGER posts_have_body AFTER INSERT OR UPDATE OF content ON posts
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_post_has_body();
                CREATE CONSTRAINT TRIGGER media_attachments_keep_post_body AFTER DELETE OR UPDATE OF post_id ON media_attachments
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_post_has_body();
            `, { transaction });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                DROP TRIGGER media_attachments_keep_post_body ON media_attachments;
                DROP TRIGGER posts_have_body ON posts;
                DROP FUNCTION check_post_has_body();
                ALTER TABLE posts ADD COLUMN media JSONB NOT NULL DEFAULT '[]', ADD COLUMN media_url TEXT;
                UPDATE posts p SET media = coalesce((
                    SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('url', a.url, 'type', a.media_type, 'localFile', a.local_file,
                               'assetId', a.asset_id, 'publicId', a.public_id, 'deliveryType', a.delivery_type)) ORDER BY a.sort_order)
                      FROM media_attachments a WHERE a.post_id = p.id), '[]'),
                    media_url = coalesce((SELECT a.url FROM media_attachments a WHERE a.post_id = p.id ORDER BY a.sort_order LIMIT 1), '');
                ALTER TABLE posts ALTER COLUMN media_url SET NOT NULL;
                DROP TABLE media_attachments;
            `, { transaction });
        });
    },
};
