// QA fix for 20261209000004 (report 3.5.3): the direct-conversation check also runs when a member is
// removed or moved and when messages are deleted or moved, so a conversation can never be left with
// one member or without a message. Deleting the conversation itself still removes everything.
// Note: hard-deleting an account that has conversations is therefore rejected; accounts are locked
// (users.status = BI_KHOA) instead of deleted.
const CHECK_FUNCTION = `
    CREATE OR REPLACE FUNCTION check_direct_conversation() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
        targets UUID[];
        target UUID;
        member_ids UUID[];
    BEGIN
        IF TG_TABLE_NAME = 'conversations' THEN
            targets := ARRAY[NEW.id];
        ELSIF TG_OP = 'DELETE' THEN
            targets := ARRAY[OLD.conversation_id];
        ELSIF TG_OP = 'UPDATE' THEN
            targets := ARRAY[OLD.conversation_id, NEW.conversation_id];
        ELSE
            targets := ARRAY[NEW.conversation_id];
        END IF;
        FOREACH target IN ARRAY targets LOOP
            -- The conversation was deleted in this transaction: its members and messages went with it.
            CONTINUE WHEN NOT EXISTS (SELECT 1 FROM conversations WHERE id = target);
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
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                ${CHECK_FUNCTION}
                DROP TRIGGER conversation_members_are_direct ON conversation_members;
                CREATE CONSTRAINT TRIGGER conversation_members_are_direct AFTER INSERT OR UPDATE OR DELETE ON conversation_members
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_direct_conversation();
                CREATE CONSTRAINT TRIGGER messages_keep_conversation AFTER DELETE OR UPDATE OF conversation_id ON messages
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_direct_conversation();

                -- The two members are fixed when the conversation is created; swapping one would hand
                -- the existing history to another account.
                CREATE FUNCTION keep_conversation_members() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    RAISE EXCEPTION 'Conversation members cannot be changed' USING ERRCODE = 'check_violation';
                END;
                $$;
                CREATE TRIGGER conversation_members_immutable BEFORE UPDATE ON conversation_members
                    FOR EACH ROW EXECUTE FUNCTION keep_conversation_members();
            `, { transaction });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                DROP TRIGGER conversation_members_immutable ON conversation_members;
                DROP FUNCTION keep_conversation_members();
                DROP TRIGGER messages_keep_conversation ON messages;
                DROP TRIGGER conversation_members_are_direct ON conversation_members;
                CREATE CONSTRAINT TRIGGER conversation_members_are_direct AFTER INSERT OR UPDATE ON conversation_members
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_direct_conversation();
            `, { transaction });
        });
    },
};
