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
// 3.5.2.6: column names follow the report; the attributes keep the names the API already uses.
// A like belongs to one post or reel and is keyed by (user_id, content_id).
const Like = sequelize.define('Like', {
    userId: { ...uuid(), primaryKey: true },
    postId: { ...uuid(), primaryKey: true, field: 'content_id' },
    createdAt: { type: D.DATE, field: 'liked_at' },
}, { tableName: 'content_likes', underscored: true, updatedAt: false });
// 3.5.2.2: comments are keyed by comment_id and store their content and text in content_id and text.
const Comment = define('Comment', 'comments', { id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'comment_id' }, userId: uuid(), postId: { ...uuid(), field: 'content_id' }, parentCommentId: { type: D.UUID }, content: { type: D.TEXT, allowNull: false, field: 'text' }, requestId: requestId() });
// 3.5.2.5: column names follow the report; the attributes keep the names the API already uses.
const Save = sequelize.define('Save', {
    userId: { ...uuid(), primaryKey: true },
    postId: { ...uuid(), primaryKey: true, field: 'content_id' },
    createdAt: { type: D.DATE, field: 'saved_at' },
}, { tableName: 'saved_posts', underscored: true, updatedAt: false });
// 3.5.2.3 / 3.5.2.12: a direct conversation and its two members; the recipient of a message is the other member.
const Conversation = sequelize.define('Conversation', {
    id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'conversation_id' },
}, { tableName: 'conversations', underscored: true, updatedAt: false });
const ConversationMember = sequelize.define('ConversationMember', {
    conversationId: { type: D.UUID, allowNull: false, primaryKey: true },
    userId: { type: D.UUID, allowNull: false, primaryKey: true },
}, { tableName: 'conversation_members', underscored: true, timestamps: false });
Conversation.hasMany(ConversationMember, { foreignKey: 'conversationId', as: 'members' });
ConversationMember.belongsTo(User, { foreignKey: 'userId', as: 'user' });
// 3.5.2.17: column names follow the report; the attributes keep the names the API already uses.
const Message = define('Message', 'messages', { id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'message_id' }, createdAt: { type: D.DATE, field: 'sent_at' }, conversationId: uuid(), senderId: uuid(), contents: { type: D.TEXT, allowNull: false, field: 'text' }, readAt: D.DATE, deliveryStatus: { type: D.STRING(50), allowNull: false, defaultValue: 'sent' }, requestId: requestId() });
Message.belongsTo(Conversation, { foreignKey: 'conversationId', as: 'conversation' });
// 3.5.2.16: column names follow the report; the attributes keep the names the API already uses.
const Notification = define('Notification', 'notifications', { id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'notification_id' }, senderId: { ...uuid(), field: 'related_user_id' }, receiverId: { ...uuid(), field: 'recipient_id' }, postId: { type: D.UUID, field: 'content_id' }, conversationId: { type: D.UUID }, type: { type: D.STRING(20), field: 'notification_type' }, content: { type: D.TEXT, field: 'text' }, readAt: { type: D.DATE, field: 'read_at' }, read: { type: D.VIRTUAL(D.BOOLEAN, ['readAt']), get() { return this.getDataValue('readAt') != null; } }, deduplicationKey: D.STRING(160) });
// 3.5.2.9: column names follow the report; the attributes keep the names the API already uses.
const Interaction = define('Interaction', 'behavior_events', { id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'event_id' }, createdAt: { type: D.DATE, field: 'occurred_at' }, userId: { ...uuid(), field: 'actor_id' }, postId: { type: D.UUID, field: 'content_id' }, targetUserId: { type: D.UUID }, type: { type: D.STRING(20), field: 'event_type' }, source: { type: D.STRING(50), allowNull: false, defaultValue: 'OTHER' }, requestId: requestId() });
// 3.5.2.11: photos and videos of a post, ordered by sortOrder.
const MediaAttachment = sequelize.define('MediaAttachment', {
    id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'attachment_id' },
    postId: { ...uuid(), field: 'content_id' },
    url: { type: D.STRING(2048), allowNull: false },
    mediaType: { type: D.STRING(10), allowNull: false },
    sortOrder: { type: D.SMALLINT, allowNull: false },
    localFile: D.STRING(120),
    assetId: D.STRING(120),
    publicId: D.STRING(255),
    deliveryType: D.STRING(20),
}, { tableName: 'media_attachments', underscored: true, timestamps: false });
Post.hasMany(MediaAttachment, { foreignKey: 'postId', as: 'attachments' });
MediaAttachment.belongsTo(Post, { foreignKey: 'postId', as: 'post' });
Post.hasMany(Like, { foreignKey: 'postId', as: 'likes' });
Post.hasMany(Comment, { foreignKey: 'postId', as: 'comments' });
Post.hasMany(Save, { foreignKey: 'postId', as: 'saves' });
Comment.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Comment.belongsTo(Comment, { foreignKey: 'parentCommentId', as: 'parentComment' });
Like.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Save.belongsTo(Post, { foreignKey: 'postId', as: 'post' });
Notification.belongsTo(User, { foreignKey: 'senderId', as: 'sender' });
// 3.5.2.7: relation lists are keyed by group_id.
const Group = define('Group', 'relationship_groups', { id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'group_id' }, ownerId: uuid(), name: D.STRING(100) });
// 3.5.2.13: joined_at records when the account was added to the list.
// 3.5.2.13: a member appears once per group; (group_id, user_id) is the primary key.
const GroupMember = sequelize.define('GroupMember', {
    groupId: { ...uuid(), primaryKey: true },
    userId: { ...uuid(), primaryKey: true },
    createdAt: { type: D.DATE, field: 'joined_at' },
}, { tableName: 'group_members', underscored: true, updatedAt: false });
// 3.5.2.1: column names follow the report; the attributes keep the names the API already uses.
const Report = define('Report', 'violation_reports', { id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'report_id' }, createdAt: { type: D.DATE, field: 'submitted_at' }, reporterId: uuid(), postId: { type: D.UUID, field: 'content_id' }, targetUserId: { type: D.UUID, field: 'reported_user_id' }, reason: D.STRING(255), description: D.TEXT, status: { type: D.STRING(20), defaultValue: 'pending' }, requestId: requestId() });
Report.belongsTo(User, { foreignKey: 'reporterId', as: 'reporter' });
Report.belongsTo(User, { foreignKey: 'targetUserId', as: 'targetUser' });
Report.belongsTo(Post, { foreignKey: 'postId', as: 'post' });
// 3.5.2.4: the administrator's conclusion of a report (at most one per report).
const ReportResolution = sequelize.define('ReportResolution', {
    id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'resolution_id' },
    reportId: uuid(),
    reviewerId: uuid(),
    decision: { type: D.STRING(50), allowNull: false },
    actionTaken: { type: D.STRING(255), allowNull: false },
    resolutionReason: { type: D.TEXT, allowNull: false },
    resolvedAt: { type: D.DATE, allowNull: false, defaultValue: D.NOW },
}, { tableName: 'report_resolutions', underscored: true, timestamps: false });
Report.hasOne(ReportResolution, { foreignKey: 'reportId', as: 'resolution' });
ReportResolution.belongsTo(Report, { foreignKey: 'reportId', as: 'report' });
ReportResolution.belongsTo(User, { foreignKey: 'reviewerId', as: 'reviewer' });
// 3.5.2.14: column names follow the report; the attributes keep the names the API already uses.
const AdminAction = define('AdminAction', 'admin_actions', { id: { type: D.UUID, defaultValue: D.UUIDV4, primaryKey: true, field: 'action_id' }, createdAt: { type: D.DATE, field: 'occurred_at' }, adminId: uuid(), targetUserId: D.UUID, reportId: D.UUID, action: { type: D.STRING(40), allowNull: false, field: 'action_type' }, contentId: { type: D.UUID, field: 'content_id' }, previousValue: D.TEXT, newValue: D.TEXT, reason: { type: D.TEXT, allowNull: false }, details: { type: D.JSONB, allowNull: false, defaultValue: {} } });
AdminAction.belongsTo(User, { foreignKey: 'adminId', as: 'admin' });
AdminAction.belongsTo(User, { foreignKey: 'targetUserId', as: 'targetUser' });
AdminAction.belongsTo(Report, { foreignKey: 'reportId', as: 'report' });
Group.hasMany(GroupMember, { foreignKey: 'groupId', as: 'members' });
// The relation list a group-only post is shared with (its name is shown to the author only).
Post.belongsTo(Group, { foreignKey: 'groupId', as: 'group' });
GroupMember.belongsTo(User, { foreignKey: 'userId', as: 'user' });
module.exports = { MediaAttachment, Group, GroupMember, Report, ReportResolution, Conversation, ConversationMember, AdminAction, sequelize, User, Follow, Post, Like, Comment, Save, Message, Notification, Interaction };
