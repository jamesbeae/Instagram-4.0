const { Router } = require("express");
const { createComment, getComments, likeComment, unlikeComment, deleteComment } = require("../controllers/commentController");
const { verifyJWT, optionalJWT } = require("../middlewares/verifyJWT");
const { validateReqBody } = require("../middlewares/validateReqBody");
const { createCommentValidation, updateCommentValidation } = require("../validations/commentValidation");
const router = Router();
// Create Comment:
router.post("/create-comment", verifyJWT, validateReqBody(createCommentValidation), createComment);
// Get Comments:
router.get("/get-comments", optionalJWT, getComments);
router.post("/:commentId/like", verifyJWT, likeComment);
router.delete("/:commentId/like", verifyJWT, unlikeComment);
router.patch("/:commentId", verifyJWT, validateReqBody(updateCommentValidation), require("../controllers/commentController").updateComment);
router.delete("/:commentId", verifyJWT, deleteComment);
module.exports = router;
