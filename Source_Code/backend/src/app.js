require("dotenv").config();
const express = require("express");
const path = require("node:path");
const app = express();
const PORT = process.env.PORT || 8000;
const sequelize = require("./config/database");
const cors = require("cors");
const credentials = require("./api/middlewares/credentials");
const corsOptions = require("./configs/cors");
const cookieParser = require("cookie-parser");
const bodyParser = require("body-parser");
const { bodyParserUrlencodedConfigs } = require("./configs/bodyParser");
const router = require("./api/routes/index");
const setupSocket = require("./api/socketIo/socket");
const healthRoute = require("./routes/healthRoute");
app.use(credentials);
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(bodyParser.json({ limit: "35mb" }));
app.use(bodyParser.urlencoded(bodyParserUrlencodedConfigs));
app.use('/avatars', express.static(require('./api/services/mediaService').avatarDir, { dotfiles: 'deny', setHeaders: res => res.set('X-Content-Type-Options', 'nosniff') }));
app.use("/uploads", require("./api/middlewares/mediaAccess"), require("./api/middlewares/cloudMedia"), express.static(require("./api/services/mediaService").uploadDir, { dotfiles: "deny", setHeaders: res => res.set("X-Content-Type-Options", "nosniff").set("Cache-Control", "private, no-store") }));
app.use("/health", healthRoute);
// router:
app.use("/v1/api", router);

const frontendDist = process.env.FRONTEND_DIST;
if (frontendDist) {
    app.use(express.static(frontendDist, { index: false }));
    app.get("*", (req, res, next) => {
        const serviceRoute = /^\/(?:v1\/api|socket\.io|uploads|avatars|health|assets)(?:\/|$)/;
        if (serviceRoute.test(req.path) || !req.accepts("html")) return next();
        res.set("Cache-Control", "no-cache").sendFile(path.join(frontendDist, "index.html"));
    });
}
// Error handling:
app.use((error, req, res, next) => {
    console.error(error.name || "RequestError", error.status || 500);
    const status = error.status || 500;
    const message = error.message;
    res.status(status).json({ message: message });
});
sequelize
    .authenticate()
    .then(() => {
    const server = app.listen(PORT, () => {
        console.log(">>>>>>>>>I AM RUNNING IN PORT:" + PORT + "<<<<<<<<<");
    });
    setupSocket(server);
})
    .catch((error) => {
    console.error("Unable to connect to PostgreSQL:", error.message);
    process.exitCode = 1;
});
