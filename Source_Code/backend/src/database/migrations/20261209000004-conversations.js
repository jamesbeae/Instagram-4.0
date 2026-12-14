// Report 2.2.2, 3.5.2.3, 3.5.2.12, 3.5.2.17 and 3.5.3: a direct conversation has exactly two different
// members, is stored together with its first message, and no pair of accounts has two conversations.
// A message belongs to a conversation and its sender must be a member (composite foreign key);
// the recipient is the other member, so messages no longer store receiver_id.
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                CREATE TABLE conversations (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                );
                CREATE TABLE conversation_members (
                    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
                    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    PRIMARY KEY (conversation_id, user_id)
                );
                CREATE INDEX conversation_members_user ON conversation_members (user_id, conversation_id);

                -- One conversation for every pair of accounts that already exchanged messages.
                CREATE TEMP TABLE conversation_pairs ON COMMIT DROP AS
                    SELECT gen_random_uuid() AS id, low_id, high_id, first_at
                      FROM (SELECT LEAST(sender_id, receiver_id) AS low_id, GREATEST(sender_id, receiver_id) AS high_id,
                                   min(created_at) AS first_at
                              FROM messages GROUP BY 1, 2) pairs;
                INSERT INTO conversations (id, created_at) SELECT id, first_at FROM conversation_pairs;
                INSERT INTO conversation_members (conversation_id, user_id)
                    SELECT id, low_id FROM conversation_pairs UNION SELECT id, high_id FROM conversation_pairs;

                ALTER TABLE messages
                    ADD COLUMN conversation_id UUID,
                    ADD COLUMN delivery_status VARCHAR(50) NOT NULL DEFAULT 'DA_GUI'
                        CONSTRAINT messages_delivery_status_check CHECK (delivery_status IN ('DA_GUI', 'DA_XEM'));
                UPDATE messages m SET conversation_id = p.id
                  FROM conversation_pairs p
                 WHERE p.low_id = LEAST(m.sender_id, m.receiver_id) AND p.high_id = GREATEST(m.sender_id, m.receiver_id);
                UPDATE messages SET delivery_status = 'DA_XEM' WHERE read_at IS NOT NULL;
                ALTER TABLE messages ALTER COLUMN conversation_id SET NOT NULL;
                ALTER TABLE messages ADD CONSTRAINT messages_sender_is_member
                    FOREIGN KEY (conversation_id, sender_id) REFERENCES conversation_members (conversation_id, user_id) ON DELETE CASCADE;

                DROP INDEX IF EXISTS messages_conversation;
                DROP INDEX IF EXISTS messages_unread_recipient;
                ALTER TABLE messages DROP COLUMN receiver_id;
                CREATE INDEX messages_conversation_history ON messages (conversation_id, created_at DESC, id DESC);
                CREATE INDEX messages_unread ON messages (conversation_id, sender_id) WHERE read_at IS NULL;

                CREATE FUNCTION check_direct_conversation() RETURNS trigger LANGUAGE plpgsql AS $$
                DECLARE
                    target UUID;
                    member_ids UUID[];
                BEGIN
                    IF TG_TABLE_NAME = 'conversations' THEN target := NEW.id; ELSE target := NEW.conversation_id; END IF;
                    IF NOT EXISTS (SELECT 1 FROM conversations WHERE id = target) THEN RETURN NULL; END IF;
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
                    RETURN NULL;
                END;
                $$;
                CREATE CONSTRAINT TRIGGER conversations_are_direct AFTER INSERT ON conversations
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_direct_conversation();
                CREATE CONSTRAINT TRIGGER conversation_members_are_direct AFTER INSERT OR UPDATE ON conversation_members
                    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_direct_conversation();
            `, { transaction });
        });
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(async transaction => {
            await queryInterface.sequelize.query(`
                ALTER TABLE messages ADD COLUMN receiver_id UUID REFERENCES users(id) ON DELETE CASCADE;
                UPDATE messages m SET receiver_id = other.user_id
                  FROM conversation_members other
                 WHERE other.conversation_id = m.conversation_id AND other.user_id <> m.sender_id;
                DELETE FROM messages WHERE receiver_id IS NULL;
                ALTER TABLE messages ALTER COLUMN receiver_id SET NOT NULL;
                DROP INDEX IF EXISTS messages_conversation_history;
                DROP INDEX IF EXISTS messages_unread;
                ALTER TABLE messages DROP CONSTRAINT messages_sender_is_member, DROP COLUMN conversation_id, DROP COLUMN delivery_status;
                CREATE INDEX messages_conversation ON messages (sender_id, receiver_id, created_at);
                CREATE INDEX messages_unread_recipient ON messages (receiver_id, sender_id) WHERE read_at IS NULL;
                DROP TABLE conversation_members;
                DROP TABLE conversations;
                DROP FUNCTION check_direct_conversation();
            `, { transaction });
        });
    },
};
