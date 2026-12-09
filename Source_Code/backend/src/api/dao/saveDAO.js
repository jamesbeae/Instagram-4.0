// SaveDAO (report 3.2.3.3): posts an account saved.
const { Op } = require('sequelize');
const { Save, Post } = require('../../database/models');

exports.save = (userId, postId, transaction) => Save.findOrCreate({ where: { userId, postId }, transaction });
exports.unsave = (userId, postId, transaction) => Save.destroy({ where: { userId, postId }, transaction });
exports.listForUser = (userId, postIncludes) => Save.findAll({ where: { userId }, include: [{ model: Post, as: 'post', include: postIncludes }], order: [['createdAt', 'DESC']] });
exports.forPosts = (postIds, createdAt) => Save.findAll({ where: { postId: { [Op.in]: postIds }, ...(createdAt ? { createdAt } : {}) }, attributes: ['postId', 'createdAt'] });
exports.count = where => Save.count({ where });
