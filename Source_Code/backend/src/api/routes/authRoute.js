const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const { validateReqBody } = require("../middlewares/validateReqBody");
const { verifyJWT } = require("../middlewares/verifyJWT");
const {
    signUpSchema,
    loginSchema,
} = require("../validations/authValidation");

///////// user routers:
// Sign up router:
router.post("/sign-up", validateReqBody(signUpSchema), authController.signUp);
router.post("/register", validateReqBody(signUpSchema), authController.signUp);

// Log in router:
router.post("/login", validateReqBody(loginSchema), authController.login);
router.post("/admin/login", validateReqBody(loginSchema), authController.loginAdmin);
// First admin only, and only with the operator's ADMIN_SETUP_TOKEN.
router.get("/admin/setup", authController.adminSetupStatus);
router.post("/admin/setup", authController.adminSetup);

// Log in with Facebook router:
router.post("/login-with-facebook", authController.loginWithFacebook);

// Log out router:
router.post("/logout", verifyJWT, authController.logout);
router.post("/sessions/revoke-others", verifyJWT, authController.revokeOtherSessions);

// Refresh Access Token:
router.get("/refresh-access-token", authController.refreshAccessToken);

// Get current authenticated user:
router.get("/me", verifyJWT, authController.me);

// Password change and recovery. Recovery is limited to five attempts per minute per address and path.
const attempts = new Map();
const limited = (req, res, next) => {
    const now = Date.now(), key = req.ip + '|' + req.path, history = (attempts.get(key) || []).filter(t => now - t < 60000);
    if (history.length >= 5)
        return res.status(429).json({ message: 'Please wait a minute before trying again' });
    history.push(now);
    attempts.set(key, history);
    for (const [k, v] of attempts)
        if (v.every(t => now - t > 60000))
            attempts.delete(k);
    next();
};
router.post("/change-password", verifyJWT, authController.changePassword);
router.post("/forgot-password", limited, authController.forgotPassword);
router.post("/reset-password", limited, authController.resetPassword);

module.exports = router;
