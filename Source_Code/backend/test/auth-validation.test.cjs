// Test plan: Google Sheets Unit_Test / Auth-Validation, UT-UTAUTH-001..010.
// Models are replaced before importing application modules: no database access.
const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
process.env.ACCESS_TOKEN_CODE = 'auth-validation-local-access-secret';
process.env.REFRESH_TOKEN_CODE = 'auth-validation-local-refresh-secret';
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '30d';
process.env.NODE_ENV = 'test';

const modelsPath = require.resolve('../src/database/models');
const previousModels = require.cache[modelsPath];
const unexpected = async () => { throw new Error('Unexpected database operation'); };
const User = { findOne: unexpected, findByPk: unexpected, create: unexpected, update: unexpected };
const Role = { findOne: unexpected };
require.cache[modelsPath] = { id: modelsPath, filename: modelsPath, loaded: true, exports: { User, Role, sequelize: { literal: require("sequelize").literal } } };
const socialPath = require.resolve('../src/api/services/socialService');
const previousSocial = require.cache[socialPath];
const disconnect = mock.fn();
require.cache[socialPath] = { id: socialPath, filename: socialPath, loaded: true, exports: { disconnectUser: disconnect } };
const helpers = require('../src/api/helpers/authHelper');
const helperNames = ['hashPassword', 'comparePassword', 'generateAccessToken', 'generateRefreshToken', 'storeRefreshTokenToCookie'];
const helperSpies = Object.fromEntries(helperNames.map(name => [name, mock.method(helpers, name)]));
const service = require('../src/api/services/sequelizeAuthService');
const { verifyJWT, requireRole } = require('../src/api/middlewares/verifyJWT');
const { validateReqBody } = require('../src/api/middlewares/validateReqBody');
const { signUpSchema, loginSchema } = require('../src/api/validations/authValidation');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const payload = () => ({ username: 'qa_user', email: 'qa@example.com', fullName: 'QA User', password: 'Password123', confirmPassword: 'Password123' });
const response = () => ({ statusCode: 200, body: undefined, cookies: [], status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; }, cookie(...args) { this.cookies.push(args); return this; } });
const fixture = (role = 'user', extra = {}) => {
    const user = { id: randomUUID(), username: 'qa_user', email: 'qa@example.com', fullName: 'QA User', passwordHash: 'private-hash', refreshToken: 'private-refresh', roleId: 'role-' + role, role: { id: 'role-' + role, name: role }, disabled: false, tokenVersion: 2, ...extra };
    user.get = () => Object.fromEntries(Object.entries(user).filter(([, value]) => typeof value !== 'function'));
    user.update = mock.fn(async values => { Object.assign(user, values); return user; });
    return user;
};
const reset = () => {
    for (const name of ['findOne', 'findByPk', 'create', 'update']) User[name] = mock.fn(unexpected);
    Role.findOne = mock.fn(unexpected);
    for (const spy of Object.values(helperSpies)) spy.mock.resetCalls();
};
const noSession = res => {
    assert.equal(helperSpies.generateAccessToken.mock.callCount(), 0);
    assert.equal(helperSpies.generateRefreshToken.mock.callCount(), 0);
    assert.equal(helperSpies.storeRefreshTokenToCookie.mock.callCount(), 0);
    assert.deepEqual(res.cookies, []);
};
const safeIdentity = (actual, user) => {
    assert.equal(actual._id, user.id);
    assert.equal(actual.email, user.email);
    assert.deepEqual(actual.role, user.role);
    for (const secret of ['passwordHash', 'refreshToken', 'roleId', 'password']) assert.equal(Object.hasOwn(actual, secret), false, secret + ' must be omitted');
};

