const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
test('refresh cookies differ even when issued to the same user in the same second', () => {
    process.env.REFRESH_TOKEN_CODE = 'refresh-uniqueness-test-only';
    const { generateRefreshToken } = require('../src/api/helpers/authHelper');
    const user = { id: '11111111-1111-4111-8111-111111111111', username: 'fixture' };
    const first = generateRefreshToken(user), second = generateRefreshToken(user);
    assert.notEqual(first, second);
    const a = jwt.verify(first, process.env.REFRESH_TOKEN_CODE);
    const b = jwt.verify(second, process.env.REFRESH_TOKEN_CODE);
    assert.equal(a.userInfo.id, user.id);
    assert.notEqual(a.jti, b.jti);
});
