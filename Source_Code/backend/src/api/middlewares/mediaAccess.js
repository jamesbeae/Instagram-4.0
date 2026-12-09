const jwt = require('jsonwebtoken'), { Op } = require('sequelize');
const { Post, User, MediaAttachment } = require('../../database/models');
const { storedMedia } = require('../services/mediaService');
const { ROLES } = require('../helpers/roleHelper');
const access = require('../services/accessService');
// Local media follows post visibility. Public uploads remain readable without a login.
module.exports = async (req, res, next) => {
    try {
        const filename = req.path.slice(1);
        if (!/^[0-9a-f-]+\.(jpg|png|webp|gif|mp4|webm)$/.test(filename))
            return res.sendStatus(404);
        const attachments = await MediaAttachment.findAll({
            where: { [Op.or]: [{ localFile: filename }, { assetId: filename }] },
            include: [{ model: Post, as: 'post', required: true }],
        });
        if (!attachments.length)
            return res.sendStatus(404);
        let userId, isAdmin = false;
        const token = req.headers.authorization?.split(' ')[1];
        try {
            if (token) {
                const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_CODE);
                const user = await User.findByPk(decoded.userInfo.id);
                if (user && !user.disabled && user.tokenVersion === (decoded.userInfo.tokenVersion || 0)) {
                    userId = user.id;
                    isAdmin = user.role === ROLES.ADMIN;
                }
            }
            else if (req.cookies.jwt) {
                const decoded = jwt.verify(req.cookies.jwt, process.env.REFRESH_TOKEN_CODE);
                const user = await User.findOne({ where: { id: decoded.userInfo.id, refreshToken: req.cookies.jwt, status: 'HOAT_DONG' } });
                if (user) {
                    userId = user.id;
                    isAdmin = user.role === ROLES.ADMIN;
                }
            }
        }
        catch { }
        for (const attachment of attachments)
            if (isAdmin || await access.canView(attachment.post, userId)) {
                [req.mediaAsset] = storedMedia([attachment]);
                return next();
            }
        return res.sendStatus(404);
    }
    catch (e) {
        next(e);
    }
};
