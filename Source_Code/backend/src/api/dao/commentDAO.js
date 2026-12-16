// CommentDAO (report 3.2.3.3): comments and replies on posts.
const { Op } = require('sequelize');
const { Comment, User } = require('../../database/models');

const withAuthor = [{ model: User, as: 'user' }];
exports.findById = id => Comment.findByPk(id);
exports.findWithAuthor = (id, transaction) => Comment.findByPk(id, { include: [{ model: User, as: 'user' }], transaction });
exports.findWithDetails = id => Comment.findByPk(id, { include: withAuthor });
exports.findByRequest = (userId, requestId) => Comment.findOne({ where: { userId, requestId }, include: [{ model: User, as: 'user' }] });
exports.listForPost = postId => Comment.findAll({ where: { postId }, include: withAuthor, order: [['createdAt', 'DESC']] });
exports.create = (values, transaction) => Comment.create(values, { transaction });
exports.forPosts = (postIds, createdAt) => Comment.findAll({ where: { postId: { [Op.in]: postIds }, ...(createdAt ? { createdAt } : {}) }, attributes: ['postId', 'createdAt'] });
exports.count = where => Comment.count({ where });
