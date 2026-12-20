// /reports: a user or content creator reports a post or an account (UC-23).
const { Router } = require('express');
const { verifyMember } = require('../middlewares/verifyJWT');
const report = require('../controllers/reportController');

const router = Router();
router.post('/', verifyMember, report.createReport);
module.exports = router;
