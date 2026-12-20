// /post: publishing, feeds, post detail, saves, behaviour events and audience.
const express = require("express");
const router = express.Router();
const { createPost, deletePost, getPostDetail, updatePost } = require("../controllers/postController");
const { getFeed, getPublicFeed, getFollowingFeed, getRecommended, getStories, getExplore, getReels } = require("../controllers/feedController");
const save = require("../controllers/saveController");
const behavior = require("../controllers/behaviorController");
const visibility = require("../controllers/visibilityController");
const { verifyMember, optionalJWT } = require("../middlewares/verifyJWT");
const { validateReqBody, validateReqParams, validateReqQuery, } = require("../middlewares/validateReqBody");
const { createPostSchema, feedQuerySchema, postIdParamSchema, } = require("../validations/postValidation");

// Create Post:
router.post("/create-post", verifyMember, validateReqBody(createPostSchema), createPost);

// Feeds. These fixed paths come before "/:postId" so they are not read as a post id.
router.get("/feed", optionalJWT, validateReqQuery(feedQuerySchema), getFeed);
router.get("/public-feed", verifyMember, validateReqQuery(feedQuerySchema), getPublicFeed);
router.get("/following", verifyMember, validateReqQuery(feedQuerySchema), getFollowingFeed);
router.get("/recommended", verifyMember, getRecommended);
router.get("/stories", optionalJWT, getStories);
router.get("/explore", optionalJWT, getExplore);
router.get("/reels", optionalJWT, getReels);
// Compatibility route used by the current frontend.
router.get("/get-all-posts", optionalJWT, validateReqQuery(feedQuerySchema), getFeed);

// One post: detail, edit (UC-09) and delete.
router.get("/:postId", optionalJWT, validateReqParams(postIdParamSchema), getPostDetail);
router.patch("/:postId", verifyMember, updatePost);
router.delete("/:postId", verifyMember, validateReqParams(postIdParamSchema), deletePost);

// Saves and behaviour events (VIEW, SHARE) on a post.
router.post("/:postId/save", verifyMember, save.save);
router.delete("/:postId/save", verifyMember, save.unsave);
router.post("/:postId/interaction", verifyMember, behavior.recordPostEvent);

// 3.3.8: the audience of a published post, through VisibilityController.
router.get("/:postId/visibility", verifyMember, visibility.getVisibility);
router.patch("/:postId/visibility", verifyMember, visibility.updateVisibility);

module.exports = router;
