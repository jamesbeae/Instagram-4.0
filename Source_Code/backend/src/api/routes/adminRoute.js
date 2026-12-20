// /admin: the administrator area. Every route needs an administrator session.
const { Router } = require('express');
const { verifyJWT, requireRole } = require('../middlewares/verifyJWT');
const report = require('../controllers/reportController');
const statistics = require('../controllers/statisticsController');
const moderation = require('../controllers/moderationController');
const adminUser = require('../controllers/adminUserController');

const router = Router();
const admin = [verifyJWT, requireRole('admin')];

// Violation reports (UC-29).
router.get('/reports', ...admin, report.listReports);
router.patch('/reports/:id', ...admin, report.resolveReport);
// Content moderation.
router.get('/content', ...admin, moderation.listContent);
router.patch('/content/:id/moderate', ...admin, moderation.moderate);
// Accounts, roles and the activity log.
router.get('/users', ...admin, adminUser.listUsers);
router.patch('/users/:id', ...admin, adminUser.updateUser);
router.get('/actions', ...admin, adminUser.listActions);
// System statistics.
router.get('/stats', ...admin, statistics.systemStats);
module.exports = router;
