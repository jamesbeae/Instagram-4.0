const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const { verifyJWT, optionalJWT } = require("../middlewares/verifyJWT");
const { validateReqBody } = require("../middlewares/validateReqBody");
const {
    updateProfileSchema,
} = require("../validations/userValidation");
// Get all Users route:
router.get("/get-all-users", userController.getAllUsers);

// Get Suggested Users route:
router.get("/get-suggested-users", verifyJWT, require("../controllers/suggestionController").getSuggestedUsers);

// Get User Profile route:
router.get("/get-profile", optionalJWT, userController.getUserProfile);

// Create Follow route:
router.post("/create-follow", verifyJWT, userController.createFollow);

// Delete Follow route:
router.post("/delete-follow", verifyJWT, userController.deleteFollow);

router.patch(
    "/profile",
    verifyJWT,
    validateReqBody(updateProfileSchema),
    userController.updateProfile
);

module.exports = router;
