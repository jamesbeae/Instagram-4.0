// Search, For you, saves, behaviour events, post edits and audience, profile, password and notification routes.
const { Router } = require('express');
const { verifyJWT, verifyMember, optionalJWT } = require('../middlewares/verifyJWT');
const search = require('../controllers/searchController');
const feed = require('../controllers/feedController');
const save = require('../controllers/saveController');
const behavior = require('../controllers/behaviorController');
const post = require('../controllers/postController');
const visibility = require('../controllers/visibilityController');
const user = require('../controllers/userController');
const auth = require('../controllers/authController');
const notification = require('../controllers/notificationController');

const router = Router();
router.get('/search', optionalJWT, search.search);
router.get('/post/recommended', verifyMember, feed.getRecommended);
router.post('/post/:postId/save', verifyMember, save.save);
router.delete('/post/:postId/save', verifyMember, save.unsave);
router.post('/post/:postId/interaction', verifyMember, behavior.recordPostEvent);
router.patch('/post/:postId', verifyMember, post.updatePost);
// 3.3.8: the audience of a published post, through VisibilityController.
router.get('/post/:postId/visibility', verifyMember, visibility.getVisibility);
router.patch('/post/:postId/visibility', verifyMember, visibility.updateVisibility);
router.patch('/user/me', verifyMember, user.updateMe);
router.post('/auth/change-password', verifyJWT, auth.changePassword);
router.patch('/notification/read-all', verifyMember, notification.markAllRead);
router.patch('/notification/:id/read', verifyMember, notification.setRead);
router.delete('/notification/:id', verifyMember, notification.dismiss);
router.get('/user/activity', verifyMember, behavior.activity);
module.exports = router;
