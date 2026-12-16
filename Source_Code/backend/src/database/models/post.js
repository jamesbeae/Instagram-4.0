const { DataTypes } = require("sequelize");
module.exports = (sequelize) => sequelize.define("Post", {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        field: "content_id",
    },
    userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "author_id",
    },
    kind: { type: DataTypes.STRING, defaultValue: "POST", field: "content_type" },
    expiresAt: DataTypes.DATE,
    visibility: { type: DataTypes.STRING, defaultValue: "public" },
    groupId: DataTypes.UUID,
    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "active",
    },
    // Read-only view of status kept for the existing API field `hidden`.
    hidden: {
        type: DataTypes.VIRTUAL(DataTypes.BOOLEAN, ["status"]),
        get() {
            const status = this.getDataValue("status");
            return status === undefined ? undefined : status !== "active";
        },
    },
    requestId: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4 },
    content: {
        type: DataTypes.TEXT,
        allowNull: false,
        defaultValue: "",
        field: "text",
    },
    // 3.5.2.8: the publication time is stored in published_at.
    createdAt: { type: DataTypes.DATE, field: "published_at" },
}, { tableName: "content", underscored: true });
