require('dotenv').config();
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { mkdtemp, realpath, rm, stat } = require('node:fs/promises');
const { createServer } = require('node:net');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { Client } = require('pg');
const jwt = require('jsonwebtoken');

const python = process.env.RECOMMENDATION_TEST_PYTHON;
const managed = process.env.RECOMMENDATION_TEST_MANAGED === 'true';
const source = path.resolve(__dirname, '../..');

async function freePort() {
    const server = createServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address();
    await new Promise(resolve => server.close(resolve));
    return port;
}

async function stop(child) {
    if (child && child.exitCode === null && child.signalCode === null) {
        const ended = once(child, 'exit');
        child.kill();
        await ended;
    }
}

async function waitForHealth(url, child, ready = () => true) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (child.exitCode !== null) throw new Error(`Service exited before ${url}`);
        const response = await fetch(url, { signal: AbortSignal.timeout(500) }).catch(() => null);
        if (response?.ok) {
            const status = await response.json();
            if (ready(status)) return status;
        }
        await new Promise(resolve => setTimeout(resolve, 150));
    }
    throw new Error(`Service never became ready at ${url}`);
}

test('For you uses UUID ALS, chronological cold start and stable Load more pages', { skip: !python, timeout: 90000 }, async () => {
    const serverUrl = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
    const admin = new Client({ connectionString: serverUrl.href });
    const database = 'instagram_rank_test_' + randomUUID().replaceAll('-', '');
    const scratch = await mkdtemp(path.join(tmpdir(), 'instagram-rank-'));
    const alsDirectory = path.join(scratch, 'als');
    let client, backend, ranker, created = false;
    await admin.connect();
    try {
        await admin.query(`CREATE DATABASE "${database}"`);
        created = true;
        serverUrl.pathname = '/' + database;
        const servicePort = await freePort();
        const port = await freePort();
        const bundlePath = path.join(source, 'recommendation_model');
        const bundle = existsSync(bundlePath) ? bundlePath : path.join(source, 'bundle');
        const env = {
            ...process.env, DATABASE_URL: serverUrl.href, NODE_ENV: 'test', PORT: String(port),
            ACCESS_TOKEN_CODE: 'recommendation-test-access-key', RECOMMENDATION_PYTHON: python,
            RECOMMENDATION_SERVICE_URL: `http://127.0.0.1:${servicePort}`,
            RECOMMENDATION_SERVICE_TOKEN: '',
            RECOMMENDATION_ALS_DIR: alsDirectory,
        };
        const migrate = spawnSync(process.execPath, ['node_modules/sequelize-cli/lib/sequelize', 'db:migrate'], { env, encoding: 'utf8' });
        assert.equal(migrate.status, 0, migrate.stderr);
        client = new Client({ connectionString: serverUrl.href });
        await client.connect();
        const user = async name => (await client.query(
            `INSERT INTO users (username,email,full_name,created_at,updated_at) VALUES ($1,$2,$1,now(),now()) RETURNING user_id AS id`,
            [name, `${name}@example.com`],
        )).rows[0].id;
        const viewer = await user('feed-viewer'), liker = await user('known-liker'), author = await user('feed-author');
        const post = async (text, age, visibility = 'public') => (await client.query(
            `WITH group_list AS (
                INSERT INTO relationship_groups (owner_id,name) SELECT $1,'Close friends' WHERE $4 = 'group' RETURNING group_id
             ), created AS (
                INSERT INTO content (author_id,text,published_at,updated_at,visibility,group_id)
                VALUES ($1,$2,$3,$3,$4,CASE WHEN $4 = 'group' THEN (SELECT group_id FROM group_list) END) RETURNING content_id AS id
             ), attachment AS (
                INSERT INTO media_attachments (content_id,url,media_type,sort_order) SELECT id,'https://example.com/test.jpg','PHOTO',0 FROM created
             ) SELECT id FROM created`,
            [author, text, new Date(Date.now() - age * 60000), visibility],
        )).rows[0].id;
        const like = (userId, postId) => client.query('INSERT INTO content_likes (user_id,content_id) VALUES ($1,$2)', [userId, postId]);
        const history = [];
        for (let index = 0; index < 3; index++) history.push(await post(`Photography of the ocean and sea ${index}`, 80 + index));
        const warm = await post('Ocean photography guide', 70);
        for (const id of [...history, warm]) await like(liker, id);
        if (!managed) {
            const fit = spawnSync(process.execPath, ['scripts/fit-recommendation-als.cjs', '--als-dir', alsDirectory], { env, encoding: 'utf8' });
            assert.equal(fit.status, 0, fit.stderr || fit.stdout);
        }

        for (let index = 1; index <= 24; index++) {
            await post(index % 2 ? `Coast and sea photography ${index}` : `PostgreSQL indexing and databases ${index}`, index);
        }
        const fresh = await post('New camera photos from the coast and the ocean', 0);
        const restricted = await post('Group only', 0, 'group');
        ranker = spawn(python, ['-B', path.join(source, 'recommendation/serve_recommendation.py'), 'serve',
            '--bundle', bundle, '--als-dir', alsDirectory, '--port', String(servicePort)], { env, stdio: ['ignore', 'ignore', 'pipe'] });
        let model = await waitForHealth(env.RECOMMENDATION_SERVICE_URL + '/health', ranker);
        assert.equal(model.als_ready, !managed);
        backend = spawn(process.execPath, ['src/app.js'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
        const host = `http://127.0.0.1:${port}`;
        await waitForHealth(host + '/health', backend);
        const token = id => jwt.sign({ userInfo: { id } }, env.ACCESS_TOKEN_CODE);
        const request = (url, id = viewer, method = 'GET', body) => fetch(host + '/v1/api' + url, {
            method, headers: { Authorization: 'Bearer ' + token(id), 'Content-Type': 'application/json' },
            body: body && JSON.stringify(body),
        });
        const get = async (page = 1, feedId) => {
            const response = await request(`/post/recommended?page=${page}&limit=10${feedId ? '&feedId=' + feedId : ''}`);
            assert.equal(response.status, 200, await response.clone().text());
            return response.json();
        };
        const cold = await get();
        assert.equal(cold.algorithm, 'newest-public');
        assert.equal(cold.postsList[0]._id, fresh);
        assert.equal(cold.postsList.length, 10);
        assert(!cold.postsList.some(post => post._id === restricted));
        const likeAsViewer = async postId => {
            const response = await request('/like/create-like-post', viewer, 'POST', { postId });
            assert.equal(response.status, 201, await response.clone().text());
        };
        await likeAsViewer(history[0]);
        await likeAsViewer(history[1]);
        assert.equal((await get()).algorithm, 'newest-public');
        await likeAsViewer(history[2]);
        if (managed) {
            assert.match((await get()).algorithm, /-embedding$/);
            const firstFit = spawnSync(process.execPath, ['scripts/render-recommendation-checkpoint.cjs'], {
                env: { ...env, RECOMMENDATION_FIT_ON_START: 'true' }, encoding: 'utf8',
            });
            assert.equal(firstFit.status, 0, firstFit.stderr);
            assert.match(firstFit.stdout, /Project ALS checkpoint ready/);
            model = await waitForHealth(env.RECOMMENDATION_SERVICE_URL + '/health', ranker, status => status.als_ready);
        }

        async function readFeed() {
            const first = await get();
            assert.equal(first.algorithm, model.model_version);
            assert.equal(first.postsList.length, 10);
            const second = await get(2, first.pagination.feedId);
            assert.equal(second.postsList.length, 10);
            const third = await get(3, first.pagination.feedId);
            const all = [...first.postsList, ...second.postsList, ...third.postsList];
            assert.equal(new Set(all.map(post => post._id)).size, all.length);
            assert(!all.some(post => post._id === restricted || history.includes(post._id)));
            return { first, second, all };
        }
        const before = await readFeed();
        const als = result => result.all.find(post => post._id === fresh)?.recommendation;
        assert.equal(als(before)?.alsScore, 0);
        assert.equal(als(before)?.alsAvailable, false);
        assert(before.all.find(post => post._id === warm)?.recommendation.alsAvailable);

        assert.equal((await request('/like/create-like-post', liker, 'POST', { postId: fresh })).status, 201);
        assert.equal(als(await readFeed())?.alsAvailable, true);
        assert.equal((await request('/like/delete-like-post', liker, 'DELETE', { postId: fresh })).status, 200);
        assert.equal(als(await readFeed())?.alsAvailable, false);

        const hidden = before.second.postsList[0]._id;
        await client.query("UPDATE content SET status='restricted' WHERE content_id=$1", [hidden]);
        const secondAgain = await get(2, before.first.pagination.feedId);
        assert.deepEqual(secondAgain.postsList.map(post => post._id), before.second.postsList.slice(1).map(post => post._id));
        const foreign = await request('/post/recommended?page=2&feedId=' + before.first.pagination.feedId, liker);
        assert.equal(foreign.status, 409);

        if (managed) {
            const prepare = (directory, fitOnStart) => {
                const run = spawnSync(process.execPath, ['scripts/render-recommendation-checkpoint.cjs'], {
                    env: { ...env, RECOMMENDATION_ALS_DIR: directory, RECOMMENDATION_FIT_ON_START: String(fitOnStart) }, encoding: 'utf8',
                });
                assert.equal(run.status, 0, run.stderr);
                return run.stdout;
            };
            await Promise.all([stop(backend), stop(ranker)]);
            // Kept directory: the files are reused, not fitted again.
            const fittedAt = async () => (await stat(path.join(alsDirectory, 'als.npz'))).mtimeMs;
            const firstFit = await fittedAt();
            assert.match(prepare(alsDirectory, true), /Project ALS checkpoint ready/);
            assert.equal(await fittedAt(), firstFit);
            // Empty disk after a redeploy: E5 only without fitting, or a new model from the current likes.
            const restored = path.join(scratch, 'after-restart');
            assert.match(prepare(restored, false), /No project ALS checkpoint/);
            assert.match(prepare(restored, true), /Project ALS checkpoint ready/);
            assert.equal((await client.query("SELECT to_regclass('public.recommendation_als_checkpoints') AS t")).rows[0].t, null);
            const restartEnv = { ...env, RECOMMENDATION_ALS_DIR: restored };
            ranker = spawn(python, ['-B', path.join(source, 'recommendation/serve_recommendation.py'), '--bundle', bundle,
                '--port', String(servicePort)], { env: restartEnv, stdio: ['ignore', 'ignore', 'pipe'] });
            backend = spawn(process.execPath, ['src/app.js'], { env: restartEnv, stdio: ['ignore', 'ignore', 'pipe'] });
            await waitForHealth(host + '/health', backend);
            await get();
            const loaded = await waitForHealth(env.RECOMMENDATION_SERVICE_URL + '/health', ranker, status => status.als_ready);
            assert.match(loaded.model_version, /-uuid-/);
            assert.equal((await get()).algorithm, loaded.model_version);
        }
        await stop(ranker);
        const offline = await get();
        assert.equal(offline.algorithm, 'newest-public');
        assert.equal(offline.fallback, true);
        assert.equal((await fetch(host + '/health')).status, 200);
    } finally {
        await Promise.all([stop(backend), stop(ranker)]);
        if (client) await client.end();
        if (created) await admin.query(`DROP DATABASE "${database}" WITH (FORCE)`);
        await admin.end();
        const resolved = await realpath(scratch);
        if (path.dirname(resolved) === await realpath(tmpdir())) await rm(resolved, { recursive: true, force: true });
    }
});