test('Auth-Validation spreadsheet plan (10 cases)', async t => {
    t.after(() => { if(previousSocial) require.cache[socialPath]=previousSocial; else delete require.cache[socialPath]; mock.restoreAll(); if (previousModels) require.cache[modelsPath] = previousModels; else delete require.cache[modelsPath]; });
    await t.test('UT-UTAUTH-001 signup accepts valid input and rejects arbitrary role', async t => {
        reset();
        assert.equal(signUpSchema.validate(payload()).error, undefined);
        for (const extra of [{ role: 'admin' }, { roleId: 'admin-role' }]) await t.test('reject ' + Object.keys(extra)[0], () => {
            const result = signUpSchema.validate({ ...payload(), ...extra });
            assert.equal(result.error.details[0].type, 'object.unknown');
        });
    });
    await t.test('UT-UTAUTH-002 invalid signup stops before service', async t => {
        for (const variant of ['malformed email', 'missing password', 'empty password', 'missing email', 'missing confirmation', 'mismatched confirmation']) await t.test(variant, () => {
            reset();
            const body = payload();
            if (variant === 'malformed email') body.email = 'invalid-email';
            if (variant === 'missing password') delete body.password;
            if (variant === 'empty password') body.password = '';
            if (variant === 'missing email') delete body.email;
            if (variant === 'missing confirmation') delete body.confirmPassword;
            if (variant === 'mismatched confirmation') body.confirmPassword = 'Different123';
            assert.ok(signUpSchema.validate(body).error);
            const res = response(), downstream = mock.fn(() => service.register(body));
            validateReqBody(signUpSchema)({ body }, res, downstream);
            assert.equal(res.statusCode, 400);
            assert.equal(typeof res.body.message, 'string');
            assert.equal(downstream.mock.callCount(), 0);
            assert.equal(User.findOne.mock.callCount(), 0);
            assert.equal(User.create.mock.callCount(), 0);
        });
    });
    await t.test('UT-UTAUTH-003 valid login payload', () => {
        reset();
        const body = { email: 'qa@example.com', password: 'Password123' };
        assert.deepEqual(loginSchema.validate(body).value, body);
        assert.equal(loginSchema.validate(body).error, undefined);
        const req = { body }, res = response(), next = mock.fn();
        validateReqBody(loginSchema)(req, res, next);
        assert.equal(next.mock.callCount(), 1);
        assert.deepEqual(req.body, body);
    });
    await t.test('UT-UTAUTH-004 register hashes password, assigns user, returns safe identity', async () => {
        reset();
        const user = fixture();
        User.findOne = mock.fn(async () => null);
        Role.findOne = mock.fn(async () => ({ id: user.roleId, name: 'user' }));
        User.create = mock.fn(async () => ({ id: user.id }));
        User.findByPk = mock.fn(async () => user);
        const result = await service.register({ ...payload(), role: 'admin', roleId: 'admin-role' });
        assert.equal(result.status, 201);
        safeIdentity(result.data, user);
        assert.deepEqual(User.findOne.mock.calls.map(c => c.arguments[0].where), [{ email: 'qa@example.com' }, { username: 'qa_user' }]);
        assert.deepEqual(Role.findOne.mock.calls[0].arguments, [{ where: { name: 'user' } }]);
        assert.equal(User.create.mock.callCount(), 1);
        const created = User.create.mock.calls[0].arguments[0];
        assert.deepEqual(Object.keys(created).sort(), ['username', 'email', 'fullName', 'passwordHash', 'roleId'].sort());
        assert.equal(created.roleId, user.roleId);
        assert.notEqual(created.passwordHash, payload().password);
        assert.equal(await bcrypt.compare(payload().password, created.passwordHash), true);
        assert.equal(bcrypt.getRounds(created.passwordHash), 12);
        assert.deepEqual(User.findByPk.mock.calls[0].arguments[0], user.id);
    });
    await t.test('UT-UTAUTH-005 duplicate email or username returns conflict without insert', async t => {
        for (const field of ['email', 'username']) await t.test(field, async () => {
            reset();
            User.findOne = mock.fn(async query => Object.hasOwn(query.where, field) ? fixture() : null);
            await assert.rejects(service.register(payload()), error => error.status === 409 && error.message === field);
            assert.equal(User.create.mock.callCount(), 0);
            assert.equal(Role.findOne.mock.callCount(), 0);
            assert.equal(helperSpies.hashPassword.mock.callCount(), 0);
        });
    });
    await t.test('UT-UTAUTH-006 wrong password or disabled user cannot create session', async t => {
        const passwordHash = await bcrypt.hash('Password123', 4);
        for (const variant of ['wrong password', 'disabled account', 'unknown email', 'missing hash']) await t.test(variant, async () => {
            reset();
            const user = fixture('user', { passwordHash: variant === 'missing hash' ? null : passwordHash, disabled: variant === 'disabled account' });
            User.findOne = mock.fn(async () => variant === 'unknown email' ? null : user);
            const res = response();
            await assert.rejects(service.login(res, user.email, variant === 'wrong password' ? 'Wrong123' : 'Password123'), error => error.status === (variant === 'disabled account' ? 403 : 401));
            assert.equal(user.update.mock.callCount(), 0);
            noSession(res);
        });
    });
    await t.test('UT-UTAUTH-007 active User/Creator/Admin gets signed tokens and safe userInfo', async t => {
        const passwordHash = await bcrypt.hash('Password123', 4);
        for (const role of ['user', 'creator', 'admin']) await t.test(role, async () => {
            reset();
            const user = fixture(role, { passwordHash });
            User.findOne = mock.fn(async () => user);
            const res = response(), result = await service.login(res, user.email, 'Password123');
            safeIdentity(result.userInfo, user);
            const access = jwt.verify(result.accessToken, process.env.ACCESS_TOKEN_CODE);
            assert.deepEqual(access.userInfo, { username: user.username, id: user.id, tokenVersion: user.tokenVersion });
            assert.equal(access.exp - access.iat, 900);
            assert.equal(res.cookies.length, 1);
            const [name, token, options] = res.cookies[0];
            assert.equal(name, 'jwt');
            assert.deepEqual(jwt.verify(token, process.env.REFRESH_TOKEN_CODE).userInfo, { username: user.username, id: user.id });
            assert.deepEqual(user.update.mock.calls[0].arguments, [{ refreshToken: token }]);
            assert.equal(options.httpOnly, true);
            assert.equal(options.sameSite, 'lax');
            assert.equal(options.maxAge, 30 * 24 * 60 * 60 * 1000);
            for (const name of ['comparePassword', 'generateAccessToken', 'generateRefreshToken', 'storeRefreshTokenToCookie']) assert.equal(helperSpies[name].mock.callCount(), 1, name);
            assert.deepEqual(User.findOne.mock.calls[0].arguments[0].where, { email: user.email });
        });
    });
    await t.test('UT-UTAUTH-008 logout clears stored refresh and expires cookie', async () => {
        reset();
        User.update = mock.fn(async () => [1]);
        const id = randomUUID(), res = response(), result = await service.logout(res, id);
        assert.equal(result.status, 200);
        assert.deepEqual(User.update.mock.calls.map(c => c.arguments), [[{ refreshToken: null, tokenVersion: require('sequelize').literal('token_version + 1') }, { where: { id } }]]);
        assert.equal(disconnect.mock.calls.at(-1).arguments[0], id);
        assert.equal(res.cookies.length, 1);
        assert.equal(res.cookies[0][0], 'jwt');
        assert.equal(res.cookies[0][1], '');
        assert.equal(res.cookies[0][2].maxAge, 0);
        assert.equal(res.cookies[0][2].httpOnly, true);
    });
    await t.test('UT-UTAUTH-009 middleware blocks malformed/expired/revoked/disabled JWT', async t => {
        for (const variant of ['missing', 'wrong scheme', 'malformed', 'wrong signature', 'expired', 'revoked', 'disabled', 'deleted user', 'valid control']) await t.test(variant, async () => {
            reset();
            const user = fixture('user', { disabled: variant === 'disabled' });
            User.findByPk = mock.fn(async () => variant === 'deleted user' ? null : user);
            let token = jwt.sign({ userInfo: { id: user.id, tokenVersion: variant === 'revoked' ? user.tokenVersion - 1 : user.tokenVersion } }, variant === 'wrong signature' ? 'different-secret' : process.env.ACCESS_TOKEN_CODE, { expiresIn: variant === 'expired' ? -1 : 60 });
            if (variant === 'malformed') token = 'not.a.jwt';
            const req = { headers: variant === 'missing' ? {} : { authorization: (variant === 'wrong scheme' ? 'Basic ' : 'Bearer ') + token } }, res = response(), next = mock.fn();
            await verifyJWT(req, res, next);
            if (variant === 'valid control') {
                assert.equal(next.mock.callCount(), 1);
                assert.deepEqual(next.mock.calls[0].arguments, []);
                assert.deepEqual(req.currentUser, { id: user.id, username: user.username, role: 'user' });
            } else {
                assert.equal(res.statusCode, 401);
                assert.equal(next.mock.callCount(), 0);
                assert.equal(req.currentUser, undefined);
                if (['missing', 'wrong scheme', 'malformed', 'wrong signature', 'expired'].includes(variant)) assert.equal(User.findByPk.mock.callCount(), 0);
            }
        });
    });
    await t.test('UT-UTAUTH-010 role allowlist permits admin and blocks other roles', async t => {
        for (const role of ['admin', 'user', 'creator', undefined]) await t.test(String(role), () => {
            reset();
            const req = role ? { currentUser: { role } } : {}, res = response(), next = mock.fn();
            requireRole('admin')(req, res, next);
            assert.equal(next.mock.callCount(), role === 'admin' ? 1 : 0);
            if (role !== 'admin') assert.equal(res.statusCode, 403);
        });
        await t.test('multiple allowed roles', () => {
            const res = response(), next = mock.fn();
            requireRole('admin', 'creator')({ currentUser: { role: 'creator' } }, res, next);
            assert.equal(next.mock.callCount(), 1);
        });
    });
});
