// LikeDAO (report 3.2.3.3): likes on posts and comments.
const { Op } = require('sequelize');
const { Like } = require('../../database/models');

exports.likePost = (userId, postId, transaction) => Like.findOrCreate({ where: { userId, postId }, transaction });
exports.unlikePost = (userId, postId, transaction) => Like.destroy({ where: { userId, postId }, transaction });
exports.likeComment = (userId, commentId, transaction) => Like.findOrCreate({ where: { userId, commentId }, defaults: { postId: null }, transaction });
exports.unlikeComment = (userId, commentId, transaction) => Like.destroy({ where: { userId, commentId }, transaction });
exports.forPosts = (postIds, createdAt) => Like.findAll({ where: { postId: { [Op.in]: postIds }, ...(createdAt ? { createdAt } : {}) }, attributes: ['postId', 'createdAt'] });
exports.count = where => Like.count({ where });
