const express = require("express");
const router = express.Router();
const notificationController = require("../controllers/notificationController");
const { verifyJWT } = require("../middlewares/verifyJWT");

// Get all Users route:
router.get(
    "/get-all",
    verifyJWT,
    notificationController.getNotifications
);

module.exports = router;
