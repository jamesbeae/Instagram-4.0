// /groups: relationship groups used as a post audience (UC-17).
const { Router } = require('express');
const { verifyMember } = require('../middlewares/verifyJWT');
const relationship = require('../controllers/relationshipController');

const router = Router();
router.get('/', verifyMember, relationship.list);
router.get('/eligible-members', verifyMember, relationship.eligibleMembers);
router.post('/', verifyMember, relationship.create);
router.put('/:id', verifyMember, relationship.save);
router.patch('/:id', verifyMember, relationship.rename);
router.post('/:id/members', verifyMember, relationship.addMember);
router.delete('/:id/members/:userId', verifyMember, relationship.removeMember);
router.delete('/:id', verifyMember, relationship.remove);
module.exports = router;
