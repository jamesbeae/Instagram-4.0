const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const { verifyMember, optionalJWT } = require("../middlewares/verifyJWT");
const { validateReqBody } = require("../middlewares/validateReqBody");
const {
    updateProfileSchema,
} = require("../validations/userValidation");
// Get all Users route:
router.get("/get-all-users", userController.getAllUsers);

// Get Suggested Users route:
router.get("/get-suggested-users", verifyMember, require("../controllers/suggestionController").getSuggestedUsers);

// Get User Profile route:
router.get("/get-profile", optionalJWT, userController.getUserProfile);

// Create Follow route:
router.post("/create-follow", verifyMember, userController.createFollow);

// Delete Follow route:
router.post("/delete-follow", verifyMember, userController.deleteFollow);

router.patch(
    "/profile",
    verifyMember,
    validateReqBody(updateProfileSchema),
    userController.updateProfile
);
router.patch("/me", verifyMember, userController.updateMe);

// The signed-in account's own activity history:
router.get("/activity", verifyMember, require("../controllers/behaviorController").activity);

module.exports = router;
