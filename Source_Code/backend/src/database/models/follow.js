const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
    sequelize.define(
        "Follow",
        {
            followerId: {
                type: DataTypes.UUID,
                allowNull: false,
                field: "follower_id",
                primaryKey: true,
            },
            followingId: {
                type: DataTypes.UUID,
                allowNull: false,
                field: "followed_user_id",
                primaryKey: true,
            },
            // 3.5.2.15: the time the follow started.
            createdAt: { type: DataTypes.DATE, field: "followed_at" },
        },
        { tableName: "follows", underscored: true }
    );
