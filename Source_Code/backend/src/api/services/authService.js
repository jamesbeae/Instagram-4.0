const { StatusCodes } = require("http-status-codes");
const jwt = require("jsonwebtoken");
const { sequelize } = require("../../database/models");
const userDAO = require("../dao/userDAO");
const { comparePassword, generateAccessToken, generateRefreshToken, hashPassword, storeRefreshTokenToCookie, } = require("../helpers/authHelper");
const { ROLES, roleName, roleView } = require("../helpers/roleHelper");
const httpError = (status, message) => Object.assign(new Error(message), { status });
const serializeUser = (user) => {
    const plainUser = user.get({ plain: true });
    const { passwordHash, refreshToken, role, ...safeUser } = plainUser;
    return {
        ...safeUser,
        role: roleView(role),
        _id: safeUser.id,
    };
};
const findUserById = (id) => userDAO.findById(id);
exports.register = async ({ username, password, email, fullName }) => {
    const [existedEmail, existedUsername] = await Promise.all([
        userDAO.findOne({ where: { email } }),
        userDAO.findOne({ where: { username } }),
    ]);
    if (existedEmail) {
        throw httpError(StatusCodes.CONFLICT, "email");
    }
    if (existedUsername) {
        throw httpError(StatusCodes.CONFLICT, "username");
    }
    try {
        // A new account always starts with the USER role (2.2.2), whatever the client sends.
        const user = await userDAO.create({
            username,
            email,
            fullName,
            passwordHash: await hashPassword(password),
            role: ROLES.USER,
        });
        const createdUser = await findUserById(user.id);
        return {
            status: StatusCodes.CREATED,
            message: "Registered successfully",
            data: serializeUser(createdUser),
        };
    }
    catch (error) {
        if (error.name === "SequelizeUniqueConstraintError") {
            const field = error.errors?.[0]?.path;
            throw httpError(StatusCodes.CONFLICT, field === "email" ? "email" : "username");
        }
        throw error;
    }
};
exports.login = async (res, email, password, requiredRole, forbiddenRole) => {
    const invalidCredentials = field => httpError(StatusCodes.UNAUTHORIZED,
        requiredRole ? "Email or password is incorrect." : field);
    const user = await userDAO.findOne({
        where: { email },
    });
    if (!user) {
        throw invalidCredentials("email");
    }
    if (!user.passwordHash ||
        !(await comparePassword(password, user.passwordHash))) {
        throw invalidCredentials("password");
    }
    if (requiredRole && roleName(user.role) !== requiredRole)
        throw httpError(StatusCodes.FORBIDDEN, "This account does not have administrator access.");
    if (forbiddenRole && roleName(user.role) === forbiddenRole)
        throw httpError(StatusCodes.FORBIDDEN, "Please use the administrator sign-in page for this account.");
    if (user.disabled)
        throw httpError(403, "Account disabled");
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    await user.update({ refreshToken });
    storeRefreshTokenToCookie(res, refreshToken);
    return {
        userInfo: serializeUser(user),
        accessToken,
    };
};
exports.refreshAccessToken = async (res, refreshToken) => {
    if (!refreshToken) {
        throw httpError(StatusCodes.UNAUTHORIZED, "Unauthorized");
    }
    let decoded;
    try {
        decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_CODE);
    }
    catch (error) {
        throw httpError(StatusCodes.FORBIDDEN, "Forbidden");
    }
    const user = await userDAO.findOne({
        where: {
            id: decoded.userInfo?.id,
            refreshToken,
        },
    });
    if (!user || user.disabled) {
        throw httpError(StatusCodes.FORBIDDEN, "Forbidden");
    }
    const accessToken = generateAccessToken(user);
    return {
        status: StatusCodes.OK,
        newAccessToken: accessToken,
        // Keep the old response key because the current frontend reads it.
        refreshToken: accessToken,
    };
};
exports.logout = async (res, userId) => {
    if (userId) {
        await userDAO.update({ refreshToken: null, tokenVersion: sequelize.literal('token_version + 1') }, { where: { id: userId } });
        require('./socialService').disconnectUser(userId);
    }
    storeRefreshTokenToCookie(res, null, { maxAge: 0 });
    return {
        status: StatusCodes.OK,
        message: "Logout successfully",
    };
};
exports.revokeOtherSessions = async (res, userId) => {
    const { accessToken, refreshToken } = await sequelize.transaction(async transaction => {
        const user = await userDAO.findById(userId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!user || user.disabled) throw httpError(StatusCodes.UNAUTHORIZED, 'Session is no longer active');
        const tokenVersion = user.tokenVersion + 1;
        const nextUser = { id: user.id, username: user.username, tokenVersion };
        const accessToken = generateAccessToken(nextUser);
        const refreshToken = generateRefreshToken(nextUser);
        await user.update({ tokenVersion, refreshToken }, { transaction });
        return { accessToken, refreshToken };
    });
    storeRefreshTokenToCookie(res, refreshToken);
    require('./socialService').disconnectUser(userId);
    return { status: StatusCodes.OK, accessToken, message: 'Other sign-in sessions have been signed out.' };
};
exports.getCurrentUser = async (userId) => {
    const user = await findUserById(userId);
    if (!user) {
        throw httpError(StatusCodes.NOT_FOUND, "User not found");
    }
    return serializeUser(user);
};
