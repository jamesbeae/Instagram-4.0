require('dotenv').config();
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { Sequelize } = require('sequelize');
const migration = require('../src/database/migrations/20261206000000-backfill-reported-post-notifications');

test('moderation notification backfill deduplicates historic reports and preserves delivered notices', { timeout: 60000 }, async t => {
    const source = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
    const admin = new Client({ connectionString: source.href });
    await admin.connect();
    const database = 'backfill_test_' + randomUUID().replaceAll('-', '');
    let client, sequelize, created = false;
    try {
        await admin.query('CREATE DATABASE "' + database + '"');
        created = true;
        source.pathname = '/' + database;
        const env = { ...process.env, DATABASE_URL: source.href, NODE_ENV: 'test' };
        for (const args of [
            ['db:migrate', '--to', '20261201000000-recommendation-als-checkpoints.js'],
            ['db:seed:all'],
        ]) {
            const run = spawnSync(process.execPath, ['node_modules/sequelize-cli/lib/sequelize', ...args], { env, encoding: 'utf8' });
            assert.equal(run.status, 0, run.stdout + run.stderr);
        }
        client = new Client({ connectionString: source.href });
        await client.connect();
        const owner = '11111111-1111-4111-8111-111111111111';
        const reporter = '22222222-2222-4222-8222-222222222222';
        const [hiddenPost, deliveredPost, visiblePost] = [1, 2, 3].map(n => 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa' + n);
        const openPost = randomUUID();
        await client.query('INSERT INTO posts(id,user_id,content,media_url,hidden,created_at,updated_at) VALUES($1,$2,$3,$4,true,NOW(),NOW())', [openPost, owner, 'open report only', 'https://example.test/a.png']);
        await client.query('UPDATE posts SET hidden=true WHERE id=ANY($1::uuid[])', [[hiddenPost, deliveredPost]]);
        const report = async (postId, status, updatedAt) => {
            const id = randomUUID();
            await client.query('INSERT INTO reports(id,reporter_id,post_id,reason,status,updated_at) VALUES($1,$2,$3,$4,$5,$6)', [id, reporter, postId, 'historic report', status, updatedAt]);
            return id;
        };
        const oldReport = await report(hiddenPost, 'hide-post', '2026-12-01T01:00:00Z');
        const newReport = await report(hiddenPost, 'hide-post', '2026-12-02T01:00:00Z');
        for (const [id, resolution, date] of [[oldReport, 'old resolution', '2026-12-01T01:00:00Z'], [newReport, 'latest resolution', '2026-12-02T01:00:00Z']]) {
            await client.query("INSERT INTO admin_actions(admin_id,report_id,action,details,created_at) VALUES($1,$2,'RESOLVE_REPORT',$3::jsonb,$4)", [owner, id, JSON.stringify({ resolution }), date]);
        }
        await report(deliveredPost, 'hide-post', '2026-12-02T01:00:00Z');
        await report(visiblePost, 'hide-post', '2026-12-02T01:00:00Z');
        await report(openPost, 'open', '2026-12-02T01:00:00Z');
        await client.query('UPDATE posts SET user_id=$1 WHERE id=$2', [owner, deliveredPost]);
        const existingId = randomUUID();
        await client.query("INSERT INTO notifications(id,sender_id,receiver_id,post_id,type,content,read) VALUES($1,$2,$2,$3,'CONTENT_MODERATED','Already delivered',true)", [existingId, owner, deliveredPost]);
        const before = (await client.query('SELECT * FROM notifications WHERE id=$1', [existingId])).rows[0];
        const upgrade = spawnSync(process.execPath, ['node_modules/sequelize-cli/lib/sequelize', 'db:migrate'], { env, encoding: 'utf8' });
        assert.equal(upgrade.status, 0, upgrade.stdout + upgrade.stderr);
        // Migration 20261217000600 renamed the notification columns; read them under the names used before the upgrade.
        const legacyNotifications = 'SELECT notification_id AS id, related_user_id AS sender_id, recipient_id AS receiver_id, content_id AS post_id, notification_type AS type, text AS content, (read_at IS NOT NULL) AS read, created_at, updated_at FROM notifications';
        const notices = () => client.query(legacyNotifications + " WHERE notification_type='CONTENT_MODERATED' ORDER BY notification_id");
        await t.test('multiple reports produce one notice with the latest resolution', async () => {
            const matches = (await notices()).rows.filter(n => n.post_id === hiddenPost);
            assert.equal(matches.length, 1);
            assert.equal(matches[0].receiver_id, owner);
            assert.equal(matches[0].read, false);
            assert.match(matches[0].content, /latest resolution/);
            assert(!matches[0].content.includes('old resolution'));
            assert.equal(matches[0].created_at.toISOString(), '2026-12-02T01:00:00.000Z');
        });
        await t.test('existing notice stays unchanged and visible/open-only posts are excluded', async () => {
            assert.equal((await notices()).rows.length, 2);
            // Later migrations add columns; the columns that existed before the upgrade must be unchanged.
            const after = (await client.query(legacyNotifications + ' WHERE notification_id=$1', [existingId])).rows[0];
            assert.deepEqual(Object.fromEntries(Object.keys(before).map(key => [key, after[key]])), before);
        });
        sequelize = new Sequelize(source.href, { logging: false });
        await t.test('rerun and rollback preserve the delivered set without duplication', async () => {
            const beforeRerun = (await notices()).rows;
            await migration.up(sequelize.getQueryInterface());
            assert.deepEqual((await notices()).rows, beforeRerun);
            await migration.down(sequelize.getQueryInterface());
            assert.deepEqual((await notices()).rows, beforeRerun);
        });
        await t.test('a rerun after the English status values still finds hidden posts', async () => {
            assert.equal((await client.query('SELECT status FROM content WHERE content_id=$1', [hiddenPost])).rows[0].status, 'restricted');
            await client.query("DELETE FROM notifications WHERE notification_type='CONTENT_MODERATED' AND content_id=$1", [hiddenPost]);
            await migration.up(sequelize.getQueryInterface());
            const actual = (await notices()).rows;
            assert.equal(actual.length, 2); // Excludes visible content and the open-only report.
            const [restored] = actual.filter(n => n.post_id === hiddenPost);
            assert(restored);
            assert.match(restored.content, /latest resolution/);
            assert.equal(restored.receiver_id, owner);
            assert.equal(restored.created_at.toISOString(), '2026-12-02T01:00:00.000Z');
            assert.deepEqual(Object.fromEntries(Object.keys(before).map(key => [key, actual.find(n => n.id === existingId)[key]])), before);
            await migration.up(sequelize.getQueryInterface());
            assert.deepEqual((await notices()).rows, actual);
        });
        await t.test('a rerun also works after rolling status values back to Vietnamese', async () => {
            const statuses = require('../src/database/migrations/20261216000000-english-status-values');
            await statuses.down(sequelize.getQueryInterface());
            assert.equal((await client.query('SELECT status FROM content WHERE content_id=$1', [hiddenPost])).rows[0].status, 'HAN_CHE');
            await client.query("DELETE FROM notifications WHERE notification_type='CONTENT_MODERATED' AND content_id=$1", [hiddenPost]);
            await migration.up(sequelize.getQueryInterface());
            const actual = (await notices()).rows;
            assert.equal(actual.length, 2);
            assert.match(actual.find(n => n.post_id === hiddenPost).content, /latest resolution/);
            await statuses.up(sequelize.getQueryInterface());
            await migration.up(sequelize.getQueryInterface());
            assert.deepEqual((await notices()).rows, actual);
        });
    } finally {
        if (sequelize) await sequelize.close();
        if (client) await client.end();
        if (created) await admin.query('DROP DATABASE "' + database + '" WITH (FORCE)');
        await admin.end();
    }
});
