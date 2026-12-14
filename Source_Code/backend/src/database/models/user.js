const { DataTypes } = require("sequelize");
module.exports = (sequelize) => sequelize.define("User", {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    username: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
    },
    email: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
        validate: { isEmail: true },
    },
    passwordHash: {
        type: DataTypes.STRING,
        allowNull: true,
        field: "password_hash",
    },
    fullName: {
        type: DataTypes.STRING(120),
        allowNull: false,
        field: "full_name",
    },
    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "HOAT_DONG",
        validate: { isIn: [["HOAT_DONG", "BI_KHOA"]] },
    },
    // Read-only view of status kept for the existing API field `disabled`.
    disabled: {
        type: DataTypes.VIRTUAL(DataTypes.BOOLEAN, ["status"]),
        get() {
            const status = this.getDataValue("status");
            return status === undefined ? undefined : status !== "HOAT_DONG";
        },
    },
    tokenVersion: { type: DataTypes.INTEGER, defaultValue: 0 },
    bio: DataTypes.TEXT,
    avatar: DataTypes.TEXT,
    refreshToken: {
        type: DataTypes.TEXT,
        field: "refresh_token",
    },
    role: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "USER",
        validate: { isIn: [["USER", "CREATOR", "ADMIN"]] },
    },
}, { tableName: "users", underscored: true });
