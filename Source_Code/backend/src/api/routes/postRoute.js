const express = require("express");
const router = express.Router();
const { createPost, deletePost, getPostDetail } = require("../controllers/postController");
const { getFeed, getPublicFeed, getFollowingFeed } = require("../controllers/feedController");
const { verifyJWT, optionalJWT } = require("../middlewares/verifyJWT");
const { validateReqBody, validateReqParams, validateReqQuery, } = require("../middlewares/validateReqBody");
const { createPostSchema, feedQuerySchema, postIdParamSchema, } = require("../validations/postValidation");
// Create Post:
router.post("/create-post", verifyJWT, validateReqBody(createPostSchema), createPost);
router.get("/feed", optionalJWT, validateReqQuery(feedQuerySchema), getFeed);
router.get("/public-feed", verifyJWT, validateReqQuery(feedQuerySchema), getPublicFeed);
router.get("/following", verifyJWT, validateReqQuery(feedQuerySchema), getFollowingFeed);
// Compatibility route used by the current frontend.
router.get("/get-all-posts", optionalJWT, validateReqQuery(feedQuerySchema), getFeed);
router.get("/:postId", optionalJWT, validateReqParams(postIdParamSchema), getPostDetail);
router.delete("/:postId", verifyJWT, validateReqParams(postIdParamSchema), deletePost);
module.exports = router;
