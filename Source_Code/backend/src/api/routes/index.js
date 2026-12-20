// Every route file serves one URL prefix, so a route is found in the file named after its path.
const { Router } = require("express");
const router = Router();

router.use("/auth", require("./authRoute"));                 // sign-up, sign-in, sessions, password
router.use("/user", require("./userRoute"));                 // profiles, follows, suggestions, activity
router.use("/post", require("./postRoute"));                 // publishing, feeds, saves, audience
router.use("/like", require("./likeRoute"));
router.use("/comment", require("./commentRoute"));
router.use("/groups", require("./groupRoute"));              // relationship groups
router.use("/search", require("./searchRoute"));
router.use("/message", require("./messageRoute"));
router.use("/notification", require("./notificationRoute"));
router.use("/reports", require("./reportRoute"));            // a user reports a post or an account
router.use("/creator", require("./creatorRoute"));           // creator analytics
router.use("/admin", require("./adminRoute"));               // administrator area

module.exports = router;
