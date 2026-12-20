const { Router } = require("express");
const { createComment, getComments, deleteComment } = require("../controllers/commentController");
const { verifyMember, optionalJWT } = require("../middlewares/verifyJWT");
const { validateReqBody } = require("../middlewares/validateReqBody");
const { createCommentValidation, updateCommentValidation } = require("../validations/commentValidation");
const router = Router();
// Create Comment:
router.post("/create-comment", verifyMember, validateReqBody(createCommentValidation), createComment);
// Get Comments:
router.get("/get-comments", optionalJWT, getComments);
router.patch("/:commentId", verifyMember, validateReqBody(updateCommentValidation), require("../controllers/commentController").updateComment);
router.delete("/:commentId", verifyMember, deleteComment);
module.exports = router;
