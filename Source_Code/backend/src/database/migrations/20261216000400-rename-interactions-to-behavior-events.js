// Report 3.5.2.9: the behaviour history is stored in behavior_events.
// Rows are kept. Constraints and indexes named after the old table are renamed with it.
const renameTable = (from, to) => `
    ALTER TABLE ${from} RENAME TO ${to};
    DO $$
    DECLARE item record;
    BEGIN
        FOR item IN SELECT conname FROM pg_constraint
                     WHERE conrelid = '${to}'::regclass AND contype <> 't' AND conname LIKE '${from}\\_%' LOOP
            EXECUTE format('ALTER TABLE ${to} RENAME CONSTRAINT %I TO %I', item.conname, '${to}' || substr(item.conname, ${from.length + 1}));
        END LOOP;
        FOR item IN SELECT indexname FROM pg_indexes
                     WHERE schemaname = 'public' AND tablename = '${to}' AND indexname LIKE '${from}\\_%' LOOP
            EXECUTE format('ALTER INDEX %I RENAME TO %I', item.indexname, '${to}' || substr(item.indexname, ${from.length + 1}));
        END LOOP;
    END $$;
`;

module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(renameTable('interactions', 'behavior_events'), { transaction }));
    },

    async down(queryInterface) {
        await queryInterface.sequelize.transaction(transaction =>
            queryInterface.sequelize.query(renameTable('behavior_events', 'interactions'), { transaction }));
    },
};
