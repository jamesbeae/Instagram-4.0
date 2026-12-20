require('dotenv').config();
const jwt = require('jsonwebtoken');
const userDAO = require('../dao/userDAO');
const { roleName } = require('../helpers/roleHelper');
exports.verifyJWT = async (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token)
        return res.status(401).json({ message: 'Authentication required' });
    let decoded;
    try {
        decoded = jwt.verify(token, process.env.ACCESS_TOKEN_CODE);
    }
    catch {
        return res.status(401).json({ code: 'TOKEN_EXPIRED', message: 'Invalid or expired access token' });
    }
    try {
        const user = await userDAO.findById(decoded.userInfo?.id);
        if (!user || user.disabled || (decoded.userInfo.tokenVersion || 0) !== user.tokenVersion)
            return res.status(401).json({ message: 'Session revoked' });
        req.currentUser = { id: user.id, username: user.username, role: roleName(user.role) };
        next();
    }
    catch (e) {
        next(e);
    }
};
exports.optionalJWT = (req, res, next) => req.headers.authorization ? exports.verifyJWT(req, res, next) : next();
exports.requireRole = (...roles) => (req, res, next) => roles.includes(req.currentUser?.role) ? next() : res.status(403).json({ message: 'Permission denied' });
// Report 2.1: the administrator is an actor of its own and works in the admin area only. Posting,
// interacting, following, groups, messages, notifications and reports are functions of users and
// content creators, so an administrator's session is refused there.
exports.forbidAdmin = (req, res, next) => req.currentUser?.role === 'admin'
    ? res.status(403).json({ code: 'ADMIN_NOT_ALLOWED', message: 'Administrator accounts can only use the admin area.' })
    : next();
exports.verifyMember = [exports.verifyJWT, exports.forbidAdmin];
