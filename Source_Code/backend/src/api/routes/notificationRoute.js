const express = require("express");
const router = express.Router();
const notificationController = require("../controllers/notificationController");
const { verifyMember } = require("../middlewares/verifyJWT");

// Get all Users route:
router.get(
    "/get-all",
    verifyMember,
    notificationController.getNotifications
);

module.exports = router;
