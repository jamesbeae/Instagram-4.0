const express = require("express");
const router = express.Router();
const notificationController = require("../controllers/notificationController");
const { verifyMember } = require("../middlewares/verifyJWT");

// Get the signed-in account's notifications:
router.get(
    "/get-all",
    verifyMember,
    notificationController.getNotifications
);
router.patch("/read-all", verifyMember, notificationController.markAllRead);
router.patch("/:id/read", verifyMember, notificationController.setRead);
router.delete("/:id", verifyMember, notificationController.dismiss);

module.exports = router;
