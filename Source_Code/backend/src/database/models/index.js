const sequelize = require("../../config/database");
const createUser = require("./user");
const createFollow = require("./follow");
const createPost = require("./post");
const User = createUser(sequelize);
const Follow = createFollow(sequelize);
const Post = createPost(sequelize);
User.hasMany(Post, { foreignKey: "userId", as: "posts" });
Post.belongsTo(User, { foreignKey: "userId", as: "user" });
User.belongsToMany(User, {
    through: Follow,
    as: "followers",
    foreignKey: "followingId",
    otherKey: "followerId",
});
User.belongsToMany(User, {
    through: Follow,
    as: "followings",
    foreignKey: "followerId",
    otherKey: "followingId",
});
const { DataTypes: D } = require('sequelize');
const uuid = () => ({ type: D.UUID, allowNull: false });
// request_id: client retry key, unique per actor (3.5.3).
const requestId = () => ({ type: D.UUID, allowNull: false, defaultValue: D.UUIDV4 });
const define = (name, tableName, fields) => sequelize.define(name, {
    id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true }, ...fields
}, { tableName, underscored: true });
const Like = define('Like', 'likes', { userId: uuid(), postId: { type: D.UUID }, commentId: { type: D.UUID } });
const Comment = define('Comment', 'comments', { userId: uuid(), postId: uuid(), parentCommentId: { type: D.UUID }, content: { type: D.TEXT, allowNull: false }, requestId: requestId() });
const Save = define('Save', 'saves', { userId: uuid(), postId: uuid() });
const Message = define('Message', 'messages', { senderId: uuid(), receiverId: uuid(), contents: { type: D.TEXT, allowNull: false }, readAt: D.DATE, requestId: requestId() });
const Notification = define('Notification', 'notifications', { senderId: uuid(), receiverId: uuid(), postId: { type: D.UUID }, type: D.STRING(20), content: D.TEXT, read: { type: D.BOOLEAN, defaultValue: false } });
const Interaction = define('Interaction', 'interactions', { userId: uuid(), postId: { type: D.UUID }, targetUserId: { type: D.UUID }, type: D.STRING(20), requestId: requestId() });
Post.hasMany(Like, { foreignKey: 'postId', as: 'likes' });
Post.hasMany(Comment, { foreignKey: 'postId', as: 'comments' });
Post.hasMany(Save, { foreignKey: 'postId', as: 'saves' });
Comment.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Comment.hasMany(Like, { foreignKey: 'commentId', as: 'likes' });
Comment.belongsTo(Comment, { foreignKey: 'parentCommentId', as: 'parentComment' });
Like.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Save.belongsTo(Post, { foreignKey: 'postId', as: 'post' });
Notification.belongsTo(User, { foreignKey: 'senderId', as: 'sender' });
const Group = define('Group', 'groups', { ownerId: uuid(), name: D.STRING(100) });
const GroupMember = define('GroupMember', 'group_members', { groupId: uuid(), userId: uuid() });
const Report = define('Report', 'reports', { reporterId: uuid(), postId: D.UUID, targetUserId: D.UUID, reason: D.STRING(2000), status: { type: D.STRING(20), defaultValue: 'CHO_XU_LY' }, requestId: requestId() });
// 3.5.2.4: the administrator's conclusion of a report (at most one per report).
const ReportResolution = sequelize.define('ReportResolution', {
    id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true },
    reportId: uuid(),
    reviewerId: D.UUID,
    decision: { type: D.STRING(50), allowNull: false },
    actionTaken: { type: D.STRING(255), allowNull: false },
    resolutionReason: { type: D.TEXT, allowNull: false },
    resolvedAt: { type: D.DATE, allowNull: false, defaultValue: D.NOW },
}, { tableName: 'report_resolutions', underscored: true, timestamps: false });
Report.hasOne(ReportResolution, { foreignKey: 'reportId', as: 'resolution' });
ReportResolution.belongsTo(Report, { foreignKey: 'reportId', as: 'report' });
ReportResolution.belongsTo(User, { foreignKey: 'reviewerId', as: 'reviewer' });
const PasswordReset = define('PasswordReset', 'password_resets', { userId: uuid(), tokenHash: D.STRING(64), expiresAt: D.DATE });
const AdminAction = define('AdminAction', 'admin_actions', { adminId: uuid(), targetUserId: D.UUID, reportId: D.UUID, action: { type: D.STRING(40), allowNull: false }, details: { type: D.JSONB, allowNull: false, defaultValue: {} } });
AdminAction.belongsTo(User, { foreignKey: 'adminId', as: 'admin' });
AdminAction.belongsTo(User, { foreignKey: 'targetUserId', as: 'targetUser' });
AdminAction.belongsTo(Report, { foreignKey: 'reportId', as: 'report' });
Group.hasMany(GroupMember, { foreignKey: 'groupId', as: 'members' });
GroupMember.belongsTo(User, { foreignKey: 'userId', as: 'user' });
module.exports = { Group, GroupMember, Report, ReportResolution, PasswordReset, AdminAction, sequelize, User, Follow, Post, Like, Comment, Save, Message, Notification, Interaction };
