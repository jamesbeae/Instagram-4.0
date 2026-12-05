const { StatusCodes } = require("http-status-codes");
const jwt = require("jsonwebtoken");
const { Role, User, sequelize } = require("../../database/models");
const { comparePassword, generateAccessToken, generateRefreshToken, hashPassword, storeRefreshTokenToCookie, } = require("../helpers/authHelper");
const httpError = (status, message) => Object.assign(new Error(message), { status });
const userInclude = [
    {
        model: Role,
        as: "role",
        attributes: ["id", "name"],
    },
];
const serializeUser = (user) => {
    const plainUser = user.get({ plain: true });
    const { passwordHash, refreshToken, roleId, ...safeUser } = plainUser;
    return {
        ...safeUser,
        _id: safeUser.id,
    };
};
const findUserById = (id) => User.findByPk(id, {
    include: userInclude,
});
exports.register = async ({ username, password, email, fullName }) => {
    const [existedEmail, existedUsername] = await Promise.all([
        User.findOne({ where: { email } }),
        User.findOne({ where: { username } }),
    ]);
    if (existedEmail) {
        throw httpError(StatusCodes.CONFLICT, "email");
    }
    if (existedUsername) {
        throw httpError(StatusCodes.CONFLICT, "username");
    }
    const defaultRole = await Role.findOne({ where: { name: "user" } });
    if (!defaultRole) {
        throw httpError(StatusCodes.INTERNAL_SERVER_ERROR, "Default user role is missing. Run database seeders first.");
    }
    try {
        const user = await User.create({
            username,
            email,
            fullName,
            passwordHash: await hashPassword(password),
            roleId: defaultRole.id,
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
    const user = await User.findOne({
        where: { email },
        include: userInclude,
    });
    if (!user) {
        throw invalidCredentials("email");
    }
    if (!user.passwordHash ||
        !(await comparePassword(password, user.passwordHash))) {
        throw invalidCredentials("password");
    }
    if (requiredRole && user.role?.name !== requiredRole)
        throw httpError(StatusCodes.FORBIDDEN, "This account does not have administrator access.");
    if (forbiddenRole && user.role?.name === forbiddenRole)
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
    const user = await User.findOne({
        where: {
            id: decoded.userInfo?.id,
            refreshToken,
        },
        include: userInclude,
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
        // Bump tokenVersion so access tokens issued before logout stop working immediately.
        await User.update({ refreshToken: null, tokenVersion: sequelize.literal('token_version + 1') }, { where: { id: userId } });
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
        const user = await User.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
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
