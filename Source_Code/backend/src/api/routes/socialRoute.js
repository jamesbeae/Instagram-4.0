// Search, For you, saves, behaviour events, post edits and audience, profile, password and notification routes.
const { Router } = require('express');
const { verifyJWT, optionalJWT } = require('../middlewares/verifyJWT');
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
router.get('/post/recommended', verifyJWT, feed.getRecommended);
router.post('/post/:postId/save', verifyJWT, save.save);
router.delete('/post/:postId/save', verifyJWT, save.unsave);
router.post('/post/:postId/interaction', verifyJWT, behavior.recordPostEvent);
router.patch('/post/:postId', verifyJWT, post.updatePost);
// 3.3.8: the audience of a published post, through VisibilityController.
router.get('/post/:postId/visibility', verifyJWT, visibility.getVisibility);
router.patch('/post/:postId/visibility', verifyJWT, visibility.updateVisibility);
router.patch('/user/me', verifyJWT, user.updateMe);
router.post('/auth/change-password', verifyJWT, auth.changePassword);
router.patch('/notification/read-all', verifyJWT, notification.markAllRead);
router.patch('/notification/:id/read', verifyJWT, notification.setRead);
router.delete('/notification/:id', verifyJWT, notification.dismiss);
router.get('/user/activity', verifyJWT, behavior.activity);
module.exports = router;
