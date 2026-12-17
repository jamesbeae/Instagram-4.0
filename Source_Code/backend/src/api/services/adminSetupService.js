// First-administrator setup: shared by the operator CLI (scripts/bootstrap-admin.cjs) and the /admin/setup page.
// An admin can be created this way only while no active admin exists; later admins are granted in Moderation.
const crypto = require('node:crypto');
const Joi = require('joi');
const { hashPassword } = require('../helpers/authHelper');
const { signUpSchema } = require('../validations/authValidation');
const { ROLES } = require('../helpers/roleHelper');
const { sequelize, User, AdminAction } = require('../../database/models');
const s = require('./socialService');

// The setup page is off unless the operator sets a long, random ADMIN_SETUP_TOKEN (Render generates one).
const MIN_TOKEN_LENGTH = 24;
const configuredToken = () => {
    const token = (process.env.ADMIN_SETUP_TOKEN || '').trim();
    return token.length >= MIN_TOKEN_LENGTH ? token : null;
};

exports.accountSchema = signUpSchema.keys({
    username: Joi.string().trim().min(3).max(30).required(),
    fullName: Joi.string().trim().min(3).max(100).required(),
    password: Joi.string().min(12).max(72, 'utf8').required(),
});
const setupSchema = exports.accountSchema.keys({ setupToken: Joi.string().max(512).required() });

const activeAdminCount = transaction => User.count({ where: { role: ROLES.ADMIN, status: 'active' }, transaction });

// Compare without revealing, through timing, how much of the code matched.
const tokenMatches = (given, expected) => {
    const a = crypto.createHash('sha256').update(String(given)).digest();
    const b = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(a, b);
};

// Creates the first admin, or throws 409 when an active admin already exists.
exports.createFirstAdmin = async ({ username, email, fullName, password }, source) => {
    const passwordHash = await hashPassword(password);
    try {
        await sequelize.transaction(async transaction => {
            // Serialise concurrent attempts so they cannot both create an admin.
            await sequelize.query("SELECT pg_advisory_xact_lock(hashtext('bootstrap-admin'))", { transaction });
            if (await activeAdminCount(transaction))
                throw s.error(409, 'An administrator already exists. Ask them to grant admin access in Moderation → Accounts.');
            const user = await User.create({ username, email, fullName, passwordHash, role: ROLES.ADMIN }, { transaction });
            await AdminAction.create({
                adminId: user.id, targetUserId: user.id, action: 'BOOTSTRAP_ADMIN', details: { source },
                newValue: JSON.stringify({ role: 'ADMIN', status: 'active' }), reason: 'First administrator created by the operator.',
            }, { transaction });
        });
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') throw s.error(409, 'The email or username is already in use.');
        throw error;
    }
};

// GET /auth/admin/setup: whether the setup page can create an admin right now.
exports.status = async () => ({ status: 200, open: !!configuredToken() && !await activeAdminCount() });

// POST /auth/admin/setup
exports.setup = async body => {
    const expected = configuredToken();
    if (!expected) throw s.error(404, 'Admin setup is not enabled.');
    const { setupToken, ...account } = s.parse(setupSchema, body);
    if (!tokenMatches(setupToken, expected)) throw s.error(403, 'The setup code is not correct.');
    await exports.createFirstAdmin(account, 'setup_page');
    return { status: 201, message: 'Admin account created. Sign in with the email and password you chose.' };
};
