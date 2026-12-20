const express = require("express");
const router = express.Router();
// const userController = require("../controllers/userController");
const messageController = require("../controllers/messageController");
const { verifyMember } = require("../middlewares/verifyJWT");

router.get("/inbox", verifyMember, messageController.getInbox);
router.get("/recipient", verifyMember, messageController.getRecipient);
router.post("/read", verifyMember, messageController.markRead);
router.get("", verifyMember, messageController.getMessages);

module.exports = router;
