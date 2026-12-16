// Relation lists, short content feeds, reports, statistics and administration routes.
const { Router } = require('express');
const { verifyJWT, optionalJWT, requireRole } = require('../middlewares/verifyJWT');
const relationship = require('../controllers/relationshipController');
const feed = require('../controllers/feedController');
const report = require('../controllers/reportController');
const statistics = require('../controllers/statisticsController');
const moderation = require('../controllers/moderationController');
const adminUser = require('../controllers/adminUserController');
const user = require('../controllers/userController');

const r = Router();
const admin = [verifyJWT, requireRole('admin')];

r.get('/groups', verifyJWT, relationship.list);
r.get('/groups/eligible-members', verifyJWT, relationship.eligibleMembers);
r.post('/groups', verifyJWT, relationship.create);
r.put('/groups/:id', verifyJWT, relationship.save);
r.patch('/groups/:id', verifyJWT, relationship.rename);
r.post('/groups/:id/members', verifyJWT, relationship.addMember);
r.delete('/groups/:id/members/:userId', verifyJWT, relationship.removeMember);
r.delete('/groups/:id', verifyJWT, relationship.remove);

r.get('/post/stories', optionalJWT, feed.getStories);
r.get('/post/explore', optionalJWT, feed.getExplore);
r.get('/post/reels', optionalJWT, feed.getReels);

r.post('/reports', verifyJWT, report.createReport);
r.get('/creator/analytics', verifyJWT, requireRole('creator', 'admin'), statistics.creatorAnalytics);
r.post('/user/become-creator', verifyJWT, user.becomeCreator);

r.get('/admin/reports', ...admin, report.listReports);
r.patch('/admin/reports/:id', ...admin, report.resolveReport);
r.get('/admin/content', ...admin, moderation.listContent);
r.patch('/admin/content/:id/moderate', ...admin, moderation.moderate);
r.get('/admin/users', ...admin, adminUser.listUsers);
r.patch('/admin/users/:id', ...admin, adminUser.updateUser);
r.get('/admin/actions', ...admin, adminUser.listActions);
r.get('/admin/stats', ...admin, statistics.systemStats);

module.exports = r;
