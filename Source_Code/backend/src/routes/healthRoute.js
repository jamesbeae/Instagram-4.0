const express = require("express");
const sequelize = require("../config/database");

const router = express.Router();

router.get("/", async (req, res) => {
    try {
        await sequelize.authenticate();
        const recommendation = process.env.RECOMMENDATION_MANAGED === 'true'
            ? await require('../api/services/recommendationService').health()
            : undefined;
        res.status(200).json({
            status: "ok",
            database: "connected",
            timestamp: new Date().toISOString(),
            recommendation,
        });
    } catch (error) {
        res.status(503).json({
            status: "error",
            database: "disconnected",
            message: error.message,
        });
    }
});

module.exports = router;
