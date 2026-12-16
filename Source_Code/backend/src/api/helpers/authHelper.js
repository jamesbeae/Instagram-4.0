const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createHmac, randomUUID } = require('node:crypto');
require("dotenv").config();
const getSecret = (name) => {
    const secret = process.env[name];
    if (!secret) {
        throw new Error(`${name} is not configured`);
    }
    return secret;
};
// hash password:
exports.hashPassword = (password) => {
    return bcrypt.hash(password, 12);
};
// compare password:
exports.comparePassword = (p1, p2) => {
    return bcrypt.compare(p1, p2);
};
// generate access token:
exports.generateAccessToken = (userInfo) => {
    const accessToken = jwt.sign({
        userInfo: {
            username: userInfo.username,
            id: userInfo.id,
            tokenVersion: userInfo.tokenVersion || 0,
        },
    }, getSecret("ACCESS_TOKEN_CODE"), {
        expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || "15m",
    });
    return accessToken;
};
// generate refresh token token:
exports.generateRefreshToken = (userInfo) => {
    const refreshToken = jwt.sign({
        userInfo: {
            username: userInfo.username,
            id: userInfo.id || userInfo.facebookId,
        },
    }, getSecret("REFRESH_TOKEN_CODE"), {
        expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || "30d",
        jwtid: randomUUID(),
    });
    return refreshToken;
};
// Password recovery links are signed, not stored. The key depends on the current password hash,
// so a link stops working as soon as the password changes: it can be used once.
const passwordResetKey = user => createHmac('sha256', getSecret("ACCESS_TOKEN_CODE"))
    .update(`password-reset:${user.id}:${user.passwordHash || ""}`).digest();
exports.generatePasswordResetToken = user => jwt.sign({}, passwordResetKey(user), { subject: user.id, expiresIn: "1h" });
// Unverified: only tells which account to load before isPasswordResetToken checks the signature.
exports.passwordResetSubject = token => jwt.decode(token)?.sub;
exports.isPasswordResetToken = (token, user) => {
    try {
        return jwt.verify(token, passwordResetKey(user), { algorithms: ["HS256"] }).sub === user.id;
    } catch {
        return false;
    }
};
// store refresh token to cookie:
exports.storeRefreshTokenToCookie = (res, refreshToken, cookieConfigs = {}) => {
    const isProduction = process.env.NODE_ENV === "production";
    res.cookie("jwt", refreshToken || "", {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        maxAge: 30 * 24 * 60 * 60 * 1000,
        ...cookieConfigs,
    });
};
