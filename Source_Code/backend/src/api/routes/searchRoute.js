// /search: accounts and posts (FR "Tìm kiếm").
const { Router } = require('express');
const { optionalJWT } = require('../middlewares/verifyJWT');
const search = require('../controllers/searchController');

const router = Router();
router.get('/', optionalJWT, search.search);
module.exports = router;
