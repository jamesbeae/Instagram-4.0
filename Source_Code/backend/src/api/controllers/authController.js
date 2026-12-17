// AuthController (report 3.2.1.2): sign-up, sign-in, sessions and passwords.
const Joi = require("joi");
const authService = require("../services/authService");
const passwordService = require("../services/passwordService");
const { handle } = require("./respond");
const s = require("../services/socialService");
const adminSetupService = require("../services/adminSetupService");

const changePasswordSchema = Joi.object({ currentPassword: Joi.string().required(), newPassword: Joi.string().min(8).max(128).required() });
const forgotSchema = Joi.object({ email: Joi.string().email().required() });
const resetSchema = Joi.object({ token: Joi.string().pattern(/^[\w-]+\.[\w-]+\.[\w-]+$/).max(1024).required(), password: Joi.string().min(8).max(128).required() });

exports.changePassword = handle(req => {
    const { currentPassword, newPassword } = s.parse(changePasswordSchema, req.body);
    return passwordService.changePassword(req.currentUser.id, currentPassword, newPassword);
});
exports.forgotPassword = handle(req => passwordService.requestReset(s.parse(forgotSchema, req.body).email));
exports.resetPassword = handle(req => {
    const { token, password } = s.parse(resetSchema, req.body);
    return passwordService.resetPassword(token, password);
});

// Sign up
exports.signUp = async (req, res, next) => {
    try {
        const result = await authService.register(req.body);
        res.status(result.status).json(result);
    } catch (error) {
        next(error);
    }
};

// Log in
const login = (requiredRole, forbiddenRole) => async (req, res, next) => {
    const { email, password } = req.body;
    try {
        const result = await authService.login(
            res,
            email,
            password,
            requiredRole,
            forbiddenRole
        );
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
};
exports.login = login(undefined, "admin");
exports.loginAdmin = login("admin");

// Login with Facebook:
exports.loginWithFacebook = async (req, res, next) => {
    const error = new Error("Facebook login is not configured yet");
    error.status = 501;
    next(error);
};

// Log out:
exports.logout = async (req, res, next) => {
    try {
        const result = await authService.logout(
            res,
            req.currentUser.id
        );
        req.currentUser = null;
        res.status(result.status).json(result);
    } catch (error) {
        next(error);
    }
};
exports.revokeOtherSessions = async (req, res, next) => {
    try {
        const result = await authService.revokeOtherSessions(res, req.currentUser.id);
        res.status(result.status).json(result);
    } catch (error) {
        next(error);
    }
};

// refresh access token:
exports.refreshAccessToken = async (req, res, next) => {
    try {
        const result = await authService.refreshAccessToken(
            res,
            req.cookies?.jwt
        );
        res.status(result.status).json(result);
    } catch (error) {
        next(error);
    }
};

// Current authenticated user:
exports.me = async (req, res, next) => {
    try {
        const userInfo = await authService.getCurrentUser(
            req.currentUser.id
        );

        res.set({
            "Cache-Control": "no-store, no-cache, must-revalidate, private",
            Pragma: "no-cache",
            Expires: "0",
        });

        res.status(200).json({ userInfo });
    } catch (error) {
        next(error);
    }
};

// First-administrator setup page (/admin/setup).
exports.adminSetupStatus = handle(() => adminSetupService.status());
exports.adminSetup = handle(req => adminSetupService.setup(req.body));
