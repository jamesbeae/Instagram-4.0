// Isolated, disposable database; never resets the running application's data.
require('dotenv').config();
const { test } = require('node:test'), assert = require('node:assert/strict'), { randomUUID } = require('node:crypto'), { spawn, spawnSync } = require('node:child_process');
const { Client } = require('pg');
test('PostgreSQL APIs and authenticated Socket.IO', { timeout: 240000 }, async (t) => {
    const source = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
    const admin = new Client({ connectionString: source.href });
    await admin.connect();
    const db = 'instagram_test_' + randomUUID().replaceAll('-', '');
    let server, socket1, socket2, mailServer;
    const mailbox = [];
    mailServer = require("node:http").createServer(async (req, res) => { let body = ""; for await (const chunk of req)
        body += chunk; mailbox.push(JSON.parse(body)); res.setHeader("Content-Type", "application/json"); res.end("{}"); });
    await new Promise(resolve => mailServer.listen(18001, "127.0.0.1", resolve));
    await admin.query('CREATE DATABASE "' + db + '"');
    source.pathname = '/' + db;
    const env = { ...process.env, DATABASE_URL: source.href, PORT: '18000', NODE_ENV: 'test', DB_LOGGING: 'false', ADMIN_SETUP_TOKEN: 'integration-setup-code-0123456789', RESEND_API_KEY: 'test-key', MAIL_FROM: 'test@example.com', TEST_MAIL_ENDPOINT: 'http://127.0.0.1:18001', CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '' };
    const api = 'http://127.0.0.1:18000/v1/api';
    try {
        const migrate = spawnSync(process.execPath, ['node_modules/sequelize-cli/lib/sequelize', 'db:migrate'], { env, encoding: 'utf8' });
        assert.equal(migrate.status, 0, migrate.stderr);
        const seed = spawnSync(process.execPath, ['node_modules/sequelize-cli/lib/sequelize', 'db:seed:all'], { env, encoding: 'utf8' });
        assert.equal(seed.status, 0, seed.stderr);
        server = spawn(process.execPath, ['src/app.js'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
        let errors = '';
        server.stderr.on('data', d => { errors += d; });
        let ready = false;
        for (let i = 0; i < 600; i++) {
            try {
                if ((await fetch('http://127.0.0.1:18000/health')).ok) {
                    ready = true;
                    break;
                }
            }
            catch { }
            await new Promise(r => setTimeout(r, 200));
            if (server.exitCode !== null) throw new Error('Test server exited: ' + errors);
        }
        assert(ready, "Test server did not become ready: " + errors);
        const request = async (method, url, body, token) => { const r = await fetch(api + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, data: await r.json(), headers: r.headers }; };
        assert.equal((await request('POST', '/auth/register', { email: 'newuser@example.com', fullName: 'New User', username: 'new_user', password: 'NewUser123', confirmPassword: 'Different123' })).status, 400);
        const registered = await request('POST', '/auth/register', { email: 'newuser@example.com', fullName: 'New User', username: 'new_user', password: 'NewUser123', confirmPassword: 'NewUser123' });
        assert.equal(registered.status, 201);
        assert.equal(registered.data.data.role.name, 'user');
        assert.equal((await request('POST', '/auth/register', { email: 'newuser@example.com', fullName: 'New User', username: 'another_user', password: 'NewUser123', confirmPassword: 'NewUser123' })).status, 409);
        // 3.5.3: email and username are unique without regard to case.
        assert.equal((await request('POST', '/auth/register', { email: 'NewUser@Example.com', fullName: 'New User', username: 'third_user', password: 'NewUser123', confirmPassword: 'NewUser123' })).status, 409);
        assert.equal((await request('POST', '/auth/register', { email: 'other@example.com', fullName: 'New User', username: 'New_User', password: 'NewUser123', confirmPassword: 'NewUser123' })).status, 409);
        assert.equal((await request('POST', '/auth/login', { email: 'NEWUSER@example.com', password: 'NewUser123' })).status, 200);
        {
            const caseClient = new Client({ connectionString: source.href });
            await caseClient.connect();
            try {
                await assert.rejects(caseClient.query("INSERT INTO users(username,email,full_name,created_at,updated_at) VALUES('NEW_USER','x@example.com','X',now(),now())"), /uq_users_username/);
                // 3.5.3: the database refuses a self-follow even if the service check is bypassed.
                await assert.rejects(caseClient.query('INSERT INTO follows(follower_id,followed_user_id,followed_at,updated_at) VALUES($1,$1,now(),now())', [registered.data.data._id]), /follows_no_self_follow/);
            } finally { await caseClient.end(); }
        }
        assert.equal((await request('POST', '/auth/login', { username: 'owner', password: '12345678' })).status, 400);
        assert.equal((await request('POST', '/auth/login', { email: 'not-an-email', password: '12345678' })).status, 400);
        const owner = (await request('POST', '/auth/login', { email: 'owner@example.com', password: '12345678' })).data;
        const viewer = (await request('POST', '/auth/login', { email: 'viewer@example.com', password: '12345678' })).data;
        assert(owner.accessToken);
        assert(viewer.accessToken);
        // v is replaced when the viewer signs in again after an administrator changes their role.
        const o = owner.accessToken, ownerId = owner.userInfo._id, viewerId = viewer.userInfo._id;
        let v = viewer.accessToken;
        // a: an administrator's session, set once the first administrators exist; adminId is its account.
        let a, adminId;
        assert.equal((await request('GET', '/user/get-suggested-users', null, v)).data.users.some(user => user._id === viewerId), false);
        assert.equal((await request('GET', '/user/get-suggested-users', null, v)).status, 200);
        assert.equal((await request('GET', '/post/recommended', null, v)).status, 200);
        assert.equal((await request('GET', '/post/recommended')).status, 401);
        const create = await request('POST', '/post/create-post', { caption: 'Post for integration verification', photoVideoList: [{ url: 'https://example.com/a.jpg', type: 'PHOTO' }, { url: 'https://example.com/b.webm', type: 'VIDEO' }] }, o);
        assert.equal(create.status, 201);
        const post = create.data.post;
        assert.equal(post.photoVideo.length, 2);
        assert.equal(post.userId._id, ownerId);

        await t.test('Following feed requires auth and preserves ACL and pagination', async () => {
            assert.equal((await request('GET', '/post/following')).status, 401);
            assert.equal((await request('GET', '/post/following?page=0', null, v)).status, 400);
            const register = await request('POST', '/auth/register', { email: 'following_author@example.com', fullName: 'Following Author', username: 'following_author', password: 'Following123', confirmPassword: 'Following123' });
            assert.equal(register.status, 201);
            const authorSession = (await request('POST', '/auth/login', { email: 'following_author@example.com', password: 'Following123' })).data;
            const readerSession = (await request('POST', '/auth/login', { email: 'newuser@example.com', password: 'NewUser123' })).data;
            const reader = readerSession.accessToken, authorToken = authorSession.accessToken;
            assert.deepEqual((await request('GET', '/post/following', null, reader)).data.postsList, []);
            const published = [];
            for (const content of ['Following first', 'Following second']) {
                const created = await request('POST', '/post/create-post', { content, mediaUrl: 'https://example.test/photo.png', visibility: 'public' }, authorToken);
                assert.equal(created.status, 201); published.push(created.data.post._id);
            }
            const group = (await request('POST', '/groups', { name: 'Private following test' }, authorToken)).data.group;
            const privatePost = await request('POST', '/post/create-post', { content: 'Must stay private', mediaUrl: 'https://example.test/photo.png', visibility: 'group', groupId: group.id }, authorToken);
            assert.equal(privatePost.status, 201);
            assert.equal((await request('POST', '/user/create-follow', { userId: authorSession.userInfo._id }, reader)).status, 200);
            const seen = [];
            for (const page of [1, 2]) {
                const feed = await request('GET', '/post/following?limit=1&page=' + page, null, reader);
                assert.equal(feed.status, 200); assert.equal(feed.data.pagination.total, 2);
                assert.equal(feed.data.postsList.length, 1);
                assert.equal(feed.data.postsList[0].userId._id, authorSession.userInfo._id);
                seen.push(feed.data.postsList[0]._id);
            }
            assert.deepEqual([...new Set(seen)].sort(), [...published].sort());
            const dbClient = new Client({ connectionString: source.href }); await dbClient.connect();
            try {
                await dbClient.query("UPDATE users SET status='locked' WHERE user_id=$1", [authorSession.userInfo._id]);
                assert.deepEqual((await request('GET', '/post/following', null, reader)).data.postsList, []);
            } finally { await dbClient.query("UPDATE users SET status='active' WHERE user_id=$1", [authorSession.userInfo._id]); await dbClient.end(); }
            assert.equal((await request('POST', '/user/delete-follow', { userId: authorSession.userInfo._id }, reader)).status, 200);
            assert.deepEqual((await request('GET', '/post/following', null, reader)).data.postsList, []);
        });
        assert.equal((await request('DELETE', '/post/' + post._id, null, v)).status, 403);
        assert.equal((await request('PATCH', '/post/' + post._id, { content: 'Forbidden edit' }, v)).status, 403);
        assert.equal((await request('PATCH', '/post/' + post._id, { content: 'Updated caption' }, o)).status, 200);
        assert.equal((await request('POST', '/like/create-like-post', { postId: post._id }, v)).status, 201);
        assert.equal((await request('POST', '/like/create-like-post', { postId: post._id }, v)).status, 200);
        assert.equal((await request('GET', '/post/' + post._id, null, v)).data.post.likes.length, 1);
        assert.equal((await request('POST', '/comment/create-comment', { postId: post._id, content: '   ' }, v)).status, 400);
        const comment = await request('POST', '/comment/create-comment', { postId: post._id, content: 'A comment' }, v);
        assert.equal(comment.status, 201);
        assert.equal(comment.data.comment.userId._id, viewerId);
        assert.equal((await request('PATCH', '/comment/' + comment.data.comment._id, { content: 'Edited by the comment author' }, v)).status, 200);
        assert.equal((await request('PATCH', '/comment/' + comment.data.comment._id, { content: 'Edited by the post author' }, o)).status, 403);
        assert.equal((await request('PATCH', '/comment/' + comment.data.comment._id, { content: '   ' }, v)).status, 400);
        assert.equal((await request('GET', '/comment/get-comments?postId=' + post._id)).data.comments.length, 1);
        {
            // UC-08: a post may be text only; Stories and Reels still need media, and every post needs text or media.
            const textPost = await request('POST', '/post/create-post', { content: 'Just words, no photo' }, o);
            assert.equal(textPost.status, 201);
            assert.deepEqual(textPost.data.post.photoVideo, []);
            assert.equal((await request('GET', '/post/' + textPost.data.post._id, null, v)).data.post.caption, 'Just words, no photo');
            assert.equal((await request('POST', '/post/create-post', { kind: 'STORY', content: 'Story without media' }, o)).status, 400);
            assert.equal((await request('POST', '/post/create-post', { content: '   ' }, o)).status, 400);
            assert.equal((await request('DELETE', '/post/' + textPost.data.post._id, null, o)).status, 200);
        }
        {
            // 3.5.3: a retried create with the same request_id returns the stored row instead of a copy.
            const requestId = randomUUID();
            const retryPost = { content: 'Retried submission', mediaUrl: 'https://example.com/retry.jpg', requestId };
            const firstPost = await request('POST', '/post/create-post', retryPost, o);
            const secondPost = await request('POST', '/post/create-post', retryPost, o);
            assert.equal(firstPost.status, 201);
            assert.equal(secondPost.status, 200);
            assert.equal(secondPost.data.post._id, firstPost.data.post._id);
            const retryComment = { postId: firstPost.data.post._id, content: 'Retried comment', requestId: randomUUID() };
            const firstComment = await request('POST', '/comment/create-comment', retryComment, v);
            const secondComment = await request('POST', '/comment/create-comment', retryComment, v);
            assert.deepEqual([firstComment.status, secondComment.status], [201, 200]);
            assert.equal(secondComment.data.comment._id, firstComment.data.comment._id);
            const share = { type: 'SHARE', requestId: randomUUID() };
            assert.equal((await request('POST', '/post/' + firstPost.data.post._id + '/interaction', share, v)).status, 201);
            assert.equal((await request('POST', '/post/' + firstPost.data.post._id + '/interaction', share, v)).status, 200);
            // Concurrent retries of the same request: one is stored, the others return it, none fails with 500.
            const concurrentComment = { postId: firstPost.data.post._id, content: 'Concurrent retry', requestId: randomUUID() };
            const comments = await Promise.all(Array.from({ length: 5 }, () => request('POST', '/comment/create-comment', concurrentComment, v)));
            assert.deepEqual(comments.map(r => r.status).sort(), [200, 200, 200, 200, 201]);
            assert.equal(new Set(comments.map(r => r.data.comment._id)).size, 1);
            const concurrentShare = { type: 'SHARE', requestId: randomUUID() };
            const shares = await Promise.all(Array.from({ length: 5 }, () => request('POST', '/post/' + firstPost.data.post._id + '/interaction', concurrentShare, v)));
            assert.deepEqual(shares.map(r => r.status).sort(), [200, 200, 200, 200, 201]);
            const retryReport = { postId: firstPost.data.post._id, reason: 'SPAM', description: '  Retried report details  ', requestId: randomUUID() };
            const firstReport = await request('POST', '/reports', retryReport, v);
            const secondReport = await request('POST', '/reports', retryReport, v);
            assert.deepEqual([firstReport.status, secondReport.status], [201, 200]);
            assert.equal(secondReport.data.report.id, firstReport.data.report.id);
            // 3.6.18: the reason comes from the list, the description is optional and stored separately.
            assert.deepEqual([firstReport.data.report.reason, firstReport.data.report.description], ['SPAM', 'Retried report details']);
            for (const invalid of [{ reason: 'Free text reason' }, { reason: '' }, {}, { reason: 'KHAC', description: 'x'.repeat(2001) }])
                assert.equal((await request('POST', '/reports', { postId: firstPost.data.post._id, ...invalid }, v)).status, 400);
            assert.equal((await request('POST', '/post/create-post', { ...retryPost, requestId: 'not-a-uuid' }, o)).status, 400);
            assert.equal((await request('DELETE', '/post/' + firstPost.data.post._id, null, o)).status, 200);
            // 3.5.2.8: deletion is soft. The post disappears for everyone but its row and history stay.
            const deletedId = firstPost.data.post._id;
            assert.equal((await request('GET', '/post/' + deletedId, null, o)).status, 404);
            assert.equal((await request('DELETE', '/post/' + deletedId, null, o)).status, 404);
            assert.equal((await request('GET', '/comment/get-comments?postId=' + deletedId, null, v)).status, 404);
            const historyClient = new Client({ connectionString: source.href });
            await historyClient.connect();
            try {
                const row = async sql => (await historyClient.query(sql, [deletedId])).rows[0];
                assert.equal((await row('SELECT status FROM content WHERE content_id=$1')).status, 'deleted');
                // The retried comment and the concurrent-retry comment, each stored once.
                assert.equal((await row('SELECT count(*)::int AS n FROM comments WHERE content_id=$1')).n, 2);
                assert.equal((await row('SELECT count(*)::int AS n FROM violation_reports WHERE content_id=$1')).n, 1);
                assert((await row('SELECT count(*)::int AS n FROM behavior_events WHERE content_id=$1')).n >= 2);
            } finally { await historyClient.end(); }
        }
        assert.equal((await request('POST', '/post/' + post._id + '/save', null, v)).status, 200);
        assert.equal((await request('POST', '/post/' + post._id + '/save', null, v)).status, 200);
        assert.equal((await request('GET', '/post/' + post._id, null, v)).data.post.isSaved, true);
        assert.equal((await request('GET', '/user/get-profile?_id=' + viewerId, null, v)).data.profile.saved.length, 1);
        assert.equal((await request('GET', '/user/get-profile?_id=' + viewerId, null, o)).data.profile.saved.length, 0);
        assert.equal((await request('POST', '/user/create-follow', { userId: ownerId }, v)).status, 200);
        assert.equal((await request('POST', '/user/create-follow', { userId: ownerId }, v)).status, 200);
        assert.equal((await request('GET', '/user/get-suggested-users', null, v)).data.users.some(u => u._id === ownerId), false);
        // Like, comment and follow on `post`, plus the two comments on the soft-deleted retry post (notifications are kept).
        assert.equal((await request('GET', '/notification/get-all', null, o)).data.notifications.length, 5);
        assert.equal((await request('GET', '/message?sender_id=' + viewerId + '&receiver_id=' + ownerId, null, o)).status, 403);
        assert.equal((await request('GET', '/user/get-profile?_id=invalid', null, o)).status, 400);
        assert.equal((await request('POST', '/post/' + post._id + '/interaction', { type: 'VIEW' }, v)).status, 201);
        await request('POST', '/post/' + post._id + '/interaction', { type: 'VIEW' }, v);
        assert.equal((await request('GET', '/user/activity', null, v)).data.activity.filter(x => x.type === 'VIEW').length, 1);
        assert.equal((await request('PATCH', '/user/me', { fullName: 'Changed viewer', bio: 'Integration test' }, v)).status, 200);
        await t.test('merged post editing preserves ownership and updates displayed media', async () => {
            const body = { mediaUrl: 'https://example.com/replacement.jpg' };
            assert.equal((await request('PATCH', '/post/' + post._id, body, v)).status, 403);
            assert.equal((await request('PATCH', '/post/' + post._id, {}, o)).status, 400);
            const edit = await request('PATCH', '/post/' + post._id, body, o);
            assert.equal(edit.status, 200);
            assert.equal(edit.data.post.photoVideo[0].url, body.mediaUrl);
            assert.equal(edit.data.post.caption, 'Updated caption');
            // Restore the video used by the Reels scenario below.
            assert.equal((await request('PATCH', '/post/' + post._id, { mediaUrl: 'https://example.com/b.webm' }, o)).status, 200);
            // 3.5.2.11 / 3.5.3: attachments are rows with a unique display order, and a post keeps text or media.
            const mediaClient = new Client({ connectionString: source.href });
            await mediaClient.connect();
            try {
                const { rows } = await mediaClient.query('SELECT url, media_type, sort_order FROM media_attachments WHERE content_id=$1 ORDER BY sort_order', [post._id]);
                assert.deepEqual(rows, [{ url: 'https://example.com/b.webm', media_type: 'VIDEO', sort_order: 0 }]);
                await assert.rejects(mediaClient.query("INSERT INTO media_attachments(content_id,url,media_type,sort_order) VALUES($1,'https://example.com/x.png','PHOTO',0)", [post._id]), /duplicate key/);
                const bare = randomUUID();
                await assert.rejects(mediaClient.query("INSERT INTO content(content_id,author_id,text,published_at,updated_at) VALUES($1,$2,'   ',now(),now())", [bare, ownerId]), /needs text or at least one photo or video/);
                const textOnly = randomUUID();
                await mediaClient.query("INSERT INTO content(content_id,author_id,text,published_at,updated_at) VALUES($1,$2,'Text keeps the post valid',now(),now())", [textOnly, ownerId]);
                await mediaClient.query('DELETE FROM content WHERE content_id=$1', [textOnly]);
                await mediaClient.query("UPDATE content SET text='' WHERE content_id=$1", [post._id]);
                await assert.rejects(mediaClient.query('DELETE FROM media_attachments WHERE content_id=$1', [post._id]), /needs text or at least one photo or video/);
                await mediaClient.query("UPDATE content SET text='Updated caption' WHERE content_id=$1", [post._id]);
            } finally { await mediaClient.end(); }
        });
        await t.test('merged avatar upload validates, persists and serves a public profile image', async () => {
            const avatarData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6zQAAAABJRU5ErkJggg==';
            assert.equal((await request('PATCH', '/user/profile', { avatarData })).status, 401);
            assert.equal((await request('PATCH', '/user/profile', { avatarData: 'data:image/png;base64,YWJj' }, v)).status, 400);
            const update = await request('PATCH', '/user/profile', { avatarData, fullName: 'Updated viewer' }, v);
            assert.equal(update.status, 200);
            const avatar = new URL(update.data.userInfo.avatar);
            assert.match(avatar.pathname, /^\/avatars\/[0-9a-f-]+\.png$/);
            try {
                const image = await fetch('http://127.0.0.1:18000' + avatar.pathname);
                assert.equal(image.status, 200);
                assert.match(image.headers.get('content-type'), /image\/png/);
                await image.arrayBuffer();
                const profile = await request('GET', '/user/get-profile?_id=' + viewerId, null, o);
                assert.equal(profile.data.profile.avatar, avatar.href);
                assert.equal(profile.data.profile.fullName, 'Updated viewer');
                assert.equal((await request('PATCH', '/user/profile', { avatarData: null }, v)).data.userInfo.avatar, null);
            } finally {
                await require('node:fs/promises').unlink(require('node:path').join(__dirname, '../uploads/avatars', require('node:path').basename(avatar.pathname)));
            }
        });
        const { io } = require('../../frontend/node_modules/socket.io-client');
        const connect = token => new Promise((resolve, reject) => { const socket = io('http://127.0.0.1:18000', { auth: { token }, reconnection: false, timeout: 3000 }); socket.once('connect', () => resolve(socket)); socket.once('connect_error', e => { socket.close(); reject(e); }); });
        await assert.rejects(connect('invalid'));
        socket1 = await connect(v);
        socket2 = await connect(o);
        const emit = payload => new Promise((resolve, reject) => socket1.timeout(5000).emit('sendMessage', payload, (err, r) => err ? reject(err) : resolve(r)));
        assert.equal((await emit({ senderId: ownerId, receiverId: ownerId, contents: 'Forged sender' })).status, 403);
        assert.equal((await request('GET', '/message/inbox')).status, 401);
        assert.deepEqual((await request('GET', '/message/inbox', null, v)).data, { contacts: [], unread: [], unreadCount: 0 });
        assert.equal((await request('POST', '/user/delete-follow', { userId: ownerId }, v)).status, 200);
        const recipientUrl = '/message/recipient?receiver_id=';
        assert.equal((await request('GET', recipientUrl + ownerId)).status, 401);
        const recipient = await request('GET', recipientUrl + ownerId, null, v);
        assert.equal(recipient.status, 404);
        assert.equal((await emit({ receiverId: ownerId, contents: 'Message before mutual follow' })).status, 404);
        assert.equal((await request('GET', recipientUrl + viewerId, null, v)).status, 404);
        assert.equal((await emit({ receiverId: viewerId, contents: 'Self-message' })).status, 400);
        assert.equal((await emit({ receiverId: randomUUID(), contents: 'Unknown recipient' })).status, 404);
        const inboxChange = socket => require('node:events').once(socket, 'messageInboxChanged', { signal: AbortSignal.timeout(5000) });
        const [, , followed] = await Promise.all([
            inboxChange(socket1), inboxChange(socket2),
            request('POST', '/user/create-follow', { userId: ownerId }, v),
        ]);
        assert.equal(followed.status, 200);
        assert.equal((await request('POST', '/user/create-follow', { userId: viewerId }, o)).status, 200);
        // Mutual followers are listed in the inbox before any message is sent, ready to be messaged.
        const mutualInbox = (await request('GET', '/message/inbox', null, v)).data;
        assert.deepEqual(mutualInbox.contacts.map(c => [c._id, c.canMessage, c.lastMessage]), [[ownerId, true, null]]);
        assert.equal(mutualInbox.unreadCount, 0);
        const [, , unfollowed] = await Promise.all([
            inboxChange(socket1), inboxChange(socket2),
            request('POST', '/user/delete-follow', { userId: ownerId }, v),
        ]);
        assert.equal(unfollowed.status, 200);
        assert.deepEqual((await request('GET', '/message/inbox', null, v)).data.contacts, []);
        assert.equal((await request('POST', '/user/create-follow', { userId: ownerId }, v)).status, 200);
        const typingEvent = () => new Promise((resolve, reject) => {
            const listener = event => { clearTimeout(timer); resolve(event); };
            const timer = setTimeout(() => {
                socket2.off('messageTyping', listener);
                reject(new Error('Typing status not delivered'));
            }, 3000);
            socket2.once('messageTyping', listener);
        });
        const noTypingEvent = () => new Promise(resolve => {
            const listener = event => { clearTimeout(timer); resolve(event); };
            const timer = setTimeout(() => { socket2.off('messageTyping', listener); resolve(null); }, 300);
            socket2.once('messageTyping', listener);
        });
        assert.equal((await request('POST', '/user/create-follow', { userId: ownerId }, v)).status, 200);
        assert.equal((await request('POST', '/user/create-follow', { userId: viewerId }, o)).status, 200);
        for (const typing of [true, false]) {
            const changed = typingEvent();
            socket1.emit('messageTyping', { receiverId: ownerId, typing });
            assert.deepEqual(await changed, { senderId: viewerId, typing });
        }
        await t.test('typing rejects revoked and disabled socket sessions', async () => {
            const dbClient = new Client({ connectionString: source.href });
            await dbClient.connect();
            const { rows: [original] } = await dbClient.query("SELECT token_version, status <> 'active' AS disabled FROM users WHERE user_id=$1", [viewerId]);
            try {
                for (const [version, disabled] of [
                    [original.token_version + 1, false],
                    [original.token_version, true],
                ]) {
                    await dbClient.query("UPDATE users SET token_version=$1, status=CASE WHEN $2::boolean THEN 'locked' ELSE 'active' END WHERE user_id=$3", [version, disabled, viewerId]);
                    const received = [];
                    const listener = event => received.push(event);
                    socket2.on('messageTyping', listener);
                    try {
                        socket1.emit('messageTyping', { receiverId: ownerId, typing: true });
                        assert.equal((await emit({ receiverId: ownerId, contents: 'Revoked sender' })).status, 401);
                        await new Promise(resolve => setTimeout(resolve, 500));
                        assert.deepEqual(received, [], 'An invalidated session must not relay typing');
                    } finally {
                        socket2.off('messageTyping', listener);
                    }
                }
            } finally {
                await dbClient.query("UPDATE users SET token_version=$1, status=CASE WHEN $2::boolean THEN 'locked' ELSE 'active' END WHERE user_id=$3", [original.token_version, original.disabled, viewerId]);
                await dbClient.end();
            }
        });

        const receive = new Promise(resolve => socket2.once('receiveMessage', resolve));
        const firstPayload = { receiverId: ownerId, contents: 'Realtime message', messageId: randomUUID() };
        const sent = await emit(firstPayload);
        assert.equal(sent.ok, true);
        assert.equal((await receive).sender_id, viewerId);
        assert.equal((await emit(firstPayload)).message._id, sent.message._id);
        assert.equal((await emit({ ...firstPayload, contents: 'Changed message' })).status, 409);
        const history = await request('GET', '/message?receiver_id=' + viewerId, null, o);
        assert.equal(history.data.length, 1);
        assert.equal(history.data[0]._id, sent.message._id);
        assert.equal(history.data[0].receiver_id, ownerId);
        {
            // 3.5.2.3 / 3.5.3: the first message created one conversation with exactly the two members.
            const conversationClient = new Client({ connectionString: source.href });
            await conversationClient.connect();
            try {
                const { rows: [stored] } = await conversationClient.query('SELECT conversation_id FROM messages WHERE message_id=$1', [sent.message._id]);
                assert.equal(sent.message.conversationId, stored.conversation_id);
                const { rows: members } = await conversationClient.query('SELECT user_id FROM conversation_members WHERE conversation_id=$1 ORDER BY user_id', [stored.conversation_id]);
                assert.deepEqual(members.map(m => m.user_id), [ownerId, viewerId].sort());
                const inTransaction = async statements => {
                    await conversationClient.query('BEGIN');
                    try {
                        for (const [sql, params] of statements) await conversationClient.query(sql, params);
                        await conversationClient.query('COMMIT');
                    } catch (error) { await conversationClient.query('ROLLBACK'); throw error; }
                };
                const lonely = randomUUID(), duplicate = randomUUID();
                // A conversation is never stored without its first message.
                await assert.rejects(inTransaction([
                    ['INSERT INTO conversations(conversation_id) VALUES($1)', [lonely]],
                    ['INSERT INTO conversation_members(conversation_id,user_id) VALUES($1,$2),($1,$3)', [lonely, ownerId, viewerId]],
                ]), /stored with its first message/);
                // A pair of accounts has at most one conversation.
                await assert.rejects(inTransaction([
                    ['INSERT INTO conversations(conversation_id) VALUES($1)', [duplicate]],
                    ['INSERT INTO conversation_members(conversation_id,user_id) VALUES($1,$2),($1,$3)', [duplicate, ownerId, viewerId]],
                    ["INSERT INTO messages(conversation_id,sender_id,text,sent_at,updated_at) VALUES($1,$2,'dup',now(),now())", [duplicate, ownerId]],
                ]), /already have a conversation/);
                // A third member is rejected, and a non-member cannot be a sender.
                const outsider = (await request('POST', '/auth/register', { email: 'outsider@example.com', fullName: 'Outside User', username: 'outsider_user', password: 'Outsider123', confirmPassword: 'Outsider123' })).data.data._id;
                await assert.rejects(inTransaction([['INSERT INTO conversation_members(conversation_id,user_id) VALUES($1,$2)', [stored.conversation_id, outsider]]]), /exactly two members/);
                await assert.rejects(inTransaction([["INSERT INTO messages(conversation_id,sender_id,text,sent_at,updated_at) VALUES($1,$2,'x',now(),now())", [stored.conversation_id, outsider]]]), /messages_sender_is_member/);
                // Removing or moving a member, or deleting every message, may not leave an invalid conversation.
                await assert.rejects(inTransaction([['DELETE FROM conversation_members WHERE conversation_id=$1 AND user_id=$2', [stored.conversation_id, ownerId]]]), /exactly two members/);
                await assert.rejects(inTransaction([['UPDATE conversation_members SET user_id=$3 WHERE conversation_id=$1 AND user_id=$2', [stored.conversation_id, ownerId, outsider]]]), /Conversation members cannot be changed/);
                await assert.rejects(inTransaction([['DELETE FROM messages WHERE conversation_id=$1', [stored.conversation_id]]]), /stored with its first message/);
                assert.equal((await conversationClient.query('SELECT count(*)::int AS n FROM conversation_members WHERE conversation_id=$1', [stored.conversation_id])).rows[0].n, 2);
                // Deleting the whole conversation removes its members and messages together.
                const disposable = randomUUID();
                await inTransaction([
                    ['INSERT INTO conversations(conversation_id) VALUES($1)', [disposable]],
                    ['INSERT INTO conversation_members(conversation_id,user_id) VALUES($1,$2),($1,$3)', [disposable, ownerId, outsider]],
                    ["INSERT INTO messages(conversation_id,sender_id,text,sent_at,updated_at) VALUES($1,$2,'temp',now(),now())", [disposable, ownerId]],
                ]);
                await inTransaction([['DELETE FROM conversations WHERE conversation_id=$1', [disposable]]]);
                assert.equal((await conversationClient.query('SELECT count(*)::int AS n FROM conversation_members WHERE conversation_id=$1', [disposable])).rows[0].n, 0);
            } finally { await conversationClient.end(); }
        }
        assert.equal((await request('POST', '/user/create-follow', { userId: ownerId }, v)).status, 200);
        assert.equal((await request('POST', '/user/create-follow', { userId: viewerId }, o)).status, 200);
        const latest = await emit({ receiverId: ownerId, contents: 'Second message' });
        assert.equal(latest.ok, true);
        {
            // UC-18 step 4: the recipient is notified; one unread notice per conversation shows the latest message.
            const messageNotices = (await request('GET', '/notification/get-all', null, o)).data.notifications.filter(n => n.type === 'MESSAGE');
            assert.equal(messageNotices.length, 1);
            assert.equal(messageNotices[0].conversationId, latest.message.conversationId);
            assert.equal(messageNotices[0].sender._id, viewerId);
            assert.match(messageNotices[0].content, /Second message/);
            assert.equal((await request('GET', '/notification/get-all', null, v)).data.notifications.some(n => n.type === 'MESSAGE'), false);
        }
        const historyUrl = '/message?receiver_id=' + viewerId;
        const recent = await request('GET', historyUrl + '&limit=1', null, o);
        assert.deepEqual(recent.data.map(message => message._id), [latest.message._id]);
        const older = await request('GET', historyUrl + '&limit=1&before=' + latest.message._id, null, o);
        assert.deepEqual(older.data.map(message => message._id), [sent.message._id]);
        assert.deepEqual((await request('GET', '/message/inbox', null, o)).data.unread, [viewerId]);
        assert.equal((await request('POST', '/message/read', { messageId: sent.message._id }, v)).status, 404);
        {
            // Read the message notice, receive a newer message, then mark the older notice unread again:
            // the request succeeds and the conversation keeps exactly one unread notice.
            const unreadFor = async conversationId => (await request('GET', '/notification/get-all', null, o)).data.notifications
                .filter(n => n.type === 'MESSAGE' && n.conversationId === conversationId && !n.read);
            const [older] = await unreadFor(latest.message.conversationId);
            assert.equal((await request('PATCH', '/notification/' + older._id + '/read', { read: true }, o)).status, 200);
            assert.equal((await emit({ receiverId: ownerId, contents: 'Third message' })).ok, true);
            const [newer] = await unreadFor(older.conversationId);
            assert.match(newer.content, /Third message/);
            assert.equal((await request('PATCH', '/notification/' + older._id + '/read', { read: false }, o)).status, 200);
            assert.deepEqual((await unreadFor(older.conversationId)).map(n => n._id), [older._id]);
            assert.equal((await request('PATCH', '/notification/' + newer._id + '/read', { read: false }, o)).status, 200);
            assert.deepEqual((await unreadFor(older.conversationId)).map(n => n._id), [newer._id]);
            await t.test('concurrent unread changes and message delivery share one unread notification slot', async () => {
                for (let round = 0; round < 12; round++) {
                    assert.equal((await request('PATCH', '/notification/read-all', {}, o)).status, 200);
                    const changes = await Promise.all([older, newer].map(notice =>
                        request('PATCH', '/notification/' + notice._id + '/read', { read: false }, o)));
                    assert.deepEqual(changes.map(result => result.status), [200, 200]);
                    const unread = await unreadFor(older.conversationId);
                    assert.equal(unread.length, 1);
                    assert([older._id, newer._id].includes(unread[0]._id));
                }
                for (let round = 0; round < 5; round++) {
                    await request('PATCH', '/notification/read-all', {}, o);
                    const target = (await request('GET', '/notification/get-all', null, o)).data.notifications
                        .find(notice => notice.type === 'MESSAGE' && notice.conversationId === older.conversationId);
                    const [change, delivery] = await Promise.all([
                        request('PATCH', '/notification/' + target._id + '/read', { read: false }, o),
                        emit({ receiverId: ownerId, contents: `Concurrent notification ${round}` }),
                    ]);
                    assert.equal(change.status, 200);
                    assert.equal(delivery.ok, true);
                    assert.equal((await unreadFor(older.conversationId)).length, 1);
                }
                // A notification is still owned by its recipient after serialising updates.
                const [remaining] = await unreadFor(older.conversationId);
                assert.equal((await request('PATCH', '/notification/' + remaining._id + '/read', { read: false }, v)).status, 404);
            });
        }
        assert.equal((await request('POST', '/user/delete-follow', { userId: viewerId }, o)).status, 200);
        const senderInbox = (await request('GET', '/message/inbox', null, v)).data;
        const recipientInbox = (await request('GET', '/message/inbox', null, o)).data;
        // Existing conversations stay visible after an unfollow, but are marked as no longer messageable.
        assert.deepEqual(senderInbox.contacts.map(contact => [contact._id, contact.canMessage]), [[ownerId, false]]);
        assert.deepEqual(recipientInbox.contacts.map(contact => [contact._id, contact.canMessage]), [[viewerId, false]]);
        const afterUnfollow = await emit({ receiverId: ownerId, contents: 'After unfollow' });
        assert.equal(afterUnfollow.status, 404);
        assert.equal((await emit(firstPayload)).status, 404);
        const historyAfterUnfollow = await request('GET', historyUrl, null, o);
        assert.equal(historyAfterUnfollow.status, 200);
        assert(historyAfterUnfollow.data.some(message => message._id === sent.message._id));
        const typingAfterUnfollow = noTypingEvent();
        socket1.emit('messageTyping', { receiverId: ownerId, typing: true });
        assert.equal(await typingAfterUnfollow, null);
        await t.test('search validates input and returns only matching permitted content', async () => {
            assert.equal((await request('GET', '/search?q=owner')).status, 200);
            assert.equal((await request('GET', '/search?q=owner', null, 'invalid')).status, 401);
            assert.equal((await request('GET', '/search?q=', null, v)).status, 400);
            assert.equal((await request('GET', '/search?q=owner&limit=21', null, v)).status, 400);
            const users = await request('GET', '/search?q=owner&scope=users', null, v);
            assert.equal(users.status, 200);
            assert.equal(users.data.users.length, 1);
            assert.equal(users.data.users[0].email, undefined);
            assert.equal(users.data.users[0].passwordHash, undefined);
            const found = await request('GET', '/search?q=Updated&scope=posts', null, v);
            assert.equal(found.status, 200);
            assert.equal(found.data.postsList[0]._id, post._id);
            const literal = (await request('POST', '/post/create-post', { content: '100% Literal_Search', mediaUrl: 'https://example.com/literal.jpg' }, o)).data.post;
            for (const q of ['%', '_']) {
                const result = await request('GET', '/search?scope=posts&q=' + encodeURIComponent(q), null, v);
                assert.equal(result.status, 200);
                assert.equal(result.data.pagination.total, 1);
                assert.equal(result.data.postsList[0]._id, literal._id);
            }
            assert.equal((await request('GET', '/search?scope=posts&q=' + encodeURIComponent("' OR 1=1 --"), null, v)).data.pagination.total, 0);
            await request('DELETE', '/post/' + literal._id, null, o);
        });
        await t.test('cancelled interactions keep exactly one event per actual state change', async () => {
            const before = (await request('GET', '/user/activity', null, v)).data.activity;
            for (let i = 0; i < 2; i++) {
                assert.equal((await request('DELETE', '/like/delete-like-post', { postId: post._id }, v)).status, 200);
                assert.equal((await request('DELETE', '/post/' + post._id + '/save', null, v)).status, 200);
                assert.equal((await request('POST', '/user/delete-follow', { userId: ownerId }, v)).status, 200);
            }
            const activity = (await request('GET', '/user/activity', null, v)).data.activity;
            for (const type of ['UNLIKE', 'UNSAVE', 'UNFOLLOW']) assert.equal(activity.filter(e => e.type === type).length, before.filter(e => e.type === type).length + 1);
            for (const type of ['LIKE', 'SAVE', 'FOLLOW']) assert.equal(activity.filter(e => e.type === type).length, before.filter(e => e.type === type).length);
            assert.equal((await request('GET', '/post/' + post._id, null, v)).data.post.likes.length, 0);
            assert.equal((await request('GET', '/post/' + post._id, null, v)).data.post.isSaved, false);
        });
        // 3.3.5 / 3.5.4: the For you history is the LIKE events in behavior_events, including likes undone later.
        // With three liked posts the feed asks the recommendation service, which is not running here, and so
        // reports a fallback; with no history it would serve newest-public without trying the service.
        await t.test('For you history keeps posts that were liked and then unliked', async () => {
            const email = 'history_viewer@example.com';
            assert.equal((await request('POST', '/auth/register', { email, fullName: 'History Viewer', username: 'history_viewer', password: 'History123', confirmPassword: 'History123' })).status, 201);
            const reader = (await request('POST', '/auth/login', { email, password: 'History123' })).data.accessToken;
            const fresh = await request('GET', '/post/recommended', null, reader);
            assert.equal(fresh.data.algorithm, 'newest-public');
            assert.equal(fresh.data.fallback, undefined);
            for (let i = 0; i < 3; i++) {
                const item = (await request('POST', '/post/create-post', { content: 'History post ' + i, mediaUrl: 'https://example.test/photo.png' }, o)).data.post;
                assert.equal((await request('POST', '/like/create-like-post', { postId: item._id }, reader)).status, 201);
                assert.equal((await request('DELETE', '/like/delete-like-post', { postId: item._id }, reader)).status, 200);
            }
            const feed = await request('GET', '/post/recommended', null, reader);
            assert.equal(feed.status, 200);
            assert.equal(feed.data.fallback, true);
        });
        // 3.5.2.9: each event records the screen named in X-Event-Source; missing or unknown values become OTHER.
        await t.test('behaviour events record the screen they come from', async () => {
            const send = (method, source) => fetch(api + '/post/' + post._id + '/save', { method, headers: { Authorization: 'Bearer ' + v, ...(source ? { 'X-Event-Source': source } : {}) } });
            assert.equal((await send('POST', 'for_you')).status, 200);
            assert.equal((await send('DELETE', 'not-a-screen')).status, 200);
            const activity = (await request('GET', '/user/activity', null, v)).data.activity;
            assert.equal(activity.find(e => e.type === 'SAVE').source, 'FOR_YOU');
            assert.equal(activity.find(e => e.type === 'UNSAVE').source, 'OTHER');
        });
        await t.test('relation lists and all private-post endpoints enforce membership', async () => {
            const group = (await request('POST', '/groups', { name: 'Friends' }, o)).data.group;
            assert.equal((await request('POST', '/groups/' + group.id + '/members', { userId: viewerId }, v)).status, 404);
            const privatePost = (await request('POST', '/post/create-post', { content: 'Friends only', mediaUrl: 'https://example.com/private.jpg', visibility: 'group', groupId: group.id }, o)).data.post;
            assert(privatePost);
            // Only the author is told which of their groups the post goes to.
            assert.equal(privatePost.groupName, 'Friends');
            assert.equal((await request('GET', '/post/' + privatePost._id, null, o)).data.post.groupName, 'Friends');
            assert.equal(privatePost.group, undefined);
            assert.equal((await request('GET', '/post/' + privatePost._id, null, v)).status, 404);
            assert.equal((await request('GET', '/search?scope=posts&q=Friends', null, v)).data.postsList.some(p => p._id === privatePost._id), false);
            assert.equal((await request('GET', '/search?scope=posts&q=Friends')).data.postsList.some(p => p._id === privatePost._id), false);
            assert.equal((await request('GET', '/post/' + privatePost._id)).status, 404);
            assert.equal((await request('GET', '/post/feed', null, v)).data.postsList.some(p => p._id === privatePost._id), false);
            assert.equal((await request('GET', '/post/recommended', null, v)).data.postsList.some(p => p._id === privatePost._id), false);
            assert.equal((await request('GET', '/user/get-profile?_id=' + ownerId, null, v)).data.profile.posts.some(p => p._id === privatePost._id), false);
            assert.equal((await request('POST', '/like/create-like-post', { postId: privatePost._id }, v)).status, 404);
            // 3.3.8: VisibilityController shows the author the current audience and their groups, then saves a new one.
            const audienceUrl = '/post/' + privatePost._id + '/visibility';
            const options = (await request('GET', audienceUrl, null, o)).data;
            assert.deepEqual([options.visibility, options.groupId, options.options], ['group', group.id, ['public', 'group']]);
            assert(options.groups.some(item => item.id === group.id && item.name === 'Friends'));
            assert.equal((await request('GET', audienceUrl, null, v)).status, 403);
            assert.equal((await request('PATCH', audienceUrl, { visibility: 'public' }, v)).status, 403);
            assert.equal((await request('PATCH', audienceUrl, { visibility: 'group' }, o)).status, 400);
            assert.equal((await request('PATCH', audienceUrl, { visibility: 'followers' }, o)).status, 400);
            const viewersList = (await request('POST', '/groups', { name: 'Viewer list' }, v)).data.group;
            assert.equal((await request('PATCH', audienceUrl, { visibility: 'group', groupId: viewersList.id }, o)).status, 403);
            await request('DELETE', '/groups/' + viewersList.id, null, v);
            assert.deepEqual((await request('PATCH', audienceUrl, { visibility: 'public' }, o)).data, { status: 200, visibility: 'public', groupId: null });
            assert.equal((await request('GET', '/post/' + privatePost._id, null, v)).status, 200);
            assert.equal((await request('GET', '/post/' + privatePost._id, null, v)).data.post.groupName, undefined);
            assert.equal((await request('PATCH', audienceUrl, { visibility: 'group', groupId: group.id }, o)).data.groupId, group.id);
            assert.equal((await request('GET', '/post/' + privatePost._id, null, v)).status, 404);
            await request('POST', '/user/create-follow', { userId: viewerId }, o);
            await request('POST', '/groups/' + group.id + '/members', { userId: viewerId }, o);
            assert.equal((await request('GET', '/post/' + privatePost._id, null, v)).status, 200);
            assert.equal((await request('GET', '/search?scope=posts&q=Friends', null, v)).data.postsList.some(p => p._id === privatePost._id), true);
            assert.equal((await request('POST', '/comment/create-comment', { postId: privatePost._id, content: 'A private comment' }, v)).status, 201);
            assert.equal((await request('GET', '/comment/get-comments?postId=' + privatePost._id, null, v)).status, 200);
            assert.equal((await request('GET', '/comment/get-comments?postId=' + privatePost._id)).status, 404);
            assert.equal((await request('POST', '/post/' + privatePost._id + '/save', null, v)).status, 200);
            const privateImage = (await request('POST', '/post/create-post', { caption: 'Private media', visibility: 'group', groupId: group.id, photoVideoList: [{ type: 'PHOTO', url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6zQAAAABJRU5ErkJggg==' }] }, o)).data.post;
            const mediaUrl = 'http://127.0.0.1:18000' + new URL(privateImage.photoVideo[0].url).pathname;
            assert.equal((await fetch(mediaUrl)).status, 404);
            assert.equal((await fetch(mediaUrl, { headers: { Authorization: 'Bearer ' + v } })).status, 200);
            await request('DELETE', '/groups/' + group.id + '/members/' + viewerId, null, o);
            assert.equal((await request('GET', '/post/' + privatePost._id, null, v)).status, 404);
            assert.equal((await request('GET', '/search?scope=posts&q=Friends', null, v)).data.postsList.some(p => p._id === privatePost._id), false);
            assert.equal((await request('GET', '/search?scope=posts&q=Friends')).data.postsList.some(p => p._id === privatePost._id), false);
            assert.equal((await fetch(mediaUrl, { headers: { Authorization: 'Bearer ' + v } })).status, 404);
            await request('DELETE', '/post/' + privateImage._id, null, o);
            assert.equal((await request('GET', '/user/get-profile?_id=' + viewerId, null, v)).data.profile.saved.some(p => p._id === privatePost._id), false);
            assert.equal((await request('DELETE', '/groups/' + group.id, null, o)).status, 409);
            await request('DELETE', '/post/' + privatePost._id, null, o);
            assert.equal((await request('DELETE', '/groups/' + group.id, null, o)).status, 200);
        });
        await t.test('Stories expire, Reels filter video, uploads validate and clean up', async () => {
            const story = (await request('POST', '/post/create-post', { caption: 'Temporary story', kind: 'STORY', photoVideoList: [{ type: 'PHOTO', url: 'https://example.com/story.png' }] }, o)).data.post;
            assert.equal((await request('GET', '/post/stories', null, v)).data.postsList.some(p => p._id === story._id), false);
            await request('POST', '/user/create-follow', { userId: ownerId }, v);
            assert.equal((await request('GET', '/post/stories', null, v)).data.postsList.some(p => p._id === story._id), true);
            // 3.5.3: likes, saves and comments apply to posts and reels, not stories.
            assert.equal((await request('POST', '/like/create-like-post', { postId: story._id }, v)).status, 400);
            assert.equal((await request('POST', '/post/' + story._id + '/save', null, v)).status, 400);
            assert.equal((await request('POST', '/comment/create-comment', { postId: story._id, content: 'Nice story' }, v)).status, 400);
            assert.equal((await request('GET', '/post/' + story._id, null, v)).data.post.isSaved, false);
            await request('POST', '/user/delete-follow', { userId: ownerId }, v);
            assert.equal((await request('GET', '/post/stories', null, v)).data.postsList.some(p => p._id === story._id), false);
            assert.equal((await request('GET', '/post/feed', null, v)).data.postsList.some(p => p._id === story._id), false);
            const testClient = new Client({ connectionString: source.href });
            await testClient.connect();
            await testClient.query('UPDATE content SET expires_at=now()-$2::interval WHERE content_id=$1', [story._id, '1 hour']);
            await testClient.end();
            assert.equal((await request('GET', '/post/stories', null, v)).data.postsList.some(p => p._id === story._id), false);
            assert.equal((await request('GET', '/post/' + story._id, null, v)).status, 404);
            assert.equal((await request('GET', '/post/reels', null, v)).data.postsList.some(p => p._id === post._id), true);
            const removableStory = (await request('POST', '/post/create-post', { caption: 'Story to delete', kind: 'STORY', photoVideoList: [{ type: 'PHOTO', url: 'https://example.com/removable-story.png' }] }, o)).data.post;
            assert.equal((await request('DELETE', '/post/' + removableStory._id, null, v)).status, 403);
            assert.equal((await request('DELETE', '/post/' + removableStory._id, null, o)).status, 200);
            assert.equal((await request('GET', '/post/' + removableStory._id, null, o)).status, 404);
            const removableReel = (await request('POST', '/post/create-post', { caption: 'Video post to delete', photoVideoList: [{ type: 'VIDEO', url: 'https://example.com/removable-reel.webm' }] }, o)).data.post;
            assert.equal((await request('DELETE', '/post/' + removableReel._id, null, v)).status, 403);
            assert.equal((await request('DELETE', '/post/' + removableReel._id, null, o)).status, 200);
            assert.equal((await request('GET', '/post/' + removableReel._id, null, o)).status, 404);
            assert.equal((await request('POST', '/post/create-post', { caption: 'Invalid image', photoVideoList: [{ type: 'PHOTO', url: 'data:image/png;base64,bm90IGFuIGltYWdl' }] }, o)).status, 400);
            const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6zQAAAABJRU5ErkJggg==';
            const upload = await request('POST', '/post/create-post', { caption: 'Tiny test image', photoVideoList: [{ type: 'PHOTO', url: png }] }, o);
            assert.equal(upload.status, 201);
            const media = new URL(upload.data.post.photoVideo[0].url);
            const local = 'http://127.0.0.1:18000' + media.pathname;
            assert.equal((await fetch(local)).status, 200);
            await request('DELETE', '/post/' + upload.data.post._id, null, o);
            assert.equal((await fetch(local)).status, 404);
        });

        await t.test('public browsing and comment replies respect post visibility', async () => {
            const created = await request('POST', '/post/create-post', { content: 'Public reply QA', mediaUrl: 'https://example.com/replies.jpg' }, o);
            assert.equal(created.status, 201);
            const item = created.data.post;
            assert.equal((await request('GET', '/user/get-profile?_id=' + ownerId)).status, 200);
            assert.equal((await request('GET', '/post/explore')).status, 200);
            assert.equal((await request('GET', '/post/reels')).status, 200);
            assert.equal((await request('GET', '/post/stories')).status, 200);
            const root = await request('POST', '/comment/create-comment', { postId: item._id, content: 'Root comment' }, v);
            assert.equal(root.status, 201);
            const reply = await request('POST', '/comment/create-comment', { postId: item._id, parentCommentId: root.data.comment._id, content: 'Reply QA' }, o);
            assert.equal(reply.status, 201);
            assert.equal(reply.data.comment.parentCommentId, root.data.comment._id);
            // 3.5.2.6: a like references content only; comments cannot be liked.
            const likeUrl = '/comment/' + root.data.comment._id + '/like';
            assert.equal((await fetch(api + likeUrl, { method: 'POST', headers: { Authorization: 'Bearer ' + o } })).status, 404);
            const comments = await request('GET', '/comment/get-comments?postId=' + item._id);
            assert.equal(comments.status, 200);
            assert.equal(comments.data.comments.find(c => c._id === root.data.comment._id).likes, undefined);
            assert.equal((await request('POST', '/like/create-like-post', { postId: item._id }, o)).status, 201);
            const liked = (await request('GET', '/post/' + item._id)).data.post.likes;
            assert.equal(liked.length, 1);
            assert.equal(liked[0]._id, item._id + ':' + liked[0].userId);
            assert.equal((await request('DELETE', '/like/delete-like-post', { postId: item._id }, o)).status, 200);
            assert.equal((await request('POST', '/comment/create-comment', { postId: post._id, parentCommentId: root.data.comment._id, content: 'Wrong post' }, v)).status, 400);
            const group = (await request('POST', '/groups', { name: 'Reply QA private' }, o)).data.group;
            // 3.5.3: content can only be limited to one of its author's own groups, also in the database.
            const othersGroup = (await request('POST', '/groups', { name: 'Not the author list' }, v)).data.group;
            assert.equal((await request('PATCH', '/post/' + item._id, { visibility: 'group', groupId: othersGroup.id }, o)).status >= 400, true);
            const groupClient = new Client({ connectionString: source.href });
            await groupClient.connect();
            try {
                await assert.rejects(groupClient.query("UPDATE content SET visibility='group', group_id=$2 WHERE content_id=$1", [item._id, othersGroup.id]), /content_group_owner_fkey/);
            } finally { await groupClient.end(); }
            assert.equal((await request('DELETE', '/groups/' + othersGroup.id, null, v)).status, 200);
            assert.equal((await request('PATCH', '/post/' + item._id, { visibility: 'group', groupId: group.id }, o)).status, 200);
            assert.equal((await request('GET', '/post/' + item._id)).status, 404);
            assert.equal((await request('POST', '/comment/create-comment', { postId: item._id, parentCommentId: root.data.comment._id, content: 'Forbidden reply' }, v)).status, 404);
            assert.equal((await request('PATCH', '/post/' + item._id, { visibility: 'public' }, o)).status, 200);
            assert.equal((await request('DELETE', '/post/' + item._id, null, o)).status, 200);
            assert.equal((await request('DELETE', '/groups/' + group.id, null, o)).status, 200);
        });

        await t.test('bootstraps one admin from the operator CLI and keeps admin login separate', async () => {
            const password = 'Admin integration phrase 42!';
            function bootstrap(username, email, input = password) {
                return new Promise((resolve, reject) => {
                    const child = spawn(process.execPath, [
                        'scripts/bootstrap-admin.cjs', '--username', username, '--email', email, '--full-name', 'Integration Admin',
                    ], { env, stdio: ['pipe', 'pipe', 'pipe'] });
                    let output = '';
                    child.stdout.on('data', chunk => { output += chunk; });
                    child.stderr.on('data', chunk => { output += chunk; });
                    child.on('error', reject);
                    child.on('close', code => resolve({ code, output }));
                    child.stdin.end(input + '\n');
                });
            }
            // The /admin/setup page is open while no admin exists, and only with the operator's setup code.
            const setupCode = 'integration-setup-code-0123456789';
            const pageAccount = { username: 'page-admin', email: 'page-admin@example.com', fullName: 'Page Admin', password, confirmPassword: password };
            assert.deepEqual((await request('GET', '/auth/admin/setup')).data, { status: 200, open: true });
            const wrongCode = await request('POST', '/auth/admin/setup', { ...pageAccount, setupToken: 'not-the-code' });
            assert.equal(wrongCode.status, 403);
            assert.equal((await request('POST', '/auth/admin/setup', { ...pageAccount, password: 'short', confirmPassword: 'short', setupToken: setupCode })).status, 400);
            const takenEmail = await request('POST', '/auth/admin/setup', { ...pageAccount, email: 'owner@example.com', setupToken: setupCode });
            assert.equal(takenEmail.status, 409);
            assert.match(takenEmail.data.message, /already in use/);
            assert.equal((await request('POST', '/auth/admin/login', { email: pageAccount.email, password })).status, 401);
            const weakPassword = await bootstrap('insecure-admin', 'insecure-admin@example.com', 'secret');
            assert.equal(weakPassword.code, 1);
            assert.match(weakPassword.output, /at least 12 characters/);
            assert(!weakPassword.output.includes('secret'));
            const duplicateEmail = await bootstrap('duplicate-admin', 'owner@example.com');
            assert.equal(duplicateEmail.code, 1);
            assert.match(duplicateEmail.output, /already in use/);

            const candidates = ['bootstrap-one@example.com', 'bootstrap-two@example.com'];
            const attempts = await Promise.all(candidates.map((email, index) => bootstrap('bootstrap-admin-' + index, email)));
            assert.deepEqual(attempts.map(attempt => attempt.code).sort(), [0, 1]);
            assert.match(attempts.find(attempt => attempt.code === 1).output, /active admin already exists/);
            assert(attempts.every(attempt => !attempt.output.includes(password)));
            const createdEmail = candidates[attempts.findIndex(attempt => attempt.code === 0)];
            // Once an admin exists the setup page closes, even with the right code.
            assert.deepEqual((await request('GET', '/auth/admin/setup')).data, { status: 200, open: false });
            const lateSetup = await request('POST', '/auth/admin/setup', { ...pageAccount, setupToken: setupCode });
            assert.equal(lateSetup.status, 409);
            assert.match(lateSetup.data.message, /already exists/);
            const adminLogin = await request('POST', '/auth/login', { email: createdEmail, password });
            assert.equal(adminLogin.status, 403);
            assert.equal(adminLogin.data.accessToken, undefined);
            const consoleLogin = await request('POST', '/auth/admin/login', { email: createdEmail, password });
            assert.equal(consoleLogin.status, 200);
            assert.equal(consoleLogin.data.userInfo.role.name, 'admin');
            const wrongPassword = await request('POST', '/auth/admin/login', { email: createdEmail, password: 'incorrect' });
            assert.equal(wrongPassword.status, 401);
            assert.equal(wrongPassword.data.accessToken, undefined);
            const ordinaryLogin = await fetch(api + '/auth/admin/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: 'viewer@example.com', password: '12345678' }),
            });
            assert.equal(ordinaryLogin.status, 403);
            assert.equal(ordinaryLogin.headers.get('set-cookie'), null);
            assert.equal((await ordinaryLogin.json()).accessToken, undefined);
            const adminToken = consoleLogin.data.accessToken;
            assert.equal((await request('GET', '/admin/reports', null, adminToken)).status, 200);
            const log = await request('GET', '/admin/actions', null, adminToken);
            assert.equal(log.data.actions.filter(entry => entry.action === 'BOOTSTRAP_ADMIN').length, 1);
            assert.equal(log.data.actions[0].targetUserId, consoleLogin.data.userInfo._id);
        });

        await t.test('roles, analytics and moderation cannot be invoked by ordinary users', async () => {
            assert.equal((await request('GET', '/admin/reports', null, v)).status, 403);
            assert.equal((await request('GET', '/creator/analytics', null, v)).status, 403);
            // UC-27 / 3.6.14: only an administrator gives an account the creator role, with a reason.
            assert.equal((await fetch(api + '/user/become-creator', { method: 'POST', headers: { Authorization: 'Bearer ' + v } })).status, 404);
            assert.equal((await request('GET', '/creator/analytics', null, v)).status, 403);
            const adminSessions = await Promise.all(['bootstrap-one@example.com', 'bootstrap-two@example.com']
                .map(email => request('POST', '/auth/admin/login', { email, password: 'Admin integration phrase 42!' })));
            const adminSession = adminSessions.find(session => session.status === 200).data;
            const adminToken = adminSession.accessToken;
            a = adminToken;
            adminId = adminSession.userInfo._id;
            assert.equal((await request('PATCH', '/admin/users/' + viewerId, { role: 'creator', reason: 'Approved creator request' }, adminToken)).status, 200);
            // A role change ends the account's sessions; the viewer signs in again as a creator.
            assert.equal((await request('GET', '/creator/analytics', null, v)).status, 401);
            v = (await request('POST', '/auth/login', { email: 'viewer@example.com', password: '12345678' })).data.accessToken;
            socket1.disconnect();
            socket1 = await connect(v);
            assert.equal((await request('GET', '/creator/analytics', null, v)).status, 200);

            const reel = await request('POST', '/post/create-post', { kind: 'REEL', content: 'Analytics reel', photoVideoList: [{ type: 'VIDEO', url: 'https://example.test/reel.webm' }] }, v);
            const story = await request('POST', '/post/create-post', { kind: 'STORY', content: 'Analytics story', mediaUrl: 'https://example.test/story.png' }, v);
            assert.equal(reel.status, 201); assert.equal(story.status, 201);
            // 3.6.7: the profile lists stories in their own tab; a guest, who cannot follow, sees none.
            assert((await request('GET', '/user/get-profile?_id=' + viewerId, null, v)).data.profile.stories.some(item => item._id === story.data.post._id));
            assert.deepEqual((await request('GET', '/user/get-profile?_id=' + viewerId)).data.profile.stories, []);
            assert.equal((await request('POST', '/post/' + reel.data.post._id + '/interaction', { type: 'VIEW' }, o)).status, 201);
            const reelAnalytics = await request('GET', '/creator/analytics?kind=REEL', null, v);
            assert.equal(reelAnalytics.status, 200);
            assert.deepEqual(reelAnalytics.data.posts.map(item => item.id), [reel.data.post._id]);
            assert(reelAnalytics.data.dailyActivity.some(day => day.views >= 1));
            assert((await request('GET', '/creator/analytics?kind=STORY', null, v)).data.posts.some(item => item.id === story.data.post._id));
            assert.deepEqual((await request('GET', '/creator/analytics?postId=' + post._id, null, v)).data.posts, []);
            assert.equal((await request('GET', '/creator/analytics?kind=INVALID', null, v)).status, 400);
            const report = await request('POST', '/reports', { postId: post._id, reason: 'QUAY_ROI', description: 'Integration moderation report' }, v);
            assert.equal(report.status, 201);
            const reporterNotifications = await request('GET', '/notification/get-all', null, v);
            assert(reporterNotifications.data.notifications.some(notification => notification.type === 'REPORT_SUBMITTED' && notification.content.includes('awaiting review')));
            assert.equal((await request('PATCH', '/admin/reports/' + report.data.report.id, { action: 'hide-post' }, v)).status, 403);
            const testClient = new Client({ connectionString: source.href });
            await testClient.connect();
            await testClient.query("UPDATE users SET role='ADMIN' WHERE user_id=$1", [ownerId]);
            // 2.2.2 / 3.5.3: the database refuses to remove the last active administrator.
            const activeAdmins = async () => (await testClient.query("SELECT count(*)::int AS n FROM users WHERE role='ADMIN' AND status='active'")).rows[0].n;
            const adminsBefore = await activeAdmins();
            assert(adminsBefore >= 1);
            for (const change of ["UPDATE users SET role='USER' WHERE role='ADMIN'", "UPDATE users SET status='locked' WHERE role='ADMIN'"]) {
                await assert.rejects(testClient.query(change), /At least one active administrator/);
                assert.equal(await activeAdmins(), adminsBefore);
            }
            await assert.rejects(testClient.query("UPDATE users SET role='OWNER' WHERE user_id=$1", [ownerId]), /users_role_check/);
            assert.equal((await testClient.query('SELECT role FROM users WHERE user_id=$1', [ownerId])).rows[0].role, 'ADMIN');
            // Report 2.1: an administrator works in the admin area only, so the owner returns to content creation
            // (other administrators stay active) and the admin calls below use an administrator's own session.
            await testClient.query("UPDATE users SET role='CREATOR' WHERE user_id=$1", [ownerId]);
            await testClient.end();
            assert.equal((await request('GET', '/admin/reports', null, a)).status, 200);
            const disabledTarget = (await request('POST', '/auth/register', { email: 'disabled@example.com', fullName: 'Disabled User', username: 'disabled_user', password: 'Disabled123', confirmPassword: 'Disabled123' })).data.data;
            assert.equal((await request('PATCH', '/admin/users/' + disabledTarget._id, { disabled: true }, a)).status, 400);
            assert.equal((await request('PATCH', '/admin/users/' + disabledTarget._id, { reason: 'Nothing to change' }, a)).status, 400);
            assert.equal((await request('PATCH', '/admin/users/' + disabledTarget._id, { disabled: true, reason: 'Repeated spam accounts' }, a)).status, 200);
            const reportedAccount = await request('GET', '/admin/users?id=' + disabledTarget._id, null, a);
            assert.equal(reportedAccount.status, 200);
            assert.deepEqual(reportedAccount.data.users.map(user => [user._id, user.disabled]), [[disabledTarget._id, true]]);
            assert.equal((await request('GET', '/admin/users?id=' + randomUUID(), null, a)).status, 404);
            assert.equal((await request('GET', '/admin/users?id=invalid', null, a)).status, 400);
            const accountAction = (await request('GET', '/admin/actions', null, a)).data.actions.find(action => action.action === 'UPDATE_USER' && action.targetUserId === disabledTarget._id);
            assert.deepEqual(accountAction.details, { disabled: true, reason: 'Repeated spam accounts' });
            // 3.5.2.14: the log keeps the reason and the access before and after the change.
            assert.equal(accountAction.reason, 'Repeated spam accounts');
            assert.equal(JSON.parse(accountAction.previousValue).status, 'active');
            assert.equal(JSON.parse(accountAction.newValue).status, 'locked');
            assert.equal((await request('GET', '/admin/users', null, a)).data.users.find(user => user._id === disabledTarget._id).email, 'disabled@example.com');
            assert.equal((await request('POST', '/user/create-follow', { userId: disabledTarget._id }, v)).status, 404);
            assert.equal((await request('POST', '/user/delete-follow', { userId: disabledTarget._id }, v)).status, 404);
            assert.equal((await request('GET', '/user/get-profile?_id=' + disabledTarget._id, null, v)).status, 404);
            assert.equal((await request('GET', recipientUrl + disabledTarget._id, null, v)).status, 404);
            assert.equal((await emit({ receiverId: disabledTarget._id, contents: 'Unavailable recipient' })).status, 404);
            assert.equal((await request('GET', '/user/get-suggested-users', null, v)).data.users.some(user => user._id === disabledTarget._id), false);
            assert.equal((await request('PATCH', '/admin/users/' + adminId, { disabled: true, reason: 'Own access change' }, a)).status, 400);
            const changes = await Promise.all([
                request('PATCH', '/admin/users/' + disabledTarget._id, { role: 'creator', reason: 'Review creator access' }, a),
                request('PATCH', '/admin/users/' + disabledTarget._id, { disabled: false, reason: 'Restore account access' }, a),
            ]);
            assert.deepEqual(changes.map(change => change.status), [200, 200]);
            const audit = (await request('GET', '/admin/actions', null, a)).data.actions.filter(action =>
                action.targetUserId === disabledTarget._id && ['Review creator access', 'Restore account access'].includes(action.reason));
            assert.equal(audit.length, 2);
            const first = audit.find(action => action.previousValue === JSON.stringify({ role: 'user', status: 'locked' }));
            assert(first, 'The first change records the original account access');
            const second = audit.find(action => action.id !== first.id);
            assert.equal(second.previousValue, first.newValue);
            assert.deepEqual(JSON.parse(second.newValue), { role: 'creator', status: 'active' });
            const flagged = (await request('POST', '/post/create-post', { content: 'Moderation test', mediaUrl: 'https://example.com/flagged.jpg' }, v)).data.post;
            const flag = (await request('POST', '/reports', { postId: flagged._id, reason: 'NHAY_CAM' }, o)).data.report;
            assert.equal((await request('PATCH', '/admin/reports/' + flag.id, { action: 'hide-post', resolution: 'Reviewed and hid the reported post.' }, a)).status, 200);
            const reportAction = (await request('GET', '/admin/actions', null, a)).data.actions.find(action => action.action === 'RESOLVE_REPORT' && action.reportId === flag.id);
            assert.deepEqual([reportAction.contentId, reportAction.previousValue, reportAction.newValue, reportAction.reason], [flagged._id, 'active', 'restricted', 'Reviewed and hid the reported post.']);
            // 3.5.3: the audit log is append-only; only ON DELETE SET NULL of a link may change a row.
            const auditClient = new Client({ connectionString: source.href });
            await auditClient.connect();
            try {
                await assert.rejects(auditClient.query("UPDATE admin_actions SET reason='Changed later' WHERE action_id=$1", [reportAction.id]), /cannot be edited/);
                await assert.rejects(auditClient.query('UPDATE admin_actions SET content_id=$2 WHERE action_id=$1', [reportAction.id, post._id]), /cannot be edited/);
                await assert.rejects(auditClient.query('DELETE FROM admin_actions WHERE action_id=$1', [reportAction.id]), /cannot be deleted/);
                await assert.rejects(auditClient.query('UPDATE admin_actions SET content_id=NULL, report_id=NULL WHERE action_id=$1', [reportAction.id]), /cannot be edited/);
                await auditClient.query('BEGIN');
                await auditClient.query('DELETE FROM content WHERE content_id=$1', [flagged._id]);
                assert.deepEqual((await auditClient.query('SELECT content_id,report_id FROM admin_actions WHERE action_id=$1', [reportAction.id])).rows,
                    [{ content_id: null, report_id: null }]);
                await auditClient.query('ROLLBACK');
            } finally { await auditClient.end(); }
            const [reviewerNotifications, authorNotifications] = await Promise.all([
                request('GET', '/notification/get-all', null, o),
                request('GET', '/notification/get-all', null, v),
            ]);
            assert(reviewerNotifications.data.notifications.some(notification => notification.type === 'REPORT_RESOLVED' && notification.content.includes('Reviewed and hid')));
            assert(authorNotifications.data.notifications.some(notification => notification.type === 'CONTENT_MODERATED' && notification.postId === flagged._id && notification.content.includes('was hidden after review')));
            assert.equal((await request('GET', '/post/' + flagged._id, null, v)).status, 404);
            assert.equal((await request('GET', '/search?scope=posts&q=Moderation', null, v)).data.postsList.some(p => p._id === flagged._id), false);
        });

        await t.test('profile updates retain roles and admin audit endpoints enforce permissions', async () => {
            assert.equal((await request('GET', '/admin/stats', null, v)).status, 403);
            assert.equal((await request('GET', '/admin/actions', null, v)).status, 403);
            const stats = await request('GET', '/admin/stats', null, a);
            assert.equal(stats.status, 200);
            assert.equal(Object.hasOwn(stats.data, 'messages'), false);
            const actions = await request('GET', '/admin/actions', null, a);
            assert.equal(actions.status, 200);
            assert(actions.data.actions.some(action => action.action === 'UPDATE_USER'));
            assert(actions.data.actions.some(action => action.action === 'RESOLVE_REPORT'));
            for (const endpoint of ['/user/me', '/user/profile']) {
                const update = await request('PATCH', endpoint, { fullName: 'Owner QA' }, o);
                assert.equal(update.status, 200);
                assert.equal(update.data.userInfo.role.name, 'creator');
            }
            assert.equal((await request('PATCH', '/user/me', { email: 'VIEWER@example.com' }, o)).status, 409);
            assert.equal((await request('PATCH', '/user/me', { username: 'VIEWER' }, o)).status, 409);
        });

        await t.test('publishing without captions separates Reels and enforces one video', async () => {
            const reel = await request('POST', '/post/create-post', { kind: 'REEL', photoVideoList: [{ type: 'VIDEO', url: 'https://example.com/new-reel.webm' }] }, v);
            assert.equal(reel.status, 201);
            assert.equal(reel.data.post.caption, '');
            assert.equal(reel.data.post.kind, 'REEL');
            const id = reel.data.post._id;
            assert((await request('GET', '/post/reels')).data.postsList.some(p => p._id === id));
            assert(!(await request('GET', '/post/explore')).data.postsList.some(p => p._id === id));
            const profile = (await request('GET', '/user/get-profile?_id=' + viewerId, null, v)).data.profile;
            assert(profile.reels.some(p => p._id === id));
            assert(!profile.posts.some(p => p._id === id));
            for (const media of [[{ type: 'PHOTO', url: 'https://example.com/a.png' }], [{ type: 'VIDEO', url: 'https://example.com/a.webm' }, { type: 'VIDEO', url: 'https://example.com/b.webm' }]]) {
                assert.equal((await request('POST', '/post/create-post', { kind: 'REEL', photoVideoList: media }, v)).status, 400);
            }
            await request('DELETE', '/post/' + id, null, v);
        });

        await t.test('account suggestions rank shared interest above newer unrelated accounts', async () => {
            const register = async name => {
                const password = 'Suggest123';
                const created = (await request('POST', '/auth/register', { email: name + '@example.com', fullName: 'Suggest ' + name, username: name, password, confirmPassword: password })).data.data;
                return { id: created._id, token: (await request('POST', '/auth/login', { email: name + '@example.com', password })).data.accessToken };
            };
            const shared = await register('shared_interest');
            const topic = (await request('POST', '/post/create-post', { content: 'Shared interest topic', mediaUrl: 'https://example.com/topic.png' }, o)).data.post;
            assert.equal((await request('POST', '/like/create-like-post', { postId: topic._id }, v)).status, 201);
            assert.equal((await request('POST', '/like/create-like-post', { postId: topic._id }, shared.token)).status, 201);
            const unrelated = await register('newest_unrelated');
            const suggestions = (await request('GET', '/user/get-suggested-users', null, v)).data.users;
            const rank = id => suggestions.findIndex(user => user._id === id);
            assert(rank(shared.id) >= 0 && rank(unrelated.id) >= 0);
            assert(rank(shared.id) < rank(unrelated.id), 'the account with a shared liked post ranks first');
            assert(suggestions.find(user => user._id === shared.id).score > 0);
            // 2.1.1: administrator accounts are not suggested.
            assert.equal(rank(adminId), -1);
            await request('DELETE', '/post/' + topic._id, null, o);
        });

        await t.test('new group members must be followed and stay after an unfollow until removed', async () => {
            await request('POST', '/user/delete-follow', { userId: viewerId }, o);
            const group = (await request('POST', '/groups', { name: 'Follow only QA' }, o)).data.group;
            assert.equal((await request('POST', '/groups/' + group.id + '/members', { userId: ownerId }, o)).status, 400);
            assert.equal((await request('POST', '/groups/' + group.id + '/members', { userId: viewerId }, o)).status, 400);
            await request('POST', '/user/create-follow', { userId: viewerId }, o);
            assert((await request('GET', '/groups/eligible-members', null, o)).data.users.some(u => u._id === viewerId));
            assert.equal((await request('POST', '/groups/' + group.id + '/members', { userId: viewerId }, o)).status, 200);
            const shared = (await request('POST', '/post/create-post', { visibility: 'group', groupId: group.id, mediaUrl: 'https://example.com/shared.png' }, o)).data.post;
            assert.equal((await request('GET', '/post/' + shared._id, null, v)).status, 200);
            await request('POST', '/user/delete-follow', { userId: viewerId }, o);
            // UC-17: the unfollowed account keeps its membership (and access) until the owner removes it.
            assert.equal((await request('GET', '/post/' + shared._id, null, v)).status, 200);
            const members = (await request('GET', '/groups', null, o)).data.groups.find(g => g.id === group.id).members;
            assert(members.some(member => member.userId === viewerId));
            assert(!(await request('GET', '/groups/eligible-members', null, o)).data.users.some(u => u._id === viewerId));
            assert.equal((await request('DELETE', '/groups/' + group.id + '/members/' + viewerId, null, o)).status, 200);
            assert.equal((await request('GET', '/post/' + shared._id, null, v)).status, 404);
            assert.equal((await request('POST', '/groups/' + group.id + '/members', { userId: viewerId }, o)).status, 400);
            await request('DELETE', '/post/' + shared._id, null, o);
            await request('DELETE', '/groups/' + group.id, null, o);
            // UC-17 / 3.6.10: a list is created with its members in one request; nothing is saved if one is not allowed.
            const before = (await request('GET', '/groups', null, o)).data.groups.length;
            assert.equal((await request('POST', '/groups', { name: 'Not followed', memberIds: [viewerId] }, o)).status, 400);
            assert.equal((await request('GET', '/groups', null, o)).data.groups.length, before);
            await request('POST', '/user/create-follow', { userId: viewerId }, o);
            const created = await request('POST', '/groups', { name: 'Created with members', memberIds: [viewerId, viewerId] }, o);
            assert.equal(created.status, 201);
            assert.deepEqual(created.data.group.members.map(member => member.userId), [viewerId]);
            // Saving the edit form: the name and the whole member list change together.
            await request('POST', '/user/delete-follow', { userId: viewerId }, o);
            const kept = await request('PUT', '/groups/' + created.data.group.id, { name: 'Renamed list', memberIds: [viewerId] }, o);
            assert.equal(kept.status, 200);
            assert.deepEqual([kept.data.group.name, kept.data.group.members.length], ['Renamed list', 1]);
            const emptied = await request('PUT', '/groups/' + created.data.group.id, { name: 'Renamed list', memberIds: [] }, o);
            assert.equal(emptied.data.group.members.length, 0);
            assert.equal((await request('PUT', '/groups/' + created.data.group.id, { name: 'Renamed list', memberIds: [viewerId] }, o)).status, 400);
            assert.equal((await request('PUT', '/groups/' + created.data.group.id, { name: 'Forged', memberIds: [] }, v)).status, 404);
            const secondMember = await request('POST', '/auth/register', {
                email: 'group_concurrency@example.com', fullName: 'Group Concurrency', username: 'group_concurrency',
                password: 'Concurrency123', confirmPassword: 'Concurrency123',
            });
            assert.equal(secondMember.status, 201);
            const memberIds = [viewerId, secondMember.data.data._id];
            for (const userId of memberIds) {
                assert.equal((await request('POST', '/user/create-follow', { userId }, o)).status, 200);
            }
            const saves = await Promise.all(memberIds.map(userId => request('PUT', '/groups/' + created.data.group.id,
                { name: 'Renamed list', memberIds: [userId] }, o)));
            for (const [index, saved] of saves.entries()) {
                assert.equal(saved.status, 200);
                assert.deepEqual(saved.data.group.members.map(member => member.userId), [memberIds[index]]);
            }
            const savedGroup = (await request('GET', '/groups', null, o)).data.groups.find(g => g.id === created.data.group.id);
            assert.equal(savedGroup.members.length, 1);
            assert(memberIds.includes(savedGroup.members[0].userId));
            for (const userId of memberIds) await request('POST', '/user/delete-follow', { userId }, o);
            await request('DELETE', '/groups/' + created.data.group.id, null, o);
        });

        await t.test('date filters, concurrent duplicate reports and audited moderation work', async () => {
            for (const [endpoint, token] of [['/admin/stats', a], ['/creator/analytics', o]]) {
                assert.equal((await request('GET', endpoint + '?from=2026-01-01&to=2026-12-31', null, token)).status, 200);
                assert.equal((await request('GET', endpoint + '?from=2026-02-30', null, token)).status, 400);
                assert.equal((await request('GET', endpoint + '?from=2026-12-31&to=2026-01-01', null, token)).status, 400);
            }
            // Report 2.1: an administrator cannot post, interact, follow, use groups or report; creator analytics are for creators.
            assert.equal((await request('GET', '/creator/analytics', null, a)).status, 403);
            for (const [method, url, body] of [
                ['POST', '/post/create-post', { content: 'Admin post', mediaUrl: 'https://example.com/admin.png' }],
                ['POST', '/like/create-like-post', { postId: randomUUID() }],
                ['POST', '/comment/create-comment', { postId: randomUUID(), content: 'Admin comment' }],
                ['POST', '/user/create-follow', { userId: viewerId }],
                ['GET', '/groups'],
                ['POST', '/reports', { targetUserId: viewerId, reason: 'SPAM' }],
                ['GET', '/message/inbox'],
                ['GET', '/notification/get-all'],
                ['GET', '/post/recommended'],
            ]) {
                const refused = await request(method, url, body, a);
                assert.equal(refused.status, 403, method + ' ' + url);
                assert.equal(refused.data.code, 'ADMIN_NOT_ALLOWED');
            }
            await assert.rejects(connect(a));
            assert.equal((await request('GET', '/admin/stats', null, a)).status, 200);
            assert.equal((await request('GET', '/admin/content', null, v)).status, 403);
            const item = (await request('POST', '/post/create-post', { caption: 'New moderation QA', mediaUrl: 'https://example.com/report32.png' }, o)).data.post;
            const analytics = await request('GET', '/creator/analytics?postId=' + item._id, null, o);
            assert.equal(analytics.status, 200);
            assert.deepEqual(analytics.data.posts.map(post => post.id), [item._id]);
            assert.deepEqual(analytics.data.posts[0].preview, { type: 'PHOTO', url: 'https://example.com/report32.png' });
            assert.deepEqual((await request('GET', '/creator/analytics?postId=' + item._id, null, v)).data.posts, []);
            const body = { postId: item._id, reason: 'SPAM', description: 'Duplicate moderation QA' };
            const reports = await Promise.all(Array.from({ length: 4 }, () => request('POST', '/reports', body, v)));
            assert(reports.every(r => [200, 201].includes(r.status)));
            assert.equal(new Set(reports.map(r => r.data.report.id)).size, 1);
            const id = reports[0].data.report.id;
            assert.equal((await request('PATCH', '/admin/reports/' + id, { action: 'dismiss', resolution: 'Reviewed; no violation found.' }, a)).status, 200);
            assert.equal((await request('PATCH', '/admin/reports/' + id, { action: 'hide-post', resolution: 'Repeated decision must fail.' }, a)).status, 409);
            // 3.5.2.4: the conclusion is stored in report_resolutions; "no violation" leaves the post visible.
            const resolved = (await request('GET', '/admin/reports', null, a)).data.reports.find(r => r.id === id);
            assert.equal(resolved.status, 'resolved');
            assert.deepEqual([resolved.resolution.decision, resolved.resolution.actionTaken, resolved.resolution.resolutionReason, resolved.resolution.reviewer.id],
                ['no_violation', 'none', 'Reviewed; no violation found.', adminId]);
            // 3.6.16: the detail view shows who reported and what was reported.
            assert.equal(resolved.reporter.id, resolved.reporterId);
            assert.deepEqual([resolved.post.content, resolved.post.user.id, resolved.targetUser], ['New moderation QA', ownerId, null]);
            assert(Object.keys(resolved.reporter).every(key => ['id', '_id', 'username'].includes(key)));
            assert.equal((await request('GET', '/post/' + item._id, null, v)).status, 200);
            const reportClient = new Client({ connectionString: source.href });
            await reportClient.connect();
            try {
                // The deferred trigger keeps reports.status and report_resolutions in step.
                await assert.rejects(reportClient.query("UPDATE violation_reports SET status='pending' WHERE report_id=$1", [id]), /does not match its resolution/);
                // 3.5.3: resolutions and behaviour history are append-only.
                await assert.rejects(reportClient.query('DELETE FROM report_resolutions WHERE report_id=$1', [id]), /report_resolutions is append-only and cannot be deleted/);
                await assert.rejects(reportClient.query("UPDATE report_resolutions SET resolution_reason='Changed later' WHERE report_id=$1", [id]), /cannot be edited/);
                await assert.rejects(reportClient.query('DELETE FROM behavior_events WHERE actor_id=$1', [viewerId]), /behavior_events is append-only and cannot be deleted/);
                await assert.rejects(reportClient.query("UPDATE behavior_events SET event_type='VIEW' WHERE actor_id=$1", [viewerId]), /cannot be edited/);
                const pending = (await request('POST', '/reports', { targetUserId: ownerId, reason: 'KHAC', description: 'Trigger check report' }, v)).data.report;
                await assert.rejects(reportClient.query(`INSERT INTO report_resolutions
                    (report_id, decision, action_taken, resolution_reason)
                    VALUES ($1, 'no_violation', 'none', 'Missing reviewer')`, [pending.id]), /require a reviewer/);
                await assert.rejects(reportClient.query("UPDATE violation_reports SET status='resolved' WHERE report_id=$1", [pending.id]), /does not match its resolution/);
                assert.equal((await request('PATCH', '/admin/reports/' + pending.id, { action: 'dismiss', resolution: 'Closing the trigger check.' }, a)).status, 200);
            } finally { await reportClient.end(); }
            const notifications = (await request('GET', '/notification/get-all', null, v)).data.notifications;
            const notice = notifications.find(n => n.type === 'REPORT_RESOLVED' && n.postId === item._id);
            assert(notice);
            assert.equal(notice.read, false);
            assert(Number.isFinite(Date.parse(notice.createdAt)));
            const readUrl = '/notification/' + notice._id + '/read';
            assert.equal((await request('PATCH', readUrl, {}, o)).status, 404);
            assert.equal((await request('PATCH', readUrl, { read: 'false' }, v)).status, 400);
            assert.equal((await request('PATCH', readUrl, {}, v)).data.read, true);
            const reloadNotice = async () => (await request('GET', '/notification/get-all', null, v)).data.notifications
                .find(notification => notification._id === notice._id);
            assert.equal((await reloadNotice()).read, true);
            assert.equal((await request('PATCH', readUrl, { read: false }, v)).data.read, false);
            const unreadNotice = await reloadNotice();
            assert.equal(unreadNotice.read, false);
            assert.equal(unreadNotice.createdAt, notice.createdAt);
            assert.equal((await request('PATCH', '/notification/read-all')).status, 401);
            const otherBefore = (await request('GET', '/notification/get-all', null, o)).data.notifications;
            assert(otherBefore.some(n => !n.read), 'control user must have unread notifications');
            const readAll = await request('PATCH', '/notification/read-all', {}, v);
            assert.equal(readAll.status, 200);
            const otherAfter = (await request('GET', '/notification/get-all', null, o)).data.notifications;
            assert.deepEqual(otherAfter.map(n => [n._id, n.read]), otherBefore.map(n => [n._id, n.read]), 'read-all must not modify another account');
            assert(readAll.data.updated >= 1);
            assert((await request('GET', '/notification/get-all', null, v)).data.notifications.every(n => n.read));
            assert.equal((await request('PATCH', '/notification/read-all', {}, v)).data.updated, 0);
            const content = await request('GET', '/admin/content?q=' + item._id, null, a);
            assert.equal(content.data.postsList.length, 1);
            for (const action of ['hide', 'keep']) {
                assert.equal((await request('PATCH', '/admin/content/' + item._id + '/moderate', { action, resolution: 'QA audited content decision.' }, a)).status, 200);
                assert.equal((await request('GET', '/post/' + item._id)).status, action === 'hide' ? 404 : 200);
            }
            // The author is told when moderation hides their post and when it shows it again.
            const moderationNotices = async () => (await request('GET', '/notification/get-all', null, o)).data.notifications
                .filter(n => n.type === 'CONTENT_MODERATED' && n.postId === item._id && n.content.includes('QA audited content decision.'));
            assert.deepEqual((await moderationNotices()).map(n => n.content.includes('was hidden after review') ? 'hidden' : n.content.includes('is visible again after review') ? 'visible' : 'other').sort(), ['hidden', 'visible']);
            const noticesBeforeKeep = (await request('GET', '/notification/get-all', null, o)).data.notifications.filter(n => n.type === 'CONTENT_MODERATED').length;
            // UC-28 3.1: "keep" on visible content records the conclusion and leaves the content visible.
            const kept = await request('PATCH', '/admin/content/' + item._id + '/moderate', { action: 'keep', resolution: 'Reviewed: no violation found.' }, a);
            assert.deepEqual([kept.status, kept.data.changed], [200, false]);
            // Nothing changed for the author, so no new notice.
            assert.equal((await request('GET', '/notification/get-all', null, o)).data.notifications.filter(n => n.type === 'CONTENT_MODERATED').length, noticesBeforeKeep);
            assert.equal((await request('GET', '/post/' + item._id)).status, 200);
            const actions = (await request('GET', '/admin/actions', null, a)).data.actions;
            assert(actions.some(a => a.action === 'MODERATE_CONTENT' && a.details.postId === item._id));
            const keepRecord = actions.find(a => a.action === 'MODERATE_CONTENT' && a.details.postId === item._id && a.details.resolution === 'Reviewed: no violation found.');
            assert.deepEqual([keepRecord.details.decision, keepRecord.details.changed, keepRecord.details.status], ['keep', false, 'active']);
            assert.equal((await request('PATCH', '/admin/content/' + item._id + '/moderate', { action: 'hide', resolution: 'Hide for the duplicate check.' }, a)).status, 200);
            assert.equal((await request('PATCH', '/admin/content/' + item._id + '/moderate', { action: 'hide', resolution: 'Hide again is rejected.' }, a)).status, 409);
            await request('DELETE', '/post/' + item._id, null, o);
        });

        await t.test('password recovery is single-use and revokes existing sessions', async () => {
            assert.equal((await request('POST', '/auth/forgot-password', { email: viewer.userInfo.email })).status, 200);
            assert.equal(mailbox.length, 1);
            const token = mailbox[0].text.match(/token=([\w.-]+)/)[1];
            const [header, , signature] = token.split('.');
            const forged = [header, Buffer.from(JSON.stringify({ sub: ownerId, exp: 4102444800 })).toString('base64url'), signature].join('.');
            for (const invalid of [forged, v])
                assert.equal((await request('POST', '/auth/reset-password', { token: invalid, password: 'NewTestPass123' })).status, 400);
            // Two simultaneous uses of one link: only one may change the password.
            const uses = await Promise.all([1, 2].map(() => request('POST', '/auth/reset-password', { token, password: 'NewTestPass123' })));
            assert.deepEqual(uses.map(r => r.status).sort(), [200, 400]);
            assert.equal((await request('POST', '/auth/reset-password', { token, password: 'OtherTestPass123' })).status, 400);
            assert.equal((await request('GET', '/auth/me', null, v)).status, 401);
            assert.equal((await request('POST', '/auth/login', { email: 'viewer@example.com', password: '12345678' })).status, 401);
            const signedIn = await request('POST', '/auth/login', { email: 'viewer@example.com', password: 'NewTestPass123' });
            assert.equal(signedIn.status, 200);
            const revoke = await request('POST', '/auth/sessions/revoke-others', null, signedIn.data.accessToken);
            assert.equal(revoke.status, 200);
            assert.match(revoke.data.accessToken, /^eyJ/);
            assert.equal((await request('GET', '/auth/me', null, signedIn.data.accessToken)).status, 401);
            assert.equal((await request('GET', '/auth/me', null, revoke.data.accessToken)).status, 200);
            const oldCookie = signedIn.headers.get('set-cookie').split(';')[0];
            const newCookie = revoke.headers.get('set-cookie').split(';')[0];
            assert.notEqual(oldCookie, newCookie);
            assert.equal((await fetch(api + '/auth/refresh-access-token', { headers: { Cookie: oldCookie } })).status, 403);
            assert.equal((await fetch(api + '/auth/refresh-access-token', { headers: { Cookie: newCookie } })).status, 200);
        });
        assert.equal((await request('DELETE', '/post/' + post._id, null, o)).status, 200);
        assert.equal((await request('GET', '/post/' + post._id)).status, 404);
        assert.equal((await request('GET', '/comment/get-comments?postId=' + post._id)).status, 404);
        assert.equal(errors.includes('Unhandled'), false);
    }
    finally {
        socket1?.close();
        socket2?.close();
        if (mailServer)
            await new Promise(resolve => mailServer.close(resolve));
        if (server) {
            server.kill();
            await new Promise(r => server.once('exit', r));
        }
        await admin.query('DROP DATABASE "' + db + '" WITH (FORCE)');
        await admin.end();
    }
});
