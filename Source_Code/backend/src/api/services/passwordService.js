// Password recovery and change for AuthService (report 3.2.1.2). Each change signs out existing sessions.
const bcrypt = require('bcryptjs');
const { randomBytes, createHash } = require('crypto');
const userDAO = require('../dao/userDAO');
const resetDAO = require('../dao/passwordResetDAO');
const postDAO = require('../dao/postDAO');
const s = require('./socialService');

const hashToken = token => createHash('sha256').update(token).digest('hex');

exports.requestReset = async email => {
    if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM)
        throw s.error(503, 'Password recovery email is not configured. Contact the administrator.');
    const user = await userDAO.findActiveByEmail(email);
    if (user) {
        const token = randomBytes(32).toString('hex');
        const reset = await resetDAO.create({ userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3600000) });
        try {
            const link = (process.env.PASSWORD_RESET_URL || 'http://localhost:5173/reset-password') + '?token=' + token;
            const endpoint = process.env.NODE_ENV === 'test' && process.env.TEST_MAIL_ENDPOINT ? process.env.TEST_MAIL_ENDPOINT : 'https://api.resend.com/emails';
            const response = await fetch(endpoint, {
                method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.RESEND_API_KEY },
                body: JSON.stringify({ from: process.env.MAIL_FROM, to: [email], subject: 'Reset your Instagram password', text: 'Reset your password within one hour: ' + link + '\nIf you did not request this, ignore this message.' }),
                signal: AbortSignal.timeout(10000),
            });
            if (!response.ok) throw new Error('Delivery failed');
        }
        catch {
            await reset.destroy();
            console.error('Password recovery email delivery failed');
        }
    }
    return { message: 'If this account exists, a recovery email has been sent.' };
};

exports.resetPassword = async (token, password) => {
    let userId;
    await postDAO.transaction(async transaction => {
        const reset = await resetDAO.lockValid(hashToken(token), transaction);
        if (!reset) throw s.error(400, 'Recovery link is invalid or expired');
        const user = await userDAO.findById(reset.userId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!user || user.disabled) throw s.error(400, 'Recovery link is invalid or expired');
        await user.update({ passwordHash: await bcrypt.hash(password, 12), refreshToken: null, tokenVersion: user.tokenVersion + 1 }, { transaction });
        await resetDAO.removeForUser(user.id, transaction);
        userId = user.id;
    });
    s.disconnectUser(userId);
    return { message: 'Password updated. Sign in with your new password.' };
};

exports.changePassword = async (userId, currentPassword, newPassword) => {
    const user = await userDAO.findById(userId);
    if (!user.passwordHash || !await bcrypt.compare(currentPassword, user.passwordHash))
        throw s.error(403, 'Current password is incorrect');
    await user.update({ passwordHash: await bcrypt.hash(newPassword, 12), refreshToken: null, tokenVersion: user.tokenVersion + 1 });
    s.disconnectUser(user.id);
    return { status: 200, message: 'Password changed. Sign in again to renew your session.' };
};
