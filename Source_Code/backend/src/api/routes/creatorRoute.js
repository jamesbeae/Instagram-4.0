// /creator: statistics of a content creator's own posts.
const { Router } = require('express');
const { verifyJWT, requireRole } = require('../middlewares/verifyJWT');
const statistics = require('../controllers/statisticsController');

const router = Router();
router.get('/analytics', verifyJWT, requireRole('creator'), statistics.creatorAnalytics);
module.exports = router;
