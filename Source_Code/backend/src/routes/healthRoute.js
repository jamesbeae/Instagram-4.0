const express = require("express");
const sequelize = require("../config/database");

const ranker = require('../api/services/recommendationService');
const router = express.Router();

router.get("/", async (req, res) => {
    try {
        await sequelize.authenticate();
        const recommendation = {
            model: await ranker.health(),
            status: process.env.RECOMMENDATION_SERVICE_URL ? 'external_configured' : 'external_not_configured',
        };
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
