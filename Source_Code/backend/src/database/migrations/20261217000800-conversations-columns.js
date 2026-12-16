// Report 3.5.2.3: conversations are identified by conversation_id.
// Rows, keys and foreign keys stay; only the column name changes. The direct-conversation check reads
// the key of conversations, so its function is defined again.
const checkFunction = key => `
    CREATE OR REPLACE FUNCTION check_direct_conversation() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
        targets UUID[];
        target UUID;
        member_ids UUID[];
    BEGIN
        IF TG_TABLE_NAME = 'conversations' THEN
            targets := ARRAY[NEW.${key}];
        ELSIF TG_OP = 'DELETE' THEN
            targets := ARRAY[OLD.conversation_id];
        ELSIF TG_OP = 'UPDATE' THEN
            targets := ARRAY[OLD.conversation_id, NEW.conversation_id];
        ELSE
            targets := ARRAY[NEW.conversation_id];
        END IF;
        FOREACH target IN ARRAY targets LOOP
            -- The conversation was deleted in this transaction: its members and messages went with it.
            CONTINUE WHEN NOT EXISTS (SELECT 1 FROM conversations WHERE ${key} = target);
            SELECT array_agg(user_id ORDER BY user_id) INTO member_ids FROM conversation_members WHERE conversation_id = target;
            IF coalesce(array_length(member_ids, 1), 0) <> 2 THEN
                RAISE EXCEPTION 'Conversation % must have exactly two members', target USING ERRCODE = 'check_violation';
            END IF;
            IF NOT EXISTS (SELECT 1 FROM messages WHERE conversation_id = target) THEN
                RAISE EXCEPTION 'Conversation % must be stored with its first message', target USING ERRCODE = 'check_violation';
            END IF;
            IF EXISTS (
                SELECT 1 FROM conversation_members a JOIN conversation_members b
                    ON b.conversation_id = a.conversation_id AND b.user_id = member_ids[2]
                 WHERE a.user_id = member_ids[1] AND a.conversation_id <> target
            ) THEN
                RAISE EXCEPTION 'These accounts already have a conversation' USING ERRCODE = 'unique_violation';
            END IF;
        END LOOP;
        RETURN NULL;
    END;
    $$;
`;

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(
            'ALTER TABLE conversations RENAME COLUMN id TO conversation_id;' + checkFunction('conversation_id'), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction => queryInterface.sequelize.query(
            'ALTER TABLE conversations RENAME COLUMN conversation_id TO id;' + checkFunction('id'), { transaction }));
    },
};
