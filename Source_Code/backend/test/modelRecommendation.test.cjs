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
        const own = (await client.query(
            "INSERT INTO content(author_id,text,published_at,updated_at) VALUES ($1,'My own post',now(),now()) RETURNING content_id",
            [viewer],
        )).rows[0].content_id;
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
        // The author can see group posts in their normal feed, but UC-21 fallback is public only.
        const usual = await request('/post/feed?limit=50', author);
        assert((await usual.json()).postsList.some(p => p._id === restricted));
        await client.query('INSERT INTO follows(follower_id,followed_user_id,followed_at,updated_at) VALUES ($1,$2,now(),now())', [author, viewer]);
        const addMember = () => client.query('INSERT INTO group_members(group_id,user_id) SELECT group_id,$1 FROM content WHERE content_id=$2', [viewer, restricted]);
        await addMember();
        const publicFeed = await request('/post/public-feed?limit=50');
        assert.equal(publicFeed.status, 200);
        const publicPosts = (await publicFeed.json()).postsList;
        assert(!publicPosts.some(p => p._id === own));
        assert(publicPosts.every(p => p.visibility === 'public'));
        const cold = await get();
        assert.equal(cold.algorithm, 'newest-public');
        assert(cold.postsList.some(post => post._id === fresh));
        assert.equal(cold.postsList.length, 10);
        assert(!cold.postsList.some(post => post._id === restricted));
        assert(!cold.postsList.some(post => post._id === own));
        assert.equal(cold.pagination.total, publicPosts.length);

        // Lượt thích hiện tại phải loại bài trên mọi trang, kể cả khi chưa có lịch sử.
        await like(viewer, fresh);
        const coldLiked = await get();
        assert.equal(coldLiked.pagination.total, publicPosts.length - 1);
        for (let i = 1; i <= coldLiked.pagination.totalPages; i++) {
            const page = i === 1 ? coldLiked : await get(i, coldLiked.pagination.feedId);
            assert(!page.postsList.some(p => [own, fresh, restricted].includes(p._id)));
        }
        const publicLiked = await (await request('/post/public-feed?limit=50')).json();
        assert(!publicLiked.postsList.some(p => [own, fresh, restricted].includes(p._id)));
        const latest = await (await request('/post/feed?limit=50')).json();
        for (const id of [own, fresh, restricted]) assert(latest.postsList.some(p => p._id === id));

        // Kiểm tra lại bài vừa thích mà không đẩy bài đầu trang sau về trang trước.
        const next = await get(2, coldLiked.pagination.feedId);
        const justLiked = next.postsList[0]._id;
        await like(viewer, justLiked);
        const filtered = await get(2, coldLiked.pagination.feedId);
        assert.deepEqual(filtered.postsList.map(p => p._id), next.postsList.slice(1).map(p => p._id));
        await client.query('DELETE FROM content_likes WHERE user_id=$1 AND content_id IN ($2,$3)', [viewer, fresh, justLiked]);
        assert((await get()).postsList.some(p => p._id === fresh));
        const likeAsViewer = async postId => {
            const response = await request('/like/create-like-post', viewer, 'POST', { postId });
            assert.equal(response.status, 201, await response.clone().text());
        };
        await likeAsViewer(history[0]);
        await likeAsViewer(history[1]);
        assert.equal((await get()).algorithm, 'newest-public');
        await likeAsViewer(history[2]);
        if (managed) {
            assert.equal(model.als_weight, 0);
            assert.equal(model.embedding_weight, 1);
            assert.match((await get()).algorithm, /-embedding$/);
            const firstFit = spawnSync(process.execPath, ['scripts/render-recommendation-checkpoint.cjs'], {
                env: { ...env, RECOMMENDATION_FIT_ON_START: 'true' }, encoding: 'utf8',
            });
            assert.equal(firstFit.status, 0, firstFit.stderr);
            assert.match(firstFit.stdout, /Project ALS checkpoint ready/);
            model = await waitForHealth(env.RECOMMENDATION_SERVICE_URL + '/health', ranker, status => status.als_ready);
        }

        async function readFeed(expectGroupPost = true) {
            const first = await get();
            assert.equal(first.algorithm, model.model_version);
            assert.equal(first.postsList.length, 10);
            const second = await get(2, first.pagination.feedId);
            assert.equal(second.postsList.length, 10);
            const all = [...first.postsList, ...second.postsList];
            for (let i = 3; i <= first.pagination.totalPages; i++) {
                all.push(...(await get(i, first.pagination.feedId)).postsList);
            }
            assert.equal(all.length, first.pagination.total);
            assert.equal(new Set(all.map(post => post._id)).size, all.length);
            assert.equal(all.some(post => post._id === restricted), expectGroupPost);
            assert(!all.some(p => p._id === own || history.includes(p._id)));
            const scores = all.map(post => post.recommendation.score);
            assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
            return { first, second, all };
        }
        assert.equal(model.als_weight, 0.20);
        assert.equal(model.embedding_weight, 0.80);
        assert.match(model.model_version, /-als0\.20-uuid-/);
        const health = (await (await fetch(host + '/health')).json()).recommendation.model;
        assert.equal(health.als_ready, true);
        assert.equal(health.als_weight, 0.2);
        assert(!('anchor_ids' in health));
        const before = await readFeed();
        const nextRank = before.second.postsList[0]._id;
        await likeAsViewer(nextRank);
        const updatedPage = await get(2, before.first.pagination.feedId);
        assert.deepEqual(updatedPage.postsList.map(p => p._id), before.second.postsList.slice(1).map(p => p._id));
        assert.equal((await request('/like/delete-like-post', viewer, 'DELETE', { postId: nextRank })).status, 200);
        await likeAsViewer(restricted);
        await readFeed(false);
        assert.equal((await request('/like/delete-like-post', viewer, 'DELETE', { postId: restricted })).status, 200);
        await readFeed();
        // Revoke membership after scoring but before requesting the page again.
        const one = await (await request('/post/recommended?limit=1')).json();
        let groupPage = 1;
        let current = one;
        while (current.postsList[0]?._id !== restricted && groupPage < one.pagination.totalPages) {
            current = await (await request('/post/recommended?limit=1&page=' + (++groupPage) + '&feedId=' + one.pagination.feedId)).json();
        }
        assert.equal(current.postsList[0]._id, restricted);
        await client.query('DELETE FROM group_members WHERE user_id=$1', [viewer]);
        const afterRemoval = await (await request('/post/recommended?limit=1&page=' + groupPage + '&feedId=' + one.pagination.feedId)).json();
        assert(!afterRemoval.postsList.some(p => p._id === restricted));
        await readFeed(false);
        await addMember();
        for (const { recommendation } of before.all) {
            const { score, alsScore } = recommendation;
            const textComponent = score - 0.2 * alsScore;
            assert(textComponent >= -1e-6 && textComponent <= 0.800001);
        }
        const als = result => result.all.find(post => post._id === fresh)?.recommendation;
        assert.equal(als(before)?.alsScore, 0);
        assert.equal(als(before)?.alsAvailable, false);
        assert(before.all.find(post => post._id === warm)?.recommendation.alsAvailable);

        assert.equal((await request('/like/create-like-post', liker, 'POST', { postId: fresh })).status, 201);
        assert.equal(als(await readFeed())?.alsAvailable, true);
        assert.equal((await request('/like/delete-like-post', liker, 'DELETE', { postId: fresh })).status, 200);
        assert.equal(als(await readFeed())?.alsAvailable, false);

        const hidden = before.second.postsList.find(p => ![warm, fresh, restricted].includes(p._id))._id;
        await client.query("UPDATE content SET status='restricted' WHERE content_id=$1", [hidden]);
        const secondAgain = await get(2, before.first.pagination.feedId);
        assert.deepEqual(secondAgain.postsList.map(post => post._id), before.second.postsList.filter(p => p._id !== hidden).map(post => post._id));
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
        // Undoing a like restores its normal place even though the LIKE event remains.
        await likeAsViewer(fresh);
        const withLike = await (await request('/post/recommended?limit=50')).json();
        assert(!withLike.postsList.some(p => p._id === fresh));
        assert.equal((await request('/like/delete-like-post', viewer, 'DELETE', { postId: fresh })).status, 200);
        const withoutLike = await (await request('/post/recommended?limit=50')).json();
        assert(withoutLike.postsList.some(p => p._id === fresh));

        const photo = await post('', 0);
        await client.query('UPDATE content SET author_id=$1 WHERE content_id=$2', [viewer, photo]);
        const withPhoto = await (await request('/post/recommended?limit=50')).json();
        assert(!withPhoto.postsList.some(p => p._id === photo));

        // Chỉ giữ bài phổ biến chưa thích khi chọn đủ 60 ứng viên.
        for (let i = 0; i < 65; i++) await post('Recent travel ' + i, 1);
        const full = await get();
        if (model.candidate_limit === 60) {
            assert.equal(full.pagination.total, 60);
            const pages = [full];
            for (let i = 2; i <= 6; i++) pages.push(await get(i, full.pagination.feedId));
            const ids = pages.flatMap(page => page.postsList.map(p => p._id));
            assert.equal(new Set(ids).size, 60);
            assert(ids.includes(warm));
            assert(!ids.some(id => [own, photo, ...history].includes(id)));
        }
        await stop(ranker);
        const offline = await get();
        assert.equal(offline.algorithm, 'newest-public');
        assert.equal(offline.fallback, true);
        assert(offline.postsList.every(p => p.visibility === 'public'));
        assert(!offline.postsList.some(p => p._id === photo));
        const publicIds = [...offline.postsList.map(p => p._id)];
        for (let i = 2; i <= offline.pagination.totalPages; i++) {
            publicIds.push(...(await get(i, offline.pagination.feedId)).postsList.map(p => p._id));
        }
        assert.equal(new Set(publicIds).size, offline.pagination.total);
        assert(!publicIds.some(id => [own, photo, restricted, ...history].includes(id)));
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
